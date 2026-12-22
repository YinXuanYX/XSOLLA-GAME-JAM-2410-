// Runs the race server inside `npm run dev` and `npm run preview`, on the same port as the game.
export default function race() {
  const listen = ({ httpServer, config }) => httpServer?.once('listening', async () => {
    const log = (line) => config.logger.info(line);
    try {
      // Built at run time so Vite does not bundle the game into its config and restart on every edit of src.
      const { attachRace } = await import(new URL('./attach.js', import.meta.url).href);
      attachRace(httpServer, { log });
    } catch (error) {
      log(`race: not running, ${error.message}`);
    }
  });
  return { name: 'aero-race', configureServer: listen, configurePreviewServer: listen };
}
