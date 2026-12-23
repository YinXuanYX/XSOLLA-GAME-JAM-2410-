import solo from './baked.json';
import skyline from './maps/skyline/baked.json';
import caldera from './maps/caldera/baked.json';
import lagoon from './maps/lagoon/baked.json';
import cosmos from './maps/cosmos/baked.json';
import canyon from './maps/canyon/baked.json';
import hourfall from './maps/hourfall/baked.json';
import house from './maps/house/baked.json';
import atlantis from './maps/atlantis/baked.json';
import candy from './maps/candy/baked.json';

// The flown line of every course, by id. Node tools read the same files through tools/bakes.mjs.
export default { ...solo, 5: skyline, 6: caldera, 7: lagoon, 8: cosmos, 9: canyon, 10: atlantis, 11: candy, 12: hourfall, 13: house };
