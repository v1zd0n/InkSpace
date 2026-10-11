import { create } from 'zustand';

/** Which feature modules are on, per project, so the menu shows their panels. */
export const useEnabledModules = create<{
  byProject: Record<string, string[]>;
  set(projectId: string, moduleIds: string[]): void;
}>()((set) => ({
  byProject: {},
  set: (projectId, moduleIds) =>
    set((state) => ({ byProject: { ...state.byProject, [projectId]: moduleIds } })),
}));
