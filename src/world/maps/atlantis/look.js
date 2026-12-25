import { Color, Group, MathUtils } from 'three';
import { blendMood } from '../../../render/atmosphere.js';
import { shoals } from './shoals.js';
import { mantas } from './mantas.js';
import { City } from './city.js';
import { Fighters } from './fighters.js';
import { Shockwave } from './shockwave.js';
import { Caves } from './caves.js';
import { ocean, shafts } from './ocean.js';

const v = (...n) => Float32Array.from(n);
const mood = {
  sunDir: v(.31,.85,-.426), sun: v(.45,.91,1), sunPower: 3.4,
  zenith: v(.10,.65,.8), mid: v(.014,.24,.37), horizon: v(.005,.088,.17),
  glow: v(.14,.74,.98), glowPower: .26,
  hemiSky: v(.37,.8,1), hemiGround: v(.08,.21,.34), hemiPower: 1.08,
  fogDensity: .005, fogFalloff: .001, fogBase: -100,
  cloudLit: v(1.65,1.5,1.38), cloudShade: v(.41,.51,.68), cloudCover: .4, clouds: 0,
  stars: 0, aurora: 0, cirrus: 0, moon: 0, overcast: 0,
  exposure: 1.06, saturation: 1.1, contrast: 1.07,
  shadowTint: v(.92,.99,1.09), lightTint: v(1.04,1,.96), rays: .62,
};
const deep = { ...mood, horizon: v(.005,.018,.064), mid: v(.014,.052,.15), glowPower:.04, sunPower:1.8 };
const sky = {
  ...mood, sunDir: v(.42,.32,-.849), sun: v(1,.8,.52), sunPower: 5.3,
  zenith: v(.05,.22,.58), mid: v(.23,.54,.88), horizon: v(.91,.74,.55),
  glow: v(1,.62,.27), glowPower: 1.18, hemiSky: v(.51,.69,1), hemiGround: v(.32,.53,.58),
  fogDensity: .0008, cirrus: .51, exposure:.92,
};

// The air `y` metres over the water: clear above it, and darker the deeper you are. `step` counts the shades.
export function airAt(y) {
  const step = Math.round(60 * (MathUtils.smoothstep(y, -3, 8) - MathUtils.smoothstep(-y, 115, 230)));
  return { step, mood: () => blendMood(mood, step < 0 ? deep : sky, Math.abs(step) / 60) };
}

class Atlantis {
  constructor(level, atmosphere) {
    this.root = new Group();
    this.fx = new Group();
    this.atmosphere = atmosphere;
    this.waterline = level.course.waterline;
    this.city = new City(level);
    this.fighters = new Fighters(level.course.clash.center);
    this.wave = new Shockwave(level.course.clash);
    this.root.add(this.fighters.root);
    this.fx.add(this.wave.root);
    this.caves = new Caves(level);
    this.sea = ocean();
    this.fish = shoals(level.track);
    this.mantas = mantas(level.rides.length);
    this.root.add(this.mantas);
    this.beams = shafts(level.track);
    this.root.add(this.city.root, this.caves.root, this.sea, this.fish);
    this.fx.add(this.beams);
  }

  setQuality(q) {
    this.beams.visible = !q.flat;
    this.city.setQuality(q);
    this.caves.setQuality(q);
    this.fighters.setQuality(q);
    this.sea.setQuality(q);
    this.fish.setQuality(q);
  }

  update(dt, time, run, camera, pipeline) {
    const eye = camera.position;
    const age = run.time - (run.clash?.at ?? Infinity);
    this.city.update(eye, time, age, camera);
    this.mantas.updateSchool(run);
    this.fighters.root.visible = Math.abs(eye.z - this.fighters.root.position.z) < (this.fighters.reach ?? 570);
    if (this.fighters.root.visible) this.fighters.update(age, time);
    this.wave.update(age);
    this.caves.update(eye, time, camera);
    this.sea.material.depthWrite = eye.y >= this.waterline;
    this.sea.position.set(eye.x, this.waterline, eye.z);
    this.fish.visible = eye.y < this.waterline && (eye.z > -1500 || eye.z < -2450);
    if (this.fish.visible) this.fish.update(eye);
    this.fx.visible = eye.y < this.waterline;

    // Follow the camera even during a replay, a respawn or the podium shot.
    const y = eye.y - this.waterline;
    const { step: light, mood: air } = airAt(y);
    if (light !== this.light) {
      const next = air();
      const daylight = y >= 0;
      this.atmosphere?.setMood(next, { environment: this.daylight !== daylight });
      pipeline.setMood(next);
      this.light = light;
      this.daylight = daylight;
    }
  }

  dispose() {
    this.city.dispose();
    this.mantas.dispose();
    this.mantas.geometry.dispose();
    this.mantas.material.dispose();
    this.fighters.dispose();
    this.caves.dispose();
    this.fish.geometry.dispose();
    this.fish.disposeMaterials?.();
    this.sea.geometry.dispose();
    this.sea.disposeMaterials();
  }
}

const c = hex => new Color(hex);
export default {
  mood,
  palette: {
    grassA: c(0x4a9377), grassB: c(0x90cc89), rockA: c(0x183955), rockB: c(0x2c5c69), rockC: c(0x476477), dirt: c(0xd6c1a7),
    marble: c(0xe9efea), marbleDark: c(0x326779), leafA: c(0x469880), leafB: c(0x287a67), pine: c(0x32756a), glow: c(0x52ebff),
    snow: 0, grass: 0, treeDensity: 0, foliage: 'round',
  },
  drift: { count: 1100, box: [84,48,84], size: [.045,.026], fall: [-.7,-1.6,1.2], tint: [.78,1.6,1.8], streak: .25, spin: .5, alpha: .65 },
  createDecor: (level, atmosphere) => new Atlantis(level, atmosphere),
};
