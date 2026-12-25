// What a courier can wear, and what they leave behind in the air. The game and the server share this file, so it imports nothing.
// Ids are saved and sent, so an id never changes its meaning. The first of each list is what everyone starts with.
// An outfit is a body of its own: a helmet, a back, what it is made of. Each comes in a few colours, and every one of
// those is a skin.
export const OUTFITS = [
  { id: 'courier', name: 'Courier', skins: [
    { id: 'courier', name: 'Courier' }, { id: 'midnight', name: 'Midnight' }, { id: 'cinder', name: 'Cinder' }, { id: 'frost', name: 'Frost' },
    { id: 'ranger', name: 'Ranger' }, { id: 'blossom', name: 'Blossom' }, { id: 'gilded', name: 'Gilded' }, { id: 'phantom', name: 'Phantom' },
  ] },
  { id: 'shogun', name: 'Shogun', skins: [{ id: 'shogun', name: 'Crimson' }, { id: 'shogun-jade', name: 'Jade' }, { id: 'shogun-snow', name: 'Snow' }] },
  { id: 'orbit', name: 'Orbit', skins: [{ id: 'orbit', name: 'Signal' }, { id: 'orbit-eclipse', name: 'Eclipse' }, { id: 'orbit-mars', name: 'Mars' }] },
  { id: 'vanguard', name: 'Vanguard', skins: [{ id: 'vanguard', name: 'Volt' }, { id: 'vanguard-arctic', name: 'Arctic' }, { id: 'vanguard-stealth', name: 'Stealth' }] },
  { id: 'molten', name: 'Molten', skins: [{ id: 'molten', name: 'Magma' }, { id: 'molten-soul', name: 'Soulfire' }, { id: 'molten-venom', name: 'Venom' }] },
  { id: 'astral', name: 'Astral', skins: [{ id: 'astral', name: 'Nebula' }, { id: 'astral-aurora', name: 'Aurora' }, { id: 'astral-solar', name: 'Solar' }] },
  { id: 'drake', name: 'Drake', skins: [{ id: 'drake', name: 'Emerald' }, { id: 'drake-ruby', name: 'Ruby' }, { id: 'drake-ivory', name: 'Ivory' }] },
  { id: 'kitsune', name: 'Kitsune', skins: [{ id: 'kitsune', name: 'Vermilion' }, { id: 'kitsune-night', name: 'Night' }, { id: 'kitsune-sakura', name: 'Sakura' }] },
  { id: 'clockwork', name: 'Clockwork', skins: [{ id: 'clockwork', name: 'Delft' }, { id: 'clockwork-ruby', name: 'Ruby' }, { id: 'clockwork-onyx', name: 'Onyx' }] },
  { id: 'patches', name: 'Patches', skins: [{ id: 'patches', name: 'Honey' }, { id: 'patches-panda', name: 'Panda' }, { id: 'patches-bubblegum', name: 'Bubblegum' }] },
];
export const SKINS = OUTFITS.flatMap(({ id: outfit, skins }) => skins.map((skin) => ({ ...skin, outfit })));
export const CRESTS = [
  { id: 'wings', name: 'Wings' }, { id: 'horns', name: 'Horns' }, { id: 'plume', name: 'Plume' }, { id: 'fin', name: 'Fin' },
  { id: 'halo', name: 'Halo' }, { id: 'ears', name: 'Ears' }, { id: 'none', name: 'None' },
];
export const SCARVES = [
  { id: 'bands', name: 'Bands' }, { id: 'plain', name: 'Plain' }, { id: 'stripes', name: 'Stripes' },
  { id: 'checks', name: 'Checks' }, { id: 'dots', name: 'Dots' }, { id: 'flame', name: 'Flame' },
];
export const TRAILS = [
  { id: 'streaks', name: 'Streaks' }, { id: 'silk', name: 'Silk' }, { id: 'comet', name: 'Comet' }, { id: 'blaze', name: 'Blaze' }, { id: 'volt', name: 'Volt' },
  { id: 'aurora', name: 'Aurora' }, { id: 'stardust', name: 'Stardust' }, { id: 'petals', name: 'Petals' }, { id: 'bubbles', name: 'Bubbles' }, { id: 'none', name: 'None' },
];
// The colours of a trail. `own` are those the courier wears, src/actors/inks.js has the others.
export const TINTS = [
  { id: 'own', name: 'Matching' }, { id: 'sunset', name: 'Sunset' }, { id: 'ember', name: 'Ember' }, { id: 'gold', name: 'Gold' }, { id: 'meadow', name: 'Meadow' },
  { id: 'lagoon', name: 'Lagoon' }, { id: 'frost', name: 'Frost' }, { id: 'blossom', name: 'Blossom' }, { id: 'midnight', name: 'Midnight' }, { id: 'rainbow', name: 'Rainbow' },
];
// How long a trail hangs in the air.
export const REACHES = [{ id: 'medium', name: 'Medium', seconds: 1.1 }, { id: 'short', name: 'Short', seconds: 0.6 }, { id: 'long', name: 'Long', seconds: 1.7 }];

const worn = new Map(SKINS.map(({ id, outfit }) => [id, outfit]));
export const outfitOf = (skin) => worn.get(skin) ?? OUTFITS[0].id;

const known = (list, id) => (list.some((o) => o.id === id) ? id : list[0].id);

// Raw JSON in, a whole look out. `duo` wears the red and blue of the hooks when flying alone, not the racer's own colour.
export const cleanLook = (raw) => ({
  skin: known(SKINS, raw?.skin), crest: known(CRESTS, raw?.crest), scarf: known(SCARVES, raw?.scarf), duo: raw?.duo !== false,
  trail: known(TRAILS, raw?.trail), tint: known(TINTS, raw?.tint), reach: known(REACHES, raw?.reach),
});
