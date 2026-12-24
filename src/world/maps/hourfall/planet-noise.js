export const NOISE = /* glsl */ `
float h3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
float fbm(vec3 p, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < 9; i++) { if (i >= n) break; s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
float ridge(vec3 p, int n) { float s = 0.0, a = 0.5; for (int i = 0; i < 8; i++) { if (i >= n) break; float v = 1.0 - abs(vn(p) * 2.0 - 1.0); s += a * v * v; p = p * 2.07 + 9.7; a *= 0.5; } return s; }`;
