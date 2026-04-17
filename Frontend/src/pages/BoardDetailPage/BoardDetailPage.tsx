import { type ChangeEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Copy,
  Globe,
  ImagePlus,
  Kanban,
  Link2,
  Lock,
  Trash2,
  UserPlus,
  UserX,
  Users,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { boardService } from '@/entities/board';
import { ROUTES } from '@/shared/config';
import type {
  BoardActivityItem,
  BoardDetail,
  BoardLabel,
  BoardMember,
  BoardRole,
} from '@/shared/types';
import { Button } from '@/shared/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/ui/card';
import { Input } from '@/shared/ui/input';
import { BoardKanban } from '@/widgets/board-kanban';

const getVisibilityMeta = (visibility?: BoardDetail['visibility']) => {
  if (visibility === 'public') {
    return {
      label: 'Public',
      description: 'Anyone with the link can access',
      icon: Globe,
    };
  }

  if (visibility === 'workspace') {
    return {
      label: 'Workspace',
      description: 'Visible to members in the workspace',
      icon: Users,
    };
  }

  return {
    label: 'Private',
    description: 'Only invited board members can access',
    icon: Lock,
  };
};

const parseApiError = (err: unknown, fallback: string) => {
  const apiMessage =
    (err as { response?: { data?: { message?: string } } })?.response?.data
      ?.message;

  if (apiMessage) {
    return apiMessage;
  }

  return err instanceof Error ? err.message : fallback;
};

const formatActivityLabel = (activity: BoardActivityItem) => {
  const action = activity.actionType
    .toLowerCase()
    .split('_')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');

  const actorName = activity.actor?.name || activity.actor?.email || 'Someone';
  return `${actorName} ${action.toLowerCase()}`;
};

const isValidEmail = (value: string) => /\S+@\S+\.\S+/.test(value.trim());

export default function BoardDetailPage() {
  const { boardId } = useParams<{ boardId: string }>();
  const navigate = useNavigate();
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [board, setBoard] = useState<BoardDetail | null>(null);
  const [members, setMembers] = useState<BoardMember[]>([]);
  const [roles, setRoles] = useState<BoardRole[]>([]);
  const [labels, setLabels] = useState<BoardLabel[]>([]);
  const [activities, setActivities] = useState<BoardActivityItem[]>([]);

  const [keywordFilter, setKeywordFilter] = useState('');
  const [labelFilterIds, setLabelFilterIds] = useState<string[]>([]);
  const [memberFilterId, setMemberFilterId] = useState('');
  const [dueFromFilter, setDueFromFilter] = useState('');
  const [dueToFilter, setDueToFilter] = useState('');

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRoleId, setInviteRoleId] = useState('');
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  const [isInviting, setIsInviting] = useState(false);
  const [isUpdatingCover, setIsUpdatingCover] = useState(false);
  const [isLoadingMembers, setIsLoadingMembers] = useState(false);
  const [isLoadingActivity, setIsLoadingActivity] = useState(false);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<string | null>(null);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [memberError, setMemberError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  const visibilityMeta = useMemo(
    () => getVisibilityMeta(board?.visibility),
    [board?.visibility]
  );

  const activeFilters = useMemo(
    () => ({
      keyword: keywordFilter,
      labelIds: labelFilterIds,
      memberId: memberFilterId,
      dueFrom: dueFromFilter,
      dueTo: dueToFilter,
    }),
    [dueFromFilter, dueToFilter, keywordFilter, labelFilterIds, memberFilterId]
  );

  const clearFilters = () => {
    setKeywordFilter('');
    setLabelFilterIds([]);
    setMemberFilterId('');
    setDueFromFilter('');
    setDueToFilter('');
  };

  const loadActivity = async () => {
    if (!boardId) {
      return;
    }

    setIsLoadingActivity(true);
    setActivityError(null);

    try {
      const response = await boardService.getActivity(boardId, { limit: 25, page: 1 });
      if (!response.success || !response.responseObject) {
        setActivityError(response.message || 'Unable to load board activity.');
        return;
      }

      setActivities(response.responseObject.items || []);
    } catch (err) {
      setActivityError(parseApiError(err, 'Unable to load board activity.'));
    } finally {
      setIsLoadingActivity(false);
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

  const loadBoardData = async () => {
    if (!boardId) {
      setError('Board ID is missing.');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [boardResponse, labelsResponse, rolesResponse] = await Promise.all([
        boardService.getById(boardId),
        boardService.getLabels(boardId),
        boardService.getBoardRoles(),
      ]);

      if (!boardResponse.success || !boardResponse.responseObject) {
        setError(boardResponse.message || 'Unable to load board details.');
        return;
      }

      setBoard(boardResponse.responseObject);

      if (labelsResponse.success) {
        setLabels(labelsResponse.responseObject || []);
      }

      if (rolesResponse.success) {
        const nextRoles = rolesResponse.responseObject?.roles || [];
        setRoles(nextRoles);

        if (!inviteRoleId && nextRoles.length > 0) {
          const defaultRole =
            nextRoles.find((role) => role.name === 'board_member') || nextRoles[0];
          setInviteRoleId(defaultRole.id);
        }
      }

      void loadMembers();
      void loadActivity();
    } catch (err) {
      setError(parseApiError(err, 'Unable to load board details.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleInviteMember = async () => {
    if (!boardId || isInviting) {
      return;
    }

    const email = inviteEmail.trim();
    if (!isValidEmail(email)) {
      setInviteError('Please enter a valid email address.');
      return;
    }

    if (!inviteRoleId) {
      setInviteError('Please select a role for invited member.');
      return;
    }

    setInviteError(null);
    setInviteSuccess(null);
    setIsInviting(true);

    try {
      const response = await boardService.inviteMember(boardId, {
        email,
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

  const handleCoverSelect = () => {
    coverInputRef.current?.click();
  };

  const handleCoverChange = async (event: ChangeEvent<HTMLInputElement>) => {
    if (!boardId) {
      return;
    }

    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    setCoverError(null);
    setIsUpdatingCover(true);

    try {
      const response = await boardService.updateCover(boardId, file);
      if (!response.success) {
        setCoverError(response.message || 'Unable to update board cover.');
        return;
      }

      const nextBoard = response.responseObject?.board;
      if (nextBoard) {
        setBoard((prev) => ({ ...(prev || {}), ...nextBoard } as BoardDetail));
      } else {
        await loadBoardData();
      }
    } catch (err) {
      setCoverError(parseApiError(err, 'Unable to update board cover.'));
    } finally {
      event.target.value = '';
      setIsUpdatingCover(false);
    }
  };

  const toggleLabelFilter = (labelId: string) => {
    setLabelFilterIds((prev) =>
      prev.includes(labelId)
        ? prev.filter((item) => item !== labelId)
        : [...prev, labelId]
    );
  };

  useEffect(() => {
    void loadBoardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId]);

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#dbeafe_0%,#f8fafc_45%,#f1f5f9_100%)]">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-425 items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(ROUTES.DASHBOARD.ROOT)}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Dashboard
            </Button>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <Kanban className="h-5 w-5 text-slate-600" />
            <p className="font-medium text-slate-800">
              {board?.title || 'Board'}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-425 px-4 py-6">
        {isLoading ? (
          <Card>
            <CardHeader>
              <CardTitle>Loading board...</CardTitle>
              <CardDescription>
                Preparing a Trello-style workspace for you.
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}

        {!isLoading && error ? (
          <Card>
            <CardHeader>
              <CardTitle>Cannot load board</CardTitle>
              <CardDescription>{error}</CardDescription>
            </CardHeader>
            <CardContent>
              <Button onClick={() => void loadBoardData()}>Try again</Button>
            </CardContent>
          </Card>
        ) : null}

        {!isLoading && !error && board ? (
          <div className="space-y-4">
            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
                    {board.title}
                  </h1>
                  <p className="text-sm text-slate-600">
                    {board.description || 'No description yet.'}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                    <visibilityMeta.icon className="h-4 w-4" />
                    {visibilityMeta.label}
                  </div>
                  <p className="text-xs text-slate-500">{visibilityMeta.description}</p>
                </div>
              </div>
            </section>

            <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
              <div
                className="relative h-44 w-full bg-slate-300 bg-cover bg-center"
                style={
                  board.coverUrl
                    ? { backgroundImage: `url(${board.coverUrl})` }
                    : {
                        backgroundImage:
                          'linear-gradient(120deg, #0f172a 0%, #1d4ed8 50%, #0ea5e9 100%)',
                      }
                }
              >
                <div className="absolute inset-0 bg-black/25" />
                <div className="relative flex h-full items-end justify-between p-4 text-white">
                  <div>
                    <p className="text-xs uppercase tracking-wide text-blue-100">
                      Board Cover
                    </p>
                    <p className="text-sm text-white/90">
                      Customize board identity for your team workspace.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleCoverSelect}
                    disabled={isUpdatingCover}
                  >
                    <ImagePlus className="mr-2 h-4 w-4" />
                    {isUpdatingCover ? 'Uploading...' : 'Change Cover'}
                  </Button>
                </div>
              </div>
              <input
                ref={coverInputRef}
                type="file"
                className="hidden"
                accept="image/*"
                onChange={handleCoverChange}
              />
              {coverError ? (
                <div className="border-t border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
                  {coverError}
                </div>
              ) : null}
            </section>

            <section className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Board Collaboration</CardTitle>
                  <CardDescription>
                    Invite members, manage membership, and share board link.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid gap-2 md:grid-cols-[1fr_220px_auto]">
                    <Input
                      value={inviteEmail}
                      onChange={(event) => setInviteEmail(event.target.value)}
                      placeholder="member@example.com"
                    />
                    <select
                      className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm"
                      value={inviteRoleId}
                      onChange={(event) => setInviteRoleId(event.target.value)}
                    >
                      {roles.map((role) => (
                        <option key={role.id} value={role.id}>
                          {role.name}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      onClick={() => void handleInviteMember()}
                      disabled={isInviting || !inviteEmail.trim() || !inviteRoleId}
                    >
                      <UserPlus className="mr-2 h-4 w-4" />
                      Invite
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void handleGenerateInviteLink()}
                    >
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
                    <div className="rounded-md border border-slate-200 bg-slate-50 p-2 text-xs text-slate-700">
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
                    <p className="text-sm font-semibold text-slate-800">
                      Members ({members.length})
                    </p>
                    {isLoadingMembers ? (
                      <p className="text-sm text-slate-500">Loading members...</p>
                    ) : (
                      <div className="space-y-1.5">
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
                            >
                              <UserX className="mr-2 h-4 w-4" />
                              Remove
                            </Button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-base">Activity Feed</CardTitle>
                      <CardDescription>Latest board events and actions.</CardDescription>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void loadActivity()}
                    >
                      <Activity className="mr-2 h-4 w-4" />
                      Refresh
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-2">
                  {activityError ? (
                    <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
                      {activityError}
                    </div>
                  ) : null}

                  {isLoadingActivity ? (
                    <p className="text-sm text-slate-500">Loading activity...</p>
                  ) : null}

                  {!isLoadingActivity && activities.length === 0 ? (
                    <p className="text-sm text-slate-500">No activity found yet.</p>
                  ) : null}

                  {!isLoadingActivity && activities.length > 0 ? (
                    <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                      {activities.map((activity) => (
                        <div
                          key={activity.id}
                          className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
                        >
                          <p className="text-sm text-slate-800">
                            {formatActivityLabel(activity)}
                          </p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            {new Date(activity.createdAt).toLocaleString()}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            </section>

            <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-800">Card Search & Filters</p>
                  <p className="text-xs text-slate-500">
                    Filter cards by keyword, label, assignee and due range.
                  </p>
                </div>
                <Button type="button" variant="outline" size="sm" onClick={clearFilters}>
                  Clear Filters
                </Button>
              </div>

              <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
                <Input
                  value={keywordFilter}
                  onChange={(event) => setKeywordFilter(event.target.value)}
                  placeholder="Search by title/description"
                />

                <select
                  className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm"
                  value={memberFilterId}
                  onChange={(event) => setMemberFilterId(event.target.value)}
                >
                  <option value="">All members</option>
                  {members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.name || member.email}
                    </option>
                  ))}
                </select>

                <Input
                  type="datetime-local"
                  value={dueFromFilter}
                  onChange={(event) => setDueFromFilter(event.target.value)}
                />

                <Input
                  type="datetime-local"
                  value={dueToFilter}
                  onChange={(event) => setDueToFilter(event.target.value)}
                />
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {labels.map((label) => {
                  const selected = labelFilterIds.includes(label.id);

                  return (
                    <button
                      key={label.id}
                      type="button"
                      onClick={() => toggleLabelFilter(label.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        selected
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-slate-300 bg-white text-slate-700'
                      }`}
                    >
                      {label.name}
                    </button>
                  );
                })}
                {labels.length === 0 ? (
                  <p className="text-xs text-slate-500">No labels available for this board.</p>
                ) : null}
              </div>
            </section>

            <BoardKanban boardId={board.id} filters={activeFilters} />
          </div>
        ) : null}
      </main>
    </div>
  );
}
