import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const near = (path) => fileURLToPath(new URL(path, import.meta.url));
// Resolved at run time, or Vite bundles the game into its config and restarts on every edit of src.
const load = (path) => import(new URL(path, import.meta.url).href);

// Runs the race server and the accounts inside `npm run dev` and `npm run preview`, on the same port as the game.
// The database lies where server/index.js looks for it, so STATE_DIRECTORY moves it here as well. `file` and `keys` are there
// for tests.
export default function race({ file = join(process.env.STATE_DIRECTORY || near('../.data'), 'soar.db'), keys = near('google.json') } = {}) {
  // Vite calls whatever a hook returns, so this returns nothing.
  function listen({ httpServer, middlewares, config }) {
    const log = (line) => config.logger.info(line);
    // The races and the API share the accounts, so whoever comes first opens them. Null when they cannot be had.
    let opening = null;
    const opened = () => opening ??= accounts(log).catch((error) => { log(`api: no accounts, ${error.message}`); return null; });
    httpServer?.once('listening', async () => {
      try {
        const { attachRace } = await load('./attach.js');
        attachRace(httpServer, { accounts: await opened(), log });
      } catch (error) {
        log(`race: not running, ${error.message}`);
      }
    });

    middlewares.use(async (req, res, next) => {
      if (!req.url.startsWith('/api/') || !(await opened())?.handle(req, res)) next();
    });
    httpServer?.once('close', async () => { (await opening)?.close(); });
  }

  // The only place that knows the stand-in for Google, and the only one that asks the browser which site this is.
  async function accounts(log) {
    const { openAccounts } = await load('./accounts.js'), { Google, readKeys } = await load('./google.js');
    const found = readKeys(keys), google = found ? new Google(found) : new (await load('./pretend.js')).Pretend();
    const origin = ({ headers }) => { try { return new URL(`http://${headers.host}`).origin; } catch { return null; } };
    log(`api: signing in goes ${found ? 'to Google' : 'to nobody, everyone is let in'}`);
    return openAccounts({ file, google, origin, log });
  }

  return {
    name: 'soar-race',
    // The dev server hands out any file of the project, and these two are secret. The first three are Vite's own.
    config: () => ({ server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', 'google.json', '**/.data/**'] }, watch: { ignored: ['**/.data/**'] } } }),
    configureServer: listen,
    configurePreviewServer: listen,
  };
}
