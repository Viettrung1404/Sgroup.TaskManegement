import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ChevronDown,
  CheckSquare,
  Clock3,
  MessageSquare,
  Pencil,
  Paperclip,
  Plus,
  Save,
  Send,
  Tag,
  Trash2,
  Type,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { boardService } from '@/entities/board';
import { cardService } from '@/entities/card';
import type {
  CardAction,
  CardAttachment,
  CardChecklist,
  BoardLabel,
  BoardMember,
  CardDetail,
  ListCard,
} from '@/shared/types';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';
import { Input } from '@/shared/ui/input';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui/dropdown-menu';

interface CardDetailModalProps {
  boardId: string;
  cardId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCardUpdated?: (cardId: string, patch: Partial<ListCard>) => void;
}

const toDatetimeLocal = (value?: string | null) => {
  if (!value) {
    return '';
  }

  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  const timezoneOffsetMs = parsed.getTimezoneOffset() * 60000;
  return new Date(parsed.getTime() - timezoneOffsetMs).toISOString().slice(0, 16);
};

const CARD_TITLE_MAX = 255;
const CHECKLIST_NAME_MAX = 255;
const CHECKITEM_NAME_MAX = 255;
const COMMENT_TEXT_MAX = 1200;
const COMMENT_ACTION_TYPE = 'commentCard';
const LABEL_NAME_MAX = 50;

const LABEL_COLOR_OPTIONS = [
  'green',
  'yellow',
  'orange',
  'red',
  'purple',
  'blue',
  'teal',
  'cyan',
  'pink',
  'gray',
  'black',
] as const;

const getNextPosition = (positions: Array<number | null | undefined>) => {
  const maxPosition = positions.reduce<number>((max, value) => {
    if (typeof value !== 'number' || Number.isNaN(value)) {
      return max;
    }

    return Math.max(max, value);
  }, 0);

  return maxPosition + 1;
};

const getInitials = (name: string) => {
  const normalized = name.trim();
  if (!normalized) {
    return 'U';
  }

  const parts = normalized.split(/\s+/).slice(0, 2);
  return parts.map((part) => part[0]?.toUpperCase() || '').join('');
};

const getApiErrorMessage = (err: unknown, fallback: string) => {
  const apiMessage =
    (err as { response?: { data?: { message?: string } } })?.response?.data
      ?.message;
  if (apiMessage) {
    return apiMessage;
  }
  return err instanceof Error ? err.message : fallback;
};

const formatFileSize = (bytes?: number | null) => {
  if (!bytes || bytes <= 0) {
    return '';
  }

  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getCommentText = (action: CardAction) => {
  const data = action.data;
  if (!data || typeof data.text !== 'string') {
    return '';
  }

  return data.text;
};

const formatActionType = (value?: string) => {
  if (!value) {
    return 'Unknown action';
  }

  return value
    .replace(/([A-Z])/g, ' $1')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (char) => char.toUpperCase());
};

const getActionDetails = (action: CardAction) => {
  const data = action.data;
  if (!data || typeof data !== 'object') {
    return '';
  }

  const detailCandidates = [
    data.text,
    data.title,
    data.name,
    (data.card as { title?: string } | undefined)?.title,
    (data.list as { title?: string } | undefined)?.title,
    (data.attachment as { name?: string } | undefined)?.name,
  ];

  const matched = detailCandidates.find(
    (item) => typeof item === 'string' && item.trim().length > 0
  );

  return typeof matched === 'string' ? matched : '';
};

const labelColorClass = (color: string, active: boolean) => {
  const normalized = color.trim().toLowerCase();

  const activeMap: Record<string, string> = {
    red: 'border-red-600 bg-red-600 text-white',
    green: 'border-green-600 bg-green-600 text-white',
    blue: 'border-blue-600 bg-blue-600 text-white',
    yellow: 'border-yellow-500 bg-yellow-500 text-slate-900',
    orange: 'border-orange-500 bg-orange-500 text-white',
    purple: 'border-violet-600 bg-violet-600 text-white',
    pink: 'border-pink-600 bg-pink-600 text-white',
    teal: 'border-teal-600 bg-teal-600 text-white',
    cyan: 'border-cyan-600 bg-cyan-600 text-white',
    gray: 'border-slate-600 bg-slate-600 text-white',
    black: 'border-slate-900 bg-slate-900 text-white',
  };

  const inactiveMap: Record<string, string> = {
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

  if (active) {
    return activeMap[normalized] || 'border-slate-800 bg-slate-800 text-white';
  }

  return inactiveMap[normalized] || 'border-slate-300 bg-white text-slate-700';
};

const labelDotClass = (color: string) => {
  const normalized = color.trim().toLowerCase();
  const dotMap: Record<string, string> = {
    red: 'bg-red-500',
    green: 'bg-green-500',
    blue: 'bg-blue-500',
    yellow: 'bg-yellow-400',
    orange: 'bg-orange-500',
    purple: 'bg-violet-500',
    pink: 'bg-pink-500',
    teal: 'bg-teal-500',
    cyan: 'bg-cyan-500',
    gray: 'bg-slate-500',
    black: 'bg-slate-900',
  };

  return dotMap[normalized] || 'bg-slate-400';
};

export function CardDetailModal({
  boardId,
  cardId,
  open,
  onOpenChange,
  onCardUpdated,
}: CardDetailModalProps) {
  const [card, setCard] = useState<CardDetail | null>(null);
  const [boardLabels, setBoardLabels] = useState<BoardLabel[]>([]);
  const [boardMembers, setBoardMembers] = useState<BoardMember[]>([]);
  const [comments, setComments] = useState<CardAction[]>([]);
  const [activities, setActivities] = useState<CardAction[]>([]);
  const [checklists, setChecklists] = useState<CardChecklist[]>([]);
  const [attachments, setAttachments] = useState<CardAttachment[]>([]);

  const [titleDraft, setTitleDraft] = useState('');
  const [descriptionDraft, setDescriptionDraft] = useState('');
  const [dueDraft, setDueDraft] = useState('');
  const [commentDraft, setCommentDraft] = useState('');
  const [newChecklistName, setNewChecklistName] = useState('');
  const [checklistNameDrafts, setChecklistNameDrafts] = useState<
    Record<string, string>
  >({});
  const [checkItemDrafts, setCheckItemDrafts] = useState<Record<string, string>>({});
  const [editingLabelId, setEditingLabelId] = useState<string | null>(null);
  const [editingLabelName, setEditingLabelName] = useState('');
  const [isCreatingLabel, setIsCreatingLabel] = useState(false);
  const [newLabelName, setNewLabelName] = useState('');
  const [newLabelColor, setNewLabelColor] = useState<string>('green');
  const [attachmentNameDraft, setAttachmentNameDraft] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeLabelIds = useMemo(
    () => new Set((card?.labels || []).map((item) => item.id)),
    [card?.labels]
  );

  const activeMemberIds = useMemo(
    () => new Set((card?.members || []).map((item) => item.id)),
    [card?.members]
  );

  const loadData = async () => {
    if (!cardId || !open) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const [cardResponse, labelsResponse, membersResponse] = await Promise.all([
        cardService.getById(cardId),
        boardService.getLabels(boardId),
        boardService.getMembers(boardId),
      ]);

      const [actionsResponse, checklistsResponse, attachmentsResponse] =
        await Promise.all([
          cardService.getActions(cardId, { page: 1 }),
          cardService.getChecklists(cardId),
          cardService.getAttachments(cardId),
        ]);

      if (!cardResponse.success || !cardResponse.responseObject) {
        setError(cardResponse.message || 'Failed to load card details.');
        return;
      }

      if (!labelsResponse.success) {
        setError(labelsResponse.message || 'Failed to load labels.');
        return;
      }

      if (!membersResponse.success) {
        setError(membersResponse.message || 'Failed to load board members.');
        return;
      }

      const detail = cardResponse.responseObject;
      setCard(detail);
      setBoardLabels(labelsResponse.responseObject || []);
      setBoardMembers(membersResponse.responseObject || []);
      setTitleDraft(detail.title || '');
      setDescriptionDraft(detail.description || '');
      setDueDraft(toDatetimeLocal(detail.due));
      setCommentDraft('');
      setEditingLabelId(null);
      setEditingLabelName('');
      setIsCreatingLabel(false);
      setNewLabelName('');
      setNewLabelColor('green');

      if (actionsResponse.success) {
        const actionItems = actionsResponse.responseObject?.actions || [];
        setComments(
          actionItems.filter((action) => action.type === COMMENT_ACTION_TYPE)
        );
        setActivities(
          actionItems.filter((action) => action.type !== COMMENT_ACTION_TYPE)
        );
      }

      if (checklistsResponse.success) {
        const nextChecklists = checklistsResponse.responseObject || [];
        setChecklists(nextChecklists);
        setChecklistNameDrafts(
          nextChecklists.reduce((acc, checklist) => {
            acc[checklist.id] = checklist.name;
            return acc;
          }, {} as Record<string, string>)
        );
      }

      if (attachmentsResponse.success) {
        setAttachments(attachmentsResponse.responseObject || []);
      }

      onCardUpdated?.(cardId, {
        title: detail.title,
        description: detail.description,
        due: detail.due || null,
        labels: detail.labels || [],
        members: detail.members || [],
      });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to load card detail data.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (open && cardId) {
      void loadData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, cardId, boardId]);

  const reloadCardActions = async (targetCardId: string) => {
    const actionsResponse = await cardService.getActions(targetCardId, { page: 1 });
    if (!actionsResponse.success) {
      setError(actionsResponse.message || 'Failed to refresh card actions.');
      return;
    }

    const actionItems = actionsResponse.responseObject?.actions || [];
    setComments(actionItems.filter((action) => action.type === COMMENT_ACTION_TYPE));
    setActivities(actionItems.filter((action) => action.type !== COMMENT_ACTION_TYPE));
  };

  const refreshCardActivity = async () => {
    if (!cardId) {
      return;
    }

    await reloadCardActions(cardId);
  };

  const handleSaveTitle = async () => {
    if (!cardId) {
      return;
    }

    const nextTitle = titleDraft.trim();
    if (!nextTitle) {
      setError('Card title cannot be empty.');
      return;
    }

    if (nextTitle.length > CARD_TITLE_MAX) {
      setError(`Card title cannot exceed ${CARD_TITLE_MAX} characters.`);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.update(cardId, {
        title: nextTitle,
      });

      if (!response.success) {
        setError(response.message || 'Failed to save title.');
        return;
      }

      setCard((prev) =>
        prev
          ? {
              ...prev,
              title: nextTitle,
            }
          : prev
      );
      onCardUpdated?.(cardId, { title: nextTitle });
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save title.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDescription = async () => {
    if (!cardId) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const nextDescription = descriptionDraft.trim();
      const response = await cardService.update(cardId, {
        description: nextDescription,
      });

      if (!response.success) {
        setError(response.message || 'Failed to save description.');
        return;
      }

      setCard((prev) =>
        prev
          ? {
              ...prev,
              description: nextDescription || null,
            }
          : prev
      );
      onCardUpdated?.(cardId, { description: nextDescription || null });
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save description.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveDueDate = async () => {
    if (!cardId) {
      return;
    }

    if (!dueDraft) {
      setError('Please pick a due date and time before saving.');
      return;
    }

    const dueIso = new Date(dueDraft).toISOString();

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.update(cardId, {
        due: dueIso,
      });

      if (!response.success) {
        setError(response.message || 'Failed to save due date.');
        return;
      }

      setCard((prev) =>
        prev
          ? {
              ...prev,
              due: dueIso,
            }
          : prev
      );
      onCardUpdated?.(cardId, { due: dueIso });
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to save due date.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveDueDate = async () => {
    if (!cardId) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.update(cardId, {
        due: null,
      });

      if (!response.success) {
        setError(response.message || 'Failed to remove due date.');
        return;
      }

      setDueDraft('');
      setCard((prev) =>
        prev
          ? {
              ...prev,
              due: null,
            }
          : prev
      );
      onCardUpdated?.(cardId, { due: null });
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to remove due date.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleAddComment = async () => {
    if (!cardId) {
      return;
    }

    const text = commentDraft.trim();
    if (!text) {
      setError('Comment content cannot be empty.');
      return;
    }

    if (text.length > COMMENT_TEXT_MAX) {
      setError(`Comment cannot exceed ${COMMENT_TEXT_MAX} characters.`);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.createComment(cardId, text);
      if (!response.success) {
        setError(response.message || 'Failed to add comment.');
        return;
      }

      await reloadCardActions(cardId);

      setCommentDraft('');
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to add comment.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteComment = async (actionId: string) => {
    if (!cardId) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.deleteComment(cardId, actionId);
      if (!response.success) {
        setError(response.message || 'Failed to delete comment.');
        return;
      }

      await reloadCardActions(cardId);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete comment.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateChecklist = async () => {
    if (!cardId) {
      return;
    }

    const name = newChecklistName.trim();
    if (!name) {
      setError('Checklist name cannot be empty.');
      return;
    }

    if (name.length > CHECKLIST_NAME_MAX) {
      setError(`Checklist name cannot exceed ${CHECKLIST_NAME_MAX} characters.`);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const position = getNextPosition(checklists.map((checklist) => checklist.position));
      const response = await cardService.createChecklist(cardId, {
        name,
        position,
      });
      if (!response.success || !response.responseObject) {
        setError(response.message || 'Failed to create checklist.');
        return;
      }

      const created = {
        ...response.responseObject,
        checkItems: response.responseObject.checkItems || [],
      };

      setChecklists((prev) => [...prev, created].sort((a, b) => a.position - b.position));
      setChecklistNameDrafts((prev) => ({
        ...prev,
        [created.id]: created.name,
      }));
      setNewChecklistName('');
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create checklist.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleRenameChecklist = async (checklistId: string) => {
    if (!cardId) {
      return;
    }

    const nextName = (checklistNameDrafts[checklistId] || '').trim();
    if (!nextName) {
      setError('Checklist name cannot be empty.');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.updateChecklist(cardId, checklistId, {
        name: nextName,
      });

      if (!response.success) {
        setError(response.message || 'Failed to rename checklist.');
        return;
      }

      setChecklists((prev) =>
        prev.map((checklist) =>
          checklist.id === checklistId
            ? {
                ...checklist,
                name: nextName,
              }
            : checklist
        )
      );
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to rename checklist.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteChecklist = async (checklistId: string) => {
    if (!cardId) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.deleteChecklist(cardId, checklistId);
      if (!response.success) {
        setError(response.message || 'Failed to delete checklist.');
        return;
      }

      setChecklists((prev) => prev.filter((checklist) => checklist.id !== checklistId));
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete checklist.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateCheckItem = async (checklistId: string) => {
    if (!cardId) {
      return;
    }

    const nextName = (checkItemDrafts[checklistId] || '').trim();
    if (!nextName) {
      return;
    }

    if (nextName.length > CHECKITEM_NAME_MAX) {
      setError(`Check item name cannot exceed ${CHECKITEM_NAME_MAX} characters.`);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const checklist = checklists.find((item) => item.id === checklistId);
      const position = getNextPosition(
        (checklist?.checkItems || []).map((item) => item.position)
      );

      const response = await cardService.createCheckItem(cardId, checklistId, {
        name: nextName,
        position,
      });

      if (!response.success || !response.responseObject) {
        setError(response.message || 'Failed to create check item.');
        return;
      }

      setChecklists((prev) =>
        prev.map((checklist) =>
          checklist.id === checklistId
            ? {
                ...checklist,
                checkItems: [...(checklist.checkItems || []), response.responseObject].sort(
                  (left, right) => left.position - right.position
                ),
              }
            : checklist
        )
      );

      setCheckItemDrafts((prev) => ({
        ...prev,
        [checklistId]: '',
      }));
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create check item.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleCheckItem = async (
    checklistId: string,
    checkItemId: string,
    currentIsChecked: boolean
  ) => {
    if (!cardId) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.updateCheckItem(
        cardId,
        checklistId,
        checkItemId,
        {
          isChecked: !currentIsChecked,
        }
      );

      if (!response.success) {
        setError(response.message || 'Failed to update check item.');
        return;
      }

      setChecklists((prev) =>
        prev.map((checklist) =>
          checklist.id === checklistId
            ? {
                ...checklist,
                checkItems: (checklist.checkItems || []).map((item) =>
                  item.id === checkItemId
                    ? {
                        ...item,
                        isChecked: !currentIsChecked,
                      }
                    : item
                ),
              }
            : checklist
        )
      );
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update check item.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteCheckItem = async (checklistId: string, checkItemId: string) => {
    if (!cardId) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.deleteCheckItem(
        cardId,
        checklistId,
        checkItemId
      );

      if (!response.success) {
        setError(response.message || 'Failed to delete check item.');
        return;
      }

      setChecklists((prev) =>
        prev.map((checklist) =>
          checklist.id === checklistId
            ? {
                ...checklist,
                checkItems: (checklist.checkItems || []).filter(
                  (item) => item.id !== checkItemId
                ),
              }
            : checklist
        )
      );
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete check item.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleUploadAttachment = async () => {
    if (!cardId) {
      return;
    }

    if (!attachmentFile) {
      setError('Please choose a file to upload.');
      return;
    }

    const attachmentName = attachmentNameDraft.trim() || attachmentFile.name;

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.addAttachment(cardId, {
        name: attachmentName,
        file: attachmentFile,
      });

      if (!response.success || !response.responseObject) {
        setError(response.message || 'Failed to upload attachment.');
        return;
      }

      setAttachments((prev) => [response.responseObject, ...prev]);
      setAttachmentFile(null);
      setAttachmentNameDraft('');
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to upload attachment.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteAttachment = async (attachmentId: string) => {
    if (!cardId) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await cardService.removeAttachment(cardId, attachmentId);
      if (!response.success) {
        setError(response.message || 'Failed to delete attachment.');
        return;
      }

      setAttachments((prev) => prev.filter((item) => item.id !== attachmentId));
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to delete attachment.'));
    } finally {
      setIsSaving(false);
    }
  };

  const checklistProgress = (checklist: CardChecklist) => {
    const total = checklist.checkItems?.length || 0;
    const done = (checklist.checkItems || []).filter((item) => item.isChecked)
      .length;
    return { total, done };
  };

  const handleStartEditLabel = (label: BoardLabel) => {
    setEditingLabelId(label.id);
    setEditingLabelName(label.name);
  };

  const handleSaveEditedLabel = async () => {
    if (!editingLabelId) {
      return;
    }

    const nextName = editingLabelName.trim();
    if (!nextName) {
      setError('Label name cannot be empty.');
      return;
    }

    if (nextName.length > LABEL_NAME_MAX) {
      setError(`Label name cannot exceed ${LABEL_NAME_MAX} characters.`);
      return;
    }

    const currentLabel = boardLabels.find((label) => label.id === editingLabelId);
    if (currentLabel && currentLabel.name === nextName) {
      setEditingLabelId(null);
      setEditingLabelName('');
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await boardService.updateLabel(editingLabelId, {
        name: nextName,
      });

      if (!response.success || !response.responseObject) {
        setError(response.message || 'Failed to update label.');
        return;
      }

      const updatedLabel = response.responseObject;
      setBoardLabels((prev) =>
        prev.map((label) =>
          label.id === updatedLabel.id
            ? {
                ...label,
                name: updatedLabel.name,
                color: updatedLabel.color,
              }
            : label
        )
      );

      const nextCardLabels = (card?.labels || []).map((label) =>
        label.id === updatedLabel.id
          ? {
              ...label,
              name: updatedLabel.name,
              color: updatedLabel.color,
            }
          : label
      );

      setCard((prev) =>
        prev
          ? {
              ...prev,
              labels: nextCardLabels,
            }
          : prev
      );

      if (cardId) {
        onCardUpdated?.(cardId, { labels: nextCardLabels });
      }

      setEditingLabelId(null);
      setEditingLabelName('');
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update label.'));
    } finally {
      setIsSaving(false);
    }
  };

  const handleCreateNewLabel = async () => {
    const nextName = newLabelName.trim();
    if (!nextName) {
      setError('Label name cannot be empty.');
      return;
    }

    if (nextName.length > LABEL_NAME_MAX) {
      setError(`Label name cannot exceed ${LABEL_NAME_MAX} characters.`);
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await boardService.createLabel(boardId, {
        name: nextName,
        color: newLabelColor,
      });

      if (!response.success || !response.responseObject) {
        setError(response.message || 'Failed to create label.');
        return;
      }

      const createdLabel = response.responseObject;
      setBoardLabels((prev) => [...prev, createdLabel]);
      setNewLabelName('');
      setNewLabelColor('green');
      setIsCreatingLabel(false);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create label.'));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleLabel = async (label: BoardLabel) => {
    if (!cardId || !card) {
      return;
    }

    const exists = activeLabelIds.has(label.id);

    setIsSaving(true);
    setError(null);

    try {
      const response = exists
        ? await cardService.removeLabel(cardId, label.id)
        : await cardService.addLabel(cardId, label.id);

      if (!response.success) {
        setError(response.message || 'Failed to update label assignment.');
        return;
      }

      const nextLabels = exists
        ? (card.labels || []).filter((item) => item.id !== label.id)
        : [...(card.labels || []), label];

      setCard((prev) => {
        if (!prev) {
          return prev;
        }

        return {
          ...prev,
          labels: nextLabels,
        };
      });
      onCardUpdated?.(cardId, { labels: nextLabels });
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update label assignment.'));
    } finally {
      setIsSaving(false);
    }
  };

  const toggleMember = async (member: BoardMember) => {
    if (!cardId || !card) {
      return;
    }

    const exists = activeMemberIds.has(member.id);

    setIsSaving(true);
    setError(null);

    try {
      const response = exists
        ? await cardService.removeMember(cardId, member.id)
        : await cardService.addMember(cardId, member.id);

      if (!response.success) {
        setError(response.message || 'Failed to update member assignment.');
        return;
      }

      const nextMembers = exists
        ? (card.members || []).filter((item) => item.id !== member.id)
        : [
            ...(card.members || []),
            {
              id: member.id,
              name: member.name,
              email: member.email,
            },
          ];

      setCard((prev) => {
        if (!prev) {
          return prev;
        }

        return {
          ...prev,
          members: nextMembers,
        };
      });
      onCardUpdated?.(cardId, { members: nextMembers });
      await refreshCardActivity();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update member assignment.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-6xl h-[88vh] max-h-[88vh] overflow-hidden p-0">
        <div className="flex h-full min-h-0 flex-col">
          <DialogHeader className="border-b border-slate-200 px-6 py-4 pr-12">
            <DialogTitle>{card?.title || 'Card details'}</DialogTitle>
            <DialogDescription>
              Edit card data in the main panel and follow comments/activity on the right.
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="px-6 py-6 text-sm text-slate-500">Loading card details...</div>
          ) : null}

          {!isLoading ? (
            <div className="min-h-0 flex-1">
              {error ? (
                <div className="mx-6 mt-4 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800">
                  {error}
                </div>
              ) : null}

              <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px]">
                <div className="min-h-0 overflow-y-auto px-6 py-5">
                  <div className="space-y-5 pb-6">
                    <section className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <Type className="h-4 w-4" />
                        Title
                      </div>
                      <div className="space-y-2">
                        <Input
                          value={titleDraft}
                          onChange={(event) => setTitleDraft(event.target.value)}
                          maxLength={CARD_TITLE_MAX}
                          disabled={isSaving}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void handleSaveTitle();
                            }
                          }}
                        />
                        <div className="flex items-center justify-between">
                          <p className="text-xs text-slate-500">
                            {titleDraft.trim().length}/{CARD_TITLE_MAX}
                          </p>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void handleSaveTitle()}
                            disabled={isSaving || !titleDraft.trim()}
                          >
                            Save Title
                          </Button>
                        </div>
                      </div>
                    </section>

                    <section className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <Save className="h-4 w-4" />
                        Description
                      </div>
                      <textarea
                        className="min-h-24 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                        value={descriptionDraft}
                        onChange={(event) => setDescriptionDraft(event.target.value)}
                        placeholder="Add a more detailed description"
                        maxLength={1000}
                        disabled={isSaving}
                        onKeyDown={(event) => {
                          if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
                            event.preventDefault();
                            void handleSaveDescription();
                          }
                        }}
                      />
                      <div className="flex items-center justify-between">
                        <p className="text-xs text-slate-500">
                          {descriptionDraft.length}/1000 (Ctrl/Cmd + Enter to save)
                        </p>
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleSaveDescription()}
                          disabled={isSaving}
                        >
                          Save Description
                        </Button>
                      </div>
                    </section>

                    <section className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <Users className="h-4 w-4" />
                        Members
                      </div>
                      {boardMembers.length === 0 ? (
                        <p className="text-xs text-slate-500">No members found in this board.</p>
                      ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                          {boardMembers.map((member) => {
                            const active = activeMemberIds.has(member.id);
                            const displayName = member.name || member.email;
                            return (
                              <button
                                key={member.id}
                                type="button"
                                onClick={() => void toggleMember(member)}
                                disabled={isSaving}
                                className={`rounded-md border px-3 py-2 text-left text-xs transition ${
                                  active
                                    ? 'border-blue-500 bg-blue-50 text-blue-900'
                                    : 'border-slate-300 bg-white text-slate-700'
                                }`}
                              >
                                <div className="flex items-center gap-2">
                                  <div
                                    className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold ${
                                      active
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-slate-200 text-slate-700'
                                    }`}
                                  >
                                    {getInitials(displayName)}
                                  </div>
                                  <div className="min-w-0 text-left">
                                    <p className="truncate font-semibold">{displayName}</p>
                                    <p className="truncate text-[11px] text-slate-500">
                                      {member.email}
                                    </p>
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </section>

                    <section className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <Tag className="h-4 w-4" />
                        Labels
                      </div>
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                disabled={isSaving || boardLabels.length === 0}
                              >
                                <Tag className="mr-2 h-3.5 w-3.5" />
                                Attach Label
                                <ChevronDown className="ml-1 h-3.5 w-3.5" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start" className="w-72">
                              {boardLabels.map((label) => {
                                const active = activeLabelIds.has(label.id);

                                return (
                                  <DropdownMenuItem
                                    key={label.id}
                                    disabled={isSaving}
                                    onSelect={(event) => {
                                      event.preventDefault();
                                      void toggleLabel(label);
                                    }}
                                  >
                                    <div className="flex w-full items-center justify-between gap-2">
                                      <span className="inline-flex min-w-0 items-center gap-2">
                                        <span
                                          className={`h-2.5 w-2.5 rounded-full border border-slate-300 ${labelDotClass(
                                            label.color
                                          )}`}
                                        />
                                        <span className="truncate">{label.name}</span>
                                      </span>
                                      <span className="inline-flex items-center gap-1">
                                        {active ? (
                                          <span className="text-[10px] font-medium text-blue-600">
                                            Attached
                                          </span>
                                        ) : null}
                                        <button
                                          type="button"
                                          title="Edit label"
                                          aria-label={`Edit ${label.name}`}
                                          className="rounded p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-700"
                                          onClick={(event) => {
                                            event.preventDefault();
                                            event.stopPropagation();
                                            handleStartEditLabel(label);
                                          }}
                                        >
                                          <Pencil className="h-3.5 w-3.5" />
                                        </button>
                                      </span>
                                    </div>
                                  </DropdownMenuItem>
                                );
                              })}
                            </DropdownMenuContent>
                          </DropdownMenu>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setIsCreatingLabel((prev) => !prev)}
                            disabled={isSaving}
                          >
                            <Plus className="mr-1.5 h-3.5 w-3.5" />
                            {isCreatingLabel ? 'Cancel' : 'Add Label'}
                          </Button>
                        </div>

                        {boardLabels.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No labels found in this board. Create your first label.
                          </p>
                        ) : null}

                        {editingLabelId ? (
                          <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2">
                            <p className="text-xs font-medium text-slate-600">Rename label</p>
                            <div className="flex flex-wrap items-center gap-2">
                              <Input
                                value={editingLabelName}
                                onChange={(event) => setEditingLabelName(event.target.value)}
                                maxLength={LABEL_NAME_MAX}
                                placeholder="Label name"
                                disabled={isSaving}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    void handleSaveEditedLabel();
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void handleSaveEditedLabel()}
                                disabled={isSaving || !editingLabelName.trim()}
                              >
                                Save
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setEditingLabelId(null);
                                  setEditingLabelName('');
                                }}
                                disabled={isSaving}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : null}

                        {isCreatingLabel ? (
                          <div className="space-y-2 rounded-md border border-slate-200 bg-slate-50 p-2">
                            <p className="text-xs font-medium text-slate-600">Create new label</p>
                            <div className="grid gap-2 md:grid-cols-[1fr_140px_auto_auto]">
                              <Input
                                value={newLabelName}
                                onChange={(event) => setNewLabelName(event.target.value)}
                                maxLength={LABEL_NAME_MAX}
                                placeholder="Label name"
                                disabled={isSaving}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    void handleCreateNewLabel();
                                  }
                                }}
                              />
                              <select
                                value={newLabelColor}
                                onChange={(event) => setNewLabelColor(event.target.value)}
                                disabled={isSaving}
                                title="Label color"
                                aria-label="Label color"
                                className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
                              >
                                {LABEL_COLOR_OPTIONS.map((color) => (
                                  <option key={color} value={color}>
                                    {color.charAt(0).toUpperCase() + color.slice(1)}
                                  </option>
                                ))}
                              </select>
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void handleCreateNewLabel()}
                                disabled={isSaving || !newLabelName.trim()}
                              >
                                Create
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setIsCreatingLabel(false);
                                  setNewLabelName('');
                                  setNewLabelColor('green');
                                }}
                                disabled={isSaving}
                              >
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : null}

                        <div className="flex flex-wrap gap-2">
                          {(card?.labels || []).length === 0 ? (
                            <p className="text-xs text-slate-500">No labels attached yet.</p>
                          ) : (
                            (card?.labels || []).map((label) => (
                              <span
                                key={label.id}
                                className={`rounded-full border px-3 py-1 text-xs font-medium ${labelColorClass(
                                  label.color,
                                  true
                                )}`}
                              >
                                {label.name}
                              </span>
                            ))
                          )}
                        </div>
                      </div>
                    </section>

                    <section className="space-y-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <Clock3 className="h-4 w-4" />
                        Due Date
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          type="datetime-local"
                          value={dueDraft}
                          onChange={(event) => setDueDraft(event.target.value)}
                          disabled={isSaving}
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleSaveDueDate()}
                          disabled={isSaving || !dueDraft}
                        >
                          Save
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => void handleRemoveDueDate()}
                          disabled={isSaving || !card?.due}
                        >
                          <X className="mr-1 h-3.5 w-3.5" />
                          Remove
                        </Button>
                      </div>
                    </section>

                    <section className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center gap-2">
                        <Input
                          value={newChecklistName}
                          onChange={(event) => setNewChecklistName(event.target.value)}
                          placeholder="New checklist"
                          maxLength={CHECKLIST_NAME_MAX}
                          disabled={isSaving}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void handleCreateChecklist();
                            }
                          }}
                        />
                        <Button
                          type="button"
                          size="sm"
                          onClick={() => void handleCreateChecklist()}
                          disabled={isSaving || !newChecklistName.trim()}
                        >
                          Add
                        </Button>
                      </div>
                    </section>

                    {checklists.length === 0 ? (
                      <p className="text-xs text-slate-500">No checklists yet.</p>
                    ) : (
                      checklists.map((checklist) => {
                        const progress = checklistProgress(checklist);

                        return (
                          <section
                            key={checklist.id}
                            className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3"
                          >
                            <div className="flex items-center gap-2">
                              <CheckSquare className="h-4 w-4 text-slate-600" />
                              <Input
                                value={checklistNameDrafts[checklist.id] || ''}
                                onChange={(event) =>
                                  setChecklistNameDrafts((prev) => ({
                                    ...prev,
                                    [checklist.id]: event.target.value,
                                  }))
                                }
                                maxLength={CHECKLIST_NAME_MAX}
                                disabled={isSaving}
                                onBlur={() => void handleRenameChecklist(checklist.id)}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    void handleRenameChecklist(checklist.id);
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleDeleteChecklist(checklist.id)}
                                disabled={isSaving}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>

                            <p className="text-[11px] text-slate-500">
                              {progress.done}/{progress.total} done
                            </p>

                            <div className="space-y-1.5">
                              {(checklist.checkItems || []).map((item) => (
                                <div
                                  key={item.id}
                                  className="flex items-center justify-between gap-2 rounded border border-slate-200 bg-white px-2 py-1.5"
                                >
                                  <label className="flex min-w-0 items-center gap-2">
                                    <input
                                      type="checkbox"
                                      checked={item.isChecked}
                                      onChange={() =>
                                        void handleToggleCheckItem(
                                          checklist.id,
                                          item.id,
                                          item.isChecked
                                        )
                                      }
                                      disabled={isSaving}
                                    />
                                    <span
                                      className={`truncate text-sm ${
                                        item.isChecked
                                          ? 'text-slate-500 line-through'
                                          : 'text-slate-700'
                                      }`}
                                    >
                                      {item.name}
                                    </span>
                                  </label>
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      void handleDeleteCheckItem(checklist.id, item.id)
                                    }
                                    disabled={isSaving}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                </div>
                              ))}
                            </div>

                            <div className="flex items-center gap-2">
                              <Input
                                value={checkItemDrafts[checklist.id] || ''}
                                onChange={(event) =>
                                  setCheckItemDrafts((prev) => ({
                                    ...prev,
                                    [checklist.id]: event.target.value,
                                  }))
                                }
                                placeholder="Add check item"
                                maxLength={CHECKITEM_NAME_MAX}
                                disabled={isSaving}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter') {
                                    event.preventDefault();
                                    void handleCreateCheckItem(checklist.id);
                                  }
                                }}
                              />
                              <Button
                                type="button"
                                size="sm"
                                onClick={() => void handleCreateCheckItem(checklist.id)}
                                disabled={
                                  isSaving || !(checkItemDrafts[checklist.id] || '').trim()
                                }
                              >
                                Add
                              </Button>
                            </div>
                          </section>
                        );
                      })
                    )}

                    <section className="space-y-3 rounded-md border border-slate-200 bg-slate-50 p-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                        <Paperclip className="h-4 w-4" />
                        Attachments
                      </div>

                      <div className="grid gap-2 md:grid-cols-[1fr_1fr_auto]">
                        <Input
                          type="file"
                          onChange={(event) =>
                            setAttachmentFile(event.target.files?.[0] || null)
                          }
                          disabled={isSaving}
                        />
                        <Input
                          value={attachmentNameDraft}
                          onChange={(event) => setAttachmentNameDraft(event.target.value)}
                          placeholder="Attachment name (optional)"
                          disabled={isSaving}
                        />
                        <Button
                          type="button"
                          onClick={() => void handleUploadAttachment()}
                          disabled={isSaving || !attachmentFile}
                        >
                          <Upload className="mr-2 h-4 w-4" />
                          Upload
                        </Button>
                      </div>

                      {attachments.length === 0 ? (
                        <p className="text-xs text-slate-500">No attachments yet.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {attachments.map((attachment) => (
                            <div
                              key={attachment.id}
                              className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2"
                            >
                              <div className="min-w-0">
                                <a
                                  href={attachment.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="truncate text-sm font-medium text-blue-700 hover:underline"
                                >
                                  {attachment.name}
                                </a>
                                <p className="text-xs text-slate-500">
                                  {formatFileSize(attachment.bytes) || 'Unknown size'}
                                </p>
                              </div>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleDeleteAttachment(attachment.id)}
                                disabled={isSaving}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>
                </div>

                <aside className="flex min-h-0 flex-col border-t border-slate-200 bg-slate-50/80 lg:border-t-0 lg:border-l">
                  <section className="flex min-h-0 flex-1 flex-col border-b border-slate-200 px-4 py-4">
                    <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <MessageSquare className="h-4 w-4" />
                      Comments
                    </div>

                    <div className="mb-2 flex items-center gap-2">
                      <Input
                        value={commentDraft}
                        onChange={(event) => setCommentDraft(event.target.value)}
                        maxLength={COMMENT_TEXT_MAX}
                        placeholder="Write a comment"
                        disabled={isSaving}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter' && !event.shiftKey) {
                            event.preventDefault();
                            void handleAddComment();
                          }
                        }}
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => void handleAddComment()}
                        disabled={isSaving || !commentDraft.trim()}
                      >
                        <Send className="mr-1.5 h-3.5 w-3.5" />
                        Add
                      </Button>
                    </div>

                    <p className="mb-2 text-xs text-slate-500">
                      {commentDraft.length}/{COMMENT_TEXT_MAX}
                    </p>

                    {comments.length === 0 ? (
                      <p className="text-xs text-slate-500">No comments yet.</p>
                    ) : (
                      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                        {comments.map((comment) => (
                          <div
                            key={comment.id}
                            className="rounded-md border border-slate-200 bg-white p-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-700">
                                  {comment.memberCreator?.name ||
                                    comment.memberCreator?.email ||
                                    'Member'}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {comment.date
                                    ? new Date(comment.date).toLocaleString()
                                    : 'Just now'}
                                </p>
                              </div>
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => void handleDeleteComment(comment.id)}
                                disabled={isSaving}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-700">
                              {getCommentText(comment) || '(empty comment)'}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  <section className="flex min-h-0 flex-1 flex-col px-4 py-4">
                    <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-800">
                      <Activity className="h-4 w-4" />
                      Activity
                    </div>

                    {activities.length === 0 ? (
                      <p className="text-xs text-slate-500">No activity yet.</p>
                    ) : (
                      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto pr-1">
                        {activities.map((action) => {
                          const details = getActionDetails(action);

                          return (
                            <div
                              key={action.id}
                              className="rounded-md border border-slate-200 bg-white p-2"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-700">
                                    {action.memberCreator?.name ||
                                      action.memberCreator?.email ||
                                      'Member'}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {formatActionType(action.type)}
                                  </p>
                                </div>
                                <p className="text-[11px] text-slate-500">
                                  {action.date
                                    ? new Date(action.date).toLocaleString()
                                    : 'Just now'}
                                </p>
                              </div>
                              {details ? (
                                <p className="mt-1.5 whitespace-pre-wrap text-xs text-slate-600">
                                  {details}
                                </p>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </aside>
              </div>
            </div>
          ) : null}

          <DialogFooter className="border-t border-slate-200 px-6 py-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Close
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
