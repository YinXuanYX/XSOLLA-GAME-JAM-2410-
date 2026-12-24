// The banners a pilot can hang in the Ranked lobby. The game, the server and later the shop share this list, so it imports
// nothing. Ids are saved and sent, so an id never changes its meaning. The first is what everybody starts with and always owns.
//
// To add one: a line here, and its picture under the same id in src/ui/banners.js. `rarity` is one of RARITIES. `shop` says
// whether it can be bought and for how much. The server reads the price from here and never from a request.
export const RARITIES = ['standard', 'rare', 'epic', 'legendary'];
export const BANNERS = [
  { id: 'first-flight', name: 'First Flight', tagline: 'Two lines, one leap, and the sun in your back.', rarity: 'standard', shop: { buyable: false, price: null } },
];
export const DEFAULT_BANNER = BANNERS[0].id;

export const isBanner = (id) => BANNERS.some((b) => b.id === id);
// Raw data in, a banner that can be drawn out.
export const cleanBanner = (id) => (isBanner(id) ? id : DEFAULT_BANNER);
// Everything somebody owns, in the order of the list. `granted` has what they got besides the first one.
export const bannersOf = (granted = []) => BANNERS.map((b) => b.id).filter((id) => id === DEFAULT_BANNER || granted.includes(id));
