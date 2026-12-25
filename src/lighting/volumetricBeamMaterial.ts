import * as THREE from 'three';

const BEAM_VERTEX = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;
  varying vec3 vWorldPos;

  void main() {
    vUv = uv;
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    vWorldPos = worldPos.xyz;
    vec4 mvPos = viewMatrix * worldPos;
    vViewPos = mvPos.xyz;
    vViewNormal = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const BEAM_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPos;
  varying vec3 vWorldPos;

  void main() {
    // vUv.y runs from 1.0 at lens apex to 0.0 at far cone rim
    float along = clamp(vUv.y, 0.0, 1.0);
    float distFade = pow(along, 1.85) * smoothstep(1.0, 0.91, along);

    // Smooth Fresnel grazing-edge feathering so volumetric shaft has zero hard cone edges
    vec3 viewDir = normalize(-vViewPos);
    float fresnel = pow(abs(dot(normalize(vViewNormal), viewDir)), 1.9);

    // Gentle scrolling atmospheric dust turbulence inside the light cone
    float wisp =
      0.82 +
      0.18 * sin(vWorldPos.x * 3.6 + uTime * 0.65) * cos(vWorldPos.z * 3.3 - uTime * 0.5) +
      0.12 * sin(vWorldPos.y * 5.2 + uTime * 0.9);

    float alpha = clamp(distFade * fresnel * wisp * uOpacity, 0.0, 0.45);
    if (alpha < 0.002) discard;

    gl_FragColor = vec4(uColor * (1.0 + along * 0.4), alpha);
  }
`;

/**
 * Fresnel-feathered, turbulence-animated volumetric light scattering shader for the
 * tactical flashlight cone (eliminates sharp cone edges and adds living dust wisps).
 */
export function createVolumetricBeamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(0xfff2d2) },
      uOpacity: { value: 0.16 },
      uTime: { value: 0 },
    },
    vertexShader: BEAM_VERTEX,
    fragmentShader: BEAM_FRAGMENT,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}
