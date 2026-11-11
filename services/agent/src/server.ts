import { createDrawingServer } from './drawing/http.js';

const port = Number(process.env.AGENT_PORT ?? 8100);
const server = createDrawingServer({
  ...(process.env.STUDIO_URL ? { origins: [process.env.STUDIO_URL] } : {}),
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Sketchy drawing assistant: http://127.0.0.1:${port}/assistant/status`);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close();
    server.closeAllConnections();
  });
}
