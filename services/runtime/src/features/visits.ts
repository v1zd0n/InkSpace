import { z } from 'zod';

import { defineModule } from '../modules/define.js';

/**
 * Visitor stats (B13): a published page tells the runtime "this page was opened", and the
 * runtime keeps only the page's path and the time. No cookies, no IP address, no browser
 * details are kept, so there is nothing personal to ask consent for. The API adds the visits
 * up per day and per page for the Management tab.
 */

export const VISITS_MODULE_ID = 'visits';

/** A path of the site, e.g. `/` or `/za-nas/`; never a full address or a query. */
const pathSchema = z
  .string()
  .max(300)
  .regex(/^\/[^?#\s]*$/);

const hitBody = z.object({ path: pathSchema });

/** Search engines, link previews and monitors: they are not visitors. */
const robot = /bot|crawl|spider|slurp|preview|monitor|headless|lighthouse|facebookexternalhit/i;

/** Whether a User-Agent header belongs to a program rather than a person. */
export function isRobot(userAgent: string | undefined): boolean {
  return !userAgent || robot.test(userAgent);
}

/** Counts the visits of a site's pages. Always on for published sites; it has no settings. */
export function visitsModule() {
  return defineModule({
    id: VISITS_MODULE_ID,
    labels: {
      bg: {
        name: 'Посещения',
        description: 'Колко пъти са отворени страниците, без бисквитки и лични данни.',
      },
      en: {
        name: 'Visits',
        description: 'How often the pages are opened, without cookies or personal data.',
      },
    },
    blocks: [],
    settings: z.object({}),
    defaultSettings: {},
    routes: (r) => [
      r.post('/hit', hitBody, async ({ body, headers }, ctx) => {
        if (!isRobot(headers['user-agent'])) {
          await ctx.store.insert('hits', { path: body.path });
        }
        return { status: 204, body: null };
      }),
    ],
  });
}

/**
 * The script a published page ends with: it sends the page's path once, after the page has
 * loaded. `sendBeacon` sends plain text (no CORS preflight) and survives leaving the page.
 * Trusted HTML for the build's `bodyEnd`; `endpoint` comes from the API, never from users.
 */
export function visitBeaconScript(endpoint: string): string {
  const url = JSON.stringify(endpoint).replace(/</g, '\\u003c');
  return [
    '<script>',
    '(function () {',
    `  var url = ${url};`,
    '  var body = JSON.stringify({ path: location.pathname });',
    '  try {',
    '    if (!navigator.sendBeacon || !navigator.sendBeacon(url, body)) {',
    "      fetch(url, { method: 'POST', body: body, keepalive: true, mode: 'no-cors' });",
    '    }',
    '  } catch (error) {}',
    '})();',
    '</script>',
  ].join('\n');
}
