import {
  Fragment,
  type DragEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { GripVertical, Plus, RotateCw } from 'lucide-react';
import { cardService } from '@/entities/card';
import { listService } from '@/entities/list';
import { getRealtimeSocket } from '@/shared/realtime/socket-client';
import { CardDetailModal } from '@/features/card';
import type { BoardList, ListCard } from '@/shared/types';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/shared/ui/card';

interface BoardKanbanProps {
  boardId: string;
  filters?: {
    keyword?: string;
    labelIds?: string[];
    memberId?: string;
    dueFrom?: string;
    dueTo?: string;
  };
}

interface CardDragPayload {
  kind: 'card';
  cardId: string;
  fromListId: string;
}

interface ListDragPayload {
  kind: 'list';
  listId: string;
}

type DragPayload = CardDragPayload | ListDragPayload;

interface CardMoveResult {
  nextLists: BoardList[];
  position: number;
}

interface ListMoveResult {
  nextLists: BoardList[];
  prevPosition: number | null;
  nextPosition: number | null;
}

interface CardDropTarget {
  listId: string;
  index: number;
}

interface RealtimeCardMovedEvent {
  eventId: string;
  operationId?: string | null;
  boardId: string;
  actorId?: string | null;
  serverTimestamp: string;
  card: {
    id: string;
    title?: string;
    description?: string | null;
    listId: string;
    boardId: string;
    position: number;
    due?: string | null;
  };
}

interface RealtimeListMovedEvent {
  eventId: string;
  operationId?: string | null;
  boardId: string;
  actorId?: string | null;
  serverTimestamp: string;
  list: {
    id: string;
    position: number;
    prevPosition?: number | null;
    nextPosition?: number | null;
  };
}

interface RealtimeMentionEvent {
  eventId: string;
  boardId: string;
  cardId: string;
  cardTitle?: string;
  actorId?: string;
  mentionedUserId?: string;
  snippet?: string;
  serverTimestamp: string;
}

const LIST_TITLE_MAX = 255;
const CARD_TITLE_MAX = 255;
const DND_MIME = 'application/x-advanced-web-board-dnd';

const listDropZoneBase =
  'relative flex h-full w-3 shrink-0 items-center justify-center rounded-full transition-all';

const listDropIndicatorBase =
  'h-[88%] w-1.5 rounded-full border border-dashed border-transparent transition-all';

const cardDropZoneBase =
  'relative rounded-md border border-dashed transition-all duration-150';

const cardDropIndicatorBase =
  'pointer-events-none h-1.5 w-full rounded-full border border-transparent transition-all duration-150';

const getApiErrorMessage = (err: unknown, fallback: string) => {
  const apiMessage =
    (err as { response?: { data?: { message?: string } } })?.response?.data
      ?.message;

  if (apiMessage) {
    return apiMessage;
  }

  return err instanceof Error ? err.message : fallback;
};

const calculateBetween = (
  prevPosition?: number | null,
  nextPosition?: number | null
) => {
  const hasPrev = typeof prevPosition === 'number';
  const hasNext = typeof nextPosition === 'number';

  if (hasPrev && hasNext) {
    return ((prevPosition as number) + (nextPosition as number)) / 2;
  }

  if (hasPrev) {
    return (prevPosition as number) + 1;
  }

  if (hasNext) {
    return (nextPosition as number) - 1;
  }

  return 1;
};

const getInitials = (name?: string | null) => {
  const normalized = (name || '').trim();
  if (!normalized) {
    return 'U';
  }

  const parts = normalized.split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() || '').join('');
};

const cardLabelClass = (color?: string) => {
  const normalized = (color || '').trim().toLowerCase();
  const mapping: Record<string, string> = {
    red: 'border-red-200 bg-red-50 text-red-700',
    green: 'border-green-200 bg-green-50 text-green-700',
    blue: 'border-blue-200 bg-blue-50 text-blue-700',
    yellow: 'border-yellow-200 bg-yellow-50 text-yellow-700',
    orange: 'border-orange-200 bg-orange-50 text-orange-700',
    purple: 'border-violet-200 bg-violet-50 text-violet-700',
    pink: 'border-pink-200 bg-pink-50 text-pink-700',
    teal: 'border-teal-200 bg-teal-50 text-teal-700',
    cyan: 'border-cyan-200 bg-cyan-50 text-cyan-700',
    gray: 'border-slate-300 bg-slate-100 text-slate-700',
    black: 'border-slate-400 bg-slate-200 text-slate-700',
  };

  return mapping[normalized] || 'border-slate-300 bg-slate-100 text-slate-700';
};

const parseDragPayload = (event: DragEvent<HTMLElement>): DragPayload | null => {
  const payloadRaw =
    event.dataTransfer.getData(DND_MIME) ||
    event.dataTransfer.getData('application/json');

  if (!payloadRaw) {
    return null;
  }

  try {
    const payload = JSON.parse(payloadRaw) as DragPayload;
    if (
      payload &&
      ((payload as CardDragPayload).kind === 'card' ||
        (payload as ListDragPayload).kind === 'list')
    ) {
      return payload;
    }
    return null;
  } catch {
    return null;
  }
};

const normalizeLists = (lists: BoardList[]): BoardList[] => {
  return [...lists]
    .map((list) => ({
      ...list,
      cards: [...(list.cards || [])].sort((a, b) => a.position - b.position),
    }))
    .sort((a, b) => a.position - b.position);
};

const normalizeText = (value?: string | null) => (value || '').trim().toLowerCase();

const isCardMatchedByFilters = (
  card: ListCard,
  filters?: {
    keyword?: string;
    labelIds?: string[];
    memberId?: string;
    dueFrom?: string;
    dueTo?: string;
  }
) => {
  if (!filters) {
    return true;
  }

  const keyword = normalizeText(filters.keyword);
  const selectedLabelIds = filters.labelIds || [];
  const selectedMemberId = normalizeText(filters.memberId);
  const dueFrom = filters.dueFrom ? new Date(filters.dueFrom).getTime() : null;
  const dueTo = filters.dueTo ? new Date(filters.dueTo).getTime() : null;

  if (keyword) {
    const haystack = `${normalizeText(card.title)} ${normalizeText(card.description)}`;
    if (!haystack.includes(keyword)) {
      return false;
    }
  }

  if (selectedLabelIds.length > 0) {
    const cardLabelIds = new Set((card.labels || []).map((label) => label.id));
    const hasAnyMatchedLabel = selectedLabelIds.some((labelId) =>
      cardLabelIds.has(labelId)
    );
    if (!hasAnyMatchedLabel) {
      return false;
    }
  }

  if (selectedMemberId) {
    const hasMember = (card.members || []).some(
      (member) => member.id.toLowerCase() === selectedMemberId
    );
    if (!hasMember) {
      return false;
    }
  }

  if (dueFrom || dueTo) {
    if (!card.due) {
      return false;
    }

    const dueTime = new Date(card.due).getTime();
    if (Number.isNaN(dueTime)) {
      return false;
    }

    if (dueFrom && dueTime < dueFrom) {
      return false;
    }

    if (dueTo && dueTime > dueTo) {
      return false;
    }
  }

  return true;
};

const createClientOperationId = () => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `op-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
};

const removeCardFromLists = (
  inputLists: BoardList[],
  cardId: string
): {
  nextLists: BoardList[];
  removedCard: ListCard | null;
} => {
  let removedCard: ListCard | null = null;

  const nextLists = inputLists.map((list) => {
    const currentCard = list.cards.find((card) => card.id === cardId);
    if (currentCard) {
      removedCard = currentCard;
      return {
        ...list,
        cards: list.cards.filter((card) => card.id !== cardId),
      };
    }

    return list;
  });

  return {
    nextLists,
    removedCard,
  };
};

export function BoardKanban({ boardId, filters }: BoardKanbanProps) {
  const [lists, setLists] = useState<BoardList[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastRealtimeSyncAt, setLastRealtimeSyncAt] = useState<string | null>(
    null
  );

  const [newListTitle, setNewListTitle] = useState('');
  const [isCreatingList, setIsCreatingList] = useState(false);

  const [draftCards, setDraftCards] = useState<Record<string, string>>({});
  const [creatingCardInListId, setCreatingCardInListId] = useState<string | null>(
    null
  );

  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editingListTitle, setEditingListTitle] = useState('');
  const [isSavingListId, setIsSavingListId] = useState<string | null>(null);

  const [movingCardId, setMovingCardId] = useState<string | null>(null);
  const [movingListId, setMovingListId] = useState<string | null>(null);
  const [activeListDropIndex, setActiveListDropIndex] = useState<number | null>(
    null
  );
  const [activeCardDropTarget, setActiveCardDropTarget] =
    useState<CardDropTarget | null>(null);

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [realtimeNotice, setRealtimeNotice] = useState<string | null>(null);
  const quickAddInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const pendingCardOperationIdsRef = useRef<Record<string, string>>({});
  const pendingListOperationIdsRef = useRef<Record<string, string>>({});
  const reconcileTimeoutRef = useRef<number | null>(null);

  const listCount = useMemo(() => lists.length, [lists]);
  const hasActiveFilters = useMemo(() => {
    if (!filters) {
      return false;
    }

    return Boolean(
      normalizeText(filters.keyword) ||
        (filters.labelIds && filters.labelIds.length > 0) ||
        normalizeText(filters.memberId) ||
        filters.dueFrom ||
        filters.dueTo
    );
  }, [filters]);

  const visibleLists = useMemo(() => {
    if (!hasActiveFilters) {
      return lists;
    }

    return lists.map((list) => ({
      ...list,
      cards: list.cards.filter((card) => isCardMatchedByFilters(card, filters)),
    }));
  }, [filters, hasActiveFilters, lists]);

  const totalVisibleCards = useMemo(() => {
    return visibleLists.reduce((acc, list) => acc + list.cards.length, 0);
  }, [visibleLists]);

  const loadLists = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await listService.getByBoard(boardId);

      if (!response.success) {
        setError(response.message || 'Failed to load board lists.');
        return;
      }

      setLists(normalizeLists(response.responseObject || []));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load board lists.'));
    } finally {
      setIsLoading(false);
    }
  }, [boardId]);

  const scheduleReconcile = useCallback(() => {
    if (reconcileTimeoutRef.current) {
      window.clearTimeout(reconcileTimeoutRef.current);
    }

    reconcileTimeoutRef.current = window.setTimeout(() => {
      void loadLists();
    }, 450);
  }, [loadLists]);

  const applyCardMovedEvent = useCallback(
    (event: RealtimeCardMovedEvent) => {
      if (event.boardId !== boardId) {
        return;
      }

      let cardWasMissing = false;

      setLists((prev) => {
        const { nextLists, removedCard } = removeCardFromLists(prev, event.card.id);
        const targetList = nextLists.find((list) => list.id === event.card.listId);

        if (!removedCard || !targetList) {
          cardWasMissing = true;
          return prev;
        }

        const patchedCard: ListCard = {
          ...removedCard,
          title: event.card.title ?? removedCard.title,
          description:
            event.card.description !== undefined
              ? event.card.description
              : removedCard.description,
          listId: event.card.listId,
          boardId: event.card.boardId,
          position: event.card.position,
          due: event.card.due !== undefined ? event.card.due : removedCard.due,
        };

        const insertedLists = nextLists.map((list) =>
          list.id === event.card.listId
            ? {
                ...list,
                cards: [...list.cards, patchedCard].sort(
                  (left, right) => left.position - right.position
                ),
              }
            : list
        );

        return normalizeLists(insertedLists);
      });

      if (cardWasMissing) {
        scheduleReconcile();
      }
    },
    [boardId, scheduleReconcile]
  );

  const applyListMovedEvent = useCallback(
    (event: RealtimeListMovedEvent) => {
      if (event.boardId !== boardId) {
        return;
      }

      let listWasMissing = false;

      setLists((prev) => {
        const found = prev.some((list) => list.id === event.list.id);
        if (!found) {
          listWasMissing = true;
          return prev;
        }

        return normalizeLists(
          prev.map((list) =>
            list.id === event.list.id
              ? {
                  ...list,
                  position: event.list.position,
                }
              : list
          )
        );
      });

      if (listWasMissing) {
        scheduleReconcile();
      }
    },
    [boardId, scheduleReconcile]
  );

  useEffect(() => {
    loadLists();
  }, [loadLists]);

  useEffect(() => {
    return () => {
      if (reconcileTimeoutRef.current) {
        window.clearTimeout(reconcileTimeoutRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const socket = getRealtimeSocket();
    if (!socket) {
      return;
    }

    socket.emit('board:join', { boardId });

    const handleCardMoved = (event: RealtimeCardMovedEvent) => {
      if (event.boardId !== boardId || !event.card?.id) {
        return;
      }

      const pendingOperationId = pendingCardOperationIdsRef.current[event.card.id];
      if (pendingOperationId && event.operationId === pendingOperationId) {
        delete pendingCardOperationIdsRef.current[event.card.id];
        setLastRealtimeSyncAt(event.serverTimestamp || new Date().toISOString());
        scheduleReconcile();
        return;
      }

      applyCardMovedEvent(event);
      setLastRealtimeSyncAt(event.serverTimestamp || new Date().toISOString());
      scheduleReconcile();
    };

    const handleListMoved = (event: RealtimeListMovedEvent) => {
      if (event.boardId !== boardId || !event.list?.id) {
        return;
      }

      const pendingOperationId = pendingListOperationIdsRef.current[event.list.id];
      if (pendingOperationId && event.operationId === pendingOperationId) {
        delete pendingListOperationIdsRef.current[event.list.id];
        setLastRealtimeSyncAt(event.serverTimestamp || new Date().toISOString());
        scheduleReconcile();
        return;
      }

      applyListMovedEvent(event);
      setLastRealtimeSyncAt(event.serverTimestamp || new Date().toISOString());
      scheduleReconcile();
    };

    const handleMention = (event: RealtimeMentionEvent) => {
      if (event.boardId !== boardId) {
        return;
      }

      setRealtimeNotice(
        `You were mentioned in card ${event.cardTitle || event.cardId}. ${
          event.snippet || ''
        }`
      );
      setLastRealtimeSyncAt(event.serverTimestamp || new Date().toISOString());
    };

    const handleNotification = () => {
      setLastRealtimeSyncAt(new Date().toISOString());
    };

    socket.on('board:card:moved', handleCardMoved);
    socket.on('board:list:moved', handleListMoved);
    socket.on('board:mention', handleMention);
    socket.on('notification:new', handleNotification);

    return () => {
      socket.emit('board:leave', { boardId });
      socket.off('board:card:moved', handleCardMoved);
      socket.off('board:list:moved', handleListMoved);
      socket.off('board:mention', handleMention);
      socket.off('notification:new', handleNotification);
    };
  }, [
    applyCardMovedEvent,
    applyListMovedEvent,
    boardId,
    scheduleReconcile,
  ]);

  useEffect(() => {
    const handleQuickAddShortcut = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        hasActiveFilters
      ) {
        return;
      }

      if (event.key.toLowerCase() !== 'n') {
        return;
      }

      const target = event.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      const isTypingContext =
        tag === 'input' || tag === 'textarea' || target?.isContentEditable;

      if (isTypingContext) {
        return;
      }

      const firstList = lists[0];
      if (!firstList) {
        return;
      }

      const input = quickAddInputRefs.current[firstList.id];
      if (input) {
        event.preventDefault();
        input.focus();
      }
    };

    window.addEventListener('keydown', handleQuickAddShortcut);
    return () => {
      window.removeEventListener('keydown', handleQuickAddShortcut);
    };
  }, [hasActiveFilters, lists]);

  const handleCreateList = async () => {
    const title = newListTitle.trim();

    if (!title || title.length > LIST_TITLE_MAX || isCreatingList) {
      return;
    }

    setIsCreatingList(true);
    setError(null);

    try {
      const response = await listService.create(boardId, { title });

      if (!response.success || !response.responseObject) {
        setError(response.message || 'Failed to create list.');
        return;
      }

      setLists((prev) =>
        normalizeLists([
          ...prev,
          {
            ...response.responseObject,
            cards: response.responseObject.cards || [],
          },
        ])
      );
      setNewListTitle('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create list.'));
    } finally {
      setIsCreatingList(false);
    }
  };

  const startEditList = (list: BoardList) => {
    setEditingListId(list.id);
    setEditingListTitle(list.title);
  };

  const cancelEditList = () => {
    setEditingListId(null);
    setEditingListTitle('');
    setIsSavingListId(null);
  };

  const handleSaveListTitle = async (listId: string) => {
    const nextTitle = editingListTitle.trim();
    if (!nextTitle || nextTitle.length > LIST_TITLE_MAX || isSavingListId) {
      return;
    }

    const current = lists.find((list) => list.id === listId);
    if (!current || current.title === nextTitle) {
      cancelEditList();
      return;
    }

    setIsSavingListId(listId);
    setError(null);

    try {
      const response = await listService.update(listId, { title: nextTitle });
      if (!response.success) {
        setError(response.message || 'Failed to update list title.');
        return;
      }

      setLists((prev) =>
        prev.map((list) =>
          list.id === listId
            ? {
                ...list,
                title: nextTitle,
              }
            : list
        )
      );
      cancelEditList();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update list title.'));
    } finally {
      setIsSavingListId(null);
    }
  };

  const handleCreateCard = async (listId: string) => {
    const title = (draftCards[listId] || '').trim();
    if (!title || title.length > CARD_TITLE_MAX) {
      return;
    }

    const list = lists.find((item) => item.id === listId);
    if (!list) {
      return;
    }

    setCreatingCardInListId(listId);
    setError(null);

    try {
      const maxPosition = list.cards.reduce(
        (acc, card) => Math.max(acc, card.position || 0),
        0
      );

      const response = await cardService.create({
        listId,
        title,
        position: maxPosition + 1,
      });

      if (!response.success || !response.responseObject) {
        setError(response.message || 'Failed to create card.');
        return;
      }

      setLists((prev) =>
        normalizeLists(
          prev.map((item) =>
            item.id === listId
              ? {
                  ...item,
                  cards: [...item.cards, response.responseObject],
                }
              : item
          )
        )
      );
      setDraftCards((prev) => ({ ...prev, [listId]: '' }));
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create card.'));
    } finally {
      setCreatingCardInListId(null);
    }
  };

  const moveCard = (
    payload: CardDragPayload,
    targetListId: string,
    targetIndex: number
  ): CardMoveResult | null => {
    const sourceList = lists.find((item) => item.id === payload.fromListId);
    const targetList = lists.find((item) => item.id === targetListId);

    if (!sourceList || !targetList) {
      return null;
    }

    const sourceIndex = sourceList.cards.findIndex((card) => card.id === payload.cardId);
    if (sourceIndex === -1) {
      return null;
    }

    const movingCard = sourceList.cards[sourceIndex];
    const sourceCardsWithout = sourceList.cards.filter(
      (card) => card.id !== payload.cardId
    );

    const sameList = payload.fromListId === targetListId;
    const baseTargetCards = sameList ? [...sourceCardsWithout] : [...targetList.cards];

    let insertionIndex = Math.max(0, Math.min(targetIndex, baseTargetCards.length));
    if (sameList && sourceIndex < targetIndex) {
      insertionIndex -= 1;
    }

    if (sameList && insertionIndex === sourceIndex) {
      return null;
    }

    const prevCard = baseTargetCards[insertionIndex - 1];
    const nextCard = baseTargetCards[insertionIndex];
    const newPosition = calculateBetween(prevCard?.position, nextCard?.position);

    const nextCardData: ListCard = {
      ...movingCard,
      listId: targetListId,
      boardId,
      position: newPosition,
    };

    const nextTargetCards = [...baseTargetCards];
    nextTargetCards.splice(insertionIndex, 0, nextCardData);

    const nextLists = lists.map((list) => {
      if (sameList && list.id === targetListId) {
        return { ...list, cards: nextTargetCards };
      }

      if (list.id === payload.fromListId) {
        return { ...list, cards: sourceCardsWithout };
      }

      if (list.id === targetListId) {
        return { ...list, cards: nextTargetCards };
      }

      return list;
    });

    return {
      nextLists,
      position: newPosition,
    };
  };

  const moveList = (movingId: string, targetIndex: number): ListMoveResult | null => {
    const currentIndex = lists.findIndex((list) => list.id === movingId);
    if (currentIndex === -1) {
      return null;
    }

    let nextIndex = Math.max(0, Math.min(targetIndex, lists.length));
    if (currentIndex < targetIndex) {
      nextIndex -= 1;
    }

    if (currentIndex === nextIndex) {
      return null;
    }

    const reordered = [...lists];
    const [movingList] = reordered.splice(currentIndex, 1);
    reordered.splice(nextIndex, 0, movingList);

    const prevPosition = reordered[nextIndex - 1]?.position ?? null;
    const nextPosition = reordered[nextIndex + 1]?.position ?? null;
    const newPosition = calculateBetween(prevPosition, nextPosition);

    reordered[nextIndex] = {
      ...reordered[nextIndex],
      position: newPosition,
    };

    return {
      nextLists: reordered,
      prevPosition,
      nextPosition,
    };
  };

  const handleCardDragStart = (
    event: DragEvent<HTMLElement>,
    cardId: string,
    fromListId: string
  ) => {
    if (hasActiveFilters) {
      return;
    }

    const payload: CardDragPayload = { kind: 'card', cardId, fromListId };
    event.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
    event.dataTransfer.setData('application/json', JSON.stringify(payload));
    event.dataTransfer.effectAllowed = 'move';
    setMovingCardId(cardId);
    setActiveCardDropTarget(null);
  };

  const handleCardDragEnd = () => {
    setMovingCardId(null);
    setActiveCardDropTarget(null);
  };

  const handleListDragStart = (event: DragEvent<HTMLElement>, listId: string) => {
    if (hasActiveFilters) {
      return;
    }

    const payload: ListDragPayload = { kind: 'list', listId };
    event.dataTransfer.setData(DND_MIME, JSON.stringify(payload));
    event.dataTransfer.setData('application/json', JSON.stringify(payload));
    event.dataTransfer.effectAllowed = 'move';
    setMovingListId(listId);
  };

  const handleListDragEnd = () => {
    setMovingListId(null);
    setActiveListDropIndex(null);
  };

  const handleListDropZoneDragOver = (
    event: DragEvent<HTMLElement>,
    dropIndex: number
  ) => {
    if (!movingListId || hasActiveFilters) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (activeListDropIndex !== dropIndex) {
      setActiveListDropIndex(dropIndex);
    }
  };

  const handleListDropZoneDragLeave = (dropIndex: number) => {
    if (activeListDropIndex === dropIndex) {
      setActiveListDropIndex(null);
    }
  };

  const handleDropCard = async (
    event: DragEvent<HTMLElement>,
    targetListId: string,
    targetIndex: number
  ) => {
    if (hasActiveFilters) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    const payload = parseDragPayload(event);
    setMovingCardId(null);
    setActiveCardDropTarget(null);

    if (!payload || payload.kind !== 'card') {
      return;
    }

    const moved = moveCard(payload, targetListId, targetIndex);
    if (!moved) {
      return;
    }

    const clientOperationId = createClientOperationId();
    pendingCardOperationIdsRef.current[payload.cardId] = clientOperationId;
    setLists(normalizeLists(moved.nextLists));

    try {
      const response = await cardService.update(payload.cardId, {
        listId: targetListId,
        boardId,
        position: moved.position,
      }, {
        clientOperationId,
      });

      if (!response.success) {
        delete pendingCardOperationIdsRef.current[payload.cardId];
        setError(response.message || 'Failed to move card.');
        await loadLists();
        return;
      }

      window.setTimeout(() => {
        if (pendingCardOperationIdsRef.current[payload.cardId] === clientOperationId) {
          delete pendingCardOperationIdsRef.current[payload.cardId];
        }
      }, 2500);

      scheduleReconcile();
    } catch (err) {
      delete pendingCardOperationIdsRef.current[payload.cardId];
      setError(getApiErrorMessage(err, 'Failed to move card.'));
      await loadLists();
    }
  };

  const handleDropCardToListEnd = async (
    event: DragEvent<HTMLElement>,
    targetListId: string
  ) => {
    const targetList = lists.find((list) => list.id === targetListId);
    const endIndex = targetList?.cards.length ?? 0;
    await handleDropCard(event, targetListId, endIndex);
  };

  const handleDropCardBefore = async (
    event: DragEvent<HTMLElement>,
    targetListId: string,
    targetCardIndex: number
  ) => {
    await handleDropCard(event, targetListId, targetCardIndex);
  };

  const handleDropListAtIndex = async (
    event: DragEvent<HTMLElement>,
    dropIndex: number
  ) => {
    if (hasActiveFilters) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    const payload = parseDragPayload(event);
    const movingList = payload?.kind === 'list' ? payload.listId : movingListId;

    setMovingListId(null);
    setActiveListDropIndex(null);

    if (!movingList) {
      return;
    }

    const moved = moveList(movingList, dropIndex);
    if (!moved) {
      return;
    }

    const clientOperationId = createClientOperationId();
    pendingListOperationIdsRef.current[movingList] = clientOperationId;
    setLists(normalizeLists(moved.nextLists));

    try {
      const response = await listService.reorder(movingList, {
        prevPosition: moved.prevPosition,
        nextPosition: moved.nextPosition,
      }, {
        clientOperationId,
      });

      if (!response.success) {
        delete pendingListOperationIdsRef.current[movingList];
        setError(response.message || 'Failed to reorder list.');
        await loadLists();
        return;
      }

      window.setTimeout(() => {
        if (pendingListOperationIdsRef.current[movingList] === clientOperationId) {
          delete pendingListOperationIdsRef.current[movingList];
        }
      }, 2500);

      scheduleReconcile();
    } catch (err) {
      delete pendingListOperationIdsRef.current[movingList];
      setError(getApiErrorMessage(err, 'Failed to reorder list.'));
      await loadLists();
    }
  };

  const handleCardClick = (cardId: string) => {
    setSelectedCardId(cardId);
    setIsCardModalOpen(true);
  };

  const handleCardModalChange = (open: boolean) => {
    setIsCardModalOpen(open);
    if (!open) {
      setSelectedCardId(null);
    }
  };

  const handleCardPatched = (cardId: string, patch: Partial<ListCard>) => {
    setLists((prev) =>
      normalizeLists(
        prev.map((list) => ({
          ...list,
          cards: list.cards.map((card) =>
            card.id === cardId
              ? {
                  ...card,
                  ...patch,
                }
              : card
          ),
        }))
      )
    );
  };

  const handleCardDropZoneDragOver = (
    event: DragEvent<HTMLElement>,
    listId: string,
    index: number
  ) => {
    if (!movingCardId || hasActiveFilters) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();

    if (
      activeCardDropTarget?.listId !== listId ||
      activeCardDropTarget.index !== index
    ) {
      setActiveCardDropTarget({ listId, index });
    }
  };

  const handleCardDropZoneDragLeave = (listId: string, index: number) => {
    if (
      activeCardDropTarget?.listId === listId &&
      activeCardDropTarget.index === index
    ) {
      setActiveCardDropTarget(null);
    }
  };

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Loading board...</CardTitle>
          <CardDescription>Fetching lists and cards for this board.</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {realtimeNotice ? (
        <div className="flex items-start justify-between gap-3 rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <p>{realtimeNotice}</p>
          <button
            type="button"
            className="rounded border border-amber-300 px-2 py-0.5 text-xs font-medium hover:bg-amber-100"
            onClick={() => setRealtimeNotice(null)}
          >
            Dismiss
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
          {error}
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <div className="space-y-1">
          <p className="text-sm text-slate-600">
            {listCount} lists on this board
            {hasActiveFilters ? ` - ${totalVisibleCards} matched cards` : ''}
          </p>
          <p className="text-[11px] text-slate-500">
            {hasActiveFilters
              ? 'Drag and drop is disabled while filters are active.'
              : 'Press N to focus quick add card input.'}
            {lastRealtimeSyncAt
              ? ` Last synced ${new Date(lastRealtimeSyncAt).toLocaleTimeString()}.`
              : ''}
          </p>
        </div>
        <Button type="button" variant="outline" onClick={loadLists}>
          <RotateCw className="mr-2 h-4 w-4" />
          Refresh
        </Button>
      </div>

      <div className="overflow-x-auto pb-3">
        <div className="flex min-w-max items-start gap-3">
          {!hasActiveFilters ? (
            <div
              className={`${listDropZoneBase} ${movingListId ? 'opacity-100' : 'opacity-0'}`}
              onDragOver={(event) => handleListDropZoneDragOver(event, 0)}
              onDragLeave={() => handleListDropZoneDragLeave(0)}
              onDrop={(event) => void handleDropListAtIndex(event, 0)}
            >
              <div
                className={`${listDropIndicatorBase} ${
                  activeListDropIndex === 0
                    ? 'border-blue-400 bg-blue-500/90 shadow-[0_0_0_2px_rgba(59,130,246,0.2)]'
                    : 'border-slate-300 bg-slate-200/70'
                }`}
              />
            </div>
          ) : null}

          {visibleLists.map((list, listIndex) => {
            const endIndex = list.cards.length;
            const endDropActive =
              activeCardDropTarget?.listId === list.id &&
              activeCardDropTarget.index === endIndex;
            const emptyList = list.cards.length === 0;

            return (
              <div key={list.id} className="flex items-stretch gap-3">
                <div
                  className={`w-80 rounded-xl border border-slate-200 bg-slate-100 p-3 shadow-sm transition ${
                    movingListId === list.id ? 'opacity-70' : 'opacity-100'
                  }`}
                  onDragOver={(event) => {
                    if (!hasActiveFilters) {
                      event.preventDefault();
                    }
                  }}
                >
                  <div className="mb-3 flex items-start gap-2">
                    <button
                      type="button"
                      draggable={!hasActiveFilters}
                      onDragStart={(event) => {
                        if (!hasActiveFilters) {
                          handleListDragStart(event, list.id);
                        }
                      }}
                      onDragEnd={() => {
                        if (!hasActiveFilters) {
                          handleListDragEnd();
                        }
                      }}
                      className="mt-1 rounded p-1 text-slate-500 hover:bg-slate-200"
                      title={
                        hasActiveFilters
                          ? 'Disable filters to reorder lists'
                          : 'Drag to reorder list'
                      }
                    >
                      <GripVertical className="h-4 w-4" />
                    </button>

                    {editingListId === list.id ? (
                      <div className="flex-1 space-y-2">
                        <Input
                          value={editingListTitle}
                          onChange={(event) => setEditingListTitle(event.target.value)}
                          maxLength={LIST_TITLE_MAX}
                          autoFocus
                          onBlur={() => void handleSaveListTitle(list.id)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void handleSaveListTitle(list.id);
                            }
                            if (event.key === 'Escape') {
                              cancelEditList();
                            }
                          }}
                        />
                        <p className="text-xs text-muted-foreground">
                          {editingListTitle.trim().length}/{LIST_TITLE_MAX}
                        </p>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="w-full flex-1 rounded px-1 py-1 text-left text-sm font-semibold text-slate-800 hover:bg-slate-200"
                        onClick={() => startEditList(list)}
                        title="Click to rename list"
                      >
                        {list.title}
                      </button>
                    )}

                    {isSavingListId === list.id ? (
                      <p className="mt-1 text-xs text-muted-foreground">Saving...</p>
                    ) : null}
                  </div>

                  <div className="space-y-2">
                    {list.cards.map((card, index) => {
                      const beforeDropActive =
                        activeCardDropTarget?.listId === list.id &&
                        activeCardDropTarget.index === index;

                      return (
                        <Fragment key={card.id}>
                          <div
                            className={`${cardDropZoneBase} ${
                              beforeDropActive
                                ? 'h-8 border-blue-300 bg-blue-50/80 px-2 py-2 shadow-[0_0_0_2px_rgba(59,130,246,0.12)]'
                                : movingCardId
                                  ? 'h-4 border-slate-300 bg-slate-100/80 px-2 py-1.5'
                                  : 'h-1 border-transparent bg-transparent px-0 py-0'
                            }`}
                            onDragOver={(event) =>
                              handleCardDropZoneDragOver(event, list.id, index)
                            }
                            onDragLeave={() =>
                              handleCardDropZoneDragLeave(list.id, index)
                            }
                            onDrop={(event) =>
                              void handleDropCardBefore(event, list.id, index)
                            }
                          >
                            <div
                              className={`${cardDropIndicatorBase} ${
                                beforeDropActive
                                  ? 'border-blue-400 bg-blue-500/90'
                                  : movingCardId
                                    ? 'border-slate-300 bg-slate-300/70'
                                    : 'border-transparent bg-transparent'
                              }`}
                            />
                          </div>

                          <div
                            draggable={!hasActiveFilters}
                            onDragStart={(event) =>
                              handleCardDragStart(event, card.id, list.id)
                            }
                            onDragEnd={handleCardDragEnd}
                            onClick={() => handleCardClick(card.id)}
                            className={`cursor-grab rounded-md border bg-white p-3 text-sm text-slate-800 shadow-sm transition ${
                              movingCardId === card.id ? 'opacity-50' : 'opacity-100'
                            }`}
                            role="button"
                            tabIndex={0}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') {
                                event.preventDefault();
                                handleCardClick(card.id);
                              }
                            }}
                          >
                            <p className="font-medium">{card.title}</p>
                            {card.description ? (
                              <p className="mt-1 text-xs text-slate-500">{card.description}</p>
                            ) : null}

                            {card.labels && card.labels.length > 0 ? (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {card.labels.slice(0, 3).map((label) => (
                                  <span
                                    key={label.id}
                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${cardLabelClass(
                                      label.color
                                    )}`}
                                  >
                                    {label.name}
                                  </span>
                                ))}
                                {card.labels.length > 3 ? (
                                  <span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                    +{card.labels.length - 3}
                                  </span>
                                ) : null}
                              </div>
                            ) : null}

                            <div className="mt-2 flex items-center justify-between">
                              {card.members && card.members.length > 0 ? (
                                <div className="flex -space-x-1.5">
                                  {card.members.slice(0, 4).map((member) => (
                                    <div
                                      key={member.id}
                                      className="flex h-6 w-6 items-center justify-center rounded-full border border-white bg-slate-200 text-[10px] font-semibold text-slate-700"
                                      title={member.name || member.email}
                                    >
                                      {getInitials(member.name || member.email)}
                                    </div>
                                  ))}
                                  {card.members.length > 4 ? (
                                    <div className="flex h-6 w-6 items-center justify-center rounded-full border border-white bg-slate-300 text-[10px] font-semibold text-slate-700">
                                      +{card.members.length - 4}
                                    </div>
                                  ) : null}
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">No members</span>
                              )}

                              {card.due ? (
                                <p className="text-[11px] font-medium text-slate-500">
                                  Due {new Date(card.due).toLocaleDateString()}
                                </p>
                              ) : null}
                            </div>
                          </div>
                        </Fragment>
                      );
                    })}

                    <div
                      className={`${cardDropZoneBase} ${
                        endDropActive
                          ? 'border-blue-300 bg-blue-50/80 px-2 py-2 shadow-[0_0_0_2px_rgba(59,130,246,0.12)]'
                          : movingCardId
                            ? 'border-slate-300 bg-slate-100/80 px-2 py-2'
                            : emptyList
                              ? 'border-slate-300 bg-slate-50/80 px-2 py-3'
                              : 'border-transparent bg-transparent px-0 py-0'
                      } ${emptyList ? 'min-h-12' : movingCardId ? 'h-4' : 'h-1'}`}
                      onDragOver={(event) =>
                        handleCardDropZoneDragOver(event, list.id, endIndex)
                      }
                      onDragLeave={() => handleCardDropZoneDragLeave(list.id, endIndex)}
                      onDrop={(event) => void handleDropCardToListEnd(event, list.id)}
                    >
                      <div
                        className={`${cardDropIndicatorBase} ${
                          endDropActive
                            ? 'border-blue-400 bg-blue-500/90'
                            : movingCardId
                              ? 'border-slate-300 bg-slate-300/70'
                              : emptyList
                                ? 'border-slate-300 bg-slate-200/70'
                                : 'border-transparent bg-transparent'
                        }`}
                      />
                      {emptyList ? (
                        <p className="mt-2 text-center text-[11px] text-slate-500">
                          {movingCardId ? 'Drop card here' : 'No cards yet'}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="mt-3 space-y-2">
                    <Input
                      ref={(node) => {
                        quickAddInputRefs.current[list.id] = node;
                      }}
                      value={draftCards[list.id] || ''}
                      onChange={(event) =>
                        setDraftCards((prev) => ({
                          ...prev,
                          [list.id]: event.target.value,
                        }))
                      }
                      maxLength={CARD_TITLE_MAX}
                      placeholder="Add a card"
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void handleCreateCard(list.id);
                        }

                        if (event.key === 'Escape') {
                          event.preventDefault();
                          setDraftCards((prev) => ({
                            ...prev,
                            [list.id]: '',
                          }));
                        }
                      }}
                    />
                    <Button
                      type="button"
                      size="sm"
                      className="w-full"
                      onClick={() => void handleCreateCard(list.id)}
                      disabled={
                        creatingCardInListId === list.id ||
                        !(draftCards[list.id] || '').trim()
                      }
                    >
                      <Plus className="mr-2 h-4 w-4" />
                      {creatingCardInListId === list.id ? 'Adding...' : 'Add Card'}
                    </Button>
                  </div>
                </div>

                {!hasActiveFilters ? (
                  <div
                    className={`${listDropZoneBase} ${movingListId ? 'opacity-100' : 'opacity-0'}`}
                    onDragOver={(event) =>
                      handleListDropZoneDragOver(event, listIndex + 1)
                    }
                    onDragLeave={() => handleListDropZoneDragLeave(listIndex + 1)}
                    onDrop={(event) =>
                      void handleDropListAtIndex(event, listIndex + 1)
                    }
                  >
                    <div
                      className={`${listDropIndicatorBase} ${
                        activeListDropIndex === listIndex + 1
                          ? 'border-blue-400 bg-blue-500/90 shadow-[0_0_0_2px_rgba(59,130,246,0.2)]'
                          : 'border-slate-300 bg-slate-200/70'
                      }`}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}

          <div className="w-80 rounded-xl border border-dashed border-slate-300 bg-white/70 p-3">
            <p className="mb-2 text-sm font-semibold text-slate-700">Add another list</p>
            <div className="space-y-2">
              <Input
                value={newListTitle}
                onChange={(event) => setNewListTitle(event.target.value)}
                placeholder="List title"
                maxLength={LIST_TITLE_MAX}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void handleCreateList();
                  }
                }}
              />
              <Button
                type="button"
                className="w-full"
                onClick={() => void handleCreateList()}
                disabled={isCreatingList || !newListTitle.trim()}
              >
                <Plus className="mr-2 h-4 w-4" />
                {isCreatingList ? 'Creating...' : 'Create List'}
              </Button>
            </div>
          </div>
        </div>
      </div>

      <CardDetailModal
        boardId={boardId}
        cardId={selectedCardId}
        open={isCardModalOpen}
        onOpenChange={handleCardModalChange}
        onCardUpdated={handleCardPatched}
      />
    </div>
  );
}
