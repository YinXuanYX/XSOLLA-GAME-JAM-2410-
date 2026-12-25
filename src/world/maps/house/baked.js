import * as THREE from 'three';
import { Pass } from '../../../render/pass.js';

// The light of the house, path traced once by tools/house-light.mjs and shipped as two pictures. On the graphics card they are
// one: light from all around in the colours, and how much sun gets there in the last channel.
export const FILES = [new URL('./light.webp', import.meta.url).href, new URL('./sun.webp', import.meta.url).href];
const JOIN = 'varying vec2 vUv; uniform sampler2D tLight, tSun; void main() { gl_FragColor = vec4(texture2D(tLight, vUv).rgb, texture2D(tSun, vUv).r); }';
const PLAIN = { imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' };

// Both of them, unpacked away from the page so that it never has to wait, and cut into `n` strips, because a whole one takes
// the page 4 ms to send. Gives a list of strips, each with its piece of either picture.
export async function fetchLight(n = 1) {
  const whole = await Promise.all(FILES.map((url) => new THREE.ImageBitmapLoader().setOptions(PLAIN).loadAsync(url)));
  if (n === 1) return [whole];
  const [{ width, height }] = whole, rows = Math.ceil(height / n), strips = await Promise.all(Array.from({ length: n }, (_, i) => Promise.all(whole.map((image) => createImageBitmap(image, 0, i * rows, width, Math.min(rows, height - i * rows), PLAIN)))));
  for (const image of whole) image.close();
  return strips;
}

// Joins them in the target `baked`, a strip a step.
export function* strokes(renderer, baked, strips) {
  const join = new Pass(JOIN, { tLight: null, tSun: null }), { tLight, tSun } = join.uniforms; let row = 0;
  yield [join.material];
  for (const pair of strips) {
    const was = renderer.getRenderTarget(), { width, height } = pair[0], [a, b] = pair.map((image) => Object.assign(new THREE.Texture(image), { flipY: false, generateMipmaps: false, minFilter: THREE.LinearFilter, needsUpdate: true }));
    tLight.value = a; tSun.value = b; baked.viewport.set(0, row, width, height); join.render(renderer, baked); renderer.setRenderTarget(was);
    a.dispose(); b.dispose(); for (const image of pair) image.close(); row += height;
    yield;
  }
  baked.viewport.set(0, 0, baked.width, baked.height); join.material.dispose();
}
