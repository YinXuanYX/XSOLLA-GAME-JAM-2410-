import { Group, Mesh, PlaneGeometry, Vector3, Vector4 } from 'three';
import { made } from '../../core/made.js';
import { ATMOS } from '../../render/atmosphere.js';
import { surface } from '../../render/surfaces.js';
import { City } from '../maps/atlantis/city.js';
import { Caves } from '../maps/atlantis/caves.js';
import { airAt } from '../maps/atlantis/look.js';
import { ocean, shafts } from '../maps/atlantis/ocean.js';
import { shoals } from '../maps/atlantis/shoals.js';
import { Vents } from '../maps/caldera/breath.js';
import { basin, far as farPeaks, plainly, pour, shine, torches } from '../maps/caldera/decor.js';
import { LAVA, bakeSteps, brushes } from '../maps/caldera/lava.js';
import { Lite as LiteCaldera } from '../maps/caldera/lite.js';
import { EmberSky, puffs } from '../maps/caldera/sky.js';
import { Crater, VENT } from '../maps/caldera/wall.js';
import { Lite as LiteCandy } from '../maps/candy/lite.js';
import { Sky as CandySky } from '../maps/candy/sky.js';
import { candy } from '../maps/candy/surfaces.js';
import { lightLand } from '../maps/canyon/daylight.js';
import { SKYLINE, farButtes, farPlaces } from '../maps/canyon/distance.js';
import { LiteLand, PLANTS, ROCK, sorted } from '../maps/canyon/lite.js';
import { mesaTop } from '../maps/canyon/mesa.js';
import { River } from '../maps/canyon/river.js';
import { Pack, ROCKS, TONE, dress, sow as sowCanyon } from '../maps/canyon/scrub.js';
import { insideShip } from '../maps/cosmos/decor.js';
import { lampsOf } from '../maps/cosmos/kit.js';
import { Lite as LiteSpace } from '../maps/cosmos/lite.js';
import { Heavens } from '../maps/cosmos/sky.js';
import { hullMaterial, setLamps } from '../maps/cosmos/surfaces.js';
import { chartTexture, drawChart, lightChart, sampleChart } from '../maps/lagoon/chart.js';
import { Horizon } from '../maps/lagoon/distance.js';
import { Spray } from '../maps/lagoon/engine.js';
import { Jungle, sow } from '../maps/lagoon/jungle.js';
import { Lite as LiteBay } from '../maps/lagoon/lite.js';
import { seafloor } from '../maps/lagoon/seafloor.js';
import { beachPlants, figCrown } from '../maps/lagoon/shore.js';
import { CloudDome } from '../maps/lagoon/sky.js';
import { Water } from '../maps/lagoon/water.js';
import { FullCity, PhoneCity, stockOf } from '../maps/skyline/decor.js';
import { clock, clockBrushes } from './clock.js';
import { home, homeBrushes } from './home.js';
import { Glows, LightVolume } from '../maps/skyline/glows.js';

// What a map draws besides its pieces, put together from its own parts. Rides, vents and the like stay at home, because
// a chase has no rules for them. Each is built in small steps, so that it can be done while you fly: a step ends at a
// `yield`. A part says what it adds to which layer (`scene` is solid, `under` is water that the storm hangs over and `fx`
// is light), and may have `paint(renderer)`, again in steps, `wear()` for when it comes on, `update(now)` and `dispose()`.
const HOLE = new Vector3(0.46, 0.66, -0.76).normalize(), WIDE = [5000, 6000, 0];

// A long list of [kind, matrix elements] as one block.
function pack(list) {
  const kinds = [...new Set(list.map(([kind]) => kind))], at = new Float32Array(list.length * 16);
  list.forEach(([, e], i) => at.set(e, i * 16));
  return { kinds, which: Uint8Array.from(list, ([kind]) => kinds.indexOf(kind)), at };
}
// How many strips a sky is painted in for each one it usually takes. Phones get by far the finest.
const fine = (q) => (q.light ? 64 : 8);

// A sky that paints itself once.
const dome = (place, sky, q) => { sky.setQuality(q); return place.add({ scene: sky.root, paint: (renderer) => sky.strokes(renderer, place.mood, fine(q)), update: ({ eye }) => sky.update(eye), dispose: () => sky.dispose() }); };

// The brushes that maps paint with, by biome. A phone builds one shader after the other and stands still meanwhile, so it
// does that before you start.
export const BRUSHES = {
  clock: clockBrushes, home: homeBrushes,
  ember: (q) => [...Object.values(brushes(Boolean(q.light))), ...(q.light ? Object.values(new EmberSky(VENT, HOLE).brushes()) : [])].map(({ material }) => material),
  tide: () => CloudDome.brushes(),
  gorge: (q) => [...CloudDome.brushes(SKYLINE), ...(q.light ? [River.brush({ ...ATMOS, uFronts: { value: new Vector4() }, uDepth: { value: 0 }, tChart: { value: null } })] : [])],
  cosmos: (q) => Heavens.brushes(q),
  candy: (q) => { const sky = new CandySky(); sky.setQuality(q); return sky.brushes; },
};

export const SIGHTS = {
  clock, home,
  *ember(place, q) {
    const own = yield* place.whole();
    yield;
    const falls = pour(own);
    falls.setQuality(q);
    place.add({ scene: falls.mesh, dispose: () => falls.dispose() });
    yield;
    const lake = basin(own, falls), sky = new EmberSky(VENT, HOLE), lights = torches(falls);
    if (q.light) puffs();
    lake.setQuality(q);
    sky.setQuality(q);
    yield;
    const land = q.light ? new LiteCaldera(plainly(own, falls, () => new Vents(own).cones)) : new Crater(farPeaks(own));
    yield;
    place.range = q.light ? null : WIDE;
    let undo = null;
    place.add({
      scene: new Group().add(lake.mesh, sky.mesh, sky.card, land.root),
      *paint(renderer) {
        const brush = brushes(Boolean(q.light)), two = q.light ? sky.brushes() : {};
        yield [...Object.values(brush), ...Object.values(two)].map(({ material }) => material);
        undo = yield* bakeSteps(renderer, Boolean(q.light), brush, fine(q));
        for (const { material } of Object.values(brush)) material.dispose();
        if (q.light) yield* sky.strokes(renderer, two, fine(q));
        for (const { material } of Object.values(two)) material.dispose();
      },
      wear() { LAVA.uRage.value = LAVA.uAbove.value = 0; },
      update({ dt, time, eye }) {
        sky.update(dt, eye);
        lake.uniforms.uBreath.value = time;
        if (q.light) land.update(eye.position); else shine(lights, time, eye.position);
      },
      dispose() { undo?.(); for (const part of [lake, sky, land]) part.dispose(); LAVA.uFirePower.value.fill(0); },
    });
  },

  *tide(place, q) {
    const own = yield* place.whole();
    yield;
    const chart = made('bay chart', () => drawChart(own));
    place.floor = 0;
    yield;
    const lit = made('bay light', () => lightChart(chart, place.mood.sunDir));
    yield;
    const sky = new CloudDome(), spray = new Spray(), plants = () => sow(own.placements, [...beachPlants(), ...figCrown()]);
    dome(place, sky, q);
    spray.setQuality(q);
    place.add({ fx: spray.root, update: ({ dt, run }) => spray.update(dt, run, sampleChart(chart, chart.depth, run.flight.position.x, run.flight.position.z)), dispose: () => spray.dispose() });
    yield;
    if (q.light) {
      const bay = new LiteBay(own, chart, lit, plants);
      bay.setQuality(q);
      place.add({ scene: bay.root, under: bay.fx, update: ({ eye }) => bay.update(eye.position), dispose: () => bay.dispose() });
      return;
    }
    const floor = seafloor(chart);
    yield;
    const water = new Water(chartTexture(chart, lit)), horizon = new Horizon();
    water.setQuality(q);
    yield;
    const close = yield* place.near(made('chase bay plants', () => pack(plants())), 620), distant = yield* place.near(made('chase bay far plants', () => pack(sow(horizon.planted))), 620), jungle = new Jungle(close.concat(distant), { slow: true });
    yield* jungle.planting;
    jungle.setQuality(q);
    yield;
    place.add({ scene: new Group().add(floor, horizon.root), under: water.mesh, update: ({ eye, pipeline }) => water.update(eye, pipeline, sky.texture, spray), dispose() { for (const mesh of floor.children) mesh.geometry.dispose(); water.dispose(); horizon.dispose(); } });
    place.add({ scene: jungle.root, update: ({ eye, shadow }) => horizon.update(jungle.update(eye, shadow)), dispose: () => jungle.dispose() });
  },

  *gorge(place, q) {
    const own = yield* place.whole();
    yield;
    lightLand(own.placements);
    yield;
    const sky = new CloudDome(SKYLINE), river = new River(own), wild = own.waves[0]?.from ?? Infinity;
    dome(place, sky, q);
    river.setQuality(q);
    yield;
    // Where the flood runs on its own map it runs here too, its crest always a little ahead of you.
    place.add({ under: river.root, update({ run, eye, pipeline }) { river.update(run, eye, pipeline, sky.texture); river.fronts.set(run.s > wild - 60 ? run.s + 85 : -1e6, -1e6, -1e6, -1e6); }, dispose: () => river.dispose() });
    if (q.light) {
      const land = new LiteLand(own, farPlaces());
      land.setQuality(q);
      place.add({ scene: land.root, dispose: () => land.dispose() });
      yield;
      for (const [list, shapes, kind] of [[made('chase canyon plants light', () => pack(sorted(sowCanyon().plants))), PLANTS, 'enamel'], [made('chase canyon stones light', () => pack(sorted(sowCanyon().stones, 'rock'))), ROCK, 'sandstone']]) {
        const cover = new Pack(yield* place.near(list, 300), shapes, kind, (p) => ({ reach: kind === 'enamel' ? (p.flat ? 170 : 230) : 110, share: p.flat ? 0.10 : 0.22 }));
        cover.setQuality(q);
        place.add({ scene: cover.root, update: ({ eye }) => cover.update(eye), dispose: () => cover.dispose() });
        yield;
      }
      return;
    }
    const mesa = new Mesh(mesaTop(), surface('sandstone')), lake = new Mesh(new PlaneGeometry(7600, 4200, 12, 8).rotateX(-Math.PI / 2).translate(-400, -0.7, 2350), surface('lake')), far = farButtes();
    place.add({ scene: new Group().add(mesa, lake, ...far), dispose() { lake.geometry.dispose(); for (const mesh of far) mesh.dispose(); } });
    yield;
    const stones = made('chase canyon stones', () => pack(sowCanyon().stones)), plants = made('chase canyon plants', () => pack(sowCanyon().plants)), scree = new Pack(yield* place.near(stones, 380), ROCKS, 'sandstone', (p) => ({ reach: p.grass < 1 ? 190 : 300, share: 1 }));
    scree.setQuality(q);
    place.add({ scene: scree.root, update: ({ eye }) => scree.update(eye), dispose: () => scree.dispose() });
    yield;
    const jungle = new Jungle(yield* place.near(plants, 620), { tone: TONE, dress, rooms: false, slow: true });
    yield* jungle.planting;
    jungle.setQuality(q);
    place.add({ scene: jungle.root, update: ({ eye, shadow }) => jungle.update(eye, shadow), dispose: () => jungle.dispose() });
  },

  *cosmos(place, q) {
    const own = yield* place.whole();
    yield;
    const heavens = new Heavens();
    heavens.setQuality(q);
    place.range = q.light ? null : WIDE;
    place.add({ scene: heavens.dome, fx: heavens.stars, paint: (renderer) => heavens.strokes(renderer, fine(q)), update: ({ eye, pipeline }) => heavens.update(eye, pipeline), dispose: () => heavens.dispose() });
    yield;
    if (q.light) {
      const map = new LiteSpace(own);
      map.setQuality(q);
      place.add({ scene: map.root, fx: map.fx, update: ({ eye }) => map.update(eye, insideShip(eye.position)), dispose: () => map.dispose() });
      return;
    }
    hullMaterial();
    const { lamps, volume } = made('chase lamps', () => { const lamps = lampsOf(place.lampsOfMap()); return { lamps, volume: new LightVolume(lamps, own.track.at(own.track.length / 2)).uniforms() }; });
    yield;
    const glows = new Glows(lamps);
    glows.setQuality(q);
    glows.uniforms.uReach.value = 2600;
    place.add({ fx: glows.mesh, wear: () => setLamps(volume), dispose() { glows.dispose(); volume.tLight.value.dispose(); } });
  },

  *candy(place, q) {
    const sky = new CandySky();
    sky.setQuality(q);
    candy('candy', true);
    place.add({ scene: sky.root, paint: (renderer) => sky.strokes(renderer, q.light ? 32 : 8), update: ({ dt, time, run, eye, pipeline }) => sky.update(dt, time, run, eye, pipeline), dispose: () => sky.dispose() });
    yield;
    if (q.light) {
      const map = new LiteCandy(yield* place.whole());
      map.setQuality(q);
      place.add({ scene: map.root, fx: map.fx, update: ({ eye }) => map.update(eye), dispose: () => map.dispose() });
      return;
    }
    const at = new Vector3(), glows = new Glows(Float32Array.from(place.lampsOfMap().flatMap(([m, [x, y, z, size, ...rest]]) => [...at.set(x, y, z).applyMatrix4(m).toArray(), size * m.getMaxScaleOnAxis(), ...rest])));
    glows.setQuality(q);
    place.add({ fx: glows.mesh, dispose: () => glows.dispose() });
  },

  *neon(place, q) {
    const own = yield* place.whole();
    yield;
    const stock = stockOf(own);
    yield;
    const city = q.light ? new PhoneCity(own, stock) : new FullCity(own, stock);
    city.setQuality(q);
    place.add({ scene: city.root, fx: city.fx, update: ({ eye, pipeline }) => city.update(eye, pipeline), dispose: () => city.dispose() });
  },

  *atlantis(place, q) {
    const own = yield* place.whole();
    yield;
    const city = new City(own);
    yield;
    city.setQuality(q);
    yield;
    const caves = new Caves(own);
    caves.setQuality(q);
    yield;
    const sea = ocean(), fish = shoals(own.track), beams = shafts(own.track), line = own.course.waterline;
    sea.setQuality(q);
    fish.setQuality(q);
    beams.visible = !q.flat;
    place.floor = line;
    // Its air changes at the waterline.
    place.airAt = (y) => airAt(y - line);
    place.add({
      scene: new Group().add(city.root, caves.root, fish), under: sea, fx: beams,
      update({ time, eye }) {
        const { position: p } = eye, wet = p.y < line;
        city.update(p, time, -1, eye);
        caves.update(p, time, eye);
        sea.material.depthWrite = !wet;
        sea.position.set(p.x, line, p.z);
        fish.visible = wet;
        if (wet) fish.update(p);
        beams.visible = wet && !q.flat;
      },
      dispose() { city.dispose(); caves.dispose(); for (const mesh of [sea, fish, beams]) mesh.geometry.dispose(); sea.disposeMaterials(); fish.disposeMaterials(); beams.material.dispose(); },
    });
  },
};
