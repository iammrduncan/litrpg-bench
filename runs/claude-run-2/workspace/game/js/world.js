// Floor 5 — The Belfry. An open stone belfry ring at the top of a broken
// floor of the Hollow Spire: flagstones with old kintsugi seams, twelve
// arches open to a violet dusk, cross-beams hung with lesser bells, broken
// timber scaffolds, lanterns, and the drifting shards of the shattered Spire.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { toon, addOutlines, floorTexture, woodTexture, lanternTexture, skyMaterial, softDot, rng } from './materials.js';

export const ARENA_RADIUS = 21.5;
export const SUN_DIR = new THREE.Vector3(-0.82, 0.12, -0.56).normalize();

function m(geo, mat, parent, x = 0, y = 0, z = 0, cast = true, recv = true) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z);
  o.castShadow = cast; o.receiveShadow = recv;
  o.userData.static = true;
  parent.add(o);
  return o;
}

/** Merge every static mesh under `root` that shares a material into one mesh
 *  (positions baked relative to `root`). Cuts the Belfry from ~350 world draw
 *  calls to a few dozen without changing a pixel. */
export function mergeStatic(root, filter = (o) => o.userData.static) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();
  const victims = [];
  root.traverse((o) => {
    if (!o.isMesh || !filter(o) || o.children.length) return;
    const key = o.material.uuid + (o.castShadow ? 'c' : '') + (o.receiveShadow ? 'r' : '');
    if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] });
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    for (const name of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
    groups.get(key).geos.push(g);
    victims.push(o);
  });
  let merged = 0;
  for (const { mat, cast, recv, geos } of groups.values()) {
    if (geos.length < 2) { geos.forEach((g) => g.dispose()); continue; }
    const geo = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!geo) continue;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = cast; mesh.receiveShadow = recv;
    root.add(mesh);
    merged += geos.length;
    for (const v of victims) if (v.material === mat && v.castShadow === cast && v.receiveShadow === recv) v.userData.mergedAway = true;
  }
  for (const v of victims) if (v.userData.mergedAway) v.parent.remove(v);
  return merged;
}

export function buildWorld(scene, renderer, { lowFx = false } = {}) {
  const world = { colliders: [], bells: [], update: null, lanterns: [], shards: [] };
  const R = rng(9);

  // ---- sky ----
  const skyMat = skyMaterial();
  skyMat.uniforms.uSunDir.value.copy(SUN_DIR);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 24), skyMat);
  sky.renderOrder = -10;
  sky.frustumCulled = false;
  scene.add(sky);
  // sun disc for bloom
  const sun = new THREE.Mesh(new THREE.CircleGeometry(16, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 1.1), toneMapped: false, fog: false }));
  sun.position.copy(SUN_DIR).multiplyScalar(420);
  sun.lookAt(0, 0, 0);
  scene.add(sun);

  // ---- lights ----
  const hemi = new THREE.HemisphereLight(0x8a7ac0, 0x4a3028, 1.35);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffb47c, 2.6);
  key.position.copy(SUN_DIR).multiplyScalar(40).add(new THREE.Vector3(0, 22, 0));
  key.castShadow = !lowFx;
  key.shadow.mapSize.set(2048, 2048);
  const sc = key.shadow.camera;
  sc.left = -28; sc.right = 28; sc.top = 28; sc.bottom = -28; sc.near = 5; sc.far = 110;
  key.shadow.bias = -0.0006;
  key.shadow.normalBias = 0.04;
  scene.add(key);
  scene.add(key.target);
  const rim = new THREE.DirectionalLight(0x9db4ff, 1.1);
  rim.position.set(18, 14, 26);
  scene.add(rim);
  world.key = key;

  // ---- floor ----
  const floorMat = toon(0xffffff, { map: floorTexture() });
  // the floor is a disc with a rectangular cut where the stair from Floor 4 comes up
  const STAIR_A = Math.PI + 0.75, STAIR_R = 17.6;
  const FR = 24.5;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, FR, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  const cs = Math.cos(STAIR_A), sn = Math.sin(STAIR_A);
  const sx = Math.sin(STAIR_A) * STAIR_R, sz = Math.cos(STAIR_A) * STAIR_R;
  [[-1.5, -1.9], [1.5, -1.9], [1.5, 1.9], [-1.5, 1.9]].forEach(([lx, lz], i) => {
    const wx = sx + lx * cs + lz * sn, wz = sz - lx * sn + lz * cs;
    i ? hole.lineTo(wx, -wz) : hole.moveTo(wx, -wz); // floor-local (x, y) = world (x, -z)
  });
  hole.closePath();
  shape.holes.push(hole);
  const floorGeo = new THREE.ShapeGeometry(shape, 96);
  const uv = floorGeo.attributes.uv, fp = floorGeo.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, fp.getX(i) / (2 * FR) + 0.5, fp.getY(i) / (2 * FR) + 0.5);
  const floor = m(floorGeo, floorMat, scene, 0, 0, 0, false, true);
  floor.rotation.x = -Math.PI / 2;
  // underside of the floating floor (seen past the parapet) — rough rock cone
  const under = m(new THREE.ConeGeometry(25, 30, 24, 3, true), toon(0x3b2f35), scene, 0, -15.05, 0, false, false);
  under.rotation.x = Math.PI;

  const stone = toon(0x8a7d72), stoneDark = toon(0x5e534c), stoneLight = toon(0xa39484);
  // parapet ring (broken in places)
  for (let i = 0; i < 36; i++) {
    if (i === 9 || i === 10 || i === 22) continue; // gaps
    const a = (i / 36) * Math.PI * 2;
    const h = 1.0 + (i % 5 === 0 ? -0.35 : 0) + R() * 0.12;
    const blk = m(new THREE.BoxGeometry(4.1, h, 0.9), i % 2 ? stone : stoneLight, scene, Math.sin(a) * 23.6, h / 2, Math.cos(a) * 23.6);
    blk.rotation.y = a;
  }

  // ---- pillars, arches, cornice ----
  const NP = 12;
  for (let i = 0; i < NP; i++) {
    const a = (i / NP) * Math.PI * 2 + Math.PI / NP;
    const x = Math.sin(a) * 25.6, z = Math.cos(a) * 25.6;
    const broken = (i === 4 || i === 9);
    const h = broken ? 5.5 + R() * 2 : 11;
    const p = new THREE.Group(); p.position.set(x, 0, z); p.rotation.y = a; scene.add(p);
    m(new THREE.BoxGeometry(2.4, 1.0, 2.4), stoneDark, p, 0, 0.5, 0);
    m(new THREE.BoxGeometry(1.7, h, 1.7), stone, p, 0, h / 2 + 1, 0);
    if (!broken) {
      m(new THREE.BoxGeometry(2.3, 0.7, 2.3), stoneLight, p, 0, h + 1.2, 0);
    } else {
      // jagged break + rubble at the foot
      const cap = m(new THREE.ConeGeometry(1.2, 1.4, 5), stone, p, 0.2, h + 1.6, 0);
      cap.rotation.z = 0.3;
      for (let k = 0; k < 5; k++) {
        const rb = m(new THREE.DodecahedronGeometry(0.35 + R() * 0.45), stoneDark, scene, x * 0.9 + (R() - 0.5) * 3, 0.3, z * 0.9 + (R() - 0.5) * 3);
        rb.rotation.set(R() * 3, R() * 3, R() * 3);
      }
    }
    // arch to the next pillar
    const a2 = a + (Math.PI * 2) / NP;
    if (!broken && i !== 3 && i !== 8) {
      const mid = (a + a2) / 2;
      const chord = 2 * 25.6 * Math.sin(Math.PI / NP);
      const arch = m(new THREE.TorusGeometry(chord / 2 - 0.85, 0.6, 8, 24, Math.PI), stoneLight, scene,
        Math.sin(mid) * 25.6 * Math.cos(Math.PI / NP), 12.2, Math.cos(mid) * 25.6 * Math.cos(Math.PI / NP));
      arch.rotation.y = mid + Math.PI / 2;
    }
    // hanging lantern bracket on the inner face
    if (i % 2 === 0) {
      const lx = Math.sin(a) * 24.4, lz = Math.cos(a) * 24.4;
      world.lanterns.push(makeLantern(scene, lx, 5.2, lz, R));
    }
  }
  // cornice ring above the arches
  const cornice = m(new THREE.TorusGeometry(25.6, 0.75, 8, 96, Math.PI * 1.35), stoneDark, scene, 0, 17.4, 0);
  cornice.rotation.x = Math.PI / 2; cornice.rotation.z = 2.2;

  // ---- great cross-beams with lesser bells ----
  const wood = toon(0xffffff, { map: woodTexture(3) });
  const beams = new THREE.Group(); scene.add(beams);
  for (const ang of [0.35, 0.35 + Math.PI / 2]) {
    const bm = m(new THREE.BoxGeometry(1.1, 1.3, 52), wood, beams, 0, 18.2, 0, true, false);
    bm.rotation.y = ang;
  }
  // chains that once held the Warden
  const chainMat = toon(0x2b2826);
  world.chains = [];
  for (let c = 0; c < 4; c++) {
    const a = c * Math.PI / 2 + 0.35;
    const ch = new THREE.Group();
    ch.position.set(Math.sin(a) * 1.6, 17.6, Math.cos(a) * 1.6);
    for (let k = 0; k < 9; k++) {
      const link = m(new THREE.TorusGeometry(0.22, 0.07, 6, 10), chainMat, ch, 0, -k * 0.36, 0, false, false);
      link.rotation.y = k % 2 ? Math.PI / 2 : 0;
    }
    scene.add(ch);
    ch.traverse((o) => (o.userData.static = false));
    world.chains.push(ch);
  }
  // lesser bells along the beams
  const bronzeSmall = new THREE.MeshStandardMaterial({ color: 0xb98247, metalness: 0.85, roughness: 0.32 });
  const bellPts = [[0.0, 1.1], [0.26, 1.08], [0.42, 0.9], [0.5, 0.45], [0.66, 0.06], [0.7, 0.0]].map(([r, y]) => new THREE.Vector2(r, y));
  const smallBellGeo = new THREE.LatheGeometry(bellPts.reverse(), 20);
  const bellSpots = [[-14, 0.35], [-8, 0.35], [9, 0.35], [15, 0.35], [-12, 0.35 + Math.PI / 2], [-5, 0.35 + Math.PI / 2], [7, 0.35 + Math.PI / 2], [13, 0.35 + Math.PI / 2]];
  for (const [d, ang] of bellSpots) {
    const piv = new THREE.Group();
    piv.position.set(Math.sin(ang) * d, 17.5, Math.cos(ang) * d);
    scene.add(piv);
    const len = 2.5 + R() * 3.5;
    m(new THREE.CylinderGeometry(0.03, 0.03, len, 4), chainMat, piv, 0, -len / 2, 0, false, false);
    const b = m(smallBellGeo, bronzeSmall, piv, 0, -len - 1.1, 0, true, false);
    b.material.side = THREE.DoubleSide;
    addOutlines(b, 0.03);
    piv.traverse((o) => (o.userData.static = false));
    world.bells.push({ piv, swing: 0, vel: 0, phase: R() * 6, k: 2 + R() });
  }

  // ---- broken timber scaffolds ----
  const plank = toon(0xffffff, { map: woodTexture(8) });
  const scaff = (ang, rad, h, fallen) => {
    const g = new THREE.Group();
    g.position.set(Math.sin(ang) * rad, 0, Math.cos(ang) * rad);
    g.rotation.y = ang;
    scene.add(g);
    const posts = [[-1.4, -0.8], [1.4, -0.8], [-1.4, 0.8], [1.4, 0.8]];
    posts.forEach(([x, z], i) => {
      const ph = i === 1 && fallen ? h * 0.45 : h;
      m(new THREE.BoxGeometry(0.28, ph, 0.28), wood, g, x, ph / 2, z);
    });
    for (const y of [h * 0.35, h * 0.7]) {
      m(new THREE.BoxGeometry(3.2, 0.2, 0.26), wood, g, 0, y, -0.8);
      if (!(fallen && y > h * 0.5)) m(new THREE.BoxGeometry(3.4, 0.14, 2.0), plank, g, 0, y + 0.17, 0);
    }
    const brace = m(new THREE.BoxGeometry(0.16, h * 0.8, 0.16), wood, g, 0, h * 0.4, -0.9);
    brace.rotation.z = 0.62;
    if (fallen) {
      const lean = m(new THREE.BoxGeometry(0.3, h * 0.9, 0.3), wood, g, 2.6, h * 0.3, 0.6);
      lean.rotation.z = -1.05;
      const pl = m(new THREE.BoxGeometry(3.2, 0.14, 1.0), plank, g, 1.2, 0.35, 1.6);
      pl.rotation.set(0.2, 0.5, 0.15);
    }
    world.colliders.push({ x: g.position.x, z: g.position.z, r: 2.3 });
  };
  scaff(1.25, 19.2, 7.5, false);
  scaff(2.35, 19.0, 6.2, true);
  scaff(-1.9, 19.3, 8.4, false);
  scaff(-0.85, 19.6, 5.8, true);

  // ---- stairwell from Floor 4 (south-west): steps dropping into lamplight ----
  const stairs = new THREE.Group();
  stairs.position.set(sx, 0, sz);
  stairs.rotation.y = STAIR_A; // local +z points outward
  scene.add(stairs);
  const well = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 128;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 128);
    gr.addColorStop(0, '#120a08'); gr.addColorStop(0.55, '#3a1c10'); gr.addColorStop(1, '#c4642a');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const pit = m(new THREE.PlaneGeometry(3.0, 3.8), new THREE.MeshBasicMaterial({ map: well, toneMapped: false }), stairs, 0, -1.6, 0.2, false, false);
  pit.rotation.x = -Math.PI / 2;
  for (let k = 0; k < 6; k++) m(new THREE.BoxGeometry(2.9, 0.26, 0.62), k % 2 ? stoneDark : stone, stairs, 0, -0.18 - k * 0.27, -1.55 + k * 0.6, false, true);
  for (const [x, z, w, d] of [[-1.75, 0, 0.5, 4.4], [1.75, 0, 0.5, 4.4], [0, 2.05, 4.0, 0.5]]) m(new THREE.BoxGeometry(w, 0.5, d), stoneLight, stairs, x, 0.25, z);
  const glowLight = new THREE.PointLight(0xff8a40, 10, 6, 1.8);
  glowLight.position.set(0, -0.6, 1.2);
  stairs.add(glowLight);
  stairs.updateMatrixWorld(true);
  world.colliders.push({ x: stairs.position.x, z: stairs.position.z, r: 2.1 });
  world.stairs = stairs.position.clone();

  // free-standing lanterns near the action
  for (const [x, z] of [[-9, 13], [10, 12.5], [-15.5, -4], [15, -6]]) {
    const post = m(new THREE.CylinderGeometry(0.09, 0.12, 3.2, 6), toon(0x2a2420), scene, x, 1.6, z);
    post.userData.static = false;
    addOutlines(post, 0.02);
    world.lanterns.push(makeLantern(scene, x, 3.4, z, R, true));
    world.colliders.push({ x, z, r: 0.5 });
  }

  // ---- the shattered Spire beyond ----
  const far = new THREE.Group(); scene.add(far);
  const tint = (hex, k) => new THREE.Color(hex).lerp(new THREE.Color(0x5b3d66), k);
  const rockGeo = (seed, r0) => {
    const g = new THREE.IcosahedronGeometry(r0, 2);
    const pos = g.attributes.position;
    const rr = rng(seed);
    const cache = new Map();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const key = `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
      if (!cache.has(key)) cache.set(key, 0.82 + rr() * 0.36);
      const k = cache.get(key);
      const yy = y > 0 ? y * 0.35 : y * 1.7; // flat top, deep keel
      pos.setXYZ(i, x * k, yy * k, z * k);
    }
    g.computeVertexNormals();
    return g;
  };
  const shardSpots = [
    [-0.85, 140, 40, 18], [-0.45, 170, 70, 26], [-0.1, 190, 28, 20], [0.25, 150, 55, 14],
    [0.6, 200, 85, 30], [0.95, 160, 18, 16], [1.5, 180, 60, 22], [2.2, 150, 35, 18],
    [2.8, 190, 75, 24], [3.4, 160, 22, 15], [4.0, 175, 50, 20], [4.7, 150, 30, 17], [5.4, 185, 65, 26],
  ];
  shardSpots.forEach(([a, d, y, s], i) => {
    const g = new THREE.Group();
    g.position.set(Math.sin(a + Math.PI) * d, y, Math.cos(a + Math.PI) * d);
    const k = Math.min(0.75, d / 260);
    const rock = new THREE.Mesh(rockGeo(100 + i, s), new THREE.MeshToonMaterial({ color: tint(0x6b5a5e, k), gradientMap: floorMat.gradientMap, fog: false }));
    g.add(rock);
    // little towers and lit windows on top
    const nb = 2 + (i % 3);
    for (let b = 0; b < nb; b++) {
      const bx = (rng(i * 9 + b)() - 0.5) * s * 0.9, bz = (rng(i * 7 + b)() - 0.5) * s * 0.7;
      const bh = s * (0.25 + rng(i + b)() * 0.5);
      const tw = new THREE.Mesh(new THREE.BoxGeometry(s * 0.12, bh, s * 0.12), new THREE.MeshToonMaterial({ color: tint(0x8c7a70, k), gradientMap: floorMat.gradientMap, fog: false }));
      tw.position.set(bx, s * 0.32 + bh / 2, bz);
      g.add(tw);
      const roof = new THREE.Mesh(new THREE.ConeGeometry(s * 0.1, s * 0.16, 4), new THREE.MeshToonMaterial({ color: tint(0x6e2f2a, k), gradientMap: floorMat.gradientMap, fog: false }));
      roof.position.set(bx, s * 0.32 + bh + s * 0.08, bz); roof.rotation.y = Math.PI / 4;
      g.add(roof);
      const win = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.04, s * 0.06), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.5, 0.6), toneMapped: false, fog: false }));
      win.position.set(bx, s * 0.32 + bh * 0.7, bz + s * 0.061);
      g.add(win);
    }
    // golden vein across the keel
    const vein = new THREE.Mesh(new THREE.TorusGeometry(s * 0.55, s * 0.02, 4, 24, Math.PI * 0.9), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.4, 0.4), toneMapped: false, fog: false }));
    vein.position.y = -s * 0.25; vein.rotation.set(0.4, i, 0.2);
    g.add(vein);
    far.add(g);
    mergeStatic(g, () => true);
    world.shards.push({ g, base: y, ph: i * 1.3, rot: (i % 2 ? 1 : -1) * 0.01 });
  });
  // the Hollow Spire itself: a tower broken into floating storeys
  const spire = new THREE.Group();
  spire.position.set(70, -60, -330);
  const spireMat = new THREE.MeshToonMaterial({ color: tint(0x4d3c52, 0.55), gradientMap: floorMat.gradientMap, fog: false });
  const crackGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.6, 0.5), toneMapped: false, fog: false });
  let y = 0;
  for (let k = 0; k < 7; k++) {
    const rTop = 26 - k * 2.6, rBot = 28 - k * 2.6, h = 34 - k * 2;
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, h, 9), spireMat);
    seg.position.y = y + h / 2; seg.rotation.y = k * 0.4; seg.rotation.z = (k % 2 ? 1 : -1) * 0.03 * k;
    spire.add(seg);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rTop * 0.92, 0.9, 4, 18), crackGlow);
    ring.position.y = y + h + 4; ring.rotation.x = Math.PI / 2;
    spire.add(ring);
    world.shards.push({ g: seg, base: seg.position.y, ph: k, rot: 0.0008 * (k % 2 ? 1 : -1) });
    y += h + 9 + k * 1.5;
  }
  scene.add(spire);

  // ---- dust motes drifting in the dusk light ----
  const NM = lowFx ? 120 : 320;
  const mg = new THREE.BufferGeometry();
  const mp = new Float32Array(NM * 3);
  for (let i = 0; i < NM; i++) {
    const a = R() * Math.PI * 2, rr = Math.sqrt(R()) * 22;
    mp[i * 3] = Math.sin(a) * rr; mp[i * 3 + 1] = R() * 14; mp[i * 3 + 2] = Math.cos(a) * rr;
  }
  mg.setAttribute('position', new THREE.BufferAttribute(mp, 3));
  const motes = new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.12, map: softDot(), transparent: true, opacity: 0.55, color: 0xffc98a, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(motes);

  // ---- light shafts through the west arches ----
  const shaftTex = (() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 0, 256);
    gr.addColorStop(0, 'rgba(255,190,120,0)'); gr.addColorStop(0.25, 'rgba(255,190,120,0.55)'); gr.addColorStop(1, 'rgba(255,170,100,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 256);
    const gx = g.createLinearGradient(0, 0, 64, 0);
    gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, 64, 256);
    return new THREE.CanvasTexture(c);
  })();
  const shaftMat = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
  for (let k = 0; k < 4; k++) {
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 40), shaftMat);
    const a = Math.atan2(SUN_DIR.x, SUN_DIR.z) + (k - 1.5) * 0.38;
    sh.position.set(Math.sin(a) * 12, 8, Math.cos(a) * 12);
    sh.lookAt(sh.position.clone().add(new THREE.Vector3(SUN_DIR.z, 0, -SUN_DIR.x)));
    sh.rotateZ(-1.05);
    scene.add(sh);
  }

  // ---- bake static geometry ----
  world.mergedCount = mergeStatic(scene);

  // ---- fog ----
  scene.fog = new THREE.FogExp2(0x3b2b47, 0.0115);

  // ---- per-frame ambience ----
  world.update = (t, dt) => {
    skyMat.uniforms.uTime.value = t;
    for (const s of world.shards) {
      s.g.position.y = s.base + Math.sin(t * 0.25 + s.ph) * 1.2;
      s.g.rotation.y += s.rot * dt * 10;
    }
    for (const b of world.bells) {
      // damped pendulum; "ringBells" kicks them
      b.vel += (-b.k * b.swing - 0.6 * b.vel) * dt;
      b.swing += b.vel * dt;
      b.piv.rotation.x = b.swing + Math.sin(t * 0.6 + b.phase) * 0.02;
      b.piv.rotation.z = b.swing * 0.4;
    }
    for (const c of world.chains) c.rotation.z = Math.sin(t * 0.8 + c.position.x) * 0.06;
    for (const l of world.lanterns) {
      const f = 0.85 + Math.sin(t * 9 + l.ph) * 0.06 + Math.sin(t * 23 + l.ph * 2) * 0.04;
      if (l.light) l.light.intensity = l.base * f;
      l.g.rotation.z = Math.sin(t * 1.3 + l.ph) * 0.05;
    }
    const pa = motes.geometry.attributes.position;
    for (let i = 0; i < NM; i++) {
      let yv = pa.getY(i) + dt * 0.25;
      if (yv > 14) yv = 0;
      pa.setY(i, yv);
      pa.setX(i, pa.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.08);
    }
    pa.needsUpdate = true;
  };
  world.ringBells = (strength = 1) => { for (const b of world.bells) b.vel += (Math.random() * 0.6 + 0.4) * strength * (Math.random() < 0.5 ? -1 : 1); };
  return world;
}

let _lanternTex = null;
function makeLantern(scene, x, y, z, R, withLight = false) {
  _lanternTex = _lanternTex || lanternTexture();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  scene.add(g);
  const pts = [];
  for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(new THREE.Vector2(0.28 + Math.sin(t * Math.PI) * 0.16, t * 0.8 - 0.4)); }
  const paper = new THREE.MeshBasicMaterial({ map: _lanternTex, color: new THREE.Color(1.5, 1.15, 0.95), toneMapped: false, fog: true });
  const body = m(new THREE.LatheGeometry(pts, 14), paper, g, 0, 0, 0, false, false);
  body.userData.noOutline = true;
  const capM = toon(0x1a1414);
  m(new THREE.CylinderGeometry(0.22, 0.24, 0.1, 12), capM, g, 0, 0.44, 0, false, false);
  m(new THREE.CylinderGeometry(0.24, 0.22, 0.1, 12), capM, g, 0, -0.44, 0, false, false);
  g.traverse((o) => (o.userData.static = false));
  const l = { g, ph: R() * 10, base: 0, light: null };
  if (withLight) {
    const light = new THREE.PointLight(0xff9a50, 14, 13, 1.7);
    light.position.y = -0.1;
    g.add(light);
    l.light = light; l.base = 14;
  }
  return l;
}
