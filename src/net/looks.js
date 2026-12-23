// What a courier can wear. The game and the server share this file, so it imports nothing.
// Ids are saved and sent, so an id never changes its meaning. The first of each list is what everyone starts with.
export const SKINS = [
  { id: 'courier', name: 'Courier' }, { id: 'midnight', name: 'Midnight' }, { id: 'cinder', name: 'Cinder' }, { id: 'frost', name: 'Frost' },
  { id: 'ranger', name: 'Ranger' }, { id: 'blossom', name: 'Blossom' }, { id: 'gilded', name: 'Gilded' }, { id: 'phantom', name: 'Phantom' },
];
export const CRESTS = [
  { id: 'wings', name: 'Wings' }, { id: 'horns', name: 'Horns' }, { id: 'plume', name: 'Plume' }, { id: 'fin', name: 'Fin' },
  { id: 'halo', name: 'Halo' }, { id: 'ears', name: 'Ears' }, { id: 'none', name: 'None' },
];
export const SCARVES = [
  { id: 'bands', name: 'Bands' }, { id: 'plain', name: 'Plain' }, { id: 'stripes', name: 'Stripes' },
  { id: 'checks', name: 'Checks' }, { id: 'dots', name: 'Dots' }, { id: 'flame', name: 'Flame' },
];

const known = (list, id) => (list.some((o) => o.id === id) ? id : list[0].id);

// Raw JSON in, a whole look out. `duo` wears the red and blue of the hooks when flying alone, not the racer's own colour.
export const cleanLook = (raw) => ({ skin: known(SKINS, raw?.skin), crest: known(CRESTS, raw?.crest), scarf: known(SCARVES, raw?.scarf), duo: raw?.duo !== false });
