import * as THREE from 'three';

const AMBIENT = /* glsl */ `
  // Without an environment map, metal and glass reflect the hemisphere light as a simple sky.
  vec3 skyTint(vec3 dir) {
    #if NUM_HEMI_LIGHTS > 0
      vec3 up = hemisphereLights[0].skyColor;
      vec3 down = hemisphereLights[0].groundColor;
    #else
      vec3 up = ambientLightColor + vec3(0.12);
      vec3 down = up * 0.4;
    #endif
    float h = dir.y;
    vec3 c = mix(down * 0.55, up * 1.25, smoothstep(-0.22, 0.12, h));
    return mix(c, up * 0.62, smoothstep(0.1, 0.85, h)) * 0.42;
  }
`;

const WRINKLES = /* glsl */ `
  // Cloth creases in metres. They gather at the elbows, knees and waist of the rest pose.
  float creases(vec3 p) {
    vec3 q = p * 15.0 + 1.3 * sin(p.yzx * 11.0 + 0.7);
    float a = sin(q.x + q.y * 1.6 + 1.4 * sin(q.z));
    float b = sin(q.y * 2.3 - q.z * 1.1 + 1.1 * sin(q.x * 1.4));
    vec3 j = (vec3(p.y) - vec3(1.15, 0.51, 1.08)) / vec3(0.08, 0.1, 0.05);
    float gather = 0.4 + dot(exp(-j * j), vec3(1.0, 1.0, 0.5));
    return (exp(-5.0 * a * a) * 0.6 + exp(-5.0 * b * b) * 0.5) * gather * 0.0034;
  }
`;

/** Racers wear their own colour. It replaces the red and blue accents and washes the pale cloth. */
export const TEAM_GLSL = /* glsl */ `
  uniform vec4 uTeam; // colour, strength
  vec3 teamed(vec3 c) {
    float peak = max(c.r, c.b);
    float accent = max(step(max(c.g, c.b) * 8.0, c.r), step(max(c.r, c.g) * 2.4, c.b)) * step(0.05, peak);
    vec3 washed = mix(c, c * uTeam.rgb * 1.3, smoothstep(0.35, 0.55, c.b) * 0.62);
    return mix(c, mix(washed, uTeam.rgb * peak * (c.b > c.r ? 0.8 : 1.15), accent), uTeam.a);
  }
`;

/** Body material. aSurf carries roughness, metalness, glow and baked occlusion per vertex. */
export function createBodyMaterial() {
  const uniforms = { uGlow: { value: 1 }, uRim: { value: 0.5 }, uDetail: { value: 0 }, uTeam: { value: new THREE.Vector4(0, 0, 0, 0) }, uAura: { value: 0 } };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aSurf;\nvarying vec4 vSurf;\nvarying vec3 vRest;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = aSurf;\nvRest = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec4 vSurf;\nvarying vec3 vRest;\nuniform float uGlow;\nuniform float uRim, uDetail, uAura;\n' + TEAM_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = teamed(diffuseColor.rgb);')
      .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${AMBIENT}\n${WRINKLES}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        float h = creases(vRest) * cloth * (1.0 + 0.55 * uDetail);
        h += weave * cloth * uDetail * 0.00013;
        vec3 px = dFdx(-vViewPosition);
        vec3 py = dFdy(-vViewPosition);
        vec3 rx = cross(py, normal);
        vec3 ry = cross(normal, px);
        float det = dot(px, rx);
        normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * rx + dFdy(h) * ry));`)
      .replace('#include <roughnessmap_fragment>', `
        float weave = sin(vRest.x * 900.0) * sin(vRest.y * 900.0) * sin(vRest.z * 900.0);
        float mottle = sin(vRest.x * 61.0 + sin(vRest.y * 47.0) * 2.0) * sin(vRest.z * 53.0 + vRest.y * 39.0);
        float cloth = smoothstep(0.45, 0.7, vSurf.x) * (1.0 - vSurf.y);
        diffuseColor.rgb *= 1.0 + cloth * (0.05 * weave + 0.035 * mottle);
        float roughnessFactor = clamp(vSurf.x + 0.05 * mottle, 0.04, 1.0);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', `
        // Only the visor is this smooth. It darkens toward the brow and glows from the cheeks up.
        float glass = 1.0 - smoothstep(0.08, 0.13, vSurf.x);
        float brow = smoothstep(1.61, 1.71, vRest.y);
        diffuseColor.rgb *= mix(1.0, mix(1.0, 0.22, brow), glass);
        totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * mix(uGlow, 1.0, glass);`)
      .replace('#include <aomap_fragment>', `
        float ao = vSurf.w;
        vec3 aoTint = mix(vec3(ao), vec3(1.0), diffuseColor.rgb * (1.0 - ao) * 0.5);
        float facing = saturate(dot(normal, geometryViewDir));
        #ifndef USE_ENVMAP
          vec3 bounce = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
          reflectedLight.indirectSpecular += skyTint(bounce) * (EnvironmentBRDF(normal, geometryViewDir, material.specularColor, material.specularF90, material.roughness)
            + glass * (0.22 + 0.7 * pow(1.0 - facing, 3.0)));
        #endif
        reflectedLight.indirectDiffuse *= aoTint;
        reflectedLight.indirectSpecular *= ao;
        reflectedLight.directDiffuse *= mix(vec3(1.0), aoTint, 0.45);`)
      .replace('#include <opaque_fragment>', `
        // Dark parts pick up sky light at the edge. Light parts deepen there, so both hold their outline.
        float edge = pow(1.0 - facing, 3.0);
        float lum = dot(material.diffuseColor, vec3(0.3, 0.6, 0.1));
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        outgoingLight *= 1.0 - edge * 0.42 * smoothstep(0.35, 0.8, lum);
        outgoingLight += skyTint(worldN) * edge * uRim * ao * (1.0 - smoothstep(0.3, 0.75, lum)) * (0.65 + 0.35 * worldN.y);
        // Rivals carry a lit outline in their colour, stronger the smaller they get, so they stay people and not name tags.
        outgoingLight += uTeam.rgb * uAura * (pow(1.0 - facing, 1.6) * 1.5 + 0.10) * smoothstep(12.0, 70.0, length(vViewPosition));
        if (uDetail > 0.5) {
          vec3 ray = inverseTransformDirection(reflect(-geometryViewDir, normal), viewMatrix);
          float horizon = exp(-abs(ray.y - 0.08) * 14.0);
          float glint = pow(max(dot(ray, normalize(vec3(0.38, 0.48, -0.78))), 0.0), 110.0);
          vec3 reflection = skyTint(ray) * (0.12 + 0.32 * horizon + 0.35 * edge);
          outgoingLight += glass * (reflection + vec3(1.8, 1.55, 1.1) * glint);
          outgoingLight += skyTint(worldN) * (cloth * pow(1.0 - facing, 1.8) * 0.24 + 0.16 * vSurf.y);
          outgoingLight *= 1.0 + cloth * (0.07 * mottle + 0.05 * weave);
        }
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'courier-body';
  material.userData.uniforms = uniforms;
  return material;
}

/** Scarf cloth. Light passes through it, and it glows from within as flow rises. */
export function createClothMaterial() {
  const uniforms = { uGlow: { value: 0 }, uTeam: { value: new THREE.Vector4(0, 0, 0, 0) } };
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 aCloth;\nvarying vec2 vCloth;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCloth = aCloth;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCloth;\nuniform float uGlow;\n' + TEAM_GLSL)
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = teamed(diffuseColor.rgb);')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // aCloth: x across from -1 to 1, y metres from the free end. Woven bands, a chevron and a stitched hem.
        float rim = abs(vCloth.x);
        float px = fwidth(vCloth.y) + 1e-5;
        float at = vCloth.y - rim * 0.045;
        float bands = smoothstep(0.022 + px, 0.022, abs(at - 0.3)) + smoothstep(0.009 + px, 0.009, abs(at - 0.36)) + smoothstep(0.009 + px, 0.009, abs(at - 0.24));
        float hem = smoothstep(0.86, 0.9, rim);
        float thread = (0.5 + 0.5 * sin(vCloth.y * 700.0)) * smoothstep(0.004, 0.001, px);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.78, 0.63), min(1.0, bands) * (1.0 - hem));
        diffuseColor.rgb *= mix(1.0, 0.62, hem) * (1.0 - 0.06 * thread);`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          float through = saturate(dot(-normal, directionalLights[0].direction));
          reflectedLight.directDiffuse += diffuseColor.rgb * diffuseColor.rgb * directionalLights[0].color * through * 0.36;
        #endif`)
      .replace('#include <opaque_fragment>', `
        float sheen = pow(1.0 - saturate(dot(normal, geometryViewDir)), 2.5);
        outgoingLight += diffuseColor.rgb * (0.02 + sheen * 0.16 + uGlow * (0.3 + 1.1 * sheen));
        #include <opaque_fragment>`);
  };
  material.customProgramCacheKey = () => 'courier-cloth';
  material.userData.uniforms = uniforms;
  return material;
}

/** Lays down the ghost's depth first, so its inner parts do not show through each other. */
export function createGhostDepthMaterial() {
  return new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true });
}

/** Ghost replay material: a lit outline with a soft body, for both the courier and its scarf. */
export function createGhostMaterial() {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uColor: { value: new THREE.Color(0x1f8df0) } },
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vN = normalMatrix * objectNormal;
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float edge = pow(1.0 - facing, 1.8);
        gl_FragColor = vec4(uColor * (0.75 + 0.35 * facing) + vec3(0.75, 1.15, 1.35) * edge, 0.52 + edge * 0.36);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  return material;
}
