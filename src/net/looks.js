// What a courier can wear, and what they leave behind in the air. The game and the server share this file, so it imports nothing.
// Ids are saved and sent, so an id never changes its meaning. The first of each list is what everyone starts with.
// An outfit is a body of its own: a helmet, a back, what it is made of. Each comes in a few colours, and every one of
// those is a skin. `crest` is the name of the crest that comes with it, which has the id `wings` on every outfit.
// Only items with a price require ownership.
export const OUTFITS = [
  { id: 'courier', name: 'Courier', line: 'The coat that started it all.', crest: 'Wings', skins: [
    { id: 'courier', name: 'Classic' }, { id: 'midnight', name: 'Midnight' }, { id: 'cinder', name: 'Cinder' }, { id: 'frost', name: 'Frost' },
    { id: 'ranger', name: 'Ranger' }, { id: 'blossom', name: 'Blossom' }, { id: 'gilded', name: 'Gilded' }, { id: 'phantom', name: 'Phantom' },
    { id: 'sugar', name: 'Sugar Rush', rarity: 'rare', price: 600, line: 'Spun sugar and mint piping. Do not lick.' },
    { id: 'cyberneon', name: 'Cyberneon', rarity: 'epic', price: 1100, line: 'Black glass by day. A street sign by night.' },
    { id: 'abyssal', name: 'Abyssal', rarity: 'epic', price: 1100, line: 'Something down there lit a lamp.' },
    { id: 'obsidian', name: 'Obsidian', rarity: 'legendary', price: 1900, line: 'Cut from a throne. The gold came with it.' },
    { id: 'solaris', name: 'Solaris', rarity: 'legendary', price: 2200, line: 'For whoever flew too close and came back.' },
    { id: 'prismatic', name: 'Prismatic', rarity: 'legendary', price: 2400, line: 'No two people agree on the colour.' },
  ] },
  { id: 'shogun', name: 'Shogun', line: 'Lacquer, silk and two crossed swords.', crest: 'Crescent', skins: [{ id: 'shogun', name: 'Crimson' }, { id: 'shogun-jade', name: 'Jade' }, { id: 'shogun-snow', name: 'Snow' }] },
  { id: 'orbit', name: 'Orbit', line: 'Back from space, but not quite down yet.', crest: 'Lamps', skins: [{ id: 'orbit', name: 'Signal' }, { id: 'orbit-eclipse', name: 'Eclipse' }, { id: 'orbit-mars', name: 'Mars' }] },
  { id: 'vanguard', name: 'Vanguard', line: 'Armour that was built to race.', crest: 'V-fin', skins: [{ id: 'vanguard', name: 'Volt' }, { id: 'vanguard-arctic', name: 'Arctic' }, { id: 'vanguard-stealth', name: 'Stealth' }] },
  { id: 'molten', name: 'Molten', line: 'Rock on the outside, lava on the inside.', crest: 'Fire crown', skins: [{ id: 'molten', name: 'Magma' }, { id: 'molten-soul', name: 'Soulfire' }, { id: 'molten-venom', name: 'Venom' }] },
  { id: 'astral', name: 'Astral', line: 'A robe cut from the night sky.', crest: 'Star crown', skins: [{ id: 'astral', name: 'Nebula' }, { id: 'astral-aurora', name: 'Aurora' }, { id: 'astral-solar', name: 'Solar' }] },
  { id: 'drake', name: 'Drake', line: 'Half a knight, half a dragon.', crest: 'Dragon horns', skins: [{ id: 'drake', name: 'Emerald' }, { id: 'drake-ruby', name: 'Ruby' }, { id: 'drake-ivory', name: 'Ivory' }] },
  { id: 'kitsune', name: 'Kitsune', line: 'A painted mask and a fan of tails.', crest: 'Fox ears', skins: [{ id: 'kitsune', name: 'Vermilion' }, { id: 'kitsune-night', name: 'Night' }, { id: 'kitsune-sakura', name: 'Sakura' }] },
  { id: 'clockwork', name: 'Clockwork', line: 'Porcelain, brass and a key in the back.', crest: 'Dial', skins: [{ id: 'clockwork', name: 'Delft' }, { id: 'clockwork-ruby', name: 'Ruby' }, { id: 'clockwork-onyx', name: 'Onyx' }] },
  { id: 'patches', name: 'Patches', line: 'Stuffed, stitched and much loved.', crest: 'Propeller', skins: [{ id: 'patches', name: 'Honey' }, { id: 'patches-panda', name: 'Panda' }, { id: 'patches-bubblegum', name: 'Bubblegum' }] },
];
export const SKINS = OUTFITS.flatMap(({ id: outfit, skins }) => skins.map((skin) => ({ ...skin, outfit })));
export const CRESTS = [
  { id: 'wings', name: 'Wings' }, { id: 'horns', name: 'Horns' }, { id: 'plume', name: 'Plume' }, { id: 'fin', name: 'Fin' },
  { id: 'halo', name: 'Halo' }, { id: 'ears', name: 'Ears' }, { id: 'none', name: 'None' },
  { id: 'antlers', name: 'Antlers', rarity: 'rare', price: 500, line: 'Grown from carbon. Lit at the tips.' },
  { id: 'dragon', name: 'Dragon', rarity: 'epic', price: 900, line: 'Two horns, a row of spines and a bad temper.' },
  { id: 'valkyrie', name: 'Valkyrie', rarity: 'epic', price: 1000, line: 'Six blades of a wing, raised for the charge.' },
  { id: 'starlight', name: 'Starlight', rarity: 'legendary', price: 1800, line: 'A crown of cut light with a star of its own.' },
];
export const SCARVES = [
  { id: 'bands', name: 'Bands' }, { id: 'plain', name: 'Plain' }, { id: 'stripes', name: 'Stripes' },
  { id: 'checks', name: 'Checks' }, { id: 'dots', name: 'Dots' }, { id: 'flame', name: 'Flame' },
  { id: 'chevrons', name: 'Chevrons', rarity: 'standard', price: 250, line: 'Arrows, in case you forget the way.' },
  { id: 'lightning', name: 'Lightning', rarity: 'rare', price: 450, line: 'One bolt, from end to end.' },
  { id: 'starfield', name: 'Starfield', rarity: 'epic', price: 850, line: 'A night sky that never holds still.' },
  { id: 'prism', name: 'Prism', rarity: 'epic', price: 950, line: 'White thread goes in. Every colour comes out.' },
];
// What the wrists leave in the air at speed.
export const VAPOURS = [
  { id: 'vapour', name: 'Vapour' },
  { id: 'ember', name: 'Embers', rarity: 'standard', price: 300, line: 'You leave the air a little burnt.' },
  { id: 'neon', name: 'Neon', rarity: 'rare', price: 550, line: 'Two tubes of light and a faint hum.' },
  { id: 'aurora', name: 'Aurora', rarity: 'epic', price: 900, line: 'A curtain of the north, cut to size.' },
  { id: 'stardust', name: 'Stardust', rarity: 'legendary', price: 1800, line: 'Somebody will have to sweep that up.' },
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
// `vapour` is only there when it is not the plain one, so looks from before there were any are still the same.
export function cleanLook(raw) {
  const vapour = known(VAPOURS, raw?.vapour);
  return {
    skin: known(SKINS, raw?.skin), crest: known(CRESTS, raw?.crest), scarf: known(SCARVES, raw?.scarf), duo: raw?.duo !== false,
    trail: known(TRAILS, raw?.trail), tint: known(TINTS, raw?.tint), reach: known(REACHES, raw?.reach),
    ...(vapour !== VAPOURS[0].id && { vapour }),
  };
}
export const vapourOf = (look) => look?.vapour ?? VAPOURS[0].id;
