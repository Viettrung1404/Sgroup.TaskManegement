import { useEffect, useMemo, useState } from 'react';
import { Copy, Link2, Trash2, UserPlus, UserX } from 'lucide-react';
import { boardService } from '@/entities/board';
import type { BoardMember, BoardRole } from '@/shared/types';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';

interface BoardInviteModalProps {
  boardId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const parseApiError = (err: unknown, fallback: string) => {
  const apiMessage =
    (err as { response?: { data?: { message?: string } } })?.response?.data
      ?.message;

  if (apiMessage) {
    return apiMessage;
  }

  return err instanceof Error ? err.message : fallback;
};

const isValidEmail = (value: string) => /\S+@\S+\.\S+/.test(value.trim());

export function BoardInviteModal({
  boardId,
  open,
  onOpenChange,
}: BoardInviteModalProps) {
  const [members, setMembers] = useState<BoardMember[]>([]);
  const [roles, setRoles] = useState<BoardRole[]>([]);

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('');
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const [isInviting, setIsInviting] = useState(false);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [isLoadingRoles, setIsLoadingRoles] = useState(false);

  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);

  const canInvite = useMemo(
    () =>
      !!boardId &&
      !isInviting &&
      !!inviteRoleId &&
      isValidEmail(inviteEmail.trim()),
    [boardId, inviteEmail, inviteRoleId, isInviting]
  );

  const loadRoles = async () => {
    if (!boardId) {
      return;
    }

    setIsLoadingRoles(true);

    try {
      const response = await boardService.getBoardRoles();
      if (!response.success) {
        setInviteError(response.message || 'Unable to load board roles.');
        return;
      }

      const nextRoles = response.responseObject?.roles || [];
      setRoles(nextRoles);
      setInviteRoleId((currentRoleId) => {
        if (currentRoleId) {
          return currentRoleId;
        }

        const defaultRole =
          nextRoles.find((role) => role.name === 'board_member') || nextRoles[0];
        return defaultRole?.id || '';
      });
    } catch (err) {
      setInviteError(parseApiError(err, 'Unable to load board roles.'));
    } finally {
      setIsLoadingRoles(false);
    }
  };

  const loadMembers = async () => {
    if (!boardId) {
      return;
    }

    setIsLoadingMembers(true);
    setMemberError(null);

    try {
      const response = await boardService.getMembers(boardId);
      if (!response.success) {
        setMemberError(response.message || 'Unable to load board members.');
        return;
      }

      setMembers(response.responseObject || []);
    } catch (err) {
      setMemberError(parseApiError(err, 'Unable to load board members.'));
    } finally {
      setIsLoadingMembers(false);
    }
  };

  useEffect(() => {
    if (!open || !boardId) {
      return;
    }

    setInviteError(null);
    setInviteSuccess(null);
    void loadRoles();
    void loadMembers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, boardId]);

  const handleInviteMember = async () => {
    if (!boardId || !canInvite) {
      return;
    }

    setInviteError(null);
    setInviteSuccess(null);
    setIsInviting(true);

    try {
      const response = await boardService.inviteMember(boardId, {
        email: inviteEmail.trim(),
        roleId: inviteRoleId,
      });

      if (!response.success) {
        setInviteError(response.message || 'Unable to invite member.');
        return;
      }

      setInviteSuccess(response.message || 'Member invited successfully.');
      setInviteEmail('');
      await loadMembers();
    } catch (err) {
      setInviteError(parseApiError(err, 'Unable to invite member.'));
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!boardId) {
      return;
    }

    setMemberError(null);

    try {
      const response = await boardService.removeMember(boardId, userId);
      if (!response.success) {
        setMemberError(response.message || 'Unable to remove member.');
        return;
      }

      await loadMembers();
    } catch (err) {
      setMemberError(parseApiError(err, 'Unable to remove member.'));
    }
  };

  const handleGenerateInviteLink = async () => {
    if (!boardId) {
      return;
    }

    setInviteError(null);
    setInviteSuccess(null);

    try {
      const response = await boardService.generateInviteLink(boardId);
      if (!response.success || !response.responseObject?.link) {
        setInviteError(response.message || 'Unable to generate invite link.');
        return;
      }

      setInviteLink(response.responseObject.link);
      setInviteSuccess('Invite link generated.');
    } catch (err) {
      setInviteError(parseApiError(err, 'Unable to generate invite link.'));
    }
  };

  const handleCopyInviteLink = async () => {
    if (!inviteLink) {
      return;
    }

    try {
      await navigator.clipboard.writeText(inviteLink);
      setInviteSuccess('Invite link copied to clipboard.');
    } catch {
      setInviteError('Could not copy invite link. Please copy manually.');
    }
  };

  const handleDeleteInviteLink = async () => {
    if (!boardId) {
      return;
    }

    setInviteError(null);
    setInviteSuccess(null);

    try {
      const response = await boardService.deleteInviteLink(boardId);
      if (!response.success) {
        setInviteError(response.message || 'Unable to delete invite link.');
        return;
      }

      setInviteLink(null);
      setInviteSuccess(response.message || 'Invite link deleted.');
    } catch (err) {
      setInviteError(parseApiError(err, 'Unable to delete invite link.'));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-170 max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Board Collaboration</DialogTitle>
          <DialogDescription>
            Invite members, manage membership, and share board invite link.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-4">
          <div className="grid gap-2 md:grid-cols-[1fr_220px_auto]">
            <Input
              value={inviteEmail}
              onChange={(event) => setInviteEmail(event.target.value)}
              placeholder="member@example.com"
              disabled={!boardId}
            />
            <select
              title="Invite role"
              className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm"
              value={inviteRoleId}
              onChange={(event) => setInviteRoleId(event.target.value)}
              disabled={!boardId || isLoadingRoles}
            >
              {roles.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
            <Button type="button" onClick={() => void handleInviteMember()} disabled={!canInvite}>
              <UserPlus className="mr-2 h-4 w-4" />
              {isInviting ? 'Inviting...' : 'Invite'}
            </Button>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" onClick={() => void handleGenerateInviteLink()} disabled={!boardId}>
              <Link2 className="mr-2 h-4 w-4" />
              Generate Invite Link
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => void handleCopyInviteLink()}
              disabled={!inviteLink}
            >
              <Copy className="mr-2 h-4 w-4" />
              Copy Link
            </Button>

            <Button
              type="button"
              variant="outline"
              onClick={() => void handleDeleteInviteLink()}
              disabled={!inviteLink}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete Link
            </Button>
          </div>

          {inviteLink ? (
            <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700 break-all">
              {inviteLink}
            </div>
          ) : null}

          {inviteError ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
              {inviteError}
            </div>
          ) : null}

          {inviteSuccess ? (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2 text-sm text-emerald-700">
              {inviteSuccess}
            </div>
          ) : null}

          {memberError ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
              {memberError}
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-800">Members ({members.length})</p>
            {isLoadingMembers ? (
              <p className="text-sm text-slate-500">Loading members...</p>
            ) : (
              <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded-md border border-slate-200 bg-white px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-800">
                        {member.name || member.email}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {member.email} - {member.roleName}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void handleRemoveMember(member.id)}
                      disabled={!boardId}
                    >
                      <UserX className="mr-2 h-4 w-4" />
                      Remove
                    </Button>
                  </div>
                ))}

                {!isLoadingMembers && members.length === 0 ? (
                  <p className="text-sm text-slate-500">No members found on this board.</p>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
