import { medalsOf } from '../src/world/medals.js';
import { readBakes } from './bakes.mjs';

const NAME = 'virtual:course-cards';

export async function readCards() {
  // Resolved at run time, or Vite bundles every map into its config.
  const { COURSE_LIST } = await import(new URL('../src/world/courses.js', import.meta.url).href), bakes = readBakes();
  return COURSE_LIST.map(({ id, slot, name, tagline, biome, endless, race, medals }) => ({ id, slot, name, tagline, biome, endless, race, medals: endless ? medals : medalsOf(bakes[id].time) }));
}

// What the menus know of each course. The courses themselves bring the code that builds their maps along, which is most of
// the game, so the menus would have to wait for it.
export const courseCards = () => ({
  name: 'course-cards',
  resolveId(id) { if (id === NAME) return '\0' + NAME; },
  async load(id) { if (id === '\0' + NAME) return `export default ${JSON.stringify(await readCards())}`; },
});
