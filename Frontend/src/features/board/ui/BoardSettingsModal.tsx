import { useEffect, useState } from 'react';
import { Globe, Lock, Save, Users } from 'lucide-react';
import { boardService } from '@/entities/board';
import type { BoardDetail } from '@/shared/types';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

interface BoardSettingsModalProps {
  boardId?: string;
  board: BoardDetail | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onBoardUpdated: (nextBoard: BoardDetail) => void;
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

const visibilityOptions = [
  {
    value: 'private',
    label: 'Private',
    description: 'Only invited board members can access',
    icon: Lock,
  },
  {
    value: 'workspace',
    label: 'Workspace',
    description: 'Visible to members in the workspace',
    icon: Users,
  },
  {
    value: 'public',
    label: 'Public',
    description: 'Anyone with the link can access',
    icon: Globe,
  },
] as const;

export function BoardSettingsModal({
  boardId,
  board,
  open,
  onOpenChange,
  onBoardUpdated,
}: BoardSettingsModalProps) {
  const [visibilityDraft, setVisibilityDraft] =
    useState<BoardDetail['visibility']>('private');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !board) {
      return;
    }

    setVisibilityDraft(board.visibility);
    setError(null);
  }, [board, open]);

  const handleSave = async () => {
    if (!boardId || !board) {
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const response = await boardService.updateSettings(boardId, {
        visibility: visibilityDraft,
      });

      if (!response.success) {
        setError(response.message || 'Unable to update board settings.');
        return;
      }

      const nextBoard = response.responseObject?.board;
      if (nextBoard) {
        onBoardUpdated(nextBoard);
      } else {
        onBoardUpdated({ ...board, visibility: visibilityDraft });
      }

      onOpenChange(false);
    } catch (err) {
      setError(parseApiError(err, 'Unable to update board settings.'));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-150">
        <DialogHeader>
          <DialogTitle>Board Settings</DialogTitle>
          <DialogDescription>
            Update visibility and collaboration behavior for this board.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {error ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          <div className="rounded-md border border-slate-200 bg-slate-50 p-3">
            <p className="text-sm font-semibold text-slate-800">{board?.title || 'Board'}</p>
            <p className="text-xs text-slate-500">
              {board?.description || 'No description yet.'}
            </p>
          </div>

          <div className="space-y-2">
            {visibilityOptions.map((option) => {
              const Icon = option.icon;
              const active = visibilityDraft === option.value;

              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setVisibilityDraft(option.value)}
                  className={`w-full rounded-md border px-3 py-2 text-left transition ${
                    active
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-slate-300 bg-white hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-slate-700" />
                    <p className="text-sm font-medium text-slate-800">{option.label}</p>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{option.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button type="button" onClick={() => void handleSave()} disabled={isSaving}>
            <Save className="mr-2 h-4 w-4" />
            {isSaving ? 'Saving...' : 'Save Settings'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
