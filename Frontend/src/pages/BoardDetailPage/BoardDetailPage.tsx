import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Kanban,
  MoreHorizontal,
  Settings2,
  Search,
  UserPlus,
  Wand2,
} from 'lucide-react';
import { useNavigate, useParams } from 'react-router-dom';
import { boardService } from '@/entities/board';
import {
  BoardActivityModal,
  BoardCardSearchModal,
  BoardCoverPickerModal,
  BoardInviteModal,
  BoardSettingsModal,
  type BoardCardFilterState,
} from '@/features/board';
import { ROUTES } from '@/shared/config';
import type { BoardDetail } from '@/shared/types';
import { Button } from '@/shared/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';
import { BoardKanban } from '@/widgets/board-kanban';

const EMPTY_FILTERS: BoardCardFilterState = {
  keyword: '',
  labelIds: [],
  memberId: '',
  dueFrom: '',
  dueTo: '',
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

export default function BoardDetailPage() {
  const { boardId } = useParams<{ boardId: string }>();
  const navigate = useNavigate();

  const [board, setBoard] = useState<BoardDetail | null>(null);
  const [filters, setFilters] = useState<BoardCardFilterState>(EMPTY_FILTERS);

  const [isSearchModalOpen, setIsSearchModalOpen] = useState(false);
  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [isCoverPickerOpen, setIsCoverPickerOpen] = useState(false);
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);

  const [isUpdatingCover, setIsUpdatingCover] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const [error, setError] = useState<string | null>(null);
  const [coverError, setCoverError] = useState<string | null>(null);

  const activeFilters = useMemo(
    () => ({
      keyword: filters.keyword,
      labelIds: filters.labelIds,
      memberId: filters.memberId,
      dueFrom: filters.dueFrom,
      dueTo: filters.dueTo,
    }),
    [filters]
  );

  const clearFilters = () => {
    setFilters({ ...EMPTY_FILTERS });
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
      const boardResponse = await boardService.getById(boardId);

      if (!boardResponse.success || !boardResponse.responseObject) {
        setError(boardResponse.message || 'Unable to load board details.');
        return;
      }

      setBoard(boardResponse.responseObject);
    } catch (err) {
      setError(parseApiError(err, 'Unable to load board details.'));
    } finally {
      setIsLoading(false);
    }
  };

  const handlePresetCoverSelect = async (coverUrl: string) => {
    if (!boardId) {
      return;
    }

    setCoverError(null);
    setIsUpdatingCover(true);

    try {
      const imageResponse = await fetch(coverUrl);
      if (!imageResponse.ok) {
        throw new Error('Unable to download selected cover image.');
      }

      const blob = await imageResponse.blob();
      const fileType = blob.type || 'image/jpeg';
      const extension = fileType.includes('png') ? 'png' : 'jpg';
      const file = new File([blob], `board-cover-${Date.now()}.${extension}`, {
        type: fileType,
      });

      const response = await boardService.updateCover(boardId, file);
      if (!response.success) {
        setCoverError(response.message || 'Unable to update board cover.');
        return;
      }

      const nextBoard = response.responseObject?.board;
      if (nextBoard) {
        setBoard((prev) => (prev ? { ...prev, ...nextBoard } : nextBoard));
      } else {
        await loadBoardData();
      }

      setIsCoverPickerOpen(false);
    } catch (err) {
      setCoverError(parseApiError(err, 'Unable to apply selected board cover.'));
    } finally {
      setIsUpdatingCover(false);
    }
  };

  useEffect(() => {
    void loadBoardData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardId]);

  return (
    <div className="flex h-screen flex-col bg-[linear-gradient(180deg,#dbeafe_0%,#f8fafc_45%,#f1f5f9_100%)]">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/85 backdrop-blur">
        <div className="mx-auto flex max-w-425 items-center justify-between gap-2 px-4 py-3">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(ROUTES.DASHBOARD.ROOT)}
            >
              <ArrowLeft className="mr-2 h-4 w-4" />
              Dashboard
            </Button>

            <div className="hidden items-center gap-2 md:flex">
              <Kanban className="h-5 w-5 text-slate-600" />
              <p className="font-medium text-slate-800">{board?.title || 'Board'}</p>
            </div>
          </div>

          <div className="hidden items-center gap-1.5 md:flex">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsSearchModalOpen(true)}
            >
              <Search className="mr-2 h-4 w-4" />
              Search
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsInviteModalOpen(true)}
            >
              <UserPlus className="mr-2 h-4 w-4" />
              Invite
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsActivityModalOpen(true)}
            >
              <Activity className="mr-2 h-4 w-4" />
              Activity
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsSettingsModalOpen(true)}
            >
              <Settings2 className="mr-2 h-4 w-4" />
              Board Settings
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setIsCoverPickerOpen(true)}
              disabled={isUpdatingCover}
            >
              <Wand2 className="mr-2 h-4 w-4" />
              {isUpdatingCover ? 'Applying...' : 'Change Cover'}
            </Button>
          </div>

          <div className="md:hidden">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" size="sm" variant="outline" aria-label="Open board actions">
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onSelect={() => setIsSearchModalOpen(true)}>
                  <Search className="mr-2 h-4 w-4" />
                  Search
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setIsInviteModalOpen(true)}>
                  <UserPlus className="mr-2 h-4 w-4" />
                  Invite
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setIsActivityModalOpen(true)}>
                  <Activity className="mr-2 h-4 w-4" />
                  Activity
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => setIsSettingsModalOpen(true)}>
                  <Settings2 className="mr-2 h-4 w-4" />
                  Board Settings
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={isUpdatingCover}
                  onSelect={() => setIsCoverPickerOpen(true)}
                >
                  <Wand2 className="mr-2 h-4 w-4" />
                  {isUpdatingCover ? 'Applying...' : 'Change Cover'}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-425 flex-1 overflow-hidden">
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
          <div className="space-y-4 h-full">
            <section className="relative h-full min-h-[calc(100vh-132px)] overflow-hidden border border-slate-200 shadow-sm">
              <div className="absolute inset-0">
                {board.coverUrl ? (
                  <img
                    src={board.coverUrl}
                    alt={`${board.title} cover`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full bg-[linear-gradient(120deg,#0f172a_0%,#1d4ed8_50%,#0ea5e9_100%)]" />
                )}
              </div>
              <div className="absolute inset-0 bg-slate-900/45" />

              <div className="relative z-10 h-full">
                {coverError ? (
                  <div className="mb-3 border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                    {coverError}
                  </div>
                ) : null}

                <div className="h-full border border-white/25 bg-white/10 p-2 backdrop-blur-[1px]">
                  <BoardKanban boardId={board.id} filters={activeFilters} />
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </main>

      <BoardCoverPickerModal
        open={isCoverPickerOpen}
        onOpenChange={setIsCoverPickerOpen}
        isApplying={isUpdatingCover}
        onSelectCover={handlePresetCoverSelect}
      />

      <BoardSettingsModal
        boardId={board?.id || boardId}
        board={board}
        open={isSettingsModalOpen}
        onOpenChange={setIsSettingsModalOpen}
        onBoardUpdated={(nextBoard) => {
          setBoard((prev) => (prev ? { ...prev, ...nextBoard } : nextBoard));
        }}
      />

      <BoardCardSearchModal
        boardId={board?.id || boardId}
        open={isSearchModalOpen}
        onOpenChange={setIsSearchModalOpen}
        filters={filters}
        onChangeFilters={setFilters}
        onClearFilters={clearFilters}
      />

      <BoardInviteModal
        boardId={board?.id || boardId}
        open={isInviteModalOpen}
        onOpenChange={setIsInviteModalOpen}
      />

      <BoardActivityModal
        boardId={board?.id || boardId}
        open={isActivityModalOpen}
        onOpenChange={setIsActivityModalOpen}
      />
    </div>
  );
}
