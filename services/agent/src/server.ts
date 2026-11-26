import { createDrawingServer } from './drawing/http.js';

const port = Number(process.env.AGENT_PORT ?? 8100);
// Only this computer by default; in a container (docker/agent) every address of it, which the
// API reaches over the containers' own network.
const host = process.env.AGENT_HOST || '127.0.0.1';
const server = createDrawingServer({
  ...(process.env.STUDIO_URL ? { origins: [process.env.STUDIO_URL] } : {}),
});
server.listen(port, host, () => {
  console.log(`InkSpace drawing assistant: http://${host}:${port}/assistant/status`);
});
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server.close();
    server.closeAllConnections();
  });
}
