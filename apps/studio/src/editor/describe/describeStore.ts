import { z } from 'zod';
import { create } from 'zustand';

import { readStorage, safeLocalStorage, writeStorage } from '../../utils/storage';

const choicesSchema = z.object({
  level: z.enum(['summary', 'detailed']).catch('summary'),
  /** Show the description rewritten by AI in more natural words. */
  natural: z.boolean().catch(false),
  /** Start reading aloud as soon as the description opens. */
  readOnOpen: z.boolean().catch(false),
});
export type DescribeChoices = z.infer<typeof choicesSchema>;

const storageKey = 'ssb.describe';

/** The choices kept in this browser; the defaults where there are none or they are broken. */
export function readChoices(): DescribeChoices {
  try {
    return choicesSchema.parse(JSON.parse(readStorage(safeLocalStorage(), storageKey) ?? '{}'));
  } catch {
    return choicesSchema.parse({});
  }
}

interface DescribeState extends DescribeChoices {
  open: boolean;
  show(): void;
  close(): void;
  choose(change: Partial<DescribeChoices>): void;
}

/** "Опиши страницата": whether its dialog is open and the choices people made in it. */
export const useDescribeStore = create<DescribeState>()((set, get) => ({
  ...readChoices(),
  open: false,
  show: () => set({ open: true }),
  close: () => set({ open: false }),
  choose: (change) => {
    set(change);
    const { level, natural, readOnOpen } = get();
    writeStorage(safeLocalStorage(), storageKey, JSON.stringify({ level, natural, readOnOpen }));
  },
}));
