import * as THREE from "three";
import { canvasTex, haloTex } from "./kit";

function chipTex() {
  return canvasTex(64, 64, (c, w) => {
    c.clearRect(0, 0, w, w);
    c.fillStyle = "#f2e6d4";
    c.beginPath();
    c.moveTo(10, 28);
    c.lineTo(22, 8);
    c.lineTo(48, 14);
    c.lineTo(56, 36);
    c.lineTo(40, 56);
    c.lineTo(16, 50);
    c.closePath();
    c.fill();
  });
}

export class Particles {
  n = 700;
  pos: Float32Array;
  col: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  max: Float32Array;
  base: Float32Array;
  pts: THREE.Points;
  i = 0;
  tint = new THREE.Color();
  live = 0;
  constructor(parent: THREE.Object3D) {
    this.pos = new Float32Array(this.n * 3);
    this.col = new Float32Array(this.n * 3);
    this.base = new Float32Array(this.n * 3);
    this.vel = new Float32Array(this.n * 3);
    this.life = new Float32Array(this.n);
    this.max = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) this.pos[i * 3 + 1] = -999;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size: 0.52,
        map: haloTex(),
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    );
    this.pts.frustumCulled = false;
    parent.add(this.pts);
  }
  burst(x: number, y: number, z: number, color: number, count: number, speed = 4, life = 0.45) {
    const c = this.tint.set(color);
    this.live = Math.min(this.n, this.live + count);
    for (let k = 0; k < count; k++) {
      const i = this.i;
      this.i = (this.i + 1) % this.n;
      const a = Math.random() * Math.PI * 2;
      const e = Math.random() * 1.4 - 0.3;
      const s = speed * (0.3 + Math.random() * 0.8);
      this.pos[i * 3] = x;
      this.pos[i * 3 + 1] = y;
      this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = Math.cos(a) * Math.cos(e) * s;
      this.vel[i * 3 + 1] = Math.sin(e) * s + 0.6;
      this.vel[i * 3 + 2] = Math.sin(a) * Math.cos(e) * s * 0.4;
      this.base[i * 3] = c.r;
      this.base[i * 3 + 1] = c.g;
      this.base[i * 3 + 2] = c.b;
      this.life[i] = this.max[i] = life * (0.5 + Math.random() * 0.7);
    }
  }
  update(dt: number) {
    if (this.live <= 0) return;
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      live++;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) {
        this.pos[j + 1] = -999;
        continue;
      }
      this.vel[j + 1] -= 6 * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = this.life[i] / this.max[i];
      this.col[j] = this.base[j] * f;
      this.col[j + 1] = this.base[j + 1] * f;
      this.col[j + 2] = this.base[j + 2] * f;
    }
    this.live = live;
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.geometry.attributes.color.needsUpdate = true;
  }
}

export class Chips {
  n = 420;
  pos: Float32Array;
  col: Float32Array;
  vel: Float32Array;
  life: Float32Array;
  max: Float32Array;
  base: Float32Array;
  pts: THREE.Points;
  i = 0;
  tint = new THREE.Color();
  live = 0;
  constructor(parent: THREE.Object3D) {
    this.pos = new Float32Array(this.n * 3);
    this.col = new Float32Array(this.n * 3);
    this.base = new Float32Array(this.n * 3);
    this.vel = new Float32Array(this.n * 3);
    this.life = new Float32Array(this.n);
    this.max = new Float32Array(this.n);
    for (let i = 0; i < this.n; i++) this.pos[i * 3 + 1] = -999;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.pts = new THREE.Points(
      g,
      new THREE.PointsMaterial({
        size: 0.3,
        map: chipTex(),
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        alphaTest: 0.08,
      }),
    );
    this.pts.frustumCulled = false;
    parent.add(this.pts);
  }
  burst(x: number, y: number, z: number, color: number, count: number, speed = 2.2, life = 0.55) {
    const c = this.tint.set(color);
    this.live = Math.min(this.n, this.live + count);
    for (let k = 0; k < count; k++) {
      const i = this.i;
      this.i = (this.i + 1) % this.n;
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.25 + Math.random() * 0.9);
      this.pos[i * 3] = x + (Math.random() - 0.5) * 0.2;
      this.pos[i * 3 + 1] = y;
      this.pos[i * 3 + 2] = z;
      this.vel[i * 3] = Math.cos(a) * s;
      this.vel[i * 3 + 1] = 0.4 + Math.random() * s;
      this.vel[i * 3 + 2] = Math.sin(a) * s * 0.35;
      this.base[i * 3] = c.r;
      this.base[i * 3 + 1] = c.g;
      this.base[i * 3 + 2] = c.b;
      this.life[i] = this.max[i] = life * (0.55 + Math.random() * 0.7);
    }
  }
  update(dt: number) {
    if (this.live <= 0) return;
    let live = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      live++;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) {
        this.pos[j + 1] = -999;
        continue;
      }
      this.vel[j + 1] -= 7.5 * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = this.life[i] / this.max[i];
      this.col[j] = this.base[j] * f;
      this.col[j + 1] = this.base[j + 1] * f;
      this.col[j + 2] = this.base[j + 2] * f;
    }
    this.live = live;
    this.pts.geometry.attributes.position.needsUpdate = true;
    this.pts.geometry.attributes.color.needsUpdate = true;
  }
}

export class Fx {
  rings: { m: THREE.Mesh; t: number; d: number }[] = [];
  constructor(public parent: THREE.Object3D) {}
  ring(x: number, y: number, color: number, r1 = 2.2) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 1, 28),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
    );
    m.position.set(x, y, 0.8);
    this.parent.add(m);
    this.rings.push({ m, t: 0, d: 0.38 });
    (m as THREE.Mesh & { r1?: number }).r1 = r1;
  }
  update(dt: number) {
    this.rings = this.rings.filter((r) => {
      r.t += dt;
      const k = Math.min(1, r.t / r.d);
      const r1 = (r.m as THREE.Mesh & { r1?: number }).r1 ?? 2;
      const s = 0.3 + r1 * k;
      r.m.scale.set(s, s, 1);
      (r.m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k);
      if (k >= 1) {
        this.parent.remove(r.m);
        r.m.geometry.dispose();
        (r.m.material as THREE.Material).dispose();
        return false;
      }
      return true;
    });
  }
}
