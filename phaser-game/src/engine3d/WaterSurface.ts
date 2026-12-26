import * as THREE from 'three';

/** A continuous wave field clipped to the actual shore. Adjacent cells share
 * world-space phase and depth, including narrow streams and gaps under piers.
 * Upgraded with dual-cascade analytical wave normals, sun-path Fresnel glints,
 * turquoise shore-shallows transmission, and dual-ribbon shoreline surf. */
export function waterSurface(
  cols: number,
  rows: number,
  cells: string[],
  tiles: string[],
  alpine: boolean,
  ocean: boolean,
) {
  const pos: number[] = [],
    edges: number[] = [],
    reefs: number[] = [],
    indexes: number[] = [];
  const rock = (x: number, z: number) =>
    ocean && x >= 0 && z >= 0 && x < cols && z < rows && tiles[z * cols + x] === 'ROCK';
  const wet = (x: number, z: number) =>
    x >= 0 && z >= 0 && x < cols && z < rows && (cells[z * cols + x] === 'water' || rock(x, z));
  const depth = (x: number, z: number) => {
    let d = 0;
    for (const i of [x - 1, x])
      for (const j of [z - 1, z]) {
        if (i < 0 || j < 0 || i >= cols || j >= rows) {
          d += ocean ? 0.65 : 0.28;
          continue;
        }
        if (!wet(i, j)) continue;
        const t = tiles[j * cols + i];
        d += t === 'DEEP' ? 1 : t === 'SHALLOW' || t === 'FOAM' ? 0.06 : 0.58;
      }
    return d * 0.25;
  };
  for (let z = 0; z < rows; z++)
    for (let x = 0; x < cols; x++) {
      if (!wet(x, z)) continue;
      // Carry the nearest outcrop centre across its whole surf band. Water
      // continues beneath the stone, so the solid tile has no square cutout.
      let rx = -20,
        rz = -20;
      if (ocean)
        for (let j = z - 1; j <= z + 1; j++)
          for (let k = x - 1; k <= x + 1; k++) {
            if (rock(k, j)) {
              rx = k + 0.5;
              rz = j + 0.5;
            }
          }
      const i = pos.length / 3;
      for (const [u, v] of [
        [x, z],
        [x + 1, z],
        [x + 1, z + 1],
        [x, z + 1],
      ]) {
        pos.push(u, depth(u, v), v);
        reefs.push(rx, rz);
        edges.push(
          x > 0 && !wet(x - 1, z) ? 1 : 0,
          x < cols - 1 && !wet(x + 1, z) ? 1 : 0,
          z > 0 && !wet(x, z - 1) ? 1 : 0,
          z < rows - 1 && !wet(x, z + 1) ? 1 : 0,
        );
      }
      indexes.push(i, i + 2, i + 1, i, i + 3, i + 2);
    }
  if (!indexes.length) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(indexes);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geometry.setAttribute('reef', new THREE.Float32BufferAttribute(reefs, 2));
  geometry.setAttribute('shore', new THREE.Float32BufferAttribute(edges, 4));
  const clock = { value: 0 },
    center = { value: new THREE.Vector2(-50, -50) };
  const material = new THREE.ShaderMaterial({
    uniforms: {
      clock,
      center,
      shallow: { value: new THREE.Color(alpine ? 0xa9e6e6 : 0x6fd6c6) },
      deep: { value: new THREE.Color(alpine ? 0x24598f : ocean ? 0x135289 : 0x1c6a98) },
      skyTint: { value: new THREE.Color(alpine ? 0xeef9ff : 0xdcf4ff) },
      twilight: { value: 0 },
      sunDirection: { value: new THREE.Vector3(-0.48, 0.74, 0.47) },
      sunTint: { value: new THREE.Color(0xfff4d6) },
    },
    vertexShader: `
      uniform float clock;
      attribute vec4 shore;
      attribute vec2 reef;
      varying vec4 edge;
      varying vec2 reefCenter;
      varying vec3 vWorldPos;
      centroid varying vec3 water;
      void main() {
        water = position;
        edge = shore;
        reefCenter = reef;
        float h = 0.052
          + 0.013 * sin(2.35 * position.x + 1.65 * position.z + clock * 1.75)
          + 0.006 * cos(3.9 * position.x - 2.7 * position.z + clock * 2.35);
        vec4 wp = modelMatrix * vec4(position.x, h, position.z, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: `
      varying vec4 edge;
      varying vec2 reefCenter;
      varying vec3 vWorldPos;
      centroid varying vec3 water;
      uniform vec2 center;
      uniform vec3 deep, shallow, skyTint, sunTint, sunDirection;
      uniform float twilight;
      uniform float clock;

      float hash(vec2 p) {
        vec3 v = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        v += dot(v, v.yzx + 33.33);
        return fract((v.x + v.y) * v.z);
      }
      float noise(vec2 p) {
        vec2 i = floor(p), u = fract(p);
        u = u * u * (3.0 - 2.0 * u);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }
      float waveHeight(vec2 p, float t) {
        float h1 = noise(p * 1.35 + vec2(t * 0.34, t * 0.19));
        float h2 = noise(p * 3.10 - vec2(t * 0.52, -t * 0.31));
        float h3 = noise(p * 6.40 + vec2(-t * 0.41, t * 0.67));
        return h1 * 0.55 + h2 * 0.31 + h3 * 0.14;
      }

      void main() {
        vec2 p = water.xz;
        float t = clock * 0.54;
        float swell = noise(p * 0.52 + vec2(t * 0.14, t * 0.05));
        float wobble = noise(p * 2.35 + vec2(0.1, t * 0.45));
        vec2 q = p + vec2(swell, wobble * 0.15);
        float wave = noise(q * vec2(1.7, 7.8) - vec2(t * 0.43, t));
        float cap = noise(q * vec2(3.9, 17.5) + vec2(t * 0.27, -t));

        // Closed-form dual-cascade analytical wave normal (~3x fewer ALU/noise
        // evaluations per water fragment than 3x3 finite-difference sampling)
        float ph1 = p.x * 2.35 + p.y * 1.65 + t * 3.24;
        float ph2 = p.x * 4.40 - p.y * 3.15 + t * 4.35;
        float ph3 = (q.x - q.y) * 6.80 - t * 5.20;
        float dHx = 0.042 * cos(ph1) * 2.35 - 0.024 * sin(ph2) * 4.40 + 0.014 * cos(ph3) * 6.80 + (wave - 0.5) * 0.16;
        float dHz = 0.042 * cos(ph1) * 1.65 + 0.024 * sin(ph2) * 3.15 - 0.014 * cos(ph3) * 6.80 + (wobble - 0.5) * 0.16;
        // Wind chop from the drifting height field breaks up the regular swell
        const float e = 0.07;
        float h0 = waveHeight(p, clock);
        vec2 chop = vec2(waveHeight(p + vec2(e, 0.0), clock) - h0, waveHeight(p + vec2(0.0, e), clock) - h0) / e;
        float calm = 1.0 - 0.6 * smoothstep(12.0, 45.0, distance(cameraPosition, vWorldPos));
        vec3 nrm = normalize(vec3(-dHx * 0.55 - chop.x * 0.20 * calm, 1.0, -dHz * 0.55 - chop.y * 0.20 * calm));

        vec2 f = fract(p);
        vec4 d = mix(vec4(2.0), vec4(f.x, 1.0 - f.x, f.y, 1.0 - f.y), edge);
        float bank = min(min(d.x, d.y), min(d.z, d.w));
        float reefDist = length(p-reefCenter);
        bank = min(bank, reefDist - 0.39 + 0.045 * sin(3.1*t));
        float foam = bank + 0.050 * sin(t * 2.2 + p.x * 4.1 + p.y * 2.1) + 0.095 * (wobble - 0.5);

        float ring = length(p - center);
        float crest = abs(fract(ring * 2.5 - t * 1.65) - 0.5);
        float wake = (1.0 - smoothstep(0.015, 0.08, crest)) * (1.0 - smoothstep(0.42, 1.28, ring));

        // Depth-graded emerald-turquoise shallows to sapphire deep water
        float depthMix = clamp(0.02 + water.y * 0.88 + (swell - 0.5) * 0.52 + 0.08 * wave, 0.0, 1.0);
        vec3 color = mix(shallow, deep, depthMix);
        color = mix(color, shallow, (1.0 - smoothstep(0.0, 0.52, bank)) * 0.82);

        // Refracted sunlight caustics reusing existing noise cascades + 1 interference tap
        float cA = abs(noise(p * 2.25 + vec2(wobble * 0.55, -t * 0.22)) - 0.485);
        float cB = abs(mix(wobble, wave, 0.45) - 0.49);
        float caustic = (1.0 - smoothstep(0.012, 0.088, min(cA, cB)));
        color += vec3(0.055, 0.10, 0.095) * caustic * clamp(1.05 - water.y * 0.82, 0.12, 1.0);

        // Sky bounce on the surface, with moonlight retained in deep water.
        color *= mix(vec3(1.), vec3(0.050,0.100,0.170), twilight);
        color *= mix(vec3(1.), sunTint, 0.34);
        color *= .65 + .35*smoothstep(.27,.94,reefDist);
        // Schlick Fresnel sky reflection + dual-lobe golden sun specular
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(viewDir, nrm), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.0);
        // The reflected ray climbs toward a deeper zenith the more directly we look down
        vec3 bounce = reflect(-viewDir, nrm);
        vec3 zenith = skyTint * mix(vec3(0.36, 0.58, 0.88), vec3(0.34, 0.42, 0.62), twilight);
        vec3 mirrored = mix(skyTint, zenith, smoothstep(0.02, 0.62, bounce.y));
        color = mix(color, mirrored, clamp(0.06 + fresnel * 0.62, 0.0, 0.52));

        vec3 sunDir = sunDirection;
        vec3 halfV = normalize(sunDir + viewDir);
        float ndoth = max(dot(nrm, halfV), 0.0);
        float broadSheen = pow(ndoth, 24.0) * 0.22;
        // Legends: Arceus ukiyo-e cel-stepped sun ribbons across wave crests
        float celRibbon = pow(ndoth, 60.0) * 0.30;
        float crispSparkle = smoothstep(0.990, 0.998, ndoth) * 0.85 + pow(ndoth, 220.0) * 0.8;
        color += sunTint * (broadSheen + celRibbon + crispSparkle) * (1.0 - 0.61*twilight);

        float glitter = smoothstep(0.76, 0.93, cap * 0.66 + wave * 0.34) * 0.16;
        float line = (1.0 - smoothstep(0.010, 0.036, abs(foam - 0.155))) * smoothstep(0.24, 0.56, wobble);
        float outerLine = (1.0 - smoothstep(0.008, 0.030, abs(foam - 0.275))) * smoothstep(0.32, 0.66, wave) * 0.72;
        // Foam is lace, not a painted stripe: bubbles open holes in it as it thins out
        float lace = smoothstep(0.30, 0.62, noise(p * 9.0 + vec2(t * 0.5, -t * 0.3)) * 0.6 + noise(p * 19.0 - t * 0.4) * 0.4);
        float surf = (1.0 - smoothstep(0.03, 0.17, foam)) * mix(1.0, lace, smoothstep(0.02, 0.11, foam));
        float foamMask = clamp(glitter + 0.06 * smoothstep(0.74, 0.88, wave) + 0.86 * surf + 0.42 * line * lace + 0.26 * outerLine * lace + 0.52 * wake, 0.0, 1.0);
        color = mix(color, mix(vec3(0.97,0.992,0.98),vec3(0.18,0.33,0.56),twilight),foamMask);

        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'tidal-water';
  mesh.userData.noShadow = true;
  return {
    mesh,
    update(t: number, player?: { x: number; z: number } | null) {
      clock.value = t;
      if (player && wet(Math.floor(player.x), Math.floor(player.z))) center.value.set(player.x, player.z);
      else center.value.set(-50, -50);
    },
  };
}
