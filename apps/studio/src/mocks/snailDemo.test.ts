import { describe, expect, it } from 'vitest';

import { siteArtSchema } from '../editor/assistant/siteParts';
import { askDemoArt, asksForDemo, demoSession, startDemoArt, stopDemoArt } from './snailDemo';

const read = async () => 'data:image/webp;base64,eA==';

describe('the snail without its server', () => {
  it('knows the site of the bakery, and each time as a new proposal', () => {
    expect(asksForDemo('Направи сайт за пекарна')).toBe(true);
    expect(asksForDemo('Направи сайт за панаир')).toBe(false);
    const [first, second] = [demoSession(), demoSession()];
    expect(first.proposal.id).not.toBe(second.proposal.id);
    expect(first.steps.map((step) => step.phase)).toEqual([
      'brief',
      'concept',
      'words',
      'taste',
      'build',
    ]);
  });

  it('paints its three pictures, each on its way through the queue and the check', async () => {
    for (const slot of demoSession().proposal.art) {
      const id = startDemoArt({ slot: slot.slot, subject: slot.subject })!;
      const phases: string[] = [];
      for (let ask = 0; ask < 8; ask += 1) {
        const answer = await askDemoArt(id, read);
        if (answer?.state === 'done') {
          expect(siteArtSchema.safeParse(answer.art).success, slot.slot).toBe(true);
          phases.push('done');
          break;
        }
        phases.push(answer!.progress.phase);
      }
      expect(phases.slice(-3)).toEqual(['painting', 'checking', 'done']);
      expect(stopDemoArt(id)).toBe(true);
      expect(await askDemoArt(id, read)).toBeNull();
    }
  });

  it('knows nothing of other pictures', () => {
    expect(startDemoArt({ slot: 'scene', subject: 'A castle.' })).toBeNull();
    expect(startDemoArt(null)).toBeNull();
    expect(stopDemoArt('no-such')).toBe(false);
  });
});
