// Git commit-msg hook (lefthook): removes lines that credit an AI tool from a commit message,
// such as "Co-Authored-By: Claude …" or "Generated with Claude Code". The project's commits are
// written in the students' own names. Usage: node tools/strip-ai-trailer.mjs <message-file>
import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { pathToFileURL } from 'node:url';

const aiNames = /\b(claude|anthropic|copilot|chatgpt|openai|gemini|codex|cursor)\b/i;

/** True for a co-author line naming an AI tool, or a "generated with/by <AI tool>" line. */
export function isAiCreditLine(line) {
  const text = line.trim();
  if (/^co-authored-by:/i.test(text)) return aiNames.test(text);
  return /generated (with|by)\b/i.test(text) && aiNames.test(text);
}

/** The message without AI credit lines; blank lines left at the end are reduced to one newline. */
export function stripAiCredit(message) {
  const eol = message.includes('\r\n') ? '\r\n' : '\n';
  const lines = message.split(/\r?\n/);
  const kept = lines.filter((line) => !isAiCreditLine(line));
  if (kept.length === lines.length) return message;
  while (kept.length > 0 && kept[kept.length - 1].trim() === '') kept.pop();
  return kept.join(eol) + eol;
}

/** Rewrites the file when it had credit lines; returns whether it changed. */
export function stripFile(file) {
  const message = readFileSync(file, 'utf8');
  const stripped = stripAiCredit(message);
  if (stripped === message) return false;
  writeFileSync(file, stripped);
  return true;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = process.argv[2];
  if (!file) {
    process.stderr.write('usage: node tools/strip-ai-trailer.mjs <commit-message-file>\n');
    process.exit(2);
  }
  if (stripFile(file)) process.stdout.write('Removed AI credit lines from the commit message.\n');
}
