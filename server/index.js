// The race server by itself: PORT=8787 HOST=127.0.0.1 node server/index.js
import { createServer } from 'node:http';
import { PATH } from '../src/net/protocol.js';
import { attachRace } from './attach.js';

const PORT = Number(process.env.PORT ?? 8787), HOST = process.env.HOST ?? '127.0.0.1';
const log = (line) => console.log(line);

const server = createServer((req, res) => {
  const healthy = req.method === 'GET' && req.url === `${PATH}/health`;
  res.writeHead(healthy ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(healthy ? { ok: true, ...race.hub.stats } : { ok: false }));
});
const race = attachRace(server, { log });

server.on('error', (error) => { log(`race: ${error.message}`); process.exit(1); });
server.listen(PORT, HOST, () => {
  log(`race: listening on ${HOST}:${PORT}${PATH}`);
  race.hub.levels.warm();
});

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  race.close();
  server.close();
  setTimeout(() => process.exit(0), 600);
});
