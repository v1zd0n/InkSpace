import type { Drawing } from '@ssb/paint';
import { create } from 'zustand';

export type EditRegion = [number, number, number, number];
export interface ArtworkScope {
  id: string;
  fingerprint: string;
  region: EditRegion;
}
export const useArtworkScope = create<{
  target: ArtworkScope | null;
  setTarget(target: ArtworkScope | null): void;
}>((set) => ({ target: null, setTarget: (target) => set({ target }) }));

export function artworkScope(drawing: Drawing, region: EditRegion): ArtworkScope {
  return { id: drawing.id, fingerprint: JSON.stringify(drawing), region };
}
export function artworkMatches(drawings: readonly Drawing[], scope: ArtworkScope): boolean {
  const drawing = drawings.find((item) => item.id === scope.id);
  return !!drawing && JSON.stringify(drawing) === scope.fingerprint;
}
