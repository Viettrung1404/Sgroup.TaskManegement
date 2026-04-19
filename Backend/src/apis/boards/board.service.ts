import { User } from '@/common/entities/user.entity';
import { Board } from '../../common/entities/board.entity';
import { Workspace } from '../../common/entities/workspace.entity';
import { AppDataSource } from '../../config/data-source';
import { CreateBoardDto, UpdateBoardDto } from './board.dto';
import { Role } from '@/common/entities/role.entity';
import { BoardMembers } from '@/common/entities/board-member.entity';
import { ROLES } from '@/common/constants/roles';
import { EmailService } from '../mail/mail.service';
import { rbacProvider } from '@/common/utils/rbac';
import crypto from 'crypto';
import { AddBoardMemberInput } from './board.schema';
import { Card } from '@/common/entities/card.entity';

export class BoardService {
  private boardRepository = AppDataSource.getRepository(Board);
  private workspaceRepository = AppDataSource.getRepository(Workspace);
  private boardMemberRepository = AppDataSource.getRepository(BoardMembers);
  private userRepository = AppDataSource.getRepository(User);
  private roleRepository = AppDataSource.getRepository(Role);
  private emailService = new EmailService();
  private cardRepository = AppDataSource.getRepository(Card);

  private resolveFrontendBaseUrl(): string {
    return (process.env.FRONTEND_URL || 'http://localhost:5173').replace(/\/+$/, '');
  }

  private buildBoardDetailLink(boardId: string): string {
    return `${this.resolveFrontendBaseUrl()}/board/${boardId}`;
  }

  private buildBoardInviteLink(boardId: string, inviteToken: string): string {
    return `${this.resolveFrontendBaseUrl()}/board/invite/${boardId}/${inviteToken}`;
  }

  async createBoard(data: CreateBoardDto, creatorId?: string) {
    const workspace = await this.workspaceRepository.findOne({
      where: { id: data.workspaceId, isArchived: false },
    });

    if (!workspace) throw new Error('Workspace not found or archived');

    const board = new Board();
    board.title = data.title;
    board.description = data.description || null;
    board.coverUrl = data.coverUrl || null;
    board.visibility = data.visibility || 'private';
    board.isClosed = false;
    board.workspace = workspace;

    const savedBoard = await this.boardRepository.save(board);
    if (creatorId) {
      const ownerRole = await this.roleRepository.findOne({
        where: { name: ROLES.BOARD_OWNER },
      });

      if (ownerRole) {
        const boardMember = this.boardMemberRepository.create({
          userId: creatorId,
          boardId: savedBoard.id,
          roleId: ownerRole.id,
        });

        await this.boardMemberRepository.save(boardMember);

        // Invalidate RBAC cache for the board creator
        await rbacProvider.clearCache(creatorId, savedBoard.id);
      } else {
        throw new Error('Owner role not found');
      }
    }

    return savedBoard;
  }

  async getBoards(workspaceId: string) {
    return await this.boardRepository.find({
      where: {
        workspace: { id: workspaceId, isArchived: false },
        isClosed: false,
      },
      relations: ['workspace'],
      select: {
        id: true,
        title: true,
        description: true,
        coverUrl: true,
        visibility: true,
        isClosed: true,
        createdAt: true,
        updatedAt: true,
        workspace: {
          id: true,
          title: true,
        },
      },
    });
  }

  async getBoardById(id: string) {
    const board = await this.boardRepository.findOne({
      relations: ['workspace'],
      where: { id },
      select: {
        id: true,
        title: true,
        description: true,
        coverUrl: true,
        visibility: true,
        isClosed: true,   
        commentPolicy: true,
        memberManagePolicy: true,
        createdAt: true,
        updatedAt: true,
        workspace: {
          id: true,
          title: true,
        },
      },
    });

    if (!board) throw new Error('Board not found');
    return board;
  }

  async updateBoard(id: string, data: UpdateBoardDto) {
    const board = await this.boardRepository.findOne({
      where: { id },
    });

    if (!board) throw new Error('Board not found');

    Object.assign(board, data);

    return await this.boardRepository.save(board);
  }

  async addMemberToBoard(
    boardId: string,
    data: AddBoardMemberInput,
    currentUserId: string
  ) {
    if (!currentUserId) {
      throw new Error('Unauthorized');
    }

    const user = await this.userRepository.findOne({
      where: { email: data.email },
    });

    if (!user) throw new Error('User not found');
    const [board, currentMember, existingMember, role] = await Promise.all([
      this.boardRepository.findOne({ where: { id: boardId } }),
      this.boardMemberRepository.findOne({
        where: { boardId, userId: currentUserId },
        relations: ['role', 'user'],
      }),
      this.boardMemberRepository.findOne({
        where: { boardId, userId: user?.id },
      }),
      this.roleRepository.findOne({ where: { id: data.roleId } }),
    ]);

    if (!board) throw new Error('Board not found');
    if (!currentMember) throw new Error('You are not a member of this board');

    const currentRoleName = currentMember.role.name;

    if (!this.canCurrentUserManageMembers(board, currentRoleName)) {
      if (board.memberManagePolicy === 'admins_only') {
        throw new Error(
          'Only board owner or admin can manage members when memberManagePolicy=admins_only'
        );
      }
      throw new Error(
        'Only board owner, admin or member can manage members when memberManagePolicy=all_members'
      );
    }


    if (existingMember)
      throw new Error('User is already a member of this board');
    if (!role) throw new Error('Role not found');

    const boardRoles = [
      ROLES.BOARD_OWNER,
      ROLES.BOARD_ADMIN,
      ROLES.BOARD_MEMBER,
      ROLES.BOARD_OBSERVER,
    ];
    if (!boardRoles.includes(role.name as any)) {
      throw new Error('Invalid role for board member');
    }

    const newMember = this.boardMemberRepository.create({
      boardId,
      userId: user.id,
      roleId: role.id,
    });

    await this.boardMemberRepository.save(newMember);

    // Invalidate RBAC cache for the new board member
    await rbacProvider.clearCache(user.id, boardId);

    const savedMember = await this.boardMemberRepository.findOne({
      where: { id: newMember.id },
      relations: ['user', 'role', 'board'],
    });
    const safeMember = savedMember
      ? {
          ...savedMember,
          user: savedMember.user
            ? (() => {
                const safeUser = { ...savedMember.user } as Partial<User>;
                delete (safeUser as { password?: string }).password;
                return safeUser;
              })()
            : null,
        }
      : null;

    const inviterDisplayName =
      currentMember.user.name || currentMember.user.email || 'A board member';

    let emailSent = true;
    let emailError: string | null = null;

    try {
      await this.emailService.sendBoardInvitationEmail({
        to: user.email,
        boardTitle: board.title,
        inviterName: inviterDisplayName,
        roleName: role.name,
        link: this.buildBoardDetailLink(board.id),
      });
    } catch (error: unknown) {
      emailSent = false;
      emailError =
        error instanceof Error
          ? error.message
          : 'Failed to send invitation email';

      console.error(
        `[BoardService] Invitation email failed for board=${boardId} user=${user.id}`,
        error
      );
    }

    const message = emailSent
      ? 'Member added to board successfully'
      : 'Member added to board successfully, but invitation email could not be sent';

    return {
      message,
      member: safeMember,
      emailSent,
      emailError,
    };
  }

  async createLinkShareBoard(boardId: string, currentUserId: string) {
    if (!currentUserId) {
      throw new Error('Unauthorized');
    }

    const [board, currentMember] = await Promise.all([
      this.boardRepository.findOne({ where: { id: boardId } }),
      this.boardMemberRepository.findOne({
        where: { boardId, userId: currentUserId },
        relations: ['role', 'user'],
      }),
    ]);
    if (!board) throw new Error('Board not found');
    if (!currentMember) throw new Error('You are not a member of this board');

    const currentRoleName = currentMember.role.name;
    if (!this.canCurrentUserManageMembers(board, currentRoleName)) {
      if (board.memberManagePolicy === 'admins_only') {
        throw new Error(
          'Only board owner or admin can manage members when memberManagePolicy=admins_only'
        );
      }

      throw new Error(
        'Only board owner, admin or member can manage members when memberManagePolicy=all_members'
      );
    }

    const inviteToken = crypto.randomBytes(16).toString('hex');
    await this.boardRepository.update(
      { id: boardId },
      {
        inviteToken: inviteToken,
      }
    );
    const linkInvite = this.buildBoardInviteLink(boardId, inviteToken);
    return {
      message: 'Invite link created successfully',
      link: linkInvite,
    };
  }

  async deleteLinkShareBoard(boardId: string, currentUserId: string) {
    if (!currentUserId) {
      throw new Error('Unauthorized');
    }

    const [board, currentMember] = await Promise.all([
      this.boardRepository.findOne({ where: { id: boardId } }),
      this.boardMemberRepository.findOne({
        where: { boardId, userId: currentUserId },
        relations: ['role', 'user'],
      }),
    ]);
    if (!board) throw new Error('Board not found');
    if (!currentMember) throw new Error('You are not a member of this board');

    const currentRoleName = currentMember.role.name;
    if (!this.canCurrentUserManageMembers(board, currentRoleName)) {
      if (board.memberManagePolicy === 'admins_only') {
        throw new Error(
          'Only board owner or admin can manage members when memberManagePolicy=admins_only'
        );
      }

      throw new Error(
        'Only board owner, admin or member can manage members when memberManagePolicy=all_members'
      );
    }

    if (!board.inviteToken)
      throw new Error('Board does not have an invite link');
    await this.boardRepository.update({ id: boardId }, { inviteToken: null });
    return {
      message: 'Invite link deleted successfully',
    };
  }

  async JoinBoardByLink(
    boardId: string,
    currentUserId: string,
    inviteToken: string
  ) {
    if (!currentUserId) {
      throw new Error('Unauthorized');
    }

    const [board, currentMember] = await Promise.all([
      this.boardRepository.findOne({ where: { id: boardId } }),
      this.boardMemberRepository.findOne({
        where: { boardId, userId: currentUserId },
        relations: ['role', 'user'],
      }),
    ]);
    if (!board) throw new Error('Board not found');
    if (currentMember)
      throw new Error('You are already a member of this board');
    if (!board.inviteToken) {
      throw new Error('This board does not support invite by link');
    }
    if (board.inviteToken !== inviteToken)
      throw new Error('Invalid or expired invitation link');
    const memberRole = await this.roleRepository.findOne({
      where: { name: ROLES.BOARD_MEMBER },
    });
    if (!memberRole) {
      throw new Error('Default board member role not found');
    }
    const newMember = this.boardMemberRepository.create({
      boardId,
      userId: currentUserId,
      roleId: memberRole.id,
    });
    await this.boardMemberRepository.save(newMember);

    // Invalidate RBAC cache for the new board member
    await rbacProvider.clearCache(currentUserId, boardId);

    const savedMember = await this.boardMemberRepository.findOne({
      where: { id: newMember.id },
      relations: ['user', 'role', 'board'],
    });
    const safeMember = savedMember
      ? {
          ...savedMember,
          user: savedMember.user
            ? (() => {
                const safeUser = { ...savedMember.user } as Partial<User>;
                delete (safeUser as { password?: string }).password;
                return safeUser;
              })()
            : null,
        }
      : null;

    return {
      message: 'You joined this board successfully',
      member: safeMember,
    };
  }

  private canCurrentUserManageMembers(board: Board, roleName: string): boolean {
    if (board.memberManagePolicy === 'admins_only') {
      return (
        roleName === ROLES.BOARD_OWNER ||
        roleName === ROLES.BOARD_ADMIN
      );
    }

    if (board.memberManagePolicy === 'all_members') {
      return (
        roleName === ROLES.BOARD_OWNER ||
        roleName === ROLES.BOARD_ADMIN ||
        roleName === ROLES.BOARD_MEMBER
      );
    }
    return (
      roleName === ROLES.BOARD_OWNER ||
      roleName === ROLES.BOARD_ADMIN
    );
  }


  async getBoardOwner(boardId: string) {
    const ownerRole = await this.roleRepository.findOne({
      where: { name: ROLES.BOARD_OWNER },
    });
    if (!ownerRole) throw new Error('Owner role not found');

    const boardMember = await this.boardMemberRepository.findOne({
      where: { boardId, roleId: ownerRole.id },
    });
    if (!boardMember) throw new Error('Board owner not found');
    return boardMember;
  }

  async transferOwnership(boardId: string, newOwnerId: string) {
    const [ownerRole, adminRole, memberRole] = await Promise.all([
      this.roleRepository.findOne({
        where: { name: ROLES.BOARD_OWNER },
      }),
      this.roleRepository.findOne({
        where: { name: ROLES.BOARD_ADMIN },
      }),
      this.roleRepository.findOne({
        where: { name: ROLES.BOARD_MEMBER },
      }),
    ]);

    if (!ownerRole) throw new Error('Owner role not found');
    const currentOwner = await this.boardMemberRepository.findOne({
      where: { boardId, roleId: ownerRole.id },
    });
    if (!currentOwner) throw new Error('Board owner not found');    
    if (currentOwner.userId === newOwnerId) {
      return this.boardRepository.findOne({
        where: { id: boardId },
        relations: ['boardMembers'],
      });
    }

    const demotionRoleId = adminRole?.id ?? memberRole?.id;
    if (!demotionRoleId) {
      throw new Error('No role available to demote current owner');
    }
    const existingNewOwner = await this.boardMemberRepository.findOne({
      where: { boardId, userId: newOwnerId },
    });
    if (existingNewOwner) {
      existingNewOwner.roleId = ownerRole.id;
      await this.boardMemberRepository.save(existingNewOwner);

      currentOwner.roleId = demotionRoleId;
      await this.boardMemberRepository.save(currentOwner);
    } else {
      const previousOwnerId = currentOwner.userId;
      currentOwner.userId = newOwnerId;
      await this.boardMemberRepository.save(currentOwner);

      const demotedMember = this.boardMemberRepository.create({
        boardId,
        userId: previousOwnerId,
        roleId: demotionRoleId,
      });
      await this.boardMemberRepository.save(demotedMember);
    }
    return await this.boardRepository.findOne({
      where: { id: boardId },
      relations: ['boardMembers'],
    });
  }

  async checkBoardAdmin(boardId: string, userId: string) {
    const boardMember = await this.boardMemberRepository.findOne({
      where: { boardId, userId },
      relations: ['role'],
    });

    if (!boardMember) return false;
    const adminRoles = [ROLES.BOARD_OWNER, ROLES.BOARD_ADMIN];
    return adminRoles.includes(boardMember.role.name as any);
  }

  async updateBoardSettings(
    boardId: string,
    settings: {
      visibility?: 'private' | 'workspace' | 'public';
      coverUrl?: string;
      memberManagePolicy?: 'admins_only' | 'all_members';
      commentPolicy?: 'disabled' | 'members' | 'workspace' | 'anyone';
      workspaceMembersCanEditAndJoin?: boolean;
    }
  ) {
    const board = await this.boardRepository.findOne({ where: { id: boardId } });
    if (!board) throw new Error('Board not found');

    const changedFields: Record<string, { old: any; new: any }> = {};

    if (settings.visibility !== undefined && settings.visibility !== board.visibility) {
      changedFields.visibility = { old: board.visibility, new: settings.visibility };
      board.visibility = settings.visibility;
    }

    if (settings.coverUrl !== undefined && settings.coverUrl !== board.coverUrl) {
      changedFields.coverUrl = { old: board.coverUrl, new: settings.coverUrl };
      board.coverUrl = settings.coverUrl;
    }

    if (
      settings.memberManagePolicy !== undefined &&
      settings.memberManagePolicy !== board.memberManagePolicy
    ) {
      changedFields.memberManagePolicy = {
        old: board.memberManagePolicy,
        new: settings.memberManagePolicy,
      };
      board.memberManagePolicy = settings.memberManagePolicy;
    }

    if (settings.commentPolicy !== undefined && settings.commentPolicy !== board.commentPolicy) {
      changedFields.commentPolicy = {
        old: board.commentPolicy,
        new: settings.commentPolicy,
      };
      board.commentPolicy = settings.commentPolicy;
    }

    if (
      settings.workspaceMembersCanEditAndJoin !== undefined &&
      settings.workspaceMembersCanEditAndJoin !== board.workspaceMembersCanEditAndJoin
    ) {
      changedFields.workspaceMembersCanEditAndJoin = {
        old: board.workspaceMembersCanEditAndJoin,
        new: settings.workspaceMembersCanEditAndJoin,
      };
      board.workspaceMembersCanEditAndJoin = settings.workspaceMembersCanEditAndJoin;
    }

    // Không có gì thay đổi → trả luôn board hiện tại
    if (Object.keys(changedFields).length === 0) {
      return { board, changedFields };
    }

    const saved = await this.boardRepository.save(board);
    return { board: saved, changedFields };
  }



  async closeBoard(id: string) {
    const board = await this.boardRepository.findOne({
      where: { id },
    });
    if (!board) throw new Error('Board not found');
    board.isClosed = true;
    return await this.boardRepository.save(board);
  }

  async reopenBoard(id: string) {
    const board = await this.boardRepository.findOne({
      where: { id },
    });
    if (!board) throw new Error('Board not found');
    board.isClosed = false;
    return await this.boardRepository.save(board);
  }

  async deleteBoardPermanently(id: string) {
    const board = await this.boardRepository.findOne({
      where: { id },
    });
    if (!board) throw new Error('Board not found');
    await this.boardRepository.remove(board);
    return { message: 'Board deleted permanently' };
  }

  async updateBoardCover(boardId: string, coverUrl: string) {
    const board = await this.boardRepository.findOne({ where: { id: boardId } });
    if (!board) throw new Error('Board not found');
    board.coverUrl = coverUrl;
    return await this.boardRepository.save(board);
  }

  async getBoardMembers(boardId: string) {
    const board = await this.boardRepository.findOne({
      where: { id: boardId },
    });

    if (!board) throw new Error('Board not found');

    const boardMembers = await this.boardMemberRepository.find({
      where: { boardId },
      relations: ['user', 'role'],
    });

    return boardMembers.map((member) => ({
      id: member.user.id,
      name: member.user.name,
      email: member.user.email,
      roleName: member.role.name,
    }));
  }

  async removeMemberFromBoard(
    boardId: string,
    userIdToRemove: string,
    currentUserId: string
  ) {
    const board = await this.boardRepository.findOne({ where: { id: boardId } });
    if (!board) throw new Error('Board not found');

    const currentMember = await this.boardMemberRepository.findOne({
      where: { boardId, userId: currentUserId },
      relations: ['role'],
    });

    if (!currentMember) throw new Error('You are not a member of this board');

    const currentRoleName = currentMember.role.name;

    if (!this.canCurrentUserManageMembers(board, currentRoleName)) {
      if (board.memberManagePolicy === 'admins_only') {
        throw new Error(
          'Only board owner or admin can manage members when memberManagePolicy=admins_only'
        );
      }

      throw new Error(
        'Only board owner, admin or member can manage members when memberManagePolicy=all_members'
      );
    }

    const targetMember = await this.boardMemberRepository.findOne({
      where: { boardId, userId: userIdToRemove },
      relations: ['role'],
    });

    if (!targetMember) throw new Error('Member not found in this board');

    // Không cho đá owner (trừ khi chính owner tự rời board, tuỳ bạn muốn)
    if (
      targetMember.role.name === ROLES.BOARD_OWNER &&
      targetMember.userId !== currentUserId
    ) {
      throw new Error('Cannot remove board owner');
    }

    await this.boardMemberRepository.delete({ id: targetMember.id });

    // Invalidate RBAC cache for the removed board member
    await rbacProvider.clearCache(userIdToRemove, boardId);

    return {
      message: 'Member removed successfully',
    };
  }

  async searchCardsInBoard(
    boardId: string,
    filters: {
      keyword?: string;
      labelIds?: string[];
      memberId?: string;
      dueFrom?: string;
      dueTo?: string;
    }
  ) {
    const qb = this.cardRepository
      .createQueryBuilder('card')
      .innerJoin('card.list', 'list')
      .innerJoin('list.board', 'board')
      .where('board.id = :boardId', { boardId })
      .andWhere('card.isArchived = false');

    if (filters.keyword) {
      const kw = `%${filters.keyword.toLowerCase()}%`;
      qb.andWhere(
        '(LOWER(card.title) LIKE :kw OR LOWER(card.description) LIKE :kw)',
        { kw }
      );
    }

    if (filters.dueFrom) {
      qb.andWhere('card.due >= :dueFrom', { dueFrom: filters.dueFrom });
    }

    if (filters.dueTo) {
      qb.andWhere('card.due <= :dueTo', { dueTo: filters.dueTo });
    }

    // labels
    if (filters.labelIds && filters.labelIds.length > 0) {
      qb.innerJoin('card.labels', 'label').andWhere(
        'label.id IN (:...labelIds)',
        { labelIds: filters.labelIds }
      );
    } else {
      qb.leftJoinAndSelect('card.labels', 'label');
    }

    // assignees
    if (filters.memberId) {
      qb.innerJoin('card.members', 'member').andWhere(
        'member.id = :memberId',
        { memberId: filters.memberId }
      );
    } else {
      qb.leftJoinAndSelect('card.members', 'member');
    }

    qb.leftJoinAndSelect('card.list', 'listSelect');

    const cards = await qb
      .select([
        'card.id',
        'card.title',
        'card.description',
        'card.due',
        'listSelect.id',
        'listSelect.title',
        'label.id',
        'label.name',
        'label.color',
        'member.id',
        'member.name',
        'member.email',
      ])
      .getMany();

    return cards;
  }

}
