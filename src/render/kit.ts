import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

export function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}
export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}
export function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(k: string, f: () => THREE.BufferGeometry) {
  let g = geoCache.get(k);
  if (!g) {
    g = f();
    geoCache.set(k, g);
  }
  return g;
}

export const G = {
  rbox: (w: number, h: number, d: number, r = 0.08) =>
    cached(`r${w},${h},${d},${r}`, () => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, Math.min(w, h, d) / 2 - 0.001))),
  sph: (r: number, s = 16) => cached(`s${r},${s}`, () => new THREE.SphereGeometry(r, s, Math.max(8, (s * 0.75) | 0))),
  cyl: (t: number, b: number, h: number, s = 16) => cached(`c${t},${b},${h},${s}`, () => new THREE.CylinderGeometry(t, b, h, s)),
  cone: (r: number, h: number, s = 12) => cached(`k${r},${h},${s}`, () => new THREE.ConeGeometry(r, h, s)),
  cap: (r: number, l: number) => cached(`p${r},${l}`, () => new THREE.CapsuleGeometry(r, l, 5, 10)),
  ico: (r: number, d = 1) => cached(`i${r},${d}`, () => new THREE.IcosahedronGeometry(r, d)),
  oct: (r: number) => cached(`o${r}`, () => new THREE.OctahedronGeometry(r, 0)),
  tor: (r: number, t: number) => cached(`t${r},${t}`, () => new THREE.TorusGeometry(r, t, 8, 20)),
};

export function mat(color: number, o: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.12, ...o });
}

export function glowMat(color: number, opacity = 0.6) {
  return new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
}

export function mesh(g: THREE.BufferGeometry, m: THREE.Material, parent?: THREE.Object3D, x = 0, y = 0, z = 0) {
  const o = new THREE.Mesh(g, m);
  o.position.set(x, y, z);
  parent?.add(o);
  return o;
}

export function group(parent?: THREE.Object3D, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent?.add(g);
  return g;
}

export function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D, w: number, h: number) => void) {
  const cv = document.createElement("canvas");
  cv.width = w;
  cv.height = h;
  const c = cv.getContext("2d")!;
  draw(c, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let haloT: THREE.Texture | null = null;
export function haloTex() {
  if (!haloT) {
    haloT = canvasTex(128, 128, (c, w) => {
      const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
      g.addColorStop(0, "rgba(255,255,255,1)");
      g.addColorStop(0.2, "rgba(255,255,255,0.7)");
      g.addColorStop(0.5, "rgba(255,255,255,0.18)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, w);
    });
  }
  return haloT;
}

export function halo(color: number, size: number, opacity = 0.8, parent?: THREE.Object3D, x = 0, y = 0, z = 0) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: haloTex(),
      color,
      transparent: true,
      opacity,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  s.scale.set(size, size, 1);
  s.position.set(x, y, z);
  parent?.add(s);
  return s;
}
