// Test helpers (not exported from the package).
import { type Block, createPage, defaultTokens, type Page } from '@ssb/schema';
import { HtmlValidate } from 'html-validate';

import { registry } from './index.js';
import { renderBlock, renderDocument } from './render.js';

const validator = new HtmlValidate({
  extends: ['html-validate:recommended'],
  rules: {
    // Our own heading-order rule checks heading levels across the whole page.
    'heading-level': 'off',
    // We write <!doctype html> in lowercase, as most HTML tools do.
    'doctype-style': ['error', { style: 'lowercase' }],
  },
});

/** Problems html-validate finds in a complete HTML document; [] when it is valid. */
export async function documentProblems(html: string): Promise<string[]> {
  const report = await validator.validateString(html);
  return report.results.flatMap((result) =>
    result.messages.map((message) => `${message.ruleId}: ${message.message}`),
  );
}

/** Problems in an HTML fragment, checked inside a minimal valid document. */
export function fragmentProblems(fragment: string): Promise<string[]> {
  return documentProblems(
    `<!doctype html>\n<html lang="bg">\n<head>\n<meta charset="utf-8">\n<title>Тест</title>\n</head>\n<body>\n<main>\n${fragment}\n</main>\n</body>\n</html>\n`,
  );
}

export function pageWith(...children: Block[]): Page {
  return createPage({ id: 'home', title: 'Начало', children });
}

export const render = (block: Block, mode: 'editor' | 'publish' = 'publish') =>
  renderBlock(block, { registry, mode });

export const renderSite = (page: Page) =>
  renderDocument(page, {
    registry,
    tokens: defaultTokens,
    settings: { name: 'Сайтът на Мария', language: 'bg' },
  });
