import { CubeCamera } from 'three';

// A picture all round from the place `at`, one side a step for whoever cannot wait. `within` gets to draw each side, and can
// set things up for it and put them back.
export function* allRound(renderer, scene, cube, at, near, far, within = (draw) => draw()) {
  const camera = new CubeCamera(near, far, cube), { texture } = cube, small = texture.generateMipmaps;
  camera.position.copy(at); camera.coordinateSystem = renderer.coordinateSystem; camera.updateCoordinateSystem(); camera.updateMatrixWorld(true);
  for (const [side, eye] of camera.children.entries()) {
    const was = renderer.getRenderTarget();
    // The smaller copies are made of all six sides at once.
    texture.generateMipmaps = small && side === 5;
    within(() => { renderer.setRenderTarget(cube, side); renderer.clear(); renderer.render(scene, eye); }); renderer.setRenderTarget(was); texture.generateMipmaps = small;
    yield;
  }
}
