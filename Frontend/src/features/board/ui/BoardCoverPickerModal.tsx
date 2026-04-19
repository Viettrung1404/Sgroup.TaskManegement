import { ImagePlus } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui/dialog';

interface CoverPreset {
  id: string;
  label: string;
  url: string;
}

interface BoardCoverPickerModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isApplying: boolean;
  onSelectCover: (coverUrl: string) => Promise<void>;
}

const COVER_PRESETS: CoverPreset[] = [
  {
    id: 'ocean-cliff',
    label: 'Ocean Cliff',
    url: 'https://images.unsplash.com/photo-1521292270410-a8c4d716d518?auto=format&fit=crop&w=1920&q=80',
  },
  {
    id: 'city-rain',
    label: 'City Night',
    url: 'https://images.unsplash.com/photo-1514565131-fce0801e5785?auto=format&fit=crop&w=1920&q=80',
  },
  {
    id: 'forest-light',
    label: 'Forest Light',
    url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1920&q=80',
  },
  {
    id: 'mountain-lake',
    label: 'Mountain Lake',
    url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1920&q=80',
  },
  {
    id: 'sunset-dune',
    label: 'Sunset Dune',
    url: 'https://images.unsplash.com/photo-1472396961693-142e6e269027?auto=format&fit=crop&w=1920&q=80',
  },
  {
    id: 'work-desk',
    label: 'Workspace',
    url: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=1920&q=80',
  },
];

export function BoardCoverPickerModal({
  open,
  onOpenChange,
  isApplying,
  onSelectCover,
}: BoardCoverPickerModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-220 max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Choose Board Background</DialogTitle>
          <DialogDescription>
            Pick one of the default online backgrounds for your board.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COVER_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              className="group overflow-hidden rounded-lg border border-slate-200 bg-white text-left shadow-sm transition hover:border-blue-300 hover:shadow"
              disabled={isApplying}
              onClick={() => {
                void onSelectCover(preset.url);
              }}
              aria-label={`Use ${preset.label} background`}
            >
              <div className="relative aspect-[16/9] overflow-hidden bg-slate-100">
                <img
                  src={preset.url}
                  alt={preset.label}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                />
              </div>
              <div className="flex items-center justify-between px-3 py-2">
                <p className="text-sm font-medium text-slate-800">{preset.label}</p>
                <ImagePlus className="h-4 w-4 text-slate-500" />
              </div>
            </button>
          ))}
        </div>

        <div className="mt-2 flex justify-end">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isApplying}
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
