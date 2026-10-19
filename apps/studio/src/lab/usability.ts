import { z } from 'zod';

import { toCsv } from '../utils/csv';
import {
  type KeyValueStorage,
  readStorage,
  safeLocalStorage,
  writeStorage,
} from '../utils/storage';

/**
 * User testing (plan, Phase 3): the measurements of each session – time, errors and requests
 * for help per task, the System Usability Scale and quotes – kept in the facilitator's browser.
 */

export const usabilityTasks = [1, 2, 3, 4, 5] as const;
export type TaskNumber = (typeof usabilityTasks)[number];
export const outcomes = ['alone', 'withHelp', 'failed'] as const;
export type Outcome = (typeof outcomes)[number];

const taskSchema = z.object({
  task: z.number().int().min(1).max(5),
  /** Measured time in milliseconds (without the running part, see `elapsed`). */
  ms: z.number().min(0),
  errors: z.number().int().min(0),
  help: z.number().int().min(0),
  outcome: z.enum(outcomes).nullable(),
  notes: z.string(),
});
export type TaskResult = z.infer<typeof taskSchema>;

export const usabilitySessionSchema = z.object({
  id: z.string(),
  code: z.string(),
  date: z.string(),
  assistiveTech: z.string(),
  device: z.string(),
  tasks: z.array(taskSchema).length(usabilityTasks.length),
  /** Answers 1–5 to the ten SUS statements, null where not answered yet. */
  sus: z.array(z.number().int().min(1).max(5).nullable()).length(10),
  quotes: z.string(),
});
export type UsabilitySession = z.infer<typeof usabilitySessionSchema>;

export function newUsabilitySession(code: string, date: string): UsabilitySession {
  return {
    id: `${date}-${code}`,
    code,
    date,
    assistiveTech: '',
    device: '',
    tasks: usabilityTasks.map((task) => ({
      task,
      ms: 0,
      errors: 0,
      help: 0,
      outcome: null,
      notes: '',
    })),
    sus: Array.from({ length: 10 }, () => null),
    quotes: '',
  };
}

/**
 * The SUS score from 0 to 100 (Brooke, 1996): odd statements give the answer minus 1, even ones
 * 5 minus the answer; the sum times 2.5. Null until all ten are answered.
 */
export function susScore(answers: readonly (number | null)[]): number | null {
  if (answers.length !== 10 || answers.some((answer) => answer === null)) return null;
  const sum = answers.reduce<number>(
    (total, answer, index) => total + (index % 2 === 0 ? answer! - 1 : 5 - answer!),
    0,
  );
  return sum * 2.5;
}

/** In words: below 51 poor, up to 68 below average, up to 80.3 above average, then excellent. */
export function susGrade(score: number): 'poor' | 'belowAverage' | 'aboveAverage' | 'excellent' {
  if (score < 51) return 'poor';
  if (score < 68) return 'belowAverage';
  if (score <= 80.3) return 'aboveAverage';
  return 'excellent';
}

/** "4:05" for 245 000 ms. */
export function formatDuration(ms: number): string {
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/** Time of a task so far: what was measured plus the running part, if the timer runs. */
export function elapsed(result: TaskResult, runningSince: number | null, now: number): number {
  return result.ms + (runningSince === null ? 0 : Math.max(0, now - runningSince));
}

export function median(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

export function mean(values: readonly number[]): number | null {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

/** The numbers of the documentation (docs/user-testing/results.md) over all sessions. */
export function usabilitySummary(sessions: readonly UsabilitySession[]) {
  const firstSite = sessions
    .map((session) => session.tasks[0]!)
    .filter((task) => task.ms > 0)
    .map((task) => task.ms);
  const scores = sessions.map((session) => susScore(session.sus)).filter((score) => score !== null);
  return {
    participants: sessions.length,
    medianFirstSite: median(firstSite),
    meanErrors: mean(
      sessions.map((session) => session.tasks.reduce((sum, task) => sum + task.errors, 0)),
    ),
    meanHelp: mean(
      sessions.map((session) => session.tasks.reduce((sum, task) => sum + task.help, 0)),
    ),
    meanSus: mean(scores),
    lowestSus: scores.length ? Math.min(...scores) : null,
    highestSus: scores.length ? Math.max(...scores) : null,
  };
}

/** One row per session: every task's time (seconds), errors, help and outcome, the SUS, quotes. */
export function sessionsCsv(sessions: readonly UsabilitySession[]): string {
  const header = [
    'code',
    'date',
    'assistive technology',
    'device',
    ...usabilityTasks.flatMap((task) => [
      `task ${task} seconds`,
      `task ${task} errors`,
      `task ${task} help`,
      `task ${task} outcome`,
      `task ${task} notes`,
    ]),
    'sus',
    ...Array.from({ length: 10 }, (_, index) => `sus ${index + 1}`),
    'quotes',
  ];
  const rows = sessions.map((session) => [
    session.code,
    session.date,
    session.assistiveTech,
    session.device,
    ...session.tasks.flatMap((task) => [
      String(Math.round(task.ms / 1000)),
      String(task.errors),
      String(task.help),
      task.outcome ?? '',
      task.notes,
    ]),
    String(susScore(session.sus) ?? ''),
    ...session.sus.map((answer) => (answer === null ? '' : String(answer))),
    session.quotes,
  ]);
  return toCsv(header, rows);
}

const storageKey = 'ssb.lab.usability';

export function readUsabilitySessions(
  storage: KeyValueStorage | null = safeLocalStorage(),
): UsabilitySession[] {
  const text = readStorage(storage, storageKey);
  if (!text) return [];
  try {
    const parsed = z.array(usabilitySessionSchema).safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function writeUsabilitySessions(
  sessions: readonly UsabilitySession[],
  storage: KeyValueStorage | null = safeLocalStorage(),
): void {
  writeStorage(storage, storageKey, JSON.stringify(sessions));
}
