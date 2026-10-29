// Starts the runtime for local trying: `pnpm --filter @ssb/runtime dev` (see SPEC.md).
import { devRuntime } from './dev.js';

const port = Number(process.env.RUNTIME_PORT ?? 3002);
const { app, site } = await devRuntime();
await app.listen({ host: '127.0.0.1', port });
console.log(
  `Runtime on http://127.0.0.1:${port} - demo site key ${site.key}, site id ${site.siteId}`,
);
