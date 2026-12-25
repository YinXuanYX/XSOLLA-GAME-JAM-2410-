// What a courier's things are made of. Every part names one of these in its paint, and the shader works out the threads,
// scratches or scales from where on the part a pixel lies. `cell` is the size of one thread, scale or stitch in metres,
// across and along. Without it the pattern only follows the rest pose. `twist` in a paint, 0 to 0.95, bends the look of it.
const FABRICS = {
  plain: {},
  cloth: { cell: [0.0046, 0.0046] },      // twist: from canvas to a twill
  knit: { cell: [0.0105, 0.0085] },       // wool, in rows of little arrows
  leather: {},
  strap: { cell: [Infinity, 0.012] },     // leather with a row of stitches down both sides. What strap() makes gets it by itself
  metal: {},                              // twist: how hammered it is
  lacquer: {},                            // twist: how dull
  cord: { cell: [0.0115, 0.0105] },       // silk braids side by side, running along the part
  scales: { cell: [0.03, 0.022] },        // points down the part. twist: from round to pointed
  lava: {},                               // twist: how far it has cooled
  cosmos: {},                             // a window on a sky full of stars
  fur: { cell: [0.03, 0.03] },            // lies along the part
  filigree: { cell: [0.052, 0.052] },     // scrolls of the second glow colour, inlaid in metal. twist: tone on tone
  panels: { cell: [0.075, 0.075] },       // painted plating with seams and vents
  suit: { cell: [0.05, 0.036] },          // quilted pressure suit. twist: how flat
  porcelain: { cell: [0.075, 0.075] },    // glazed, with gold in its cracks. twist: how much of it is painted with flowers
  plush: {},
  glass: {},
  energy: { cell: [Infinity, 0.09] },     // light that runs along the part
  flame: { cell: [Infinity, Infinity] },  // burns out from one end of the part to the other
  membrane: {},
  horn: { cell: [0.03, 0.016] },
  feather: { cell: [Infinity, 0.0085] },
};
export const FABS = Object.fromEntries(Object.entries(FABRICS).map(([name, more], id) => [name, { id, ...more }]));
const IDS = Object.values(FABS).map(({ id }, i) => `#define ${Object.keys(FABS)[i].toUpperCase()} ${id}`).join('\n');

// Patterns that hang on `cell` mean nothing once a rough copy has merged its points. These still work there.
export const FREE = new Set(Object.values(FABS).filter(({ cell }) => !cell).map(({ id }) => id));

// tGrain is the noise that the whole world is made of: broad clouds in r, distance to the nearest crack in g, fine grain in
// b, streaks in a.
export const FABRIC_GLSL = /* glsl */ `
  ${IDS}
  #define TAU 6.2831853
  #define SCORE(p) vec2((p).y * 2.1 + (p).x * 0.9, ((p).x + (p).z) * 3.3 + (p).y * 1.1)
  uniform sampler2D tGrain;
  uniform float uTick;
  uniform vec3 uFx[2];
  varying vec4 vFab;
  varying vec3 vRestN;

  // The noise is laid on from three sides, and lay says how much from each. ax and ay are what p gains from one pixel to the
  // next, and qx and qy the same for q, because a branch cannot work that out by itself.
  vec3 lay, ax, ay;
  vec2 qx, qy;
  vec4 grain(vec3 p, float s) {
    return textureGrad(tGrain, p.zy * s, ax.zy * s, ay.zy * s) * lay.x + textureGrad(tGrain, p.xz * s + 0.37, ax.xz * s, ay.xz * s) * lay.y
      + textureGrad(tGrain, p.xy * s + 0.71, ax.xy * s, ay.xy * s) * lay.z;
  }
  vec4 along(vec2 q, vec2 s, float o) { return textureGrad(tGrain, (q * s + o).yx, (qx * s).yx, (qy * s).yx); }
  float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float bulge(float x) { x = 2.0 * x - 1.0; return sqrt(max(0.0, 1.0 - x * x)); }
  float near(float d, float size, float e) { return smoothstep(size + e, size - e, d); }

  // A scroll in each cell, turning the other way in the next one, with a bud where four of them meet.
  float scroll(vec2 q, float e) {
    vec2 id = floor(q), c = fract(q) - 0.5;
    if (mod(id.x + id.y, 2.0) > 0.5) c.x = -c.x;
    float r = length(c), a = atan(c.y, c.x) / TAU, arm = abs(fract(log2(r + 0.02) * 0.62 - a) - 0.5);
    float line = near((0.5 - arm) * r * 1.9, 0.034 + 0.03 * r, e) * smoothstep(0.5, 0.44, r) * smoothstep(0.03, 0.07, r);
    vec2 k = 0.5 - abs(c);
    float bud = near(length(k), 0.085, e) - near(length(k), 0.035, e) * 0.8, leaf = near(length(vec2(k.x - 0.17, k.y - 0.17) * mat2(0.7, -0.7, 1.5, 1.5)), 0.075, e);
    return max(max(line, bud), leaf);
  }

  // How high a point of the pattern stands, in metres. mark: what the colours need to know about it.
  vec4 mark;
  float relief(int kind, float twist, vec2 q, vec3 p, float e) {
    vec2 id = floor(q), c = fract(q);
    mark = vec4(0.0);
    if (kind == CLOTH) {
      // Threads that go over and under each other. A twill steps on by one in every row.
      float over = twist > 0.5 ? step(mod(id.x + id.y, 3.0), 0.5) : mod(id.x + id.y, 2.0), thread = mix(bulge(c.x) * (0.7 + 0.3 * bulge(c.y)), bulge(c.y) * (0.7 + 0.3 * bulge(c.x)), over);
      mark.x = mix(thread, 0.78, smoothstep(0.3, 0.8, e));
      return mark.x * 0.0008;
    }
    if (kind == KNIT) {
      float x = abs(c.x - 0.5), arm = bulge(fract(q.y - x * 1.3)) * smoothstep(0.02, 0.12, x) * smoothstep(0.5, 0.38, x);
      mark.x = mix(arm, 0.6, smoothstep(0.35, 0.8, e));
      return mark.x * 0.0032;
    }
    if (kind == LEATHER || kind == STRAP) {
      float cell = smoothstep(0.0, 0.5, grain(p, 27.0).g);
      mark.x = cell;
      float h = cell * 0.00042 + grain(p, 4.0).r * 0.0022;
      if (kind == STRAP) {
        float x = min(c.x, 1.0 - c.x), row = near(abs(x - 0.15), 0.035, 0.02), stitch = row * near(abs(c.y - 0.5), 0.3, 0.12);
        mark.y = stitch * (1.0 - smoothstep(0.5, 1.0, e));
        h += stitch * 0.0016 - near(abs(x - 0.15), 0.06, 0.04) * 0.0009;
      }
      return h;
    }
    if (kind == METAL || kind == LACQUER) {
      float dent = grain(p, 3.4).r;
      mark.x = dent;
      return kind == METAL ? dent * (0.0012 + 0.022 * twist) : dent * 0.0012;
    }
    if (kind == CORD) {
      float round = bulge(c.x), braid = abs(fract(q.y + abs(c.x - 0.5) * 1.1) - 0.5) * 2.0;
      mark = vec4(braid, round, dice(vec2(id.x, 3.0)), 0.0);
      return (round * 0.0034 + smoothstep(0.0, 0.5, braid) * round * 0.0012) * (1.0 - smoothstep(0.45, 0.9, e));
    }
    if (kind == SCALES) {
      // Like tiles on a roof: the row above lies over this one, so its tips are asked first.
      float y = -q.y, row = floor(y) - 1.0, x = fract(q.x + 0.5 * mod(row, 2.0)) - 0.5, form = mix(2.4, 1.05, twist), reach = 1.0 + 0.72 * (1.0 - pow(abs(x) * 2.0, form));
      if (y - row > reach) { row += 1.0; x = fract(q.x + 0.5 * mod(row, 2.0)) - 0.5; reach = 1.0 + 0.72 * (1.0 - pow(abs(x) * 2.0, form)); }
      float down = (y - row) / reach;
      mark = vec4(reach - (y - row), dice(vec2(floor(q.x + 0.5 * mod(row, 2.0)), row)), down, abs(x) * 2.0);
      return (0.004 * down * down + 0.0016 * (1.0 - abs(x) * 2.0) * down) * smoothstep(0.0, 0.10, mark.x) * (1.0 - smoothstep(0.5, 1.0, e));
    }
    if (kind == LAVA) {
      vec4 t = grain(p + 0.13, 1.15), s = grain(p, 4.3);
      mark = vec4(t.g + (s.r - 0.5) * 0.22, s.b, t.r, s.g);
      return smoothstep(0.02, 0.45, mark.x) * 0.012 + s.b * 0.0035 + smoothstep(0.0, 0.3, s.g) * 0.0022;
    }
    if (kind == FUR || kind == PLUSH) {
      if (kind == PLUSH) { vec4 t = grain(p, 5.2), s = grain(p + 0.4, 13.0); mark = vec4(t.b, s.r, t.r, 0.0); return t.b * 0.011 + s.r * 0.006; }
      float lock = along(q, vec2(0.16, 0.075), 0.0).a, hair = along(q, vec2(0.55, 0.12), 0.3).a;
      mark = vec4(lock, hair, 0.0, 0.0);
      return lock * 0.014 + hair * 0.005;
    }
    if (kind == FILIGREE) { mark.x = scroll(q, max(0.018, e)) * (1.0 - smoothstep(0.12, 0.3, e)); return mark.x * 0.0016; }
    if (kind == PANELS) {
      // A cell is split across or along, or not at all.
      float r = dice(id), at = 0.3 + 0.4 * dice(id + 7.0), side = 0.0;
      vec2 edge = min(c, 1.0 - c);
      float d = min(edge.x, edge.y);
      if (r < 0.42) { d = min(d, abs(c.x - at)); side = step(at, c.x); } else if (r < 0.72) { d = min(d, abs(c.y - at)); side = step(at, c.y) + 2.0; }
      float seam = near(d, 0.018, 0.014 + e), vent = step(0.86, dice(id + 3.0)) * near(abs(fract(c.y * 6.0) - 0.5), 0.2, 0.1 + 4.0 * e) * step(0.2, edge.x) * step(0.2, edge.y);
      mark = vec4(seam, dice(id * 1.7 + side), vent * (1.0 - smoothstep(0.06, 0.14, e)), 0.0);
      return -(seam * 0.0018 + mark.z * 0.0022) * (1.0 - smoothstep(0.1, 0.3, e));
    }
    if (kind == SUIT) {
      float puff = pow(max(0.0, sin(c.y * 3.14159)), 0.55), sew = near(min(c.y, 1.0 - c.y), 0.05, 0.05), net = max(near(abs(fract(q.x * 4.0) - 0.5), 0.07, 0.05), near(abs(fract(q.y * 3.0) - 0.5), 0.07, 0.05));
      mark = vec4(puff, sew * step(0.35, fract(q.x * 5.0)), net * (1.0 - smoothstep(0.07, 0.16, e)), 0.0);
      return puff * 0.0075 * (1.0 - twist) + mark.z * 0.0005 + sin(q.x * 9.0 + sin(q.y * TAU) * 2.0) * 0.0007 * puff;
    }
    if (kind == PORCELAIN) {
      vec4 t = grain(p + 0.31, 1.05);
      float crack = near(t.g + (grain(p, 5.0).b - 0.5) * 0.02, 0.022, 0.012) * smoothstep(0.5, 0.56, grain(p + 0.5, 0.7).r);
      vec2 f = c - 0.5;
      float a = atan(f.y, f.x), r = length(f), big = step(0.5, dice(id + 1.0)), flower = near(r, 0.2 + 0.11 * abs(cos(a * 2.5 + big)), 0.02 + e) - near(r, 0.075, 0.02 + e);
      float vein = near(abs(r - 0.12 - 0.05 * cos(a * 5.0)), 0.006, 0.01 + e);
      mark = vec4(crack, step(1.0 - twist, dice(id)) * max(0.0, flower - vein * 0.6), scroll(q * 1.0 + 0.5, 0.03 + e) * step(0.02, twist), t.r);
      return crack * 0.0012;
    }
    if (kind == MEMBRANE) {
      float v = abs(grain(p, 1.7).r - 0.5), w = abs(grain(p + 0.2, 4.6).r - 0.5);
      mark = vec4(near(v, 0.018, 0.022), near(w, 0.02, 0.03), 0.0, 0.0);
      return mark.x * 0.003 + mark.y * 0.0012;
    }
    if (kind == HORN) { float s = along(q, vec2(0.2, 0.02), 0.0).a, ring = sin((q.y + s * 0.8) * TAU); mark = vec4(ring, s, 0.0, 0.0); return ring * 0.0009 * (1.0 - smoothstep(0.3, 0.7, e)) + s * 0.0022; }
    if (kind == FEATHER) {
      float x = abs(c.x - 0.5) * 2.0, barb = sin((q.y - x * 5.0) * TAU);
      mark = vec4(barb * (1.0 - smoothstep(0.25, 0.6, e)), near(x, 0.09, 0.05), x, 0.0);
      return barb * 0.0006 * (1.0 - smoothstep(0.25, 0.6, e)) + mark.y * 0.0022;
    }
    return 0.0;
  }

  // What the light finds there. coat: a clear layer on top. sheen: light caught in fine hairs. shift: colours that change
  // with the angle.
  struct Stuff { vec3 color, glow; float rough, metal, coat, sheen, shift; };

  // The sky inside the cloth stays where it is while the cloth moves, so it looks as deep as a real one.
  vec3 heavens(vec3 ray, vec3 tint) {
    vec3 keep = lay, a = abs(ray), bx = ax, by = ay;
    lay = a * a * a * a; lay /= lay.x + lay.y + lay.z;
    ax = ay = vec3(0.0015);
    vec4 far = grain(ray + uTick * 0.003, 0.55), mid = grain(ray + far.r * 0.23 - uTick * 0.002, 1.5);
    float cloud = smoothstep(0.34, 0.86, far.r * 0.72 + mid.r * 0.42), vein = smoothstep(0.16, 0.0, abs(mid.r - 0.5)) * cloud;
    vec3 c = tint * 0.10 + mix(uFx[0], uFx[1], smoothstep(0.35, 0.75, mid.r)) * cloud * 0.62 + uFx[1] * vein * 0.55;
    for (int i = 0; i < 2; i++) {
      vec3 at = ray * (i == 0 ? 34.0 : 74.0), id = floor(at), o = fract(at) - 0.5;
      float r = dice(id.xy + id.z * 17.3), big = smoothstep(0.86, 1.0, r);
      vec3 off = (vec3(dice(id.yz + 3.1), dice(id.zx + 5.7), dice(id.xy + 9.2)) - 0.5) * 0.6;
      float d = length(o - off), blink = 0.65 + 0.35 * sin(uTick * (1.5 + 4.0 * r) + r * 90.0);
      c += (big * blink * (i == 0 ? 2.6 : 1.3)) * smoothstep(0.17, 0.0, d) * mix(vec3(1.0), uFx[1] * 1.6, dice(id.yx + 1.7) * 0.6);
    }
    lay = keep; ax = bx; ay = by;
    return c;
  }

  void dressUp(int kind, float twist, vec2 q, vec3 p, vec4 broad, float fine, float edge, float open, vec3 ray, inout Stuff s) {
    // Rubbed where it sticks out, dirty where nothing reaches.
    float worn = smoothstep(0.62, 1.02, edge + (broad.r - 0.5) * 0.9 + (fine - 0.5) * 0.45), dirt = (1.0 - open) * (0.55 + 0.9 * broad.r);
    if (kind == CLOTH) {
      s.color *= (0.72 + 0.32 * mark.x) * (0.90 + 0.18 * broad.r) * (1.0 - 0.16 * smoothstep(0.3, 1.0, dirt));
      s.sheen = 0.35;
    } else if (kind == KNIT) {
      s.color *= (0.48 + 0.62 * mark.x) * (0.92 + 0.14 * broad.r);
      s.sheen = 0.9;
    } else if (kind == LEATHER || kind == STRAP) {
      s.color *= (0.80 + 0.24 * mark.x) * (0.74 + 0.50 * broad.r);
      s.color = mix(s.color, s.color * 1.7 + 0.03, worn * 0.55);
      s.color = mix(s.color, vec3(0.62, 0.52, 0.36), mark.y * 0.85);
      s.rough = clamp(s.rough + (0.5 - mark.x) * 0.25 - worn * 0.12 + (broad.r - 0.5) * 0.3, 0.2, 1.0);
      s.coat = 0.10;
    } else if (kind == METAL) {
      float scratch = textureGrad(tGrain, SCORE(p), SCORE(ax), SCORE(ay)).a;
      s.rough = clamp(s.rough * (0.84 + 0.34 * broad.r) + (scratch - 0.5) * 0.045 + (fine - 0.5) * 0.05 + dirt * 0.35 - worn * 0.10, 0.09, 1.0);
      s.color *= 0.95 + 0.10 * broad.r;
      s.color = mix(s.color, s.color * vec3(0.26, 0.22, 0.20), clamp(dirt * 1.15, 0.0, 0.85));
      s.color = mix(s.color, s.color * 1.35 + 0.06, worn);
    } else if (kind == LACQUER) {
      s.coat = 1.0 - twist;
      s.color *= 0.94 + 0.12 * broad.r;
      s.rough = min(1.0, s.rough + dirt * 0.2);
      // Under the lacquer lies an older, lighter coat of it.
      s.color = mix(s.color, s.color * 1.9 + vec3(0.05, 0.03, 0.02), worn * 0.7);
      s.coat *= 1.0 - 0.6 * worn;
    } else if (kind == CORD) {
      s.color *= (0.34 + 0.72 * smoothstep(0.0, 0.42, mark.x)) * (0.45 + 0.6 * mark.y) * (0.9 + 0.2 * mark.z);
      s.sheen = 0.9;
    } else if (kind == SCALES) {
      s.color *= (0.46 + 0.62 * mark.z) * (0.78 + 0.44 * mark.y);
      s.color = mix(s.color * 0.22, s.color, smoothstep(0.0, 0.10, mark.x));
      s.color = mix(s.color, s.color * 1.7 + 0.03, near(mark.x, 0.16, 0.05) * smoothstep(0.03, 0.09, mark.x) * 0.7);
      s.rough = clamp(s.rough + (mark.y - 0.5) * 0.22, 0.15, 1.0);
      s.shift = 0.75;
      s.coat = 0.55;
    } else if (kind == LAVA) {
      // The melt wanders under the crust. Near a crack the stone glows too.
      float flow = grain(p + vec3(0.0, uTick * 0.04, uTick * 0.014), 0.9).r, heat = smoothstep(0.25, 0.75, flow + (1.0 - twist) * 0.28 - 0.1);
      float wide = 0.05 + 0.13 * heat * (1.0 - twist), crack = smoothstep(wide, wide * 0.35, mark.x), halo = smoothstep(wide * 3.4, 0.0, mark.x) * (1.0 - crack);
      s.color *= (0.55 + 0.75 * mark.y) * (0.75 + 0.5 * mark.z);
      s.color = mix(s.color, s.color * 1.8 + 0.02, worn * 0.7);
      s.color *= 1.0 - 0.75 * crack;
      vec3 melt = mix(uFx[0] * 0.55, mix(uFx[0] * 1.5, uFx[1] * 2.2, smoothstep(0.55, 0.95, heat)), smoothstep(0.1, 0.6, heat));
      s.glow += melt * crack * (0.55 + 1.65 * heat) + uFx[0] * halo * halo * (0.10 + 0.55 * heat);
      s.rough = mix(s.rough, 0.55, crack);
    } else if (kind == COSMOS) {
      s.glow += heavens(ray, s.color);
      s.color *= 0.25;
      s.sheen = 0.5;
      s.coat = 0.25;
    } else if (kind == FUR) {
      s.color *= 0.42 + 0.60 * mark.x + 0.22 * mark.y;
      s.color = mix(s.color, s.color * 1.25 + 0.04, smoothstep(0.55, 0.85, mark.x));
      s.sheen = 1.0;
    } else if (kind == PLUSH) {
      s.color *= 0.50 + 0.52 * mark.x + 0.22 * mark.y;
      s.color *= 0.9 + 0.2 * mark.z;
      s.sheen = 1.25;
    } else if (kind == FILIGREE) {
      vec3 inlay = mix(uFx[1], s.color * 1.9 + 0.05, step(0.4, twist));
      s.rough = clamp(s.rough * (0.75 + 0.55 * broad.r) + dirt * 0.3, 0.1, 1.0);
      s.color = mix(s.color * (0.84 + 0.2 * broad.r), s.color * 0.2, clamp(dirt * 1.1, 0.0, 0.8));
      s.color = mix(s.color, inlay, mark.x);
      s.metal = mix(s.metal, 1.0, mark.x);
      s.rough = mix(s.rough, 0.22, mark.x);
      s.color = mix(s.color, s.color * 1.35 + 0.06, worn);
    } else if (kind == PANELS) {
      s.color *= 0.90 + 0.16 * mark.y;
      s.color *= 1.0 - 0.82 * max(mark.x, mark.z);
      s.color *= 1.0 - 0.28 * smoothstep(0.35, 0.9, dirt);
      s.coat = 0.8 * (1.0 - mark.x);
      s.rough = clamp(s.rough + (broad.r - 0.5) * 0.2, 0.15, 1.0);
      // Paint chips off down to the metal.
      s.color = mix(s.color, vec3(0.46, 0.48, 0.50), worn * 0.85);
      s.metal = mix(s.metal, 0.9, worn * 0.85);
      s.coat *= 1.0 - worn;
    } else if (kind == SUIT) {
      s.color *= (0.80 + 0.22 * mark.x) * (0.95 + 0.10 * broad.r) * (1.0 - 0.10 * mark.z);
      s.color = mix(s.color, s.color * 0.62, mark.y * 0.7);
      s.color *= 1.0 - 0.3 * smoothstep(0.3, 0.9, dirt);
      s.sheen = 0.25;
    } else if (kind == PORCELAIN) {
      float dye = clamp(mark.y * (0.75 + 0.35 * mark.w) + mark.z * 0.55, 0.0, 1.0);
      s.color = mix(s.color, uFx[0], dye * step(0.02, twist) * 0.92);
      s.color *= 1.0 - 0.35 * smoothstep(0.3, 0.9, dirt);
      s.color = mix(s.color, uFx[1], mark.x);
      s.metal = mix(s.metal, 1.0, mark.x);
      s.rough = mix(s.rough, 0.24, mark.x);
      s.coat = 1.0 - mark.x;
    } else if (kind == GLASS) {
      s.coat = 1.0;
    } else if (kind == ENERGY) {
      s.glow += s.color * (0.95 + 0.55 * sin((q.y * 0.45 - uTick * 1.3) * TAU));
    } else if (kind == FLAME) {
      float lick = along(q, vec2(1.0, 0.35), -uTick * 0.9).r, burn = clamp((1.0 - q.y) * 1.25 + (lick - 0.5) * 0.9, 0.0, 1.0);
      s.glow += (mix(uFx[0], uFx[1], burn * burn) * burn * 2.4 + burn * burn * burn * 1.6) * burn;
      s.color *= 0.0;
    } else if (kind == MEMBRANE) {
      s.color *= (0.72 + 0.5 * broad.r) * (1.0 - 0.45 * mark.x) * (1.0 - 0.22 * mark.y);
      s.rough = clamp(s.rough + (fine - 0.5) * 0.3, 0.2, 1.0);
      s.sheen = 0.4;
      s.coat = 0.15;
    } else if (kind == HORN) {
      s.color *= (0.70 + 0.5 * mark.y) * (0.92 + 0.10 * mark.x);
      s.color = mix(s.color, s.color * 1.5 + 0.04, worn * 0.7);
      s.coat = 0.35;
    } else if (kind == FEATHER) {
      s.color *= (0.86 + 0.12 * mark.x) * (0.78 + 0.32 * (1.0 - mark.z * mark.z));
      s.color = mix(s.color, s.color * 1.35 + 0.05, mark.y);
      s.sheen = 0.7;
    }
  }
`;
