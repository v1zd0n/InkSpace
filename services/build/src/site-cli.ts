import { runCli } from './cli.js';

// `pnpm --filter @ssb/build site …` (see cli.ts for the options).
try {
  for (const line of await runCli(process.argv.slice(2))) console.log(line);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
