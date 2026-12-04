import { createBlockId } from '@ssb/schema';

import type { SiteArt, SiteConcept, SitePhase, SiteProposal } from '../editor/assistant/siteParts';
import pictures from './fixtures/snail-demo/pictures.json' with { type: 'json' };
import session from './fixtures/snail-demo/session.json' with { type: 'json' };

/**
 * The snail without its server: one conversation with it, kept, so that its whole show – the
 * thinking, the sketch, the building and the painting – can be seen and tested with no model,
 * no key and no internet. It is the site of a bakery; asked for another site, the mock makes its
 * small plain one.
 */

/** The bakery of the ready-made sites: its pictures are the pictures of the kept conversation. */
const files = import.meta.glob<string>('../wizard/templates/art/business-*.webp', {
  eager: true,
  import: 'default',
});

/** Whether people ask for the site the kept conversation is about. */
export const asksForDemo = (said: string): boolean => /пекарн|bakery/i.test(said);

export interface DemoSession {
  text: string;
  concept: SiteConcept;
  proposal: SiteProposal;
  /** Where the snail is and for how many steps of the mock's pace. */
  steps: readonly { phase: SitePhase; paces: number }[];
}

/** The kept conversation, as a new one (a proposal of its own). */
export function demoSession(): DemoSession {
  const { text, concept, proposal } = structuredClone(session) as unknown as DemoSession;
  return {
    text,
    concept,
    proposal: { ...proposal, id: createBlockId() },
    steps: [
      { phase: 'brief', paces: 20 },
      { phase: 'concept', paces: 30 },
      { phase: 'words', paces: 90 },
      { phase: 'taste', paces: 15 },
      { phase: 'build', paces: 12 },
    ],
  };
}

/** Where each picture is each time it is asked about; then it is done. */
const way = [
  { phase: 'queued', position: 6, seconds: 60, brush: 'flux' },
  { phase: 'painting', seconds: 9, brush: 'flux' },
  { phase: 'checking', brush: 'flux' },
] as const;

interface DemoJob {
  slot: keyof typeof pictures;
  asked: number;
  /** Pictures come one after another, not all in the same moment. */
  late: number;
}

const jobs = new Map<string, DemoJob>();

/** Starts painting a picture of the demo; null when the picture is not one of them. */
export function startDemoArt(body: unknown): string | null {
  const request = body as { slot?: string; subject?: string } | null;
  const known = demoSession().proposal.art.find((slot) => slot.subject === request?.subject);
  if (!known || !(known.slot in pictures)) return null;
  const id = `demo-${createBlockId()}`;
  const slot = known.slot as keyof typeof pictures;
  jobs.set(id, { slot, asked: 0, late: Object.keys(pictures).indexOf(slot) });
  return id;
}

async function asDataUrl(url: string): Promise<string> {
  const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer());
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000)
    binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return `data:image/webp;base64,${btoa(binary)}`;
}

/** What the snail's server would say about a picture of the demo; null when it knows nothing. */
export async function askDemoArt(
  id: string,
  read: (url: string) => Promise<string> = asDataUrl,
): Promise<
  { state: 'waiting'; progress: (typeof way)[number] } | { state: 'done'; art: SiteArt } | null
> {
  const job = jobs.get(id);
  if (!job) return null;
  const step = job.asked - job.late;
  job.asked += 1;
  if (step < way.length) return { state: 'waiting', progress: way[Math.max(0, step)]! };
  const { picture, width, height, strokes } = pictures[job.slot];
  return {
    state: 'done',
    art: {
      slot: job.slot,
      image: {
        dataUrl: await read(files[`../wizard/templates/art/${picture}.webp`]!),
        width,
        height,
      },
      strokes,
      model: 'Flux.1-Schnell fp8 (Compact)',
    },
  };
}

/** Stops a picture of the demo; whether there was one. */
export const stopDemoArt = (id: string): boolean => jobs.delete(id);
