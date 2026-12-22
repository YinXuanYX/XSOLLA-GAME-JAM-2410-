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

export function target(w, h, options = {}) {
  return new THREE.WebGLRenderTarget(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)), {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
    depthBuffer: false, generateMipmaps: false, ...options,
  });
}
