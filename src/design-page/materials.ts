import { MeshPhysicalMaterial, type MeshPhysicalMaterialParameters } from 'three';
import type { Finish, Material } from './catalog.ts';

const NOISE = /* glsl */ `
float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
  return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`;

/** Spun grooves around each wheel, or a fine blasted grain on everything else. */
function grain(m: MeshPhysicalMaterial, kind: 'turned' | 'fine') {
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt;varying vec3 vAround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt=position;vAround=normalMatrix*vec3(-position.y,position.x,0.);');
    const f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt;varying vec3 vAround;${NOISE}`);
    s.fragmentShader =
      kind === 'turned'
        ? f.replace(
            '#include <lights_physical_fragment>',
            `#include <lights_physical_fragment>
            if(length(vAround)>.01){material.anisotropyT=normalize(vAround);material.anisotropyB=normalize(cross(normal,material.anisotropyT));}`,
          )
        : f.replace(
            '#include <normal_fragment_maps>',
            `#include <normal_fragment_maps>
            {vec3 q=vAt*9.;normal=normalize(normal+(vec3(n3(q),n3(q+31.),n3(q+67.))-.5)*.035);}`,
          );
  };
  m.customProgramCacheKey = () => kind;
  return m;
}

const SETTINGS: Record<Material, MeshPhysicalMaterialParameters> = {
  metal: { metalness: 1, roughness: 0.37 },
  turned: { metalness: 1, roughness: 0.34, anisotropy: 0.55 },
  chrome: { metalness: 1, roughness: 0.06 },
  plastic: { roughness: 0.46 },
  rubber: { roughness: 0.72 },
  gloss: { roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 },
  clear: { roughness: 0.06, transmission: 1, thickness: 1.5, ior: 1.18, clearcoat: 1, clearcoatRoughness: 0.04 },
  milk: { roughness: 0.2, transmission: 0.92, thickness: 2, ior: 1.18, clearcoat: 1, clearcoatRoughness: 0.1 },
  frost: { roughness: 0.42, transmission: 0.82, thickness: 3, ior: 1.2 },
  lit: { roughness: 0.45, emissiveIntensity: 0.75 },
};

export function finish([color, kind]: Finish) {
  const m = new MeshPhysicalMaterial({ color, ...SETTINGS[kind] });
  if (kind === 'lit') m.emissive.set(color);
  if (kind === 'turned') return grain(m, 'turned');
  if (kind === 'metal' || kind === 'plastic' || kind === 'rubber') return grain(m, 'fine');
  return m;
}

export const plain = (color: string, roughness = 0.6, metalness = 0) => new MeshPhysicalMaterial({ color, roughness, metalness });
