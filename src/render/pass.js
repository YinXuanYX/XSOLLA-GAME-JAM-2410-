import * as THREE from 'three';

const quad = new THREE.Mesh(new THREE.BufferGeometry());
quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
quad.frustumCulled = false;
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class Pass {
  constructor(fragmentShader, uniforms = {}, options = {}) {
    this.uniforms = Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, v && typeof v === 'object' && 'value' in v ? v : { value: v }]));
    this.material = new THREE.ShaderMaterial({
      vertexShader: VERT, fragmentShader, uniforms: this.uniforms,
      depthTest: false, depthWrite: false, fog: false, toneMapped: false, ...options,
    });
  }

  render(renderer, target) {
    quad.material = this.material;
    renderer.setRenderTarget(target);
    renderer.render(quad, camera);
  }
}

// Passes side by side, to make them ready before the first picture.
export function rack(passes) {
  const group = new THREE.Group();
  for (const { material } of passes) group.add(new THREE.Mesh(quad.geometry, material));
  return group;
}

// The shadow pass draws things with other materials, set up like this. One stand-in for each kind of thing below `roots`
// that can cast a shadow makes those ready as well.
const depths = new Map();
const TURNED = { [THREE.FrontSide]: THREE.BackSide, [THREE.BackSide]: THREE.FrontSide, [THREE.DoubleSide]: THREE.DoubleSide };
export function casters(roots) {
  const group = new THREE.Group(), kinds = new Set();
  for (const root of roots) root.traverse((o) => {
    const { material, customDepthMaterial: own } = o;
    if (!o.isMesh || !(o.castShadow || own) || !material || Array.isArray(material)) return;
    const { map, alphaMap, alphaTest, shadowSide } = material, side = shadowSide ?? TURNED[material.side];
    const look = [own?.uuid, side, map?.uuid, alphaMap?.uuid, alphaTest].join(), kind = [look, o.isInstancedMesh, o.isSkinnedMesh, !!o.geometry.morphAttributes.position].join();
    if (kinds.has(kind)) return;
    kinds.add(kind);
    if (!own && !depths.has(look)) depths.set(look, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
    group.children.push(Object.create(o, { material: { value: Object.assign(own ?? depths.get(look), { map, alphaMap, alphaTest, side }) }, children: { value: [] } }));
  });
  return group;
}

export function target(w, h, options = {}) {
  return new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false, ...options,
  });
}
