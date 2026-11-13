import type { Page } from '@ssb/schema';
import { useMemo } from 'react';

import { useAssistantStore } from './assistantStore';
import { type Proposal, previewProposal, type ProposalPreview } from './proposal';

/**
 * The proposal shown in the preview, applied to a copy of `page`; null when none is shown, it is
 * for another page, or it no longer fits the page.
 */
export function useShownProposal(
  page: Page | null,
): (ProposalPreview & { proposal: Proposal }) | null {
  const shown = useAssistantStore((state) => state.shown);
  return useMemo(() => {
    if (!page || !shown || shown.pageId !== page.id) return null;
    const preview = previewProposal(page, shown.operations, shown.scope);
    return preview && { ...preview, proposal: shown };
  }, [page, shown]);
}
