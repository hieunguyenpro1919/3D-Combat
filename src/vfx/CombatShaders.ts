import * as THREE from 'three';

const SHARED_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export function createEnergySlashMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: SHARED_VERT,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }

      void main() {
        // vUv.x runs around the arc, vUv.y runs radially inner -> outer
        float n = noise(vec2(vUv.x * 16.0 - uProgress * 9.0, vUv.y * 8.0));
        float n2 = noise(vec2(vUv.x * 28.0 - uProgress * 14.0, vUv.y * 12.0));
        // Sharp blade crescent outer crest + tapering inner trail
        float radialEdge = smoothstep(0.0, 0.42, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
        float outerCrest = smoothstep(0.68, 0.86, vUv.y) * smoothstep(1.0, 0.89, vUv.y);
        float arcMask = smoothstep(0.0, 0.22, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
        float sweepHead = smoothstep(uProgress * 1.25 - 0.65, uProgress * 1.25 - 0.08, vUv.x);
        float arcFade = 1.0 - pow(uProgress, 1.5);

        float energy = (radialEdge * (0.55 + 0.45 * n) + outerCrest * (1.2 + 0.4 * n2)) * arcMask;
        vec3 col = mix(uColor * 1.85, vec3(1.0, 1.0, 1.0) * 2.1, smoothstep(0.45, 0.95, energy + outerCrest * 0.6));
        float alpha = energy * (0.35 + 0.65 * sweepHead) * arcFade;
        if (alpha < 0.025) discard;
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export function createGroundCrackMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uProgress: { value: 0.0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: SHARED_VERT,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform vec3 uColor;
      varying vec2 vUv;

      float hash(float n) { return fract(sin(n) * 43758.5453); }

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;

        float angle = atan(p.y, p.x);
        // 10 jagged radial fracture spokes
        float spokeId = floor((angle + 3.14159) / 0.628318);
        float localAng = fract((angle + 3.14159) / 0.628318) - 0.5;
        float jag = sin(r * 18.0 + hash(spokeId) * 6.28) * 0.06;
        float spoke = 1.0 - smoothstep(0.0, 0.075 * (1.0 - r * 0.65), abs(localAng + jag));

        // Concentric fracture ring
        float ring = 1.0 - smoothstep(0.0, 0.055, abs(r - 0.52 + sin(angle * 7.0) * 0.04));
        float centerGlow = exp(-r * 3.8);

        float crack = max(max(spoke * smoothstep(1.0, 0.15, r), ring * 0.75), centerGlow);
        float reveal = smoothstep(r - 0.05, r + 0.12, uProgress * 4.5);
        float coolDown = 1.0 - smoothstep(0.35, 1.0, uProgress);

        float intensity = crack * reveal * coolDown;
        if (intensity < 0.03) discard;

        vec3 col = mix(uColor * 1.4, vec3(1.0, 0.96, 0.88) * 1.8, smoothstep(0.45, 0.95, intensity));
        gl_FragColor = vec4(col, intensity);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export function createShockwaveRingMaterial(colorHex: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uOpacity: { value: 1.0 },
      uColor: { value: new THREE.Color(colorHex) },
    },
    vertexShader: SHARED_VERT,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uColor;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0 || r < 0.55) discard;
        float ring = smoothstep(0.55, 0.92, r) * smoothstep(1.0, 0.93, r);
        float rim = smoothstep(0.84, 0.95, r);
        vec3 col = mix(uColor * 1.5, vec3(1.0) * 1.6, rim);
        gl_FragColor = vec4(col, ring * uOpacity);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
}

export function createHologramCardMaterial(
  texture: THREE.Texture,
  accentHex: number,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uMap: { value: texture },
      uAccent: { value: new THREE.Color(accentHex) },
      uTime: { value: 0.0 },
      uUltFlash: { value: 0.0 },
      uOpacity: { value: 0.94 },
    },
    vertexShader: SHARED_VERT,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMap;
      uniform vec3 uAccent;
      uniform float uTime;
      uniform float uUltFlash;
      uniform float uOpacity;
      varying vec2 vUv;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float scan = 0.92 + 0.08 * sin(vUv.y * 165.0 - uTime * 5.5);
        float bx = smoothstep(0.0, 0.032, vUv.x) * smoothstep(1.0, 0.968, vUv.x);
        float by = smoothstep(0.0, 0.022, vUv.y) * smoothstep(1.0, 0.978, vUv.y);
        float edge = 1.0 - (bx * by);
        vec3 col = tex.rgb * scan + uAccent * (edge * 1.35 + uUltFlash * 0.95);
        gl_FragColor = vec4(col, uOpacity * (0.9 + 0.1 * edge));
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

