// Runs the race server inside `npm run dev` and `npm run preview`, on the same port as the game.
export default function race() {
  // Vite calls whatever a hook returns, so this returns nothing.
  function listen({ httpServer, config }) {
    const log = (line) => config.logger.info(line);
    httpServer?.once('listening', async () => {
      try {
        // Resolved at run time, or Vite bundles the game into its config and restarts on every edit of src.
        const { attachRace } = await import(new URL('./attach.js', import.meta.url).href);
        attachRace(httpServer, { log });
      } catch (error) {
        log(`race: not running, ${error.message}`);
      }
    });
  }
  return { name: 'soar-race', configureServer: listen, configurePreviewServer: listen };
}
