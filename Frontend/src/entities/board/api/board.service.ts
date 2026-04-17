import { apiFactory, API_ENDPOINTS } from '@/shared/api';
import type { ServiceResponse } from '@/shared/model/service-response';
import type {
  Board,
  BoardActivityResponse,
  BoardDetail,
  BoardLabel,
  BoardMember,
  BoardRole,
  CardSearchFilters,
  ListCard,
} from '@/shared/types';

export type BoardVisibility = 'private' | 'public' | 'workspace';

export interface CreateBoardRequest {
  title: string;
  workspaceId: string;
  description?: string;
  coverUrl?: string;
  visibility?: BoardVisibility;
}

interface InviteMemberRequest {
  email: string;
  roleId: string;
}

interface TransferOwnershipRequest {
  newOwnerId: string;
}

export const boardService = {
  getByWorkspace: async (workspaceId: string): Promise<ServiceResponse<Board[]>> => {
    return apiFactory.get(API_ENDPOINTS.BOARDS.BY_WORKSPACE, { workspaceId });
  },

  getById: async (boardId: string): Promise<ServiceResponse<BoardDetail>> => {
    return apiFactory.get(API_ENDPOINTS.BOARDS.BY_ID(boardId));
  },

  getMembers: async (boardId: string): Promise<ServiceResponse<BoardMember[]>> => {
    return apiFactory.get(API_ENDPOINTS.BOARDS.MEMBERS(boardId));
  },

  getLabels: async (boardId: string): Promise<ServiceResponse<BoardLabel[]>> => {
    return apiFactory.get(API_ENDPOINTS.BOARDS.LABELS(boardId));
  },

  getActivity: async (
    boardId: string,
    params?: { page?: number; limit?: number }
  ): Promise<ServiceResponse<BoardActivityResponse>> => {
    return apiFactory.get(API_ENDPOINTS.BOARDS.ACTIVITY(boardId), params);
  },

  searchCards: async (
    boardId: string,
    filters: CardSearchFilters
  ): Promise<ServiceResponse<ListCard[]>> => {
    return apiFactory.get(API_ENDPOINTS.BOARDS.SEARCH_CARDS(boardId), {
      keyword: filters.keyword,
      labelIds: filters.labelIds?.join(','),
      memberId: filters.memberId,
      dueFrom: filters.dueFrom,
      dueTo: filters.dueTo,
    });
  },

  inviteMember: async (
    boardId: string,
    data: InviteMemberRequest
  ): Promise<ServiceResponse<unknown>> => {
    return apiFactory.post(API_ENDPOINTS.BOARDS.INVITE(boardId), data);
  },

  removeMember: async (
    boardId: string,
    userId: string
  ): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(API_ENDPOINTS.BOARDS.REMOVE_MEMBER(boardId, userId));
  },

  transferOwnership: async (
    boardId: string,
    data: TransferOwnershipRequest
  ): Promise<ServiceResponse<BoardDetail>> => {
    return apiFactory.patch(API_ENDPOINTS.BOARDS.TRANSFER_OWNERSHIP(boardId), data);
  },

  generateInviteLink: async (
    boardId: string
  ): Promise<ServiceResponse<{ message: string; link: string }>> => {
    return apiFactory.post(API_ENDPOINTS.BOARDS.GENERATE_INVITE_LINK(boardId));
  },

  deleteInviteLink: async (boardId: string): Promise<ServiceResponse<null>> => {
    return apiFactory.delete(API_ENDPOINTS.BOARDS.DELETE_INVITE_LINK(boardId));
  },

  updateSettings: async (
    boardId: string,
    data: Partial<Pick<BoardDetail, 'visibility' | 'memberManagePolicy' | 'commentPolicy'>>
  ): Promise<ServiceResponse<{ board: BoardDetail }>> => {
    return apiFactory.patch(API_ENDPOINTS.BOARDS.SETTINGS(boardId), data);
  },

  updateCover: async (
    boardId: string,
    file: File
  ): Promise<ServiceResponse<{ board: BoardDetail }>> => {
    return apiFactory.patchFormData(API_ENDPOINTS.BOARDS.UPDATE_COVER(boardId), {
      cover: file,
    });
  },

  getBoardRoles: async (): Promise<ServiceResponse<{ group: string; roles: BoardRole[] }>> => {
    return apiFactory.get(API_ENDPOINTS.ROLES.BY_GROUP('board'));
  },

  create: async (data: CreateBoardRequest): Promise<ServiceResponse<Board>> => {
    return apiFactory.post(API_ENDPOINTS.BOARDS.BASE, data);
  },
};
