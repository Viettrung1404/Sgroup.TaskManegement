import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { boardService } from '@/entities/board';
import type { BoardActivityItem } from '@/shared/types';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

interface BoardActivityModalProps {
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

const formatActivityLabel = (activity: BoardActivityItem) => {
  const action = activity.actionType
    .toLowerCase()
    .split('_')
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(' ');

  const actorName = activity.actor?.name || activity.actor?.email || 'Someone';
  return `${actorName} ${action.toLowerCase()}`;
};

export function BoardActivityModal({
  boardId,
  open,
  onOpenChange,
}: BoardActivityModalProps) {
  const [activities, setActivities] = useState<BoardActivityItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadActivity = async () => {
    if (!boardId) {
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const response = await boardService.getActivity(boardId, { limit: 25, page: 1 });
      if (!response.success || !response.responseObject) {
        setError(response.message || 'Unable to load board activity.');
        return;
      }

      setActivities(response.responseObject.items || []);
    } catch (err) {
      setError(parseApiError(err, 'Unable to load board activity.'));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!open || !boardId) {
      return;
    }

    void loadActivity();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, boardId]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <div className="flex items-center justify-between gap-2">
            <div>
              <DialogTitle>Activity Log</DialogTitle>
              <DialogDescription>Latest board events and actions.</DialogDescription>
            </div>
            <Button type="button" size="sm" variant="outline" onClick={() => void loadActivity()} disabled={!boardId || isLoading}>
              <Activity className="mr-2 h-4 w-4" />
              Refresh
            </Button>
          </div>
        </DialogHeader>

        <div className="mt-2 space-y-2">
          {error ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-2 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          {isLoading ? <p className="text-sm text-slate-500">Loading activity...</p> : null}

          {!isLoading && activities.length === 0 ? (
            <p className="text-sm text-slate-500">No activity found yet.</p>
          ) : null}

          {!isLoading && activities.length > 0 ? (
            <div className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
              {activities.map((activity) => (
                <div
                  key={activity.id}
                  className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2"
                >
                  <p className="text-sm text-slate-800">{formatActivityLabel(activity)}</p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {new Date(activity.createdAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
