import * as THREE from "three";
import { canvasTex, group } from "./kit";

function hullTexture() {
  return canvasTex(1024, 512, (c, w, h) => {
    const base = c.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, "#4e565e");
    base.addColorStop(0.42, "#7d868e");
    base.addColorStop(1, "#3c444c");
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);

    for (let i = 0; i < 140; i++) {
      const x = (i * 97) % w;
      const y = (i * 53) % h;
      const g = c.createRadialGradient(x, y, 1, x, y, 18 + (i % 22));
      g.addColorStop(0, i % 2 ? "rgba(24,26,28,0.28)" : "rgba(210,216,220,0.1)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      c.fillStyle = g;
      c.fillRect(x - 36, y - 36, 72, 72);
    }

    c.fillStyle = "#8d6a22";
    c.fillRect(0, 210, w, 132);
    c.fillStyle = "#c4a03a";
    c.fillRect(0, 248, w, 52);
    c.save();
    c.beginPath();
    c.rect(0, 248, w, 52);
    c.clip();
    c.fillStyle = "#141618";
    for (let x = -70; x < w + 70; x += 42) {
      c.beginPath();
      c.moveTo(x, 248);
      c.lineTo(x + 18, 248);
      c.lineTo(x + 70, 300);
      c.lineTo(x + 52, 300);
      c.closePath();
      c.fill();
    }
    c.restore();

    c.strokeStyle = "rgba(16, 18, 20, 0.78)";
    c.lineWidth = 6;
    for (const y of [64, 168, 360, 452]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }
    c.strokeStyle = "rgba(220, 226, 230, 0.18)";
    c.lineWidth = 2;
    for (const y of [72, 176, 368, 460]) {
      c.beginPath();
      c.moveTo(0, y);
      c.lineTo(w, y);
      c.stroke();
    }

    c.fillStyle = "rgba(96, 46, 22, 0.34)";
    for (let i = 0; i < 36; i++) {
      c.beginPath();
      c.ellipse((i * 131) % w, 370 + ((i * 47) % 110), 26 + (i % 14), 8 + (i % 6), 0.4, 0, Math.PI * 2);
      c.fill();
    }
    c.fillStyle = "rgba(20, 16, 12, 0.22)";
    for (let i = 0; i < 22; i++) c.fillRect((i * 173) % w, 36 + ((i * 29) % 130), 48, 4);
  });
}

function steel(color: number, rough = 0.34, metal = 0.9) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function helicalFlight(
  phase: number,
  turns: number,
  yTop: number,
  yBot: number,
  rOuterTop: number,
  rOuterBot: number,
  thick: number,
) {
  const segs = 110;
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const a = phase + t * turns * Math.PI * 2;
    const y = yTop + (yBot - yTop) * t;
    const rOut = rOuterTop + (rOuterBot - rOuterTop) * t;
    const rIn = Math.max(0.05, rOut * 0.42);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const yIn0 = y + thick * 0.62;
    const yIn1 = y - thick * 0.38;
    const yOut0 = y + thick * 0.18;
    const yOut1 = y - thick * 0.82;
    pos.push(c * rIn, yIn0, s * rIn, c * rOut, yOut0, s * rOut, c * rOut, yOut1, s * rOut, c * rIn, yIn1, s * rIn);
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 4;
    const b = a + 4;
    const quad = (i0: number, i1: number, i2: number, i3: number) => {
      idx.push(i0, i1, i2, i0, i2, i3);
    };
    quad(a, b, b + 1, a + 1);
    quad(a + 1, b + 1, b + 2, a + 2);
    quad(a + 2, b + 2, b + 3, a + 3);
    quad(a + 3, b + 3, b, a);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function helixBit() {
  const g = new THREE.Group();
  const coreMat = steel(0x3a4248, 0.38, 0.9);
  const flightMat = new THREE.MeshStandardMaterial({
    color: 0xd5dee4,
    roughness: 0.2,
    metalness: 0.96,
    side: THREE.DoubleSide,
  });
  const dark = steel(0x2c3338, 0.4, 0.86);
  const toothMat = steel(0xf0e2b4, 0.14, 0.97);

  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 0.22, 28), dark);
  shank.position.y = 0.04;
  g.add(shank);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.06, 1.72, 28), coreMat);
  core.position.y = -0.9;
  g.add(core);

  const turns = 3.15;
  const addFlight = (phase: number, outer: number) => {
    const flight = new THREE.Mesh(helicalFlight(phase, turns, -0.08, -1.62, outer, 0.1, 0.2), flightMat);
    g.add(flight);
    for (let i = 0; i < 14; i++) {
      const t = (i + 0.4) / 14;
      const a = phase + t * turns * Math.PI * 2;
      const r = outer + (0.1 - outer) * t + 0.03;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.26, 5), toothMat);
      tooth.position.set(Math.cos(a) * r, -0.12 - t * 1.46, Math.sin(a) * r);
      tooth.lookAt(Math.cos(a) * 3, tooth.position.y - 0.32, Math.sin(a) * 3);
      tooth.rotateX(Math.PI / 2);
      g.add(tooth);
    }
  };
  addFlight(0, 0.46);
  addFlight(Math.PI, 0.4);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 8), toothMat);
  tip.rotation.x = Math.PI;
  tip.position.y = -1.86;
  g.add(tip);
  return g;
}

function tread(side: number, steelMid: THREE.Material, steelLite: THREE.Material, dark: THREE.Material) {
  const arm = new THREE.Group();
  const mount = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.22), steelMid);
  mount.position.set(side * 0.46, 0.02, 0.02);
  arm.add(mount);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.62, 0.3), dark);
  housing.position.set(side * 0.62, -0.02, 0.04);
  arm.add(housing);
  const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 12), steelLite);
  roller.rotation.z = Math.PI / 2;
  roller.position.set(side * 0.62, 0.2, 0.08);
  arm.add(roller);
  const roller2 = roller.clone();
  roller2.position.y = -0.24;
  arm.add(roller2);
  for (let i = 0; i < 4; i++) {
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.12), steelLite);
    tooth.position.set(side * 0.74, -0.22 + i * 0.14, 0.1);
    arm.add(tooth);
  }
  return arm;
}

export function makeDrill() {
  const root = new THREE.Group();
  const body = group(root);
  const paint = new THREE.MeshStandardMaterial({ map: hullTexture(), roughness: 0.46, metalness: 0.74 });
  const dark = steel(0x1e2328, 0.5, 0.78);
  const steelMid = steel(0x7e888f, 0.3, 0.93);
  const steelLite = steel(0xd5dde2, 0.18, 0.96);
  const rust = steel(0x6a3c28, 0.64, 0.42);
  const hose = new THREE.MeshStandardMaterial({ color: 0x16181a, roughness: 0.8, metalness: 0.1 });

  root.scale.setScalar(1.02);

  const hull = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 1.58, 40), paint);
  hull.position.y = 0.22;
  body.add(hull);

  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.18, 32), steelMid);
  skirt.position.y = -0.64;
  body.add(skirt);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.14, 32), dark);
  cap.position.y = 1.06;
  body.add(cap);
  const capLip = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.05, 32), steelMid);
  capLip.position.y = 0.97;
  body.add(capLip);

  for (const y of [-0.36, 0.18, 0.68]) {
    const seam = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.016, 8, 40), dark);
    seam.rotation.x = Math.PI / 2;
    seam.position.y = y;
    body.add(seam);
  }

  for (let ring = 0; ring < 3; ring++) {
    const y = ring === 0 ? 0.82 : ring === 1 ? 0.34 : -0.22;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + ring * 0.2;
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), steelLite);
      rivet.position.set(Math.cos(a) * 0.41, y, Math.sin(a) * 0.41);
      body.add(rivet);
    }
  }

  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.42, 16), dark);
  stack.position.set(-0.16, 1.32, -0.06);
  body.add(stack);
  const lip = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.045, 16), rust);
  lip.position.set(-0.16, 1.54, -0.06);
  body.add(lip);
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 12), steelMid);
  vent.position.set(-0.16, 1.6, -0.06);
  body.add(vent);

  const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.16, 16), dark);
  reel.rotation.z = Math.PI / 2;
  reel.position.set(0.22, 1.18, -0.18);
  body.add(reel);
  const cable = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 8, 18), hose);
  cable.position.set(0.22, 1.18, -0.18);
  cable.rotation.y = Math.PI / 2;
  body.add(cable);

  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.3, 12), steelMid);
  pipe.position.set(0.18, 1.16, 0.14);
  pipe.rotation.z = -0.55;
  body.add(pipe);

  const left = tread(-1, steelMid, steelLite, dark);
  left.position.set(-0.02, -0.02, 0.02);
  body.add(left);
  const right = tread(1, steelMid, steelLite, dark);
  right.position.set(0.02, 0.08, 0.02);
  body.add(right);

  const lamp = new THREE.PointLight(0xffc078, 1.8, 6.5, 2);
  lamp.position.set(0.16, -0.78, 0.55);
  root.add(lamp);
  const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.08), dark);
  lampHousing.position.set(0.16, -0.72, 0.34);
  body.add(lampHousing);
  const lens = new THREE.Mesh(
    new THREE.CircleGeometry(0.028, 12),
    new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xffb060, emissiveIntensity: 1.6, roughness: 0.28, metalness: 0.15 }),
  );
  lens.position.set(0.16, -0.74, 0.39);
  body.add(lens);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.14, 28), dark);
  collar.position.y = -0.8;
  body.add(collar);
  const bearing = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.028, 8, 28), steelLite);
  bearing.rotation.x = Math.PI / 2;
  bearing.position.y = -0.88;
  body.add(bearing);

  const bit = helixBit();
  bit.position.y = -0.86;
  body.add(bit);

  return { root, body, bit, lamp };
}
