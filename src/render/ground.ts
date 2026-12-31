import * as THREE from "three";
import type { Sim } from "../game/sim";
import { canvasTex } from "./kit";

const SUB = 4;

function hash(x: number, y: number) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function noise(x: number, y: number) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy);
  const b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1);
  const d = hash(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function fbm(x: number, y: number) {
  return noise(x, y) * 0.52 + noise(x * 2.07, y * 2.13) * 0.28 + noise(x * 4.11, y * 3.97) * 0.14 + noise(x * 8.3, y * 8.1) * 0.06;
}

function openCell(sim: Sim, c: number, r: number) {
  const k = sim.kindAt(c, r);
  return k === "air" || k === "lava";
}

function warp(x: number, y: number) {
  return {
    x: x + (fbm(x * 0.55, y * 0.55) - 0.5) * 0.16,
    y: y + (fbm(x * 0.48 + 4, y * 0.52) - 0.5) * 0.2,
  };
}

function surfaceZ(x: number, y: number) {
  return 0.01 + fbm(x * 0.62, y * 0.58) * 0.36 + fbm(x * 1.7 + 6, y * 1.55) * 0.16 + fbm(x * 3.8, y * 4.6 + 2) * 0.07;
}

function mix(a: number[], b: number[], t: number) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function toLinear(rgb: number[]) {
  const c = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2], THREE.SRGBColorSpace);
  return [c.r, c.g, c.b];
}

function strataColor(sim: Sim, x: number, y: number) {
  const warpY = (fbm(x * 0.35, y * 0.22) - 0.5) * 3.4 + (fbm(x * 0.9 + 2, y * 0.4) - 0.5) * 1.4;
  const depth = -y + warpY;
  const palettes: Record<string, Record<string, number[]>> = {
    "tanah-biru": { tanah: [0.46, 0.26, 0.14], lempung: [0.66, 0.34, 0.14], batu: [0.24, 0.32, 0.42], keras: [0.14, 0.18, 0.26] },
    "lempung-basah": { tanah: [0.34, 0.3, 0.16], lempung: [0.42, 0.38, 0.18], batu: [0.22, 0.3, 0.24], keras: [0.12, 0.18, 0.16] },
    "batu-kristal": { tanah: [0.28, 0.3, 0.4], lempung: [0.32, 0.36, 0.5], batu: [0.22, 0.34, 0.52], keras: [0.12, 0.18, 0.32] },
    magma: { tanah: [0.32, 0.16, 0.12], lempung: [0.42, 0.18, 0.1], batu: [0.28, 0.12, 0.1], keras: [0.16, 0.08, 0.08] },
    inti: { tanah: [0.36, 0.22, 0.12], lempung: [0.48, 0.28, 0.1], batu: [0.4, 0.22, 0.08], keras: [0.28, 0.12, 0.06] },
  };
  const palette = palettes[sim.level.theme] ?? palettes["tanah-biru"];
  const bands = sim.level.layout.strata;
  let idx = bands.length - 1;
  for (let i = 0; i < bands.length; i++) {
    if (depth <= bands[i].until + 0.35) {
      idx = i;
      break;
    }
  }
  const kind = bands[idx]?.kind ?? "keras";
  let col = palette[kind] ?? palette.keras;
  const edge = bands[idx]?.until ?? depth;
  const dist = edge - depth;
  if (idx < bands.length - 1 && dist < 1.6) {
    const next = palette[bands[idx + 1].kind] ?? col;
    col = mix(col, next, 1 - dist / 1.6);
  }
  if (idx > 0) {
    const prevEdge = bands[idx - 1].until;
    const up = depth - prevEdge;
    if (up < 1.3) col = mix(palette[bands[idx - 1].kind] ?? col, col, up / 1.3);
  }
  const grain = fbm(x * 0.72, y * 0.68);
  const blot = fbm(x * 1.35 + 9, y * 1.22);
  const n = 0.94 + grain * 0.1 + (blot - 0.5) * 0.05;
  return toLinear([col[0] * n, col[1] * n, col[2] * n]);
}

export function rockTexture() {
  const t = canvasTex(512, 512, (c, w, h) => {
    const img = c.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = fbm((x / w) * 5.5, (y / h) * 5.2);
        const n2 = fbm((x / w) * 13 + 4, (y / h) * 11);
        const n3 = fbm((x / w) * 27 + 8, (y / h) * 23);
        const v = 150 + n * 78 + (n2 - 0.5) * 46 + (n3 - 0.5) * 22;
        const i = (y * w + x) * 4;
        img.data[i] = v;
        img.data[i + 1] = v - 8;
        img.data[i + 2] = v - 16;
        img.data[i + 3] = 255;
      }
    }
    c.putImageData(img, 0, 0);
    c.strokeStyle = "rgba(42, 32, 26, 0.34)";
    for (let i = 0; i < 22; i++) {
      c.lineWidth = 1 + (i % 2);
      c.beginPath();
      let x = (i * 89) % w;
      let y = (i * 47) % h;
      c.moveTo(x, y);
      for (let k = 0; k < 7; k++) {
        x += Math.sin(i * 1.7 + k) * 16;
        y += 8 + ((i + k * 3) % 11);
        c.lineTo(x, y);
      }
      c.stroke();
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 1);
  return t;
}

const GRID = SUB + 1;
const CELL_VERTS = GRID * GRID + 16;
const CELL_IDX = SUB * SUB * 6 + 24;

export class GroundField {
  geometry: THREE.BufferGeometry;
  private pos: Float32Array;
  private col: Float32Array;
  private uv: Float32Array;
  private idx: Uint32Array;
  private cols: number;
  private rows: number;
  private cursor = 0;
  private indexCursor = 0;

  constructor(sim: Sim) {
    this.cols = sim.cols;
    this.rows = sim.rows;
    const cells = sim.cols * sim.rows;
    this.pos = new Float32Array(cells * CELL_VERTS * 3);
    this.col = new Float32Array(cells * CELL_VERTS * 3);
    this.uv = new Float32Array(cells * CELL_VERTS * 2);
    this.idx = new Uint32Array(cells * CELL_IDX);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute("uv", new THREE.BufferAttribute(this.uv, 2).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage));
    this.rebuild(sim);
  }

  rebuild(sim: Sim) {
    for (let r = 0; r < sim.rows; r++) for (let c = 0; c < sim.cols; c++) this.writeCell(sim, c, r);
    this.upload();
  }

  refresh(sim: Sim, cells: Array<[number, number]>) {
    const seen = new Set<number>();
    for (const [c, r] of cells) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nc = c + dc;
          const nr = r + dr;
          if (!sim.inb(nc, nr)) continue;
          const key = nr * sim.cols + nc;
          if (seen.has(key)) continue;
          seen.add(key);
          this.writeCell(sim, nc, nr);
        }
      }
    }
    this.upload();
  }

  private slot(c: number, r: number) {
    return r * this.cols + c;
  }

  private pushVert(x: number, y: number, z: number, rgb: number[]) {
    const i = this.cursor++;
    this.pos[i * 3] = x;
    this.pos[i * 3 + 1] = y;
    this.pos[i * 3 + 2] = z;
    this.col[i * 3] = rgb[0];
    this.col[i * 3 + 1] = rgb[1];
    this.col[i * 3 + 2] = rgb[2];
    this.uv[i * 2] = x * 0.28;
    this.uv[i * 2 + 1] = y * 0.28;
    return i;
  }

  private quad(a: number, b: number, c: number, d: number) {
    const i = this.indexCursor;
    this.idx[i] = a;
    this.idx[i + 1] = c;
    this.idx[i + 2] = b;
    this.idx[i + 3] = a;
    this.idx[i + 4] = d;
    this.idx[i + 5] = c;
    this.indexCursor += 6;
  }

  private writeCell(sim: Sim, c: number, r: number) {
    const slot = this.slot(c, r);
    const vertBase = slot * CELL_VERTS;
    const indexBase = slot * CELL_IDX;
    this.cursor = vertBase;
    this.indexCursor = indexBase;
    const vertEnd = vertBase + CELL_VERTS;
    const indexEnd = indexBase + CELL_IDX;
    const k = sim.kindAt(c, r);
    const x0 = sim.worldX(c) - 0.5;
    const y1 = sim.worldY(r) + 0.5;
    if (k !== "lava") {
      const base = new Array<number>(GRID * GRID);
      if (k === "air") {
        for (let sy = 0; sy <= SUB; sy++) {
          for (let sx = 0; sx <= SUB; sx++) {
            const rawX = x0 + sx / SUB;
            const rawY = y1 - sy / SUB;
            const wpt = warp(rawX, rawY);
            const lit = strataColor(sim, rawX, rawY).map((v) => v * 0.78 + 0.06);
            base[sy * GRID + sx] = this.pushVert(wpt.x, wpt.y, -0.38 + surfaceZ(rawX, rawY) * 0.12, lit);
          }
        }
      } else {
        for (let sy = 0; sy <= SUB; sy++) {
          for (let sx = 0; sx <= SUB; sx++) {
            const rawX = x0 + sx / SUB;
            const rawY = y1 - sy / SUB;
            const w = warp(rawX, rawY);
            let px = w.x;
            let py = w.y;
            let pz = surfaceZ(rawX, rawY);
            const edge = 0.04;
            if (openCell(sim, c - 1, r) && rawX <= x0 + edge) { px += 0.22 + fbm(rawX * 1.7, rawY) * 0.16; pz -= 0.08; }
            if (openCell(sim, c + 1, r) && rawX >= x0 + 1 - edge) { px -= 0.22 + fbm(rawX * 1.7 + 2, rawY) * 0.16; pz -= 0.08; }
            if (openCell(sim, c, r - 1) && rawY >= y1 - edge) { py -= 0.2 + fbm(rawX, rawY * 1.6 + 3) * 0.16; pz -= 0.08; }
            if (openCell(sim, c, r + 1) && rawY <= y1 - 1 + edge) { py += 0.2 + fbm(rawX + 1, rawY * 1.6) * 0.16; pz -= 0.08; }
            base[sy * GRID + sx] = this.pushVert(px, py, pz, strataColor(sim, rawX, rawY));
          }
        }
      }
      for (let sy = 0; sy < SUB; sy++) {
        for (let sx = 0; sx < SUB; sx++) {
          const i = sy * GRID + sx;
          const a = base[i];
          const b = base[i + 1];
          const d = base[i + GRID];
          const e = base[i + 1 + GRID];
          if (hash(c * 19 + sx + 0.3, r * 23 + sy) > 0.5) this.quad(a, b, e, d);
          else {
            const n = this.indexCursor;
            this.idx[n] = a;
            this.idx[n + 1] = d;
            this.idx[n + 2] = b;
            this.idx[n + 3] = b;
            this.idx[n + 4] = d;
            this.idx[n + 5] = e;
            this.indexCursor += 6;
          }
        }
      }
      if (k !== "air") {
        const slope = (lx: number, ly: number, rx: number, ry: number, ix: number, iy: number, jx: number, jy: number) => {
          const rgb = strataColor(sim, (lx + rx) * 0.5, (ly + ry) * 0.5).map((v) => Math.min(1, v * 1.08 + 0.05));
          const lipA = this.pushVert(lx, ly, surfaceZ(lx, ly) - 0.01, rgb);
          const lipB = this.pushVert(rx, ry, surfaceZ(rx, ry) - 0.01, rgb);
          const floorA = this.pushVert(ix, iy, -0.34, rgb.map((v) => v * 0.86));
          const floorB = this.pushVert(jx, jy, -0.34, rgb.map((v) => v * 0.86));
          this.quad(lipA, floorA, floorB, lipB);
        };
        if (openCell(sim, c - 1, r)) slope(x0 + 0.3, y1, x0 + 0.3, y1 - 1, x0 - 0.18, y1, x0 - 0.18, y1 - 1);
        if (openCell(sim, c + 1, r)) slope(x0 + 0.7, y1 - 1, x0 + 0.7, y1, x0 + 1.18, y1 - 1, x0 + 1.18, y1);
        if (openCell(sim, c, r - 1)) slope(x0, y1 - 0.3, x0 + 1, y1 - 0.3, x0, y1 + 0.16, x0 + 1, y1 + 0.16);
        if (openCell(sim, c, r + 1)) slope(x0 + 1, y1 - 0.7, x0, y1 - 0.7, x0 + 1, y1 - 1.16, x0, y1 - 1.16);
      }
    }
    while (this.cursor < vertEnd) this.pushVert(0, 0, -4, [0, 0, 0]);
    while (this.indexCursor < indexEnd) {
      this.idx[this.indexCursor++] = vertBase;
    }
  }

  private upload() {
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.color.needsUpdate = true;
    this.geometry.attributes.uv.needsUpdate = true;
    this.geometry.index!.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.geometry.computeBoundingSphere();
  }
}

export function buildGround(sim: Sim) {
  return new GroundField(sim).geometry;
}

export function lavaMaterial() {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 1.6 + uTime * 1.5) * 0.04 + cos(p.y * 2.4 - uTime * 1.1) * 0.03;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
      }
      void main() {
        vec2 uv = vUv * vec2(6.5, 2.4) + vec2(uTime * 0.035, sin(uTime * 0.4) * 0.04);
        float n = noise(uv * 3.2);
        float n2 = noise(uv * 8.0 + vec2(uTime * 0.08, 2.0));
        float crust = smoothstep(0.28, 0.52, n * 0.65 + n2 * 0.35);
        vec3 hot = mix(vec3(1.0, 0.32, 0.04), vec3(1.0, 0.82, 0.28), n2);
        vec3 rock = vec3(0.22, 0.06, 0.02) + n * 0.08;
        vec3 col = mix(hot, rock, crust * 0.72);
        col += vec3(1.0, 0.45, 0.08) * (1.0 - crust) * 0.25;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  material.toneMapped = false;
  return material;
}
