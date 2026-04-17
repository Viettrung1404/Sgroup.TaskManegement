import { create } from 'zustand';
import { workspaceService } from '../api';
import type { Workspace } from '@/shared/types';

interface WorkspaceStore {
  title: string;
  setTitle: (title: string) => void;
  workspaces: Workspace[];
  selectedWorkspace: Workspace | null;
  setSelectedWorkspace: (workspace: Workspace | null) => void;
  isLoading: boolean;
  error: string | null;
  refreshWorkspaces: () => Promise<void>;
}

export const useWorkspaceStore = create<WorkspaceStore>((set) => ({
  title: 'Dashboard',
  setTitle: (title) => set({ title }),
  workspaces: [],
  selectedWorkspace: null,
  setSelectedWorkspace: (workspace) => set({ selectedWorkspace: workspace }),
  isLoading: true,
  error: null,
  refreshWorkspaces: async () => {
    try {
      set({ isLoading: true, error: null });
      const response = await workspaceService.getAll();
      
      if (response.success) {
        set((state) => {
          const newWorkspaces = response.responseObject;
          // Auto-select first workspace if none selected
          const nextSelected = 
            (!state.selectedWorkspace && newWorkspaces.length > 0) 
              ? newWorkspaces[0] 
              : state.selectedWorkspace;
              
          return { workspaces: newWorkspaces, selectedWorkspace: nextSelected };
        });
      }
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Failed to fetch workspaces';
      set({ error: errorMsg });
      console.error('Failed to fetch workspaces:', err);
    } finally {
      set({ isLoading: false });
    }
  }
}));
