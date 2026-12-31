import * as THREE from "three";
import { CELL, type CellKind } from "../game/defs";
import type { Sim } from "../game/sim";
import { Chips, Fx, Particles } from "./fx";
import { makeDrill } from "./drill";
import { GroundField, lavaMaterial, rockTexture } from "./ground";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { G, canvasTex, clamp, group, halo, haloTex, lerp, mat, mesh, seeded } from "./kit";

const STRATA: Record<string, number> = {
  soil: 0x6e4630,
  clay: 0xd4843a,
  rock: 0x3a6aa4,
  hard: 0x2a466c,
  bed: 0x241814,
};

function strataTexture(rows: number) {
  return canvasTex(512, 1024, (c, w, h) => {
    const bands = [
      [0, 0.08, "#2a1a12"],
      [0.08, 0.22, "#3a2418"],
      [0.22, 0.42, "#5a3014"],
      [0.42, 0.72, "#1a2838"],
      [0.72, 0.88, "#121c28"],
      [0.88, 1, "#2a100c"],
    ];
    for (const [a, b, col] of bands) {
      c.fillStyle = col as string;
      c.fillRect(0, (a as number) * h, w, ((b as number) - (a as number)) * h + 2);
    }
    const rnd = seeded(rows * 17 + 3);
    for (let i = 0; i < 1400; i++) {
      const y = rnd() * h;
      const shade = y < h * 0.42 ? "rgba(40,18,8," : y < h * 0.75 ? "rgba(8,16,36," : "rgba(90,22,8,";
      c.fillStyle = shade + (0.1 + rnd() * 0.22) + ")";
      c.beginPath();
      c.ellipse(rnd() * w, y, 6 + rnd() * 22, 3 + rnd() * 10, rnd(), 0, Math.PI * 2);
      c.fill();
    }
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = yStroke(rnd);
      c.lineWidth = 1 + rnd() * 2;
      c.beginPath();
      const y = rnd() * h;
      c.moveTo(0, y);
      c.bezierCurveTo(w * 0.3, y + (rnd() - 0.5) * 40, w * 0.7, y + (rnd() - 0.5) * 40, w, y);
      c.stroke();
    }
  });
}

function yStroke(rnd: () => number) {
  return rnd() > 0.5 ? "rgba(255,210,150,0.08)" : "rgba(10,8,6,0.16)";
}

function facet(geo: THREE.BufferGeometry) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.computeVertexNormals();
  return g;
}

function rockGeometry(radius: number, detail: number, seed: number) {
  const g = new THREE.IcosahedronGeometry(radius, detail);
  const p = g.attributes.position;
  const rnd = seeded(seed);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = 1 + 0.18 * Math.sin(x * 7.4 + y * 4.6 + seed) * Math.cos(z * 6.1 + x * 2.4) + (rnd() - 0.5) * 0.08;
    p.setXYZ(i, x * n, y * n * (0.9 + rnd() * 0.08), z * n * 0.78);
  }
  return facet(g);
}

function lavaTexture() {
  const t = canvasTex(256, 256, (c, w, h) => {
    c.fillStyle = "#6a1008";
    c.fillRect(0, 0, w, h);
    const rnd = seeded(9);
    for (let i = 0; i < 28; i++) {
      const g = c.createRadialGradient(rnd() * w, rnd() * h, 2, rnd() * w, rnd() * h, 18 + rnd() * 30);
      g.addColorStop(0, "rgba(255,230,120,0.95)");
      g.addColorStop(0.35, "rgba(255,90,20,0.8)");
      g.addColorStop(1, "rgba(90,10,4,0)");
      c.fillStyle = g;
      c.fillRect(0, 0, w, h);
    }
    c.strokeStyle = "rgba(40,8,4,0.55)";
    c.lineWidth = 3;
    for (let i = 0; i < 16; i++) {
      c.beginPath();
      c.moveTo(rnd() * w, rnd() * h);
      c.lineTo(rnd() * w, rnd() * h);
      c.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}

export { makeDrill };

function makeCrystal() {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({
    color: 0x5af0ff,
    roughness: 0.12,
    metalness: 0.08,
    emissive: 0x1ad4ff,
    emissiveIntensity: 2.2,
    toneMapped: false,
    flatShading: true,
  });
  const shards: [number, number, number, number, number][] = [
    [0, 0.18, 0.22, 0.34, 1.7],
    [0.26, -0.02, 0.16, 0.22, 1.25],
    [-0.24, -0.04, 0.18, 0.2, 1.15],
    [0.1, -0.16, 0.28, 0.16, 0.95],
    [-0.08, 0.02, 0.3, 0.14, 0.8],
  ];
  for (const [x, y, z, r, sy] of shards) {
    const s = mesh(G.oct(r), m, g, x, y, z);
    s.scale.set(0.62, sy, 0.62);
    s.rotation.z = x * 1.4;
  }
  halo(0x66e8ff, 1.15, 0.42, g, 0, 0.08, 0.35);
  return g;
}

function makeChest() {
  const g = new THREE.Group();
  const wood = mat(0xc4843c, { roughness: 0.48, metalness: 0.06, emissive: 0x3a1c08, emissiveIntensity: 0.18 });
  const wood2 = mat(0xe0a056, { roughness: 0.42, metalness: 0.06, emissive: 0x4a2408, emissiveIntensity: 0.16 });
  const gold = mat(0xf0c14a, { roughness: 0.26, metalness: 0.82, emissive: 0x8a5a10, emissiveIntensity: 0.7 });
  mesh(G.rbox(0.86, 0.42, 0.56, 0.06), wood, g, 0, 0, 0.12);
  mesh(G.rbox(0.88, 0.26, 0.58, 0.08), wood2, g, 0, 0.3, 0.12);
  mesh(G.rbox(0.18, 0.18, 0.1, 0.03), gold, g, 0, 0.1, 0.4);
  mesh(G.rbox(0.9, 0.06, 0.6, 0.02), gold, g, 0, 0.14, 0.12);
  mesh(G.rbox(0.08, 0.5, 0.6, 0.02), gold, g, -0.32, 0.12, 0.12);
  mesh(G.rbox(0.08, 0.5, 0.6, 0.02), gold, g, 0.32, 0.12, 0.12);
  halo(0xffd27a, 1.15, 0.32, g, 0, 0.12, 0.4);
  g.scale.setScalar(1.2);
  return g;
}

function jagged(radius: number, seed: number, squash = 0.78) {
  const g = mergeVertices(new THREE.IcosahedronGeometry(radius, 3), 0.001);
  const p = g.attributes.position;
  const rnd = seeded(seed);
  const bias = rnd() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n =
      0.78 +
      0.28 * Math.sin(x * 2.2 + seed + bias) * Math.cos(y * 1.9 + z * 1.5) +
      0.16 * Math.sin(y * 4.8 + seed * 0.4) +
      0.1 * Math.cos(x * 6.4 - z * 3.1 + bias);
    p.setXYZ(i, x * n, y * n * (0.9 + 0.08 * Math.sin(x * 3.2 + seed)), z * n * squash);
  }
  g.computeVertexNormals();
  return g;
}

function makeGas() {
  const g = new THREE.Group();
  const rock = mat(0x6a5340, { roughness: 0.94, metalness: 0.02 });
  const rockLite = mat(0x7d6248, { roughness: 0.9, metalness: 0.02 });
  const crack = mat(0xf7ff9a, { roughness: 0.22, emissive: 0xe6ff3a, emissiveIntensity: 4.2, toneMapped: false });
  const seep = new THREE.MeshStandardMaterial({
    color: 0xe8ff78,
    roughness: 0.5,
    emissive: 0xb6ff30,
    emissiveIntensity: 1.2,
    transparent: true,
    opacity: 0.38,
    toneMapped: false,
    depthWrite: false,
  });
  const body = mesh(jagged(0.58, 11, 0.74), rock, g, 0, -0.02, 0.3);
  body.rotation.z = 0.18;
  body.scale.set(1.08, 1.0, 0.7);
  mesh(jagged(0.32, 19, 0.68), rockLite, g, 0.32, -0.2, 0.22).rotation.z = -0.4;
  mesh(jagged(0.28, 27, 0.68), rock, g, -0.3, 0.18, 0.2).rotation.z = 0.5;
  const pocket = mesh(G.sph(0.1, 12), seep, g, 0.0, 0.0, 0.42);
  pocket.scale.set(1.4, 0.8, 0.55);
  const seam = (x: number, y: number, rot: number, len: number) => {
    const s = mesh(G.rbox(len, 0.05, 0.03, 0.01), crack, g, x, y, 0.52);
    s.rotation.z = rot;
  };
  seam(0.0, 0.06, 0.9, 0.7);
  seam(-0.04, -0.05, -1.1, 0.55);
  seam(0.18, 0.02, 1.25, 0.38);
  seam(-0.18, 0.12, 0.2, 0.34);
  seam(0.06, -0.18, 1.45, 0.3);
  for (let i = 0; i < 2; i++) {
    const vapor = new THREE.Sprite(new THREE.SpriteMaterial({
      map: haloTex(),
      color: 0xf4ffb0,
      transparent: true,
      opacity: 0.7,
      depthWrite: false,
      blending: THREE.NormalBlending,
    }));
    vapor.scale.setScalar(1.35 + i * 0.2);
    vapor.position.set(-0.08 + i * 0.16, 0.52 + i * 0.1, 0.74);
    vapor.name = "vapor" + i;
    g.add(vapor);
  }
  return g;
}

function makeCritter(levelId: number) {
  if (levelId <= 1) return makeWorm();
  const g = new THREE.Group();
  if (levelId === 2) {
    const skin = mat(0x6a7a32, { roughness: 0.45, metalness: 0.08 });
    const band = mat(0xc4b15a, { roughness: 0.4 });
    for (let i = 0; i < 7; i++) {
      const seg = mesh(G.sph(0.28 - i * 0.015, 12), i % 2 ? band : skin, g, -i * 0.34, Math.sin(i) * 0.04, 0.08);
      seg.scale.set(1.15, 0.7, 0.65);
    }
    mesh(G.cone(0.08, 0.28, 6), band, g, 0.34, 0, 0.12).rotation.z = -Math.PI / 2;
  } else if (levelId === 3) {
    const shell = mat(0x3a5f9a, { roughness: 0.35, metalness: 0.25 });
    mesh(G.sph(0.34, 12), shell, g, 0, 0, 0.1).scale.set(1.3, 0.7, 0.8);
    mesh(G.cone(0.08, 0.32, 5), mat(0xbfe8ff, { roughness: 0.2, emissive: 0x66c8ff, emissiveIntensity: 0.8 }), g, 0.28, 0.12, 0.16);
    mesh(G.cone(0.08, 0.32, 5), mat(0xbfe8ff, { roughness: 0.2, emissive: 0x66c8ff, emissiveIntensity: 0.8 }), g, 0.28, -0.12, 0.16);
  } else if (levelId === 4) {
    const shell = mat(0x4a2218, { roughness: 0.55, metalness: 0.1 });
    mesh(G.sph(0.32, 12), shell, g, 0, 0, 0.08).scale.set(1.35, 0.62, 0.7);
    mesh(G.sph(0.16, 10), mat(0xff6a22, { roughness: 0.3, emissive: 0xff3a08, emissiveIntensity: 1.6, toneMapped: false }), g, 0, -0.08, 0.16);
  } else {
    const core = mat(0xffd27a, { roughness: 0.25, emissive: 0xff9a32, emissiveIntensity: 1.8, toneMapped: false });
    mesh(G.sph(0.26, 14), core, g, 0, 0, 0.12);
    mesh(G.tor(0.38, 0.035), mat(0xfff1c4, { roughness: 0.3, emissive: 0xffc46a, emissiveIntensity: 1.1 }), g, 0, 0, 0.12).rotation.x = 1.2;
  }
  g.scale.setScalar(1.25);
  g.userData.baseY = g.children.map((ch) => ch.position.y);
  return g;
}

function makeWorm() {
  const g = new THREE.Group();
  const shell = mat(0x1a6a74, { roughness: 0.38, metalness: 0.22 });
  const plate = mat(0xf0c15a, { roughness: 0.36, metalness: 0.18 });
  const dark = mat(0x12343a, { roughness: 0.5, metalness: 0.12 });
  const head = mesh(G.sph(0.42, 16), shell, g, 0.2, 0.02, 0.12);
  head.scale.set(1.2, 0.82, 0.78);
  mesh(G.cone(0.1, 0.36, 6), plate, g, 0.58, -0.04, 0.18).rotation.z = -Math.PI / 2;
  mesh(G.cone(0.09, 0.32, 6), plate, g, 0.52, 0.16, 0.16).rotation.z = -1.15;
  mesh(G.sph(0.07, 8), dark, g, 0.42, 0.12, 0.28);
  for (let i = 0; i < 9; i++) {
    const y = Math.sin(i * 0.85) * 0.08;
    const seg = mesh(G.sph(0.38 - i * 0.018, 14), i % 2 ? plate : shell, g, -0.38 - i * 0.46, y, 0.08);
    seg.scale.set(1.08, 0.8, 0.7);
    const ridge = mesh(G.tor(0.3 - i * 0.012, 0.035), dark, g, -0.38 - i * 0.46, y, 0.08);
    ridge.rotation.y = Math.PI / 2;
    mesh(G.sph(0.09, 8), dark, g, -0.38 - i * 0.46, y - 0.2, 0.16);
  }
  g.scale.setScalar(1.35);
  g.userData.baseY = g.children.map((ch) => ch.position.y);
  return g;
}

function makeBoss() {
  const g = new THREE.Group();
  const rock = mat(0x5a463c, { roughness: 0.9, metalness: 0.04, flatShading: true });
  const rock2 = mat(0x7a5c4c, { roughness: 0.84, metalness: 0.04, flatShading: true });
  const rockDark = mat(0x2c2420, { roughness: 0.94, metalness: 0.03, flatShading: true });
  const magma = mat(0xff6a28, { roughness: 0.28, emissive: 0xff3a08, emissiveIntensity: 2.4, toneMapped: false });
  const torso = mesh(jagged(1.35, 21, 0.58), rock, g, 0, -0.05, 0);
  torso.scale.set(1.35, 1.05, 0.7);
  const belly = mesh(jagged(0.95, 33, 0.55), rock2, g, 0.05, -0.55, 0.08);
  belly.scale.set(1.2, 0.85, 0.65);
  const head = mesh(jagged(0.86, 48, 0.55), rock2, g, 0.02, 1.12, 0.08);
  head.scale.set(1.22, 0.9, 0.72);
  const brow = mesh(jagged(0.5, 52, 0.48), rockDark, g, 0, 1.38, 0.24);
  brow.scale.set(1.7, 0.42, 0.55);
  const shoulder = (x: number, y: number, r: number, seed: number) => {
    const m = mesh(jagged(r, seed, 0.55), rock2, g, x, y, 0.02);
    m.scale.set(1.05, 0.88, 0.62);
    m.rotation.z = x * 0.12;
  };
  shoulder(-1.45, 0.35, 0.78, 44);
  shoulder(1.5, 0.28, 0.82, 57);
  const arm = (side: number, seed: number) => {
    const upper = mesh(jagged(0.48, seed, 0.5), rock, g, side * 1.85, -0.15, 0.04);
    upper.scale.set(0.85, 1.25, 0.55);
    upper.rotation.z = side * 0.45;
    const fist = mesh(jagged(0.42, seed + 3, 0.5), rock2, g, side * 2.05, -0.95, 0.1);
    fist.scale.set(1.05, 0.8, 0.6);
  };
  arm(-1, 63);
  arm(1, 71);
  const crown = (x: number, y: number, rot: number, h: number, rad: number) => {
    const s = mesh(new THREE.ConeGeometry(rad, h, 7), rockDark, g, x, y, 0.02);
    s.rotation.z = rot;
  };
  crown(-0.55, 1.55, 0.28, 0.7, 0.16);
  crown(0.15, 1.68, -0.08, 0.82, 0.15);
  crown(0.62, 1.5, -0.32, 0.62, 0.13);
  crown(-1.7, 0.85, 0.7, 0.55, 0.12);
  crown(1.75, 0.8, -0.75, 0.58, 0.12);
  crown(-1.15, 1.15, 0.55, 0.64, 0.14);
  crown(1.22, 1.05, -0.62, 0.7, 0.15);
  crown(-2.15, 0.15, 1.15, 0.72, 0.13);
  crown(2.2, 0.05, -1.2, 0.68, 0.12);
  crown(-0.9, -0.85, 0.9, 0.5, 0.12);
  crown(1.05, -0.95, -0.85, 0.54, 0.13);
  const crack = mesh(G.rbox(1.15, 0.09, 0.07, 0.02), magma, g, 0.0, 0.15, 0.92);
  crack.rotation.z = 0.35;
  mesh(G.rbox(0.7, 0.07, 0.06, 0.02), magma, g, -0.28, -0.28, 0.9).rotation.z = -0.65;
  mesh(G.rbox(0.55, 0.07, 0.06, 0.02), magma, g, 0.38, -0.12, 0.88).rotation.z = 1.0;
  const maw = mesh(G.rbox(0.7, 0.12, 0.08, 0.03), magma, g, 0.02, 0.78, 0.55);
  maw.rotation.z = -0.08;
  halo(0xff5a22, 4.6, 0.42, g, 0, 0.05, 0.55);
  const glow = new THREE.PointLight(0xff6a28, 3.4, 8, 2);
  glow.position.set(0, 0.2, 1.2);
  g.add(glow);
  g.scale.setScalar(1.22);
  return g;
}

function strataOf(sim: Sim, r: number): string {
  const band = sim.level.layout.strata.find((s) => r <= s.until);
  const name = band?.kind ?? "keras";
  if (r >= sim.rows - 1) return "bed";
  if (name === "tanah") return "soil";
  if (name === "lempung") return "clay";
  if (name === "batu") return "rock";
  return "hard";
}

export class World {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140);
  renderer: THREE.WebGLRenderer;
  parts: Particles;
  chips: Chips;
  fx: Fx;
  rockMap: THREE.Texture;
  drill = makeDrill();
  boss = makeBoss();
  terrain = new THREE.Group();
  props = new THREE.Group();
  ground: THREE.Mesh | null = null;
  groundField: GroundField | null = null;
  kindMark: string[] | null = null;
  viewX = 0;
  viewY = 0;
  viewOn = false;
  drillDust = 0;
  bossBoxAt = -1;
  lavaMat: THREE.ShaderMaterial;
  lavaPockets = new THREE.Group();
  dummy = new THREE.Object3D();
  crystals = new Map<number, THREE.Group>();
  chests = new Map<number, THREE.Group>();
  gases = new Map<number, THREE.Group>();
  worms: THREE.Group[] = [];
  boulders: THREE.Mesh[] = [];
  lavaTex: THREE.Texture;
  lavaMesh: THREE.Mesh | null = null;
  back: THREE.Mesh | null = null;
  sim: Sim | null = null;
  camX = 0;
  camY = 0;
  shake = 0;
  t = 0;
  quality = 1.5;
  dugMark = -1;
  closeup = false;
  bossMixer: THREE.AnimationMixer | null = null;
  bossFit = 1.38;
  bossLift = 1.55;
  bossToken = 0;
  ventFx: THREE.Mesh | null = null;

  constructor(canvas: HTMLCanvasElement) {
    const coarse = window.matchMedia?.("(pointer: coarse)").matches ?? false;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: !coarse, powerPreference: "high-performance", alpha: false });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene.background = new THREE.Color(0x1c120e);
    this.scene.fog = new THREE.FogExp2(0x1c120e, 0.018);
    this.parts = new Particles(this.scene);
    this.chips = new Chips(this.scene);
    this.fx = new Fx(this.scene);
    this.rockMap = rockTexture();
    this.lavaTex = lavaTexture();
    this.lavaMat = lavaMaterial();
    this.scene.add(this.terrain, this.props, this.drill.root, this.boss);
    this.lights();
    this.env();
    this.resize();
    window.addEventListener("resize", this.resize);
    window.visualViewport?.addEventListener("resize", this.resize);
    window.visualViewport?.addEventListener("scroll", this.resize);
  }

  lights() {
    this.scene.add(new THREE.HemisphereLight(0xffe6cc, 0x3a2418, 1.15));
    const key = new THREE.DirectionalLight(0xfff4e4, 2.25);
    key.position.set(4, 7, 11);
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0x9ec8ff, 0.55);
    fill.position.set(-7, 1, 8);
    this.scene.add(fill);
    const lava = new THREE.PointLight(0xff4a18, 3.2, 18, 2);
    lava.position.set(0, -58, 3);
    lava.name = "lavaLight";
    this.scene.add(lava);
  }

  env() {
    const pm = new THREE.PMREMGenerator(this.renderer);
    const env = new THREE.Scene();
    env.add(new THREE.Mesh(new THREE.SphereGeometry(8, 12, 8), new THREE.MeshBasicMaterial({ color: 0x3a2418, side: THREE.BackSide })));
    const panel = (col: number, x: number, y: number, z: number) => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(5, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(3), side: THREE.DoubleSide }));
      p.position.set(x, y, z);
      p.lookAt(0, 0, 0);
      env.add(p);
    };
    panel(0xff8a3a, -4, 2, 3);
    panel(0x66e0ff, 4, 1, 3);
    panel(0xff3a18, 0, -4, 2);
    this.scene.environment = pm.fromScene(env, 0.04).texture;
    this.scene.environmentIntensity = 0.9;
    pm.dispose();
  }

  resize = () => {
    const vv = window.visualViewport;
    const w = Math.max(1, Math.round(vv?.width ?? window.innerWidth));
    const h = Math.max(1, Math.round(vv?.height ?? window.innerHeight));
    const left = Math.round(vv?.offsetLeft ?? 0);
    const top = Math.round(vv?.offsetTop ?? 0);
    const root = document.documentElement;
    root.style.setProperty("--vv-w", w + "px");
    root.style.setProperty("--vv-h", h + "px");
    root.style.setProperty("--vv-left", left + "px");
    root.style.setProperty("--vv-top", top + "px");
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = w + "px";
    this.renderer.domElement.style.height = h + "px";
    this.camera.aspect = w / h;
    this.camera.fov = w < h ? 50 : 42;
    this.camera.updateProjectionMatrix();
  };

  setView(x: number, y: number) {
    this.viewX = x;
    this.viewY = y;
    this.viewOn = true;
  }

  setQuality(q: "auto" | "low" | "medium" | "high") {
    const pr = q === "low" ? 1 : Math.min(1.5, window.devicePixelRatio || 1);
    this.quality = pr;
    this.renderer.setPixelRatio(pr);
  }

  load(sim: Sim) {
    this.sim = sim;
    this.clearLevel();
    const w = sim.cols * CELL;
    const h = sim.rows * CELL;
    const mood: Record<string, { bg: number; back: number }> = {
      "tanah-biru": { bg: 0x1c120e, back: 0x8a7464 },
      "lempung-basah": { bg: 0x14180e, back: 0x6e7848 },
      "batu-kristal": { bg: 0x0c1420, back: 0x6a84a8 },
      magma: { bg: 0x1a0c08, back: 0x8a4a32 },
      inti: { bg: 0x1a1006, back: 0xa87838 },
    };
    const look = mood[sim.level.theme] ?? mood["tanah-biru"];
    this.scene.background = new THREE.Color(look.bg);
    this.scene.fog = new THREE.FogExp2(look.bg, 0.016);
    const backMat = new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0.02, color: look.back });
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(w + 4, h + 8), backMat);
    this.back.position.set(0, -h / 2 + 1.4, -1.7);
    this.terrain.add(this.back);
    this.lavaPockets = new THREE.Group();
    this.terrain.add(this.lavaPockets);
    this.dugMark = -1;
    this.kindMark = null;
    this.viewOn = false;
    this.syncTerrain(true);

    const surface = new THREE.Group();
    const soil = mat(0x5a3824, { roughness: 0.86, flatShading: true });
    const crust = mat(0x7a4e32, { roughness: 0.8, flatShading: true });
    mesh(G.rbox(w + 1.2, 1.6, 1.6, 0.2), soil, surface, 0, 1.15, -0.2);
    mesh(G.rbox(w + 0.4, 0.45, 1.3, 0.12), crust, surface, 0, 0.28, 0.05);
    const wood = mat(0x6a4328, { roughness: 0.7 });
    mesh(G.rbox(3.4, 0.22, 1.1, 0.05), wood, surface, 0, 0.55, 0.35);
    mesh(G.cyl(0.1, 0.12, 2.2, 8), wood, surface, -1.35, 1.55, 0.2);
    mesh(G.cyl(0.1, 0.12, 2.2, 8), wood, surface, 1.35, 1.55, 0.2);
    mesh(G.rbox(3.1, 0.14, 0.18, 0.04), wood, surface, 0, 2.55, 0.2);
    this.terrain.add(surface);

    const lavaY = sim.worldY(sim.rows - 2);
    const rockMat = mat(0x3a302a, { roughness: 0.9, metalness: 0.03 });
    const rockLite = mat(0x56483c, { roughness: 0.84, metalness: 0.03 });
    const rockDeep = mat(0x241c18, { roughness: 0.94, metalness: 0.02 });
    const floorFill = new THREE.Mesh(new THREE.PlaneGeometry(w + 6, 12), new THREE.MeshBasicMaterial({ color: 0xff6a18 }));
    floorFill.position.set(0, lavaY - 3.6, -0.2);
    this.terrain.add(floorFill);
    const lavaGeo = new THREE.PlaneGeometry(w + 6, 9.2, 48, 10);
    const lp = lavaGeo.attributes.position;
    for (let i = 0; i < lp.count; i++) {
      const x = lp.getX(i);
      const y = lp.getY(i);
      if (y > 3.6) lp.setY(i, y + Math.sin(x * 1.7) * 0.28 + Math.sin(x * 3.4 + 1.2) * 0.16);
    }
    lavaGeo.computeVertexNormals();
    this.lavaMesh = new THREE.Mesh(lavaGeo, this.lavaMat);
    this.lavaMesh.position.set(0, lavaY - 2.35, 0.34);
    this.terrain.add(this.lavaMesh);
    halo(0xff5a18, 14, 0.4, this.terrain, 0, lavaY + 0.4, 0.95);
    for (let k = 0; k < 14; k++) {
      const rx = -7.4 + k * 1.15;
      const rock = mesh(jagged(0.28 + (k % 4) * 0.06, 40 + k, 0.62), k % 2 ? rockMat : rockLite, this.terrain, rx, lavaY + 0.15 + ((k * 3) % 5) * 0.06, 0.5);
      rock.scale.set(1.15, 0.42, 0.65);
      rock.rotation.z = k * 0.4;
    }
    for (const [cc, rr] of sim.level.checkpoints) {
      const cx = sim.worldX(cc);
      const cy = sim.worldY(rr);
      const rim: [number, number, number][] = [
        [-1.55, 1.45, 0.42], [0, 1.62, 0.36], [1.55, 1.4, 0.4],
        [-1.62, 0, 0.38], [1.62, -0.1, 0.4],
        [-1.5, -1.45, 0.44], [0.1, -1.6, 0.34], [1.48, -1.42, 0.42],
      ];
      rim.forEach(([dx, dy, rad], i) => {
        const lipMat = mat(i % 2 ? 0x8a5430 : 0x6e4024, { roughness: 0.9, metalness: 0.02 });
        const lip = mesh(jagged(rad, 200 + cc * 9 + rr + i, 0.55), lipMat, this.terrain, cx + dx, cy + dy, 0.42);
        lip.rotation.z = i * 0.4;
        lip.scale.set(1.15, 0.7, 0.55);
      });
    }
    const cav = sim.level.layout.cavernRow;
    const ceilY = sim.worldY(cav) + 0.85;
    const ceilBand = mesh(jagged(1.35, 9, 0.48), rockMat, this.terrain, 0, ceilY + 0.45, -0.25);
    ceilBand.scale.set(5.4, 0.7, 0.75);
    mesh(jagged(1.1, 14, 0.5), rockLite, this.terrain, -2.4, ceilY + 0.2, -0.1).scale.set(1.6, 0.7, 0.7);
    mesh(jagged(1.15, 18, 0.5), rockMat, this.terrain, 2.5, ceilY + 0.15, -0.1).scale.set(1.7, 0.72, 0.7);
    for (let i = 0; i < 13; i++) {
      const x = -3.6 + i * 0.6;
      const h = 1.15 + ((i * 5) % 6) * 0.22;
      const spike = mesh(new THREE.ConeGeometry(0.18 + (i % 3) * 0.05, h * 0.72, 8), i % 2 ? rockLite : rockMat, this.terrain, x, ceilY - h * 0.28, -0.55);
      spike.rotation.z = ((i % 5) - 2) * 0.12;
      if (i % 2 === 0) {
        const drip = mesh(new THREE.ConeGeometry(0.1, h * 0.7, 7), rockLite, this.terrain, x + 0.24, ceilY - h * 0.28, 0.16);
        drip.rotation.z = 0.16;
      }
    }
    for (let i = 0; i < 10; i++) {
      const side = i < 5 ? -1 : 1;
      const y = sim.worldY(cav + (i % 5)) - 0.15;
      const wall = mesh(jagged(1.2 + (i % 3) * 0.14, 80 + i, 0.55), i % 2 ? rockLite : rockMat, this.terrain, side * (4.15 + (i % 2) * 0.2), y, -0.05 + (i % 3) * 0.08);
      wall.scale.set(1.15, 1.55, 0.72);
      wall.rotation.z = side * 0.16;
    }
    for (let i = 0; i < 9; i++) {
      const back = mesh(jagged(1.35 + (i % 3) * 0.16, 120 + i, 0.48), rockDeep, this.terrain, -4.8 + i * 1.2, sim.worldY(cav + 1 + (i % 4)), -1.35);
      back.scale.set(1.3, 1.6, 0.6);
    }
    const backCave = new THREE.Mesh(
      new THREE.PlaneGeometry(w + 2, 14),
      new THREE.MeshStandardMaterial({ map: this.rockMap, color: 0x6a5648, roughness: 0.96 }),
    );
    backCave.position.set(0, sim.worldY(cav + 3), -2.05);
    this.terrain.add(backCave);
    const light = this.scene.getObjectByName("lavaLight");
    if (light) light.position.set(0, sim.worldY(sim.rows - 2) + 0.6, 3.2);
    const oldCave = this.scene.getObjectByName("caveLight");
    if (oldCave) this.scene.remove(oldCave);
    const caveLight = new THREE.PointLight(0xffe0c4, 11.2, 28, 2);
    caveLight.position.set(0, sim.worldY(sim.level.layout.cavernRow + 2), 3.4);
    caveLight.name = "caveLight";
    this.scene.add(caveLight);

    for (let k = 0; k < sim.creatures.length; k++) {
      const worm = makeCritter(sim.level.id);
      this.props.add(worm);
      this.worms.push(worm);
    }
    const boulderMat = mat(0x6a6258, { roughness: 0.66, metalness: 0.08, flatShading: true });
    for (let k = 0; k < sim.boulders.length; k++) {
      const b = mesh(G.ico(0.42, 1), boulderMat, this.props);
      this.boulders.push(b);
    }
    this.camX = sim.px;
    this.camY = sim.py;
    this.placeCam(1);
  }

  clearLevel() {
    this.terrain.clear();
    this.props.clear();
    this.ground = null;
    this.groundField = null;
    this.kindMark = null;
    this.lavaPockets = new THREE.Group();
    this.crystals.clear();
    this.chests.clear();
    this.gases.clear();
    this.worms = [];
    this.boulders = [];
    this.back = null;
    this.lavaMesh = null;
    this.ventFx = null;
  }

  syncTerrain(force = false) {
    const sim = this.sim;
    if (!sim) return;
    const changed: Array<[number, number]> = [];
    if (!force && this.kindMark && this.groundField) {
      for (let r = 0; r < sim.rows; r++) {
        for (let c = 0; c < sim.cols; c++) {
          const i = sim.idx(c, r);
          if (this.kindMark[i] !== sim.kind[i]) changed.push([c, r]);
        }
      }
      if (!changed.length) return;
      this.groundField.refresh(sim, changed);
      this.kindMark = sim.kind.slice();
      this.syncProps();
      return;
    }
    if (this.ground) {
      this.terrain.remove(this.ground);
      this.ground.geometry.dispose();
    }
    this.groundField = new GroundField(sim);
    this.kindMark = sim.kind.slice();
    const groundMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0.02, flatShading: false, side: THREE.DoubleSide });
    groundMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRock;");
      shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nvRock = (modelMatrix * vec4(transformed, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
varying vec3 vRock;
float rockHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float rockNoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  float a = rockHash(i); float b = rockHash(i + vec2(1.0, 0.0));
  float c = rockHash(i + vec2(0.0, 1.0)); float d = rockHash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
float n = rockNoise(vRock.xy * 0.85) * 0.55 + rockNoise(vRock.xy * 2.1) * 0.3 + rockNoise(vRock.xy * 4.4) * 0.15;
diffuseColor.rgb *= 0.92 + n * 0.14;`);
    };
    this.ground = new THREE.Mesh(this.groundField!.geometry, groundMat);
    this.terrain.add(this.ground);
    this.lavaPockets.clear();
    for (let r = 0; r < sim.rows; r++) {
      for (let c = 0; c < sim.cols; c++) {
        if (sim.kindAt(c, r) !== "lava" || r >= sim.rows - 2) continue;
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.85, 4, 3), this.lavaMat);
        pool.position.set(sim.worldX(c), sim.worldY(r), 0.08);
        this.lavaPockets.add(pool);
      }
    }
    this.syncProps();
  }

  syncProps() {
    const sim = this.sim;
    if (!sim) return;
    const seenC = new Set<number>();
    const seenH = new Set<number>();
    const seenG = new Set<number>();
    for (let r = 0; r < sim.rows; r++) {
      for (let c = 0; c < sim.cols; c++) {
        const i = sim.idx(c, r);
        const k = sim.kindAt(c, r);
        if (k === "crystal") {
          seenC.add(i);
          if (!this.crystals.has(i)) {
            const g = makeCrystal();
            g.position.set(sim.worldX(c), sim.worldY(r), 0.62);
            this.props.add(g);
            this.crystals.set(i, g);
          }
        } else if (k === "chest") {
          seenH.add(i);
          if (!this.chests.has(i)) {
            const g = makeChest();
            g.position.set(sim.worldX(c), sim.worldY(r) - 0.05, 0.64);
            this.props.add(g);
            this.chests.set(i, g);
          }
        } else if (k === "gas") {
          seenG.add(i);
          if (!this.gases.has(i)) {
            const g = makeGas();
            g.position.set(sim.worldX(c), sim.worldY(r), 0.6);
            this.props.add(g);
            this.gases.set(i, g);
          }
        }
      }
    }
    for (const [i, g] of this.crystals) if (!seenC.has(i)) { this.props.remove(g); this.crystals.delete(i); }
    for (const [i, g] of this.chests) if (!seenH.has(i)) { this.props.remove(g); this.chests.delete(i); }
    for (const [i, g] of this.gases) if (!seenG.has(i)) { this.props.remove(g); this.gases.delete(i); }
  }

  placeCam(k: number) {
    const sim = this.sim;
    if (!sim) return;
    const followX = this.viewOn ? this.viewX : sim.px;
    const followY = this.viewOn ? this.viewY : sim.py;
    this.camX = lerp(this.camX, followX, k);
    this.camY = lerp(this.camY, followY + 0.2, k);
    const portrait = this.camera.aspect < 1;
    const inCave = sim.bossAlive && sim.py < sim.worldY(sim.level.layout.cavernRow) + 1.4;
    const dist = this.closeup ? 11.8 : inCave ? (portrait ? 17.4 : 14.2) : portrait ? 15.6 : 12.2;
    const shakeX = (Math.random() - 0.5) * this.shake;
    const shakeY = (Math.random() - 0.5) * this.shake;
    if (this.closeup) {
      this.camera.position.set(this.camX + 0.35, this.camY - 0.55, dist);
      this.camera.lookAt(this.camX, this.camY - 0.85, 0);
      return;
    }
    if (inCave) {
      const midY = (sim.py + sim.bossY) * 0.5;
      this.camera.position.set(shakeX, midY + 0.15 + shakeY, dist + 1.6);
      this.camera.lookAt(0, midY - 0.1, 0);
      return;
    }
    this.camera.position.set(this.camX * 0.16 + shakeX, this.camY + 1.35 + shakeY, dist);
    this.camera.lookAt(this.camX * 0.16, this.camY - 3.15, 0);
  }

  async loadBoss(levelId: number) {
    const token = ++this.bossToken;
    try {
      const gltf = await new GLTFLoader().loadAsync(`./assets/bosses/level${levelId}.glb`);
      if (token !== this.bossToken) return;
      this.scene.remove(this.boss);
      const root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const size = new THREE.Vector3();
      box.getSize(size);
      this.bossFit = Math.min(3.35 / Math.max(size.y, 0.2), 4.8 / Math.max(size.x, size.z, 0.2));
      root.scale.setScalar(this.bossFit);
      const fitted = new THREE.Box3().setFromObject(root);
      this.bossLift = -fitted.min.y + 0.15;
      this.boss = root;
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
        for (const raw of mats) {
          const mat = raw as THREE.MeshStandardMaterial;
          if (!mat.color) continue;
          if (mat.color.r + mat.color.g + mat.color.b < 0.35) mat.color.multiplyScalar(4.2);
          mat.roughness = Math.min(mat.roughness ?? 0.7, 0.72);
        }
      });
      this.scene.add(root);
      this.bossMixer = new THREE.AnimationMixer(root);
      const clip = gltf.animations.find((a) => /idle|walk|flying/i.test(a.name)) ?? gltf.animations[0];
      if (clip) this.bossMixer.clipAction(clip).play();
    } catch {
      this.bossFit = 1.38;
      this.bossLift = 1.55;
    }
  }

  update(dt: number, menu: boolean, shop = false) {
    this.t += dt;
    const sim = this.sim;
    this.parts.update(dt);
    this.chips.update(dt);
    this.fx.update(dt);
    this.lavaMat.uniforms.uTime.value = this.t;
    if (this.lavaTex) {
      this.lavaTex.offset.x = this.t * 0.04;
      this.lavaTex.offset.y = Math.sin(this.t * 0.8) * 0.05;
    }
    if (!sim || menu) {
      this.drill.root.visible = true;
      this.drill.root.position.set(0, (shop ? 1.15 : 0.22) + Math.sin(this.t) * 0.04, 0.55);
      this.drill.root.rotation.z = Math.sin(this.t * 0.6) * 0.04;
      this.drill.bit.rotation.y += dt * 9;
      this.boss.visible = false;
      this.props.visible = false;
      for (const worm of this.worms) worm.visible = false;
      for (const boulder of this.boulders) boulder.visible = false;
      this.camera.position.set(0.02, shop ? -1.55 : -0.15, shop ? 10.4 : 12.6);
      this.camera.lookAt(0, shop ? -2.15 : -1.05, 0);
      return;
    }
    this.props.visible = true;
    this.drill.root.visible = true;
    const drawX = this.viewOn ? this.viewX : sim.px;
    const drawY = this.viewOn ? this.viewY : sim.py;
    this.drill.root.position.set(drawX, drawY, 0.72);
    const tilt = 1 - Math.exp(-10 * dt);
    this.drill.body.rotation.z = lerp(this.drill.body.rotation.z, -sim.inputX * 0.25, tilt);
    this.drill.root.rotation.z = lerp(this.drill.root.rotation.z, clamp(-sim.vx * 0.1, -0.45, 0.45), tilt);
    this.drill.bit.rotation.y += dt * (sim.drilling ? 22 : 6);
    this.drill.lamp.intensity = sim.drilling ? 2.6 : 1.5;

    this.syncTerrain();
    for (let i = 0; i < sim.creatures.length; i++) {
      const cr = sim.creatures[i];
      const w = this.worms[i];
      if (!w) continue;
      w.visible = cr.alive;
      w.position.set(cr.x, cr.y, 0.55);
      w.rotation.z = Math.atan2(cr.vy, cr.vx);
      const base = w.userData.baseY as number[] | undefined;
      w.children.forEach((ch, idx) => {
        ch.position.y = (base?.[idx] ?? ch.position.y) + Math.sin(this.t * 7 + idx) * 0.045;
      });
    }
    for (let i = 0; i < sim.boulders.length; i++) {
      const b = sim.boulders[i];
      const m = this.boulders[i];
      if (!m) continue;
      m.visible = b.alive;
      m.position.set(sim.worldX(b.col) + (b.shake > 0 && !b.falling ? Math.sin(this.t * 28) * 0.06 : 0), b.y, 0.4);
      if (b.falling) m.rotation.z += dt * 4;
    }
    this.bossMixer?.update(dt);
    this.boss.visible = sim.bossAlive;
    this.boss.rotation.y = Math.PI + Math.sin(this.t * 0.8) * 0.12;
    this.boss.scale.setScalar((sim.bossTele > 0 ? 1.04 : 1) * this.bossFit);
    this.boss.position.set(sim.bossX, 0, 0.55);
    if (this.t - this.bossBoxAt > 0.12) {
      this.bossBoxAt = this.t;
      this.boss.updateMatrixWorld(true);
      const bossBox = new THREE.Box3().setFromObject(this.boss);
      const bossMid = (bossBox.min.y + bossBox.max.y) * 0.5;
      this.boss.position.y += sim.bossY - 0.15 - bossMid;
      this.bossLift = this.boss.position.y;
    } else {
      this.boss.position.y = this.bossLift;
    }
    for (const g of this.gases.values()) {
      for (let i = 0; i < 2; i++) {
        const vapor = g.getObjectByName("vapor" + i);
        if (!vapor) continue;
        const rise = (this.t * 0.42 + i * 0.16) % 1;
        vapor.position.y = 0.28 + rise * 1.05;
        vapor.position.x = -0.1 + (i % 3) * 0.1 + Math.sin(this.t * 1.8 + i) * 0.1;
        vapor.scale.setScalar(0.95 + rise * 0.85);
        const mat = (vapor as THREE.Sprite).material as THREE.SpriteMaterial;
        mat.opacity = 0.95 * (1 - rise * 0.55);
        vapor.scale.setScalar(1.25 + rise * 1.05);
      }
    }
    for (const g of this.crystals.values()) {
      g.rotation.y = this.t * 0.55;
      if (sim.level.id === 3) {
        const pulse = Math.sin(this.t * 2.4) > 0.55;
        g.scale.setScalar(pulse ? 1.18 : 1);
      }
    }
    if (sim.level.id === 4) {
      if (!this.ventFx) {
        this.ventFx = new THREE.Mesh(
          new THREE.ConeGeometry(0.55, 2.6, 12),
          new THREE.MeshStandardMaterial({ color: 0xffc078, emissive: 0xff4a10, emissiveIntensity: 2.8, transparent: true, opacity: 0.0, toneMapped: false, depthWrite: false }),
        );
        this.props.add(this.ventFx);
      }
      const phase = sim.time % 2.8;
      const hot = phase > 1.35 && phase < 2.45;
      this.ventFx.visible = true;
      this.ventFx.position.set(sim.ventX, sim.py - 0.15, 0.9);
      (this.ventFx.material as THREE.MeshStandardMaterial).opacity = hot ? 0.95 : 0.42;
      (this.ventFx.material as THREE.MeshStandardMaterial).emissiveIntensity = hot ? 4.2 : 1.6;
      if (hot) this.parts.burst(sim.ventX, sim.py - 0.4, 0.8, 0xff7a28, 2, 1.6, 0.28);
    } else if (this.ventFx) this.ventFx.visible = false;

    for (const ev of sim.events) {
      if (ev.type === "dig" && ev.x !== undefined && ev.y !== undefined) this.parts.burst(ev.x, ev.y, 0.45, 0xc48a4a, 10, 2.6, 0.38);
      if (ev.type === "crystal" && ev.x !== undefined && ev.y !== undefined) this.parts.burst(ev.x, ev.y, 0.5, 0x66e8ff, 16, 3.2, 0.48);
      if (ev.type === "relic" && ev.x !== undefined && ev.y !== undefined) this.parts.burst(ev.x, ev.y, 0.5, 0xffd27a, 18, 3.4, 0.52);
      if ((ev.type === "boom" || ev.type === "bomb") && ev.x !== undefined && ev.y !== undefined) {
        this.parts.burst(ev.x, ev.y, 0.55, 0xff6a22, 26, 5.2, 0.55);
        this.fx.ring(ev.x, ev.y, 0xff8844, 2.6);
        this.shake = 0.2;
      }
      if (ev.type === "hurt") this.shake = 0.22;
      if (ev.type === "bosshit") this.parts.burst(sim.bossX, sim.bossY, 0.7, 0xffaa66, 12, 3.2, 0.38);
    }
    this.shake = Math.max(0, this.shake - dt * 0.8);
    this.drillDust -= dt;
    if (sim.drilling && this.drillDust <= 0) {
      this.drillDust = 0.08;
      this.parts.burst(drawX, drawY - 1.7, 0.98, 0xfff6d2, 2, 4.2, 0.28);
      this.parts.burst(drawX, drawY - 1.45, 0.94, 0xff8a28, 2, 3.2, 0.24);
      this.chips.burst(drawX, drawY - 1.4, 0.86, 0xc4a080, 2, 2.4, 0.55);
    }
    if (sim.py < sim.worldY(sim.level.layout.cavernRow) && Math.random() < 0.08) {
      this.parts.burst((Math.random() - 0.5) * 5, sim.worldY(sim.rows - 2) + 0.2, 0.3, 0xff7a28, 1, 0.8, 0.35);
    }
    this.placeCam(1 - Math.exp(-8 * dt));
    void menu;
  }

  bossDebug() {
    const box = new THREE.Box3().setFromObject(this.boss);
    return {
      min: box.min.toArray(),
      max: box.max.toArray(),
      pos: this.boss.position.toArray(),
      fit: this.bossFit,
      lift: this.bossLift,
      visible: this.boss.visible,
      cam: this.camera.position.toArray(),
    };
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
