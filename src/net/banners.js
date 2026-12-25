// The banners a pilot can hang in the Ranked lobby. The game, the server and the shop share this list, so it imports
// nothing. Ids are saved and sent, so an id never changes its meaning. The first is what everybody starts with and always owns.
//
// To add one: a line here, and its picture under the same id in src/ui/banners.js. `rarity` is one of RARITIES. `shop` says
// whether it can be bought and for how much. The server reads the price from here and never from a request.
export const RARITIES = ['standard', 'rare', 'epic', 'legendary'];
const forSale = (price) => ({ buyable: true, price });
export const BANNERS = [
  { id: 'first-flight', name: 'First Flight', tagline: 'Two lines, one leap, and the sun in your back.', rarity: 'standard', shop: { buyable: false, price: null } },
  { id: 'cinder-maw', name: 'Cinder Maw', tagline: 'The mountain opened its mouth. You took the hint.', rarity: 'standard', shop: forSale(300) },
  { id: 'frosting-kingdom', name: 'Frosting Kingdom', tagline: 'All of the sweets, and nobody to stop you.', rarity: 'rare', shop: forSale(500) },
  { id: 'gilded-horizon', name: 'Gilded Horizon', tagline: 'Everything the light touches, and a bit behind it.', rarity: 'rare', shop: forSale(550) },
  { id: 'neon-meridian', name: 'Neon Meridian', tagline: 'Forty floors up, even the rain glows.', rarity: 'epic', shop: forSale(900) },
  { id: 'aurora-moonwake', name: 'Aurora Moonwake', tagline: 'The moon laid a road. The sky lit it.', rarity: 'epic', shop: forSale(900) },
  { id: 'abyssal-crown', name: 'Abyssal Crown', tagline: 'The sea kept the city. You kept the crown.', rarity: 'epic', shop: forSale(950) },
  { id: 'nebula-dreadnought', name: 'Nebula Dreadnought', tagline: 'It was here first. You were faster.', rarity: 'legendary', shop: forSale(1900) },
  { id: 'stormcrown-sovereign', name: 'Stormcrown Sovereign', tagline: 'The storm wears a crown. So do you.', rarity: 'legendary', shop: forSale(2400) },
];
export const DEFAULT_BANNER = BANNERS[0].id;

export const isBanner = (id) => BANNERS.some((b) => b.id === id);
// Raw data in, a banner that can be drawn out.
export const cleanBanner = (id) => (isBanner(id) ? id : DEFAULT_BANNER);
// Everything somebody owns, in the order of the list. `granted` has what they got besides the first one.
export const bannersOf = (granted = []) => BANNERS.map((b) => b.id).filter((id) => id === DEFAULT_BANNER || granted.includes(id));
