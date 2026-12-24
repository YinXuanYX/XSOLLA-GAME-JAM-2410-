// The race server and the accounts by themselves: PORT=8787 HOST=127.0.0.1 node server/index.js
import { createServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PATH } from '../src/net/protocol.js';
import { openAccounts } from './accounts.js';
import { attachRace } from './attach.js';
import { Google, readKeys } from './google.js';

const PORT = Number(process.env.PORT ?? 8787), HOST = process.env.HOST ?? '127.0.0.1';
const { SOAR_ORIGIN, STATE_DIRECTORY, CREDENTIALS_DIRECTORY } = process.env;
const log = (line) => console.log(line);
const near = (path) => fileURLToPath(new URL(path, import.meta.url));

// Only https, or the cookies could be read on the way. This machine is an exception, for trying things out.
function site(address) {
  try {
    const { protocol, hostname, origin } = new URL(address);
    return protocol === 'https:' || (protocol === 'http:' && ['localhost', '127.0.0.1'].includes(hostname)) ? origin : null;
  } catch { return null; }
}

const origin = site(SOAR_ORIGIN), keys = readKeys(CREDENTIALS_DIRECTORY ? join(CREDENTIALS_DIRECTORY, 'google') : near('google.json'));
const accounts = await openAccounts({ file: STATE_DIRECTORY ? join(STATE_DIRECTORY, 'soar.db') : near('../.data/soar.db'), origin, google: keys && new Google(keys), log });
if (accounts) log(`api: ${origin && keys ? `sign-in is on for ${origin}` : `sign-in is off, ${origin ? 'there are no Google keys' : 'SOAR_ORIGIN is not an https address'}`}`);

const server = createServer((req, res) => {
  if (accounts?.handle(req, res)) return;
  const healthy = req.method === 'GET' && req.url === `${PATH}/health`;
  res.writeHead(healthy ? 200 : 404, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(healthy ? { ok: true, ...race.hub.stats } : { ok: false }));
});
const race = attachRace(server, { accounts, log });

server.on('error', (error) => { log(`race: ${error.message}`); process.exit(1); });
server.listen(PORT, HOST, () => {
  log(`race: listening on ${HOST}:${PORT}${PATH}`);
  race.hub.levels.warm();
});

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => {
  race.close();
  server.close();
  setTimeout(() => { accounts?.close(); process.exit(0); }, 600);
});
