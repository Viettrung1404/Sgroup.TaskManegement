import { useEffect, useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { boardService } from '@/entities/board';
import type { BoardLabel, BoardMember, CardSearchFilters, ListCard } from '@/shared/types';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';

export interface BoardCardFilterState {
  keyword: string;
  labelIds: string[];
  memberId: string;
  dueFrom: string;
  dueTo: string;
}

interface BoardCardSearchModalProps {
  boardId?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  filters: BoardCardFilterState;
  onChangeFilters: (filters: BoardCardFilterState) => void;
  onClearFilters: () => void;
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

const toServiceFilters = (filters: BoardCardFilterState): CardSearchFilters => {
  const keyword = filters.keyword.trim();

  return {
    keyword: keyword || undefined,
    labelIds: filters.labelIds.length > 0 ? filters.labelIds : undefined,
    memberId: filters.memberId || undefined,
    dueFrom: filters.dueFrom || undefined,
    dueTo: filters.dueTo || undefined,
  };
};

export function BoardCardSearchModal({
  boardId,
  open,
  onOpenChange,
  filters,
  onChangeFilters,
  onClearFilters,
}: BoardCardSearchModalProps) {
  const [draftFilters, setDraftFilters] = useState<BoardCardFilterState>(filters);
  const [labels, setLabels] = useState<BoardLabel[]>([]);
  const [members, setMembers] = useState<BoardMember[]>([]);
  const [searchResults, setSearchResults] = useState<ListCard[]>([]);

  const [isLoadingOptions, setIsLoadingOptions] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [optionsError, setOptionsError] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  const hasActiveDraft = useMemo(
    () =>
      !!draftFilters.keyword.trim() ||
      draftFilters.labelIds.length > 0 ||
      !!draftFilters.memberId ||
      !!draftFilters.dueFrom ||
      !!draftFilters.dueTo,
    [draftFilters]
  );

  useEffect(() => {
    if (!open) {
      return;
    }

    setDraftFilters(filters);
  }, [filters, open]);

  useEffect(() => {
    if (!open || !boardId) {
      return;
    }

    const loadSearchOptions = async () => {
      setIsLoadingOptions(true);
      setOptionsError(null);

      try {
        const [labelsResponse, membersResponse] = await Promise.all([
          boardService.getLabels(boardId),
          boardService.getMembers(boardId),
        ]);

        if (!labelsResponse.success) {
          setOptionsError(labelsResponse.message || 'Unable to load board labels.');
        } else {
          setLabels(labelsResponse.responseObject || []);
        }

        if (!membersResponse.success) {
          setOptionsError(membersResponse.message || 'Unable to load board members.');
        } else {
          setMembers(membersResponse.responseObject || []);
        }
      } catch (err) {
        setOptionsError(parseApiError(err, 'Unable to load search options.'));
      } finally {
        setIsLoadingOptions(false);
      }
    };

    void loadSearchOptions();
  }, [boardId, open]);

  const toggleLabelFilter = (labelId: string) => {
    setDraftFilters((prev) => ({
      ...prev,
      labelIds: prev.labelIds.includes(labelId)
        ? prev.labelIds.filter((item) => item !== labelId)
        : [...prev.labelIds, labelId],
    }));
  };

  const handleApplyFilters = () => {
    onChangeFilters(draftFilters);
  };

  const handleClear = () => {
    setSearchResults([]);
    setSearchError(null);
    onClearFilters();
    setDraftFilters({
      keyword: '',
      labelIds: [],
      memberId: '',
      dueFrom: '',
      dueTo: '',
    });
  };

  const handleSearchCards = async () => {
    if (!boardId) {
      return;
    }

    setIsSearching(true);
    setSearchError(null);

    try {
      const response = await boardService.searchCards(boardId, toServiceFilters(draftFilters));
      if (!response.success) {
        setSearchError(response.message || 'Unable to filter cards.');
        return;
      }

      setSearchResults(response.responseObject || []);
    } catch (err) {
      setSearchError(parseApiError(err, 'Unable to filter cards.'));
    } finally {
      setIsSearching(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-225 max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Filter Cards</DialogTitle>
          <DialogDescription>
            Filter cards by keyword, labels, assignee and due date. Apply filters to live Kanban view.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 space-y-4">
          {optionsError ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
              {optionsError}
            </div>
          ) : null}

          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-4">
            <Input
              value={draftFilters.keyword}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  keyword: event.target.value,
                }))
              }
              placeholder="Filter by title/description"
              disabled={isLoadingOptions}
            />

            <select
              title="Assignee filter"
              className="h-9 rounded-md border border-slate-300 bg-white px-2 text-sm"
              value={draftFilters.memberId}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  memberId: event.target.value,
                }))
              }
              disabled={isLoadingOptions}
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
              value={draftFilters.dueFrom}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  dueFrom: event.target.value,
                }))
              }
              disabled={isLoadingOptions}
            />

            <Input
              type="datetime-local"
              value={draftFilters.dueTo}
              onChange={(event) =>
                setDraftFilters((prev) => ({
                  ...prev,
                  dueTo: event.target.value,
                }))
              }
              disabled={isLoadingOptions}
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {labels.map((label) => {
              const selected = draftFilters.labelIds.includes(label.id);

              return (
                <button
                  key={label.id}
                  type="button"
                  onClick={() => toggleLabelFilter(label.id)}
                  disabled={isLoadingOptions}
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
            {labels.length === 0 && !isLoadingOptions ? (
              <p className="text-xs text-slate-500">No labels available for this board.</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2">
            <p className="text-xs text-slate-600">
              {hasActiveDraft
                ? 'Filters are ready. Apply to Kanban or filter from server.'
                : 'No active filters yet.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleClear}
                disabled={isLoadingOptions}
              >
                Clear
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleApplyFilters}
                disabled={!hasActiveDraft && !filters.keyword && filters.labelIds.length === 0 && !filters.memberId && !filters.dueFrom && !filters.dueTo}
              >
                <SlidersHorizontal className="mr-2 h-4 w-4" />
                Apply to Board
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => void handleSearchCards()}
                disabled={!boardId || isSearching}
              >
                <Search className="mr-2 h-4 w-4" />
                {isSearching ? 'Filtering...' : 'Filter Cards'}
              </Button>
            </div>
          </div>

          {searchError ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
              {searchError}
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-sm font-semibold text-slate-800">
              Filter Results {searchResults.length > 0 ? `(${searchResults.length})` : ''}
            </p>

            {searchResults.length === 0 ? (
              <p className="text-sm text-slate-500">No filter results yet.</p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {searchResults.map((card) => (
                  <div
                    key={card.id}
                    className="rounded-md border border-slate-200 bg-white px-3 py-2"
                  >
                    <p className="text-sm font-medium text-slate-800">{card.title}</p>
                    <p className="line-clamp-2 text-xs text-slate-500">
                      {card.description || 'No description'}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                      <span>List: {card.listId}</span>
                      {card.due ? (
                        <span>Due: {new Date(card.due).toLocaleDateString()}</span>
                      ) : (
                        <span>No due date</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
