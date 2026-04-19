import { useState } from 'react';
import { boardService, type BoardVisibility } from '@/entities/board';
import type { Board } from '@/shared/types';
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
import { Label } from '@/shared/ui/label';

interface CreateBoardDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workspaceId: string | null;
  onSuccess?: () => Promise<void>;
  onCreated?: (board: Board, workspaceId: string) => void;
}

const BOARD_TITLE_MAX_LENGTH = 80;

export function CreateBoardDialog({
  open,
  onOpenChange,
  workspaceId,
  onSuccess,
  onCreated,
}: CreateBoardDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [visibility, setVisibility] = useState<BoardVisibility>('workspace');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setTitle('');
    setDescription('');
    setVisibility('workspace');
    setError(null);
    setIsSubmitting(false);
  };

  const handleDialogChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!workspaceId) {
      setError('Workspace is required to create a board.');
      return;
    }

    const normalizedTitle = title.trim();
    if (isSubmitting) {
      return;
    }

    if (!normalizedTitle) {
      setError('Board title is required.');
      return;
    }

    if (normalizedTitle.length > BOARD_TITLE_MAX_LENGTH) {
      setError(`Board title cannot exceed ${BOARD_TITLE_MAX_LENGTH} characters.`);
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const response = await boardService.create({
        title: normalizedTitle,
        description: description.trim() || undefined,
        workspaceId,
        visibility,
      });

      if (!response.success || !response.responseObject) {
        setError(response.message || 'Failed to create board');
        return;
      }

      const createdBoard = response.responseObject;

      try {
        await boardService.createDefaultLabels(createdBoard.id);
      } catch (labelError) {
        console.warn('Board created, but default labels initialization failed:', labelError);
      }

      onCreated?.(createdBoard, workspaceId);
      handleDialogChange(false);

      if (onSuccess) {
        await onSuccess();
      }
    } catch (err) {
      const apiMessage =
        (err as { response?: { data?: { message?: string } } })?.response?.data
          ?.message;
      const fallbackMessage =
        err instanceof Error ? err.message : 'Failed to create board';
      setError(apiMessage || fallbackMessage);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleDialogChange}>
      <DialogContent className="sm:max-w-115">
        <DialogHeader>
          <DialogTitle>Create New Board</DialogTitle>
          <DialogDescription>
            Create a board to organize lists, cards, and teammates in this
            workspace.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit}>
          <div className="grid gap-4 py-4">
            {error ? (
              <div
                className="rounded-md bg-red-50 p-3 text-sm text-red-800"
                role="alert"
              >
                {error}
              </div>
            ) : null}

            <div className="grid gap-2">
              <Label htmlFor="title">Board Title</Label>
              <Input
                id="title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Enter board title"
                maxLength={BOARD_TITLE_MAX_LENGTH}
                required
                disabled={isSubmitting}
              />
              <p className="text-xs text-muted-foreground">
                {title.trim().length}/{BOARD_TITLE_MAX_LENGTH} characters
              </p>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="description">Description (optional)</Label>
              <Input
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What is this board for?"
                disabled={isSubmitting}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="visibility">Visibility</Label>
              <select
                title="visibility"
                id="visibility"
                className="mt-1 block w-full rounded-md border border-gray-300 bg-white px-3 py-2 shadow-sm focus:border-blue-500 focus:outline-none focus:ring-blue-500 sm:text-sm"
                value={visibility}
                onChange={(e) => setVisibility(e.target.value as BoardVisibility)}
                disabled={isSubmitting}
              >
                <option value="private">Private - Only invited board members</option>
                <option value="workspace">Workspace - Members in this workspace</option>
                <option value="public">Public - Anyone with link can view</option>
              </select>
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleDialogChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!title.trim() || isSubmitting}>
              {isSubmitting ? 'Creating...' : 'Create Board'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
