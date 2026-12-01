// Articulated, procedurally animated actors: the cast (Tsugu, Odran, Iseul,
// Cassian, Pell), Clapper Hounds, and the Cracked Warden. Every rig is a
// hierarchy of pivots so poses are authored as joint angles, not transforms
// of one rigid puppet.
import * as THREE from 'three';
import { toon, addOutlines } from './materials.js';

const V3 = THREE.Vector3;
const tmpV = new V3(), tmpV2 = new V3(), tmpQ = new THREE.Quaternion();
const UP = new V3(0, 1, 0);

function mesh(geo, mat, parent, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function pivot(parent, x = 0, y = 0, z = 0) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

/* ------------------------------------------------------------------ *
 *  HUMANOID                                                           *
 * ------------------------------------------------------------------ */
const PALETTES = {
  tsugu: { skin: 0xf3d2b3, hair: 0x241714, top: 0x3a4157, pants: 0x262836, apron: 0x1e3c72, accent: 0xd8402a, feet: 0x1f2028, scale: 0.92, build: 1.0 },
  odran: { skin: 0xd6a27c, hair: 0x6d655c, top: 0x4b4f58, pants: 0x2c2a2a, coat: 0x5a2a20, accent: 0xb48a46, feet: 0x2b2420, scale: 1.12, build: 1.35 },
  iseul: { skin: 0xf0d6c4, hair: 0x0e0e14, top: 0x1c3a40, pants: 0x1a1d24, coat: 0x173238, accent: 0xe8c36a, feet: 0x15161b, scale: 0.95, build: 0.92 },
  cassian: { skin: 0xf2d8c2, hair: 0xe2c37a, top: 0xd9d2c2, pants: 0x3a3a46, coat: 0xcfc6b2, accent: 0xd4a53c, feet: 0x2c2420, scale: 1.02, build: 1.0 },
  pell: { skin: 0xe9be98, hair: 0x8c3a1d, top: 0x6a5238, pants: 0x3e3a30, accent: 0xc9a25a, feet: 0x3a2a20, scale: 0.84, build: 0.95 },
};

export function buildHumanoid(kind) {
  const P = PALETTES[kind];
  const s = P.scale, b = P.build;
  const mats = {
    skin: toon(P.skin), hair: toon(P.hair), top: toon(P.top), pants: toon(P.pants),
    accent: toon(P.accent), feet: toon(P.feet),
  };
  if (P.apron) mats.apron = toon(P.apron);
  if (P.coat) mats.coat = toon(P.coat);

  const root = new THREE.Group();
  root.name = kind;
  const rig = pivot(root); rig.scale.setScalar(s);
  const body = pivot(rig, 0, 0.93, 0);
  const pelvis = mesh(new THREE.CapsuleGeometry(0.15 * b, 0.08, 4, 10), mats.pants, body, 0, 0.02, 0);
  pelvis.scale.set(1.15, 1, 0.8);
  const spine = pivot(body, 0, 0.06, 0);
  const chest = mesh(new THREE.CapsuleGeometry(0.18, 0.3, 6, 12), mats.top, spine, 0, 0.27, 0);
  chest.scale.set(1.18 * b, 1, 0.78 * Math.sqrt(b));
  const neck = pivot(spine, 0, 0.55, 0);
  mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), mats.skin, neck, 0, 0.02, 0);
  const head = pivot(neck, 0, 0.1, 0);
  const skull = mesh(new THREE.SphereGeometry(0.125, 18, 14), mats.skin, head, 0, 0.07, 0.005);
  skull.scale.set(0.95, 1.06, 1.0);
  // eyes (tiny ink dashes) — reads at close camera, harmless at distance
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x120a08 });
  for (const sx of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(0.016, 8, 6), eyeMat, head, sx * 0.045, 0.075, 0.112);
    e.scale.set(1, 1.5, 0.5); e.userData.noOutline = true; e.castShadow = false;
  }

  // hair by character
  const hairCap = mesh(new THREE.SphereGeometry(0.138, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), mats.hair, head, 0, 0.085, -0.008);
  hairCap.rotation.x = -0.25;
  let pony = null;
  if (kind === 'tsugu') {
    // fringe + tied ponytail with a vermilion cord
    const fringe = mesh(new THREE.BoxGeometry(0.2, 0.06, 0.05), mats.hair, head, 0, 0.16, 0.1);
    fringe.rotation.x = 0.35;
    pony = pivot(head, 0, 0.13, -0.12);
    mesh(new THREE.TorusGeometry(0.03, 0.013, 6, 12), mats.accent, pony, 0, 0, 0).rotation.x = Math.PI / 2;
    const tail = mesh(new THREE.ConeGeometry(0.055, 0.34, 10), mats.hair, pony, 0, -0.17, -0.02);
    tail.rotation.x = Math.PI + 0.12;
  } else if (kind === 'iseul') {
    // straight-cut bob
    const bob = mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.17, 18, 1, true), mats.hair, head, 0, 0.03, -0.005);
    bob.material = mats.hair; bob.material.side = THREE.DoubleSide;
    mesh(new THREE.BoxGeometry(0.24, 0.05, 0.04), mats.hair, head, 0, 0.15, 0.11);
  } else if (kind === 'odran') {
    const beard = mesh(new THREE.SphereGeometry(0.1, 12, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), mats.hair, head, 0, 0.04, 0.03);
    beard.scale.set(1.05, 1.1, 1);
  } else if (kind === 'cassian') {
    const sweep = mesh(new THREE.SphereGeometry(0.1, 12, 8), mats.hair, head, 0.03, 0.17, 0.04);
    sweep.scale.set(1.3, 0.55, 1.1); sweep.rotation.z = -0.3;
  } else if (kind === 'pell') {
    const cap = mesh(new THREE.CylinderGeometry(0.13, 0.145, 0.07, 14), mats.accent, head, 0, 0.17, 0);
    cap.rotation.x = -0.15;
    mesh(new THREE.BoxGeometry(0.16, 0.015, 0.1), mats.accent, head, 0, 0.145, 0.13);
  }

  // arms
  const arm = (side) => {
    const sh = pivot(spine, side * 0.25 * b, 0.46, 0);
    mesh(new THREE.SphereGeometry(0.07 * Math.sqrt(b), 10, 8), mats.top, sh, 0, 0, 0);
    mesh(new THREE.CapsuleGeometry(0.056 * Math.sqrt(b), 0.2, 4, 8), mats.top, sh, 0, -0.14, 0);
    const el = pivot(sh, 0, -0.29, 0);
    mesh(new THREE.CapsuleGeometry(0.048 * Math.sqrt(b), 0.19, 4, 8), kind === 'tsugu' ? mats.skin : mats.top, el, 0, -0.13, 0);
    const hand = pivot(el, 0, -0.28, 0);
    mesh(new THREE.SphereGeometry(0.05, 10, 8), mats.skin, hand, 0, 0, 0);
    return { sh, el, hand };
  };
  const L = arm(1), R = arm(-1); // +x is the character's left when facing +z
  // legs
  const leg = (side) => {
    const hip = pivot(body, side * 0.1 * b, -0.02, 0);
    mesh(new THREE.CapsuleGeometry(0.075 * Math.sqrt(b), 0.28, 4, 8), mats.pants, hip, 0, -0.2, 0);
    const kn = pivot(hip, 0, -0.42, 0);
    mesh(new THREE.CapsuleGeometry(0.06 * Math.sqrt(b), 0.3, 4, 8), mats.pants, kn, 0, -0.2, 0);
    const ft = mesh(new THREE.BoxGeometry(0.1, 0.07, 0.22), mats.feet, kn, 0, -0.43, 0.05);
    ft.userData.outline = 0.015;
    return { hip, kn };
  };
  const LL = leg(1), RL = leg(-1);

  // costume
  let apron = null, skirt = null;
  if (kind === 'tsugu') {
    // indigo work apron, hung from the waist; tasuki cord crossed on the back
    apron = pivot(body, 0, 0.12, 0.15);
    const ap = mesh(new THREE.BoxGeometry(0.34, 0.62, 0.025), mats.apron, apron, 0, -0.31, 0);
    ap.userData.outline = 0.012;
    const bib = mesh(new THREE.BoxGeometry(0.28, 0.3, 0.03), mats.apron, spine, 0, 0.3, 0.15);
    bib.userData.outline = 0.012;
    const belt = mesh(new THREE.TorusGeometry(0.19, 0.018, 6, 20), mats.accent, body, 0, 0.11, 0);
    belt.rotation.x = Math.PI / 2; belt.scale.set(1.08, 0.85, 1);
    for (const sgn of [-1, 1]) {
      const t = mesh(new THREE.BoxGeometry(0.03, 0.5, 0.02), mats.accent, spine, 0, 0.3, -0.15);
      t.rotation.z = sgn * 0.62;
    }
  }
  if (P.coat) {
    skirt = mesh(new THREE.CylinderGeometry(0.19 * b, 0.3 * b, 0.62, 16, 1, true), mats.coat, body, 0, -0.3, -0.01);
    skirt.material.side = THREE.DoubleSide;
    skirt.userData.outline = 0.012;
    const coatTop = mesh(new THREE.CapsuleGeometry(0.19, 0.3, 6, 12), mats.coat, spine, 0, 0.27, -0.01);
    coatTop.scale.set(1.24 * b, 1.02, 0.84 * Math.sqrt(b));
    if (kind === 'iseul') {
      const collar = mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.12, 14, 1, true), mats.coat, neck, 0, 0.0, 0);
      collar.material.side = THREE.DoubleSide;
    }
    if (kind === 'cassian') {
      const trim = mesh(new THREE.TorusGeometry(0.3 * b, 0.015, 6, 24), mats.accent, body, 0, -0.6, -0.01);
      trim.rotation.x = Math.PI / 2;
    }
  }

  // held items
  const props = {};
  if (kind === 'tsugu') {
    const ham = new THREE.Group();
    const handle = mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.34, 8), toon(0xc9a36a), ham, 0, 0.08, 0);
    handle.userData.outline = 0.01;
    const headM = new THREE.MeshStandardMaterial({ color: 0x5a5e66, metalness: 0.8, roughness: 0.35 });
    const hh = mesh(new THREE.BoxGeometry(0.06, 0.06, 0.17), headM, ham, 0, 0.24, 0);
    hh.userData.outline = 0.01;
    ham.rotation.x = Math.PI / 2; // points forward from the fist
    R.hand.add(ham);
    props.hammer = ham;
    const spat = new THREE.Group();
    const brass = new THREE.MeshStandardMaterial({ color: 0xd4a24c, metalness: 0.9, roughness: 0.3 });
    mesh(new THREE.BoxGeometry(0.035, 0.28, 0.008), brass, spat, 0, 0.1, 0).userData.outline = 0.006;
    spat.rotation.x = Math.PI / 2 + 0.3;
    L.hand.add(spat);
    props.spatula = spat;
    props.blade = buildYobitsugiBlade();
    props.blade.visible = false;
    R.hand.add(props.blade);
  } else if (kind === 'odran') {
    // a salvaged timber door-plank shield
    const shield = new THREE.Group();
    const wood = toon(0x7b5532);
    mesh(new THREE.BoxGeometry(0.62, 0.9, 0.06), wood, shield, 0, 0, 0);
    const iron = toon(0x3d4048);
    for (const y of [-0.34, 0, 0.34]) mesh(new THREE.BoxGeometry(0.66, 0.06, 0.08), iron, shield, 0, y, 0.01);
    mesh(new THREE.SphereGeometry(0.08, 10, 8), toon(P.accent), shield, 0, 0, 0.05);
    shield.position.set(0.06, -0.05, 0.12);
    shield.rotation.set(-0.15, 0, 0);
    L.hand.add(shield);
    // an iron pry-bar: Hearthward lies shattered in his pack (canon E28)
    const bar = new THREE.Group();
    const ironM = toon(0x4a4e57);
    mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 8), ironM, bar, 0, 0.32, 0);
    const claw = mesh(new THREE.TorusGeometry(0.07, 0.022, 6, 10, Math.PI * 1.1), ironM, bar, 0.06, 0.8, 0);
    claw.rotation.z = -0.4;
    mesh(new THREE.BoxGeometry(0.05, 0.08, 0.03), ironM, bar, 0, -0.17, 0);
    bar.rotation.x = Math.PI / 2;
    R.hand.add(bar);
    props.weapon = bar;
  } else if (kind === 'iseul') {
    const lantern = new THREE.Group();
    const brass = new THREE.MeshStandardMaterial({ color: 0xc89a48, metalness: 0.85, roughness: 0.35 });
    mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), brass, lantern, 0, 0.1, 0);
    mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 12), brass, lantern, 0, -0.1, 0);
    mesh(new THREE.TorusGeometry(0.05, 0.008, 6, 12), brass, lantern, 0, 0.15, 0);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.1, 0.55), toneMapped: false });
    const pane = mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.18, 12), glow, lantern, 0, 0, 0);
    pane.userData.noOutline = true; pane.castShadow = false;
    lantern.position.set(0, -0.2, 0);
    L.hand.add(lantern);
    props.lantern = lantern; props.lanternGlow = pane;
    const pole = new THREE.Group();
    mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.5, 6), toon(0x2a2420), pole, 0, 0.4, 0);
    mesh(new THREE.TorusGeometry(0.05, 0.01, 6, 10, Math.PI * 1.3), brass, pole, 0.03, 1.15, 0);
    pole.rotation.x = Math.PI / 2 - 0.3;
    R.hand.add(pole);
    props.weapon = pole;
  } else if (kind === 'cassian') {
    const rap = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, metalness: 0.95, roughness: 0.18 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd8a640, metalness: 0.9, roughness: 0.3 });
    mesh(new THREE.BoxGeometry(0.018, 0.9, 0.008), steel, rap, 0, 0.5, 0).userData.outline = 0.006;
    mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 14), gold, rap, 0, 0.04, 0);
    mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.12, 6), toon(0x2a1a12), rap, 0, -0.03, 0);
    rap.rotation.x = Math.PI / 2;
    R.hand.add(rap);
    props.weapon = rap;
  } else if (kind === 'pell') {
    // ash-wood pack frame on the back
    const frame = new THREE.Group();
    const ash = toon(0xc49a62);
    for (const x of [-0.14, 0.14]) mesh(new THREE.BoxGeometry(0.035, 0.85, 0.035), ash, frame, x, 0, 0);
    for (const y of [-0.3, 0, 0.3]) mesh(new THREE.BoxGeometry(0.3, 0.03, 0.03), ash, frame, 0, y, 0);
    mesh(new THREE.BoxGeometry(0.3, 0.3, 0.22), toon(0x6b4a2a), frame, 0, 0.12, -0.12);
    frame.position.set(0, 0.25, -0.2);
    spine.add(frame);
    props.frame = frame;
  }

  addOutlines(root, 0.018);
  root.traverse((o) => { if (o.isMesh && !o.userData.isOutline) o.receiveShadow = false; });

  const allMats = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.isOutline && o.material.emissive) allMats.push(o.material); });

  const rigParts = { root, rig, body, spine, neck, head, pony, L, R, LL, RL, apron, skirt, props, scale: s };
  return new HumanoidAnimator(rigParts, allMats);
}

/** Patchwork blade of five vessels joined with gold: Hearthward's steel,
 *  Pell's ash strut, Iseul's lantern pane, Cassian's etched tip, and the
 *  Oribe-green shard of Sōken's bowl. The glass is the Counting Lantern's
 *  one always-dark pane. */
export function buildYobitsugiBlade() {
  const g = new THREE.Group();
  const seamMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.6), toneMapped: false });
  const pieces = [
    { len: 0.32, w: 0.09, mat: new THREE.MeshStandardMaterial({ color: 0x9aa3ad, metalness: 0.85, roughness: 0.3 }) }, // Hearthward
    { len: 0.18, w: 0.08, mat: toon(0xc8a06a) }, // ash strut
    { len: 0.2, w: 0.075, mat: new THREE.MeshStandardMaterial({ color: 0x2c4248, metalness: 0.2, roughness: 0.08, transparent: true, opacity: 0.88 }) }, // the Counting Lantern's dark pane
    { len: 0.2, w: 0.06, mat: new THREE.MeshStandardMaterial({ color: 0xe6ebf0, metalness: 0.95, roughness: 0.15 }) }, // Assay's tip
    { len: 0.16, w: 0.05, mat: toon(0x5f7a4a) }, // Oribe shard
  ];
  mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.2, 8), toon(0x3a2418), g, 0, 0.02, 0);
  mesh(new THREE.BoxGeometry(0.16, 0.03, 0.04), seamMat, g, 0, 0.13, 0).userData.noOutline = true;
  let y = 0.15;
  pieces.forEach((p, i) => {
    const m = mesh(new THREE.BoxGeometry(p.w, p.len, 0.022), p.mat, g, (i % 2 ? 0.006 : -0.006), y + p.len / 2, 0);
    m.rotation.z = (i % 2 ? 0.04 : -0.05);
    m.userData.outline = 0.008;
    y += p.len;
    if (i < pieces.length - 1) {
      const s = mesh(new THREE.BoxGeometry(p.w + 0.02, 0.018, 0.03), seamMat, g, 0, y, 0);
      s.rotation.z = (i % 2 ? -0.25 : 0.3);
      s.userData.noOutline = true;
    }
  });
  const tip = mesh(new THREE.ConeGeometry(0.03, 0.12, 4), pieces[4].mat, g, 0, y + 0.06, 0);
  tip.scale.z = 0.4;
  g.rotation.x = Math.PI / 2;
  g.scale.setScalar(1.25);
  return g;
}

class HumanoidAnimator {
  constructor(p, mats) {
    this.p = p;
    this.root = p.root;
    this.mats = mats;
    this.phase = 0;
    this.speed = 0;      // horizontal speed m/s (set by controller)
    this.action = null;  // {type, t, dur}
    this.flash = 0;
    this.down = false;
    this.rollAngle = 0;
    this.guard = false;
    this.time = Math.random() * 10;
  }
  play(type, dur) { this.action = { type, t: 0, dur }; }
  hit() { this.flash = 1; if (!this.action || this.action.type === 'hit') this.play('hit', 0.28); }

  update(dt) {
    const p = this.p;
    this.time += dt;
    const run = Math.min(1, this.speed / 6);
    this.phase += dt * (4 + this.speed * 1.55);
    const ph = this.phase;
    const sw = Math.sin(ph), cw = Math.cos(ph);
    // base locomotion pose
    let lean = run * 0.18, bob = Math.abs(sw) * 0.05 * run + Math.sin(this.time * 1.8) * 0.006 * (1 - run);
    let shL = { x: sw * 0.7 * run, z: 0.1 }, shR = { x: -sw * 0.7 * run, z: -0.1 };
    let elL = -0.25 - 0.4 * run, elR = -0.25 - 0.4 * run;
    let hipL = -sw * 0.75 * run, hipR = sw * 0.75 * run;
    let knL = 0.15 + Math.max(0, -cw) * 0.95 * run, knR = 0.15 + Math.max(0, cw) * 0.95 * run;
    let twist = sw * 0.12 * run, headTilt = 0, crouch = 0, bodyRoll = 0;

    if (this.guard) { shL = { x: -1.2, z: 0.45 }; elL = -1.0; }

    const a = this.action;
    if (a) {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      if (a.type === 'tap' || a.type === 'slash') {
        // anticipation (raise) -> strike (down/forward) -> follow-through
        const big = a.type === 'slash';
        const up = k < 0.35 ? k / 0.35 : 1;
        const strike = k < 0.35 ? 0 : Math.min(1, (k - 0.35) / 0.25);
        const back = k > 0.7 ? (k - 0.7) / 0.3 : 0;
        shR = { x: THREE.MathUtils.lerp(-2.7 * up, -0.7, strike) * (1 - back) + shR.x * back, z: big ? -0.6 * (1 - back) : -0.15 };
        elR = THREE.MathUtils.lerp(-1.3 * up, -0.15, strike) * (1 - back) + elR * back;
        twist = (big ? -0.6 : -0.3) * up * (1 - strike) + (big ? 0.7 : 0.35) * strike * (1 - back);
        lean += 0.18 * strike * (1 - back);
        shL = { x: -0.6 * (1 - back), z: 0.3 };
      } else if (a.type === 'cast') {
        const e = Math.sin(Math.min(1, k * 1.3) * Math.PI * 0.5);
        const rel = k > 0.75 ? (k - 0.75) / 0.25 : 0;
        shL = { x: -1.35 * e * (1 - rel), z: -0.35 * e };
        shR = { x: -1.35 * e * (1 - rel), z: 0.35 * e };
        elL = elR = -0.35 * e;
        lean += 0.25 * e * (1 - rel);
        crouch = 0.08 * e * (1 - rel);
      } else if (a.type === 'bind') {
        const e = Math.sin(k * Math.PI);
        shR = { x: -0.8 - 0.6 * e, z: -0.5 }; elR = -0.2;
        shL = { x: -0.4, z: 0.6 * e };
        crouch = 0.18 * e; lean += 0.3 * e;
      } else if (a.type === 'roll') {
        this.rollAngle = k * Math.PI * 2;
        crouch = 0.35 * Math.sin(k * Math.PI);
        hipL = hipR = -1.6 * Math.sin(k * Math.PI); knL = knR = 2.0 * Math.sin(k * Math.PI);
        shL = { x: -1.2, z: 0.2 }; shR = { x: -1.2, z: -0.2 }; elL = elR = -1.2;
      } else if (a.type === 'hit') {
        const e = Math.sin(k * Math.PI);
        lean -= 0.4 * e; headTilt = -0.3 * e;
        shL = { x: 0.4 * e, z: 0.5 * e }; shR = { x: 0.4 * e, z: -0.5 * e };
      } else if (a.type === 'cheer') {
        const e = Math.min(1, k * 3);
        shR = { x: -2.9 * e, z: -0.2 }; elR = -0.2;
        bob += Math.abs(Math.sin(a.t * 8)) * 0.06;
      }
      if (k >= 1) { this.action = null; this.rollAngle = 0; }
    }
    if (this.down) {
      lean = -1.45; crouch = 0.75; hipL = hipR = -0.3; knL = knR = 0.2; shL = { x: -2.6, z: 0.3 }; shR = { x: -2.6, z: -0.3 };
    }

    const d = Math.min(1, dt * 18);
    const P = p;
    P.body.position.y = damp(P.body.position.y, 0.93 + bob - crouch, 18, dt);
    P.body.rotation.x = this.down ? damp(P.body.rotation.x, 0, 6, dt) : (this.rollAngle ? this.rollAngle : damp(P.body.rotation.x, 0, 20, dt));
    P.spine.rotation.x = damp(P.spine.rotation.x, lean, 14, dt);
    P.spine.rotation.y = damp(P.spine.rotation.y, twist, 14, dt);
    P.spine.rotation.z = damp(P.spine.rotation.z, bodyRoll, 10, dt);
    P.head.rotation.x = damp(P.head.rotation.x, headTilt - lean * 0.4, 10, dt);
    P.L.sh.rotation.x += (shL.x - P.L.sh.rotation.x) * d; P.L.sh.rotation.z += (shL.z + 0.08 - P.L.sh.rotation.z) * d;
    P.R.sh.rotation.x += (shR.x - P.R.sh.rotation.x) * d; P.R.sh.rotation.z += (shR.z - 0.08 - P.R.sh.rotation.z) * d;
    P.L.el.rotation.x += (elL - P.L.el.rotation.x) * d;
    P.R.el.rotation.x += (elR - P.R.el.rotation.x) * d;
    P.LL.hip.rotation.x += (hipL - P.LL.hip.rotation.x) * d;
    P.RL.hip.rotation.x += (hipR - P.RL.hip.rotation.x) * d;
    P.LL.kn.rotation.x += (knL - P.LL.kn.rotation.x) * d;
    P.RL.kn.rotation.x += (knR - P.RL.kn.rotation.x) * d;
    if (this.down) P.rig.position.y = damp(P.rig.position.y, -0.62, 6, dt); else P.rig.position.y = damp(P.rig.position.y, 0, 10, dt);
    if (P.apron) P.apron.rotation.x = damp(P.apron.rotation.x, -0.12 * run - Math.abs(sw) * 0.12 * run - (this.action?.type === 'roll' ? 0.6 : 0), 10, dt);
    if (P.skirt) P.skirt.rotation.x = damp(P.skirt.rotation.x, 0.15 * run, 8, dt);
    if (P.pony) P.pony.rotation.x = damp(P.pony.rotation.x, 0.25 + run * 0.6 + Math.sin(ph * 2) * 0.12 * run, 8, dt);

    // hit flash
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 6);
      for (const m of this.mats) m.emissive.setRGB(this.flash * 0.9, this.flash * 0.5, this.flash * 0.4);
    }
  }
}

/* ------------------------------------------------------------------ *
 *  CLAPPER HOUND                                                      *
 * ------------------------------------------------------------------ */
export function buildHound() {
  const root = new THREE.Group();
  const iron = toon(0x3b3836), dark = toon(0x24201f), ember = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 0.9, 0.3), toneMapped: false });
  const bronze = new THREE.MeshStandardMaterial({ color: 0xb07a3c, metalness: 0.85, roughness: 0.35 });
  const body = pivot(root, 0, 0.78, 0);
  const torso = mesh(new THREE.CapsuleGeometry(0.24, 0.72, 6, 12), iron, body, 0, 0, 0);
  torso.rotation.x = Math.PI / 2;
  // ribs: bronze hoops
  for (const z of [-0.18, 0.02, 0.22]) {
    const hoop = mesh(new THREE.TorusGeometry(0.255, 0.025, 6, 16), bronze, body, 0, 0, z);
    hoop.userData.outline = 0.008;
  }
  const neck = pivot(body, 0, 0.12, 0.5);
  mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.3, 8), dark, neck, 0, 0.08, 0.04).rotation.x = 0.8;
  const head = pivot(neck, 0, 0.2, 0.16);
  // bell skull, mouth forward
  const pts = [new THREE.Vector2(0.0, 0.34), new THREE.Vector2(0.1, 0.33), new THREE.Vector2(0.15, 0.26), new THREE.Vector2(0.16, 0.12), new THREE.Vector2(0.2, 0.02), new THREE.Vector2(0.23, 0.0)];
  const skull = mesh(new THREE.LatheGeometry(pts, 16), bronze, head, 0, 0, 0);
  skull.material = bronze; skull.rotation.x = -Math.PI / 2 - 0.15; skull.position.z = 0.32;
  bronze.side = THREE.DoubleSide;
  const clapper = mesh(new THREE.SphereGeometry(0.07, 10, 8), ember, head, 0, -0.04, 0.28);
  clapper.userData.noOutline = true;
  const legs = [];
  for (const [x, z] of [[0.17, 0.32], [-0.17, 0.32], [0.17, -0.32], [-0.17, -0.32]]) {
    const hip = pivot(body, x, -0.05, z);
    mesh(new THREE.CapsuleGeometry(0.06, 0.32, 4, 8), iron, hip, 0, -0.2, 0);
    const kn = pivot(hip, 0, -0.38, 0);
    mesh(new THREE.CapsuleGeometry(0.045, 0.3, 4, 8), dark, kn, 0, -0.17, 0);
    mesh(new THREE.ConeGeometry(0.06, 0.12, 6), bronze, kn, 0, -0.36, 0.04).rotation.x = Math.PI / 2;
    legs.push({ hip, kn, front: z > 0 });
  }
  const tail = pivot(body, 0, 0.1, -0.5);
  for (let i = 0; i < 4; i++) mesh(new THREE.SphereGeometry(0.045 - i * 0.007, 8, 6), i % 2 ? bronze : dark, tail, 0, i * 0.05, -i * 0.1);
  // hairline lines (Hairline Sight)
  const hairMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.5, 1.8, 0.7), toneMapped: false, transparent: true, opacity: 0 });
  const crack = mesh(new THREE.TorusGeometry(0.2, 0.012, 4, 16, Math.PI * 1.2), hairMat, head, 0, 0, 0.2);
  crack.userData.noOutline = true; crack.castShadow = false;
  const crack2 = mesh(new THREE.TorusGeometry(0.26, 0.012, 4, 16, Math.PI * 0.8), hairMat, body, 0, 0.0, 0.1);
  crack2.userData.noOutline = true; crack2.castShadow = false; crack2.rotation.y = 1.2;
  addOutlines(root, 0.02);
  const mats = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.isOutline && o.material.emissive) mats.push(o.material); });
  return { root, body, neck, head, legs, tail, clapper, hairMat, mats, phase: Math.random() * 6 };
}

export function animateHound(h, dt, speed, attackK = 0, broken = false, t = 0) {
  h.phase += dt * (3 + speed * 2.2);
  const run = Math.min(1, speed / 5);
  const s = Math.sin(h.phase);
  h.legs.forEach((l, i) => {
    const off = (l.front ? 0 : Math.PI) + (i % 2 ? 0.5 : 0);
    l.hip.rotation.x = Math.sin(h.phase + off) * 0.8 * run;
    l.kn.rotation.x = (l.front ? 0.3 : -0.4) + Math.max(0, Math.cos(h.phase + off)) * 0.7 * run * (l.front ? 1 : -1);
  });
  h.body.position.y = 0.78 + Math.abs(s) * 0.07 * run - (broken ? 0.3 : 0);
  h.body.rotation.x = -0.08 * run + (attackK > 0 ? -0.35 * Math.sin(attackK * Math.PI) : 0) + (broken ? 0.25 : 0);
  h.body.rotation.z = broken ? Math.sin(t * 20) * 0.08 : 0;
  h.head.rotation.x = (attackK > 0 ? 0.5 * Math.sin(attackK * Math.PI) : Math.sin(h.phase * 0.5) * 0.1);
  h.tail.rotation.x = 0.6 + Math.sin(h.phase * 1.3) * 0.3;
}

/* ------------------------------------------------------------------ *
 *  THE CRACKED WARDEN                                                 *
 * ------------------------------------------------------------------ */
// bell outer profile: (radius, height) lip -> crown
const BELL_PROFILE = [
  [4.25, 0.0], [4.38, 0.22], [4.1, 0.7], [3.55, 1.45], [3.12, 2.4], [2.92, 3.5],
  [2.85, 4.6], [2.82, 5.5], [2.7, 6.2], [2.35, 6.8], [1.7, 7.2], [0.9, 7.4], [0.0, 7.45],
];
export function bellRadiusAt(y) {
  for (let i = 0; i < BELL_PROFILE.length - 1; i++) {
    const [r0, y0] = BELL_PROFILE[i], [r1, y1] = BELL_PROFILE[i + 1];
    if (y >= y0 && y <= y1) return r0 + (r1 - r0) * ((y - y0) / (y1 - y0));
  }
  return 0;
}

export function buildWarden(envMap, bronzeMap) {
  const root = new THREE.Group();
  root.name = 'warden';
  const bell = pivot(root, 0, 2.6, 0);
  const bronze = new THREE.MeshStandardMaterial({
    color: 0xb08a6a, map: bronzeMap, metalness: 0.72, roughness: 0.44,
    envMapIntensity: 0.75, side: THREE.DoubleSide,
  });
  const pts = BELL_PROFILE.map(([r, y]) => new THREE.Vector2(r, y));
  const bellGeo = new THREE.LatheGeometry(pts, 64);
  const bellMesh = mesh(bellGeo, bronze, bell, 0, 0, 0);
  bellMesh.userData.outline = 0.06;
  // thick lip ring and shoulder bands (raised)
  const lipRing = mesh(new THREE.TorusGeometry(4.3, 0.16, 10, 64), bronze, bell, 0, 0.12, 0);
  lipRing.rotation.x = Math.PI / 2;
  const band = mesh(new THREE.TorusGeometry(2.86, 0.09, 8, 64), bronze, bell, 0, 4.9, 0);
  band.rotation.x = Math.PI / 2; band.userData.noOutline = true;
  const band2 = mesh(new THREE.TorusGeometry(2.6, 0.09, 8, 64), bronze, bell, 0, 6.3, 0);
  band2.rotation.x = Math.PI / 2; band2.userData.noOutline = true;
  // crown canons: two interlocked loops + yoke block
  const iron = toon(0x2e2b2b);
  mesh(new THREE.CylinderGeometry(0.9, 1.05, 0.4, 16), bronze, bell, 0, 7.55, 0);
  const c1 = mesh(new THREE.TorusGeometry(0.62, 0.17, 10, 20), bronze, bell, 0, 8.2, 0);
  const c2 = mesh(new THREE.TorusGeometry(0.62, 0.17, 10, 20), bronze, bell, 0, 8.2, 0);
  c2.rotation.y = Math.PI / 2;
  // ember heart inside the bell
  const heart = new THREE.PointLight(0xff8a3a, 30, 14, 1.6);
  heart.position.set(0, 2.2, 0);
  bell.add(heart);
  const innerGlowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 0.55, 0.18), toneMapped: false, transparent: true, opacity: 0.85, side: THREE.BackSide });
  const innerGlow = mesh(new THREE.SphereGeometry(1.0, 16, 12), innerGlowMat, bell, 0, 2.4, 0);
  innerGlow.userData.noOutline = true; innerGlow.castShadow = false;

  // the crack: mouth to crown on the front face, in three sealable segments
  const crackPts = [];
  const r = (s) => { const x = Math.sin(s * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const N = 26;
  for (let i = 0; i <= N; i++) {
    const y = 0.05 + (i / N) * 7.25;
    const ang = (r(i + 3) - 0.5) * 0.16 + Math.sin(i * 0.9) * 0.05;
    const rad = bellRadiusAt(Math.min(y, 7.4)) + 0.035;
    crackPts.push(new V3(Math.sin(ang) * rad, y, Math.cos(ang) * rad));
  }
  const crackHot = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.7, 0.18), toneMapped: false });
  const goldSeam = new THREE.MeshStandardMaterial({ color: 0xffd36a, metalness: 1.0, roughness: 0.22, emissive: 0x6a4210, emissiveIntensity: 1.2 });
  const segs = [];
  const cuts = [0, 9, 18, N];
  for (let k = 0; k < 3; k++) {
    const sub = crackPts.slice(cuts[k], cuts[k + 1] + 1);
    const curve = new THREE.CatmullRomCurve3(sub, false, 'catmullrom', 0.1);
    const tube = mesh(new THREE.TubeGeometry(curve, 40, 0.11, 6, false), crackHot, bell, 0, 0, 0);
    tube.userData.noOutline = true; tube.castShadow = false;
    segs.push(tube);
  }
  // hairline branches (only visible under Hairline Sight)
  const hairMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.8, 0.8), toneMapped: false, transparent: true, opacity: 0 });
  const hairlines = new THREE.Group();
  bell.add(hairlines);
  for (let b = 0; b < 14; b++) {
    const y0 = 0.4 + r(b * 7.1) * 6.2;
    const a0 = (r(b * 3.3) - 0.5) * Math.PI * 1.9;
    const pts2 = [];
    let a = a0, y = y0;
    for (let i = 0; i < 6; i++) {
      const rad = bellRadiusAt(Math.min(Math.max(y, 0), 7.3)) + 0.03;
      pts2.push(new V3(Math.sin(a) * rad, y, Math.cos(a) * rad));
      a += (r(b * 11 + i) - 0.5) * 0.25; y += (r(b * 5 + i * 2) - 0.4) * 0.6;
    }
    const tube = mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts2), 20, 0.035, 4, false), hairMat, hairlines, 0, 0, 0);
    tube.userData.noOutline = true; tube.castShadow = false;
  }

  // tongue: an iron clapper-arm hanging from the mouth. It telescopes: idle it
  // dangles a hammer just below the lip; for a sweep it extends to ~9 m.
  const tongueYaw = pivot(bell, 0, 1.6, 0);
  const tongueBase = pivot(tongueYaw, 0, 0, 0);
  mesh(new THREE.SphereGeometry(0.34, 12, 10), iron, tongueBase, 0, 0, 0);
  mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.8, 10), iron, tongueBase, 0, -0.9, 0);
  mesh(new THREE.TorusGeometry(0.26, 0.06, 6, 12), bronze, tongueBase, 0, -0.7, 0).rotation.x = Math.PI / 2;
  const tongueElbow = pivot(tongueBase, 0, -1.8, 0);
  mesh(new THREE.SphereGeometry(0.3, 12, 10), bronze, tongueElbow, 0, 0, 0);
  const stretch = pivot(tongueElbow, 0, 0, 0);
  const seg2Geo = new THREE.CylinderGeometry(0.15, 0.2, 1.6, 10); seg2Geo.translate(0, -0.8, 0);
  const seg2 = mesh(seg2Geo, iron, stretch, 0, 0, 0);
  seg2.userData.outline = 0.03;
  const hammer = pivot(tongueElbow, 0, -1.6, 0);
  const hh = mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.4, 16), bronze, hammer, 0, -0.35, 0);
  hh.rotation.z = Math.PI / 2;
  for (const sx of [-0.6, 0.6]) { const cap = mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 16), iron, hammer, sx, -0.35, 0); cap.rotation.z = Math.PI / 2; }

  // four buttress legs (IK driven each frame)
  const legMat = toon(0x403a36), legDark = toon(0x2a2624);
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const ang = Math.PI / 4 + i * Math.PI / 2;
    const attach = new V3(Math.sin(ang) * 2.75, 5.0, Math.cos(ang) * 2.75); // bell-local
    const upper = new THREE.Group(); root.add(upper);
    const um = mesh(new THREE.BoxGeometry(0.85, 1, 0.62), legMat, upper, 0, 0, 0); // scaled to length each frame
    um.userData.outline = 0.05;
    const fin = mesh(new THREE.BoxGeometry(0.25, 1, 1.1), legDark, upper, 0, 0, 0.0); fin.position.set(0, 0, 0);
    fin.userData.outline = 0.04;
    const lower = new THREE.Group(); root.add(lower);
    const lm = mesh(new THREE.CylinderGeometry(0.42, 0.26, 1, 8), legMat, lower, 0, 0, 0);
    lm.userData.outline = 0.05;
    const knee = mesh(new THREE.SphereGeometry(0.62, 14, 10), bronze, root, 0, 0, 0);
    knee.userData.outline = 0.05;
    const foot = new THREE.Group(); root.add(foot);
    mesh(new THREE.CylinderGeometry(0.55, 0.75, 0.4, 8), legDark, foot, 0, 0.2, 0);
    for (let c = 0; c < 3; c++) {
      const claw = mesh(new THREE.ConeGeometry(0.16, 0.7, 5), bronze, foot, Math.sin(c * 2.1) * 0.55, 0.15, Math.cos(c * 2.1) * 0.55);
      claw.rotation.x = Math.PI / 2; claw.lookAt(foot.position.clone().add(new V3(Math.sin(c * 2.1) * 2, 0, Math.cos(c * 2.1) * 2)));
    }
    legs.push({
      ang, attach, upper, lower, knee, foot, um, fin, lm,
      planted: new V3(Math.sin(ang) * 6.6, 0, Math.cos(ang) * 6.6), // world, set on spawn
      from: new V3(), to: new V3(), stepT: -1,
    });
  }

  addOutlines(root, 0.05);
  // shadows on the big pieces only
  root.traverse((o) => { if (o.isMesh && !o.userData.isOutline && !o.userData.noOutline) o.castShadow = true; });
  return new Warden({ root, bell, bellMesh, heart, innerGlow, innerGlowMat, crackHot, goldSeam, segs, hairMat, hairlines, tongueYaw, tongueBase, tongueElbow, stretch, hammer, legs });
}

class Warden {
  constructor(p) {
    Object.assign(this, p);
    this.lift = 2.6;
    this.liftTarget = 2.6;
    this.tilt = new V3();
    this.tiltTarget = new V3();
    this.shake = 0;
    this.folded = 0; // 1 = legs tucked (hanging), 0 = standing
    this.time = 0;
    // yaw: sweep around the bell's axis; base: forward swing (negative = forward);
    // elbow: relative bend; stretch: telescoping length multiplier of the outer arm
    this.tonguePose = { yaw: 0, base: 0, elbow: 0, stretch: 1 };
    this.tongueTarget = { yaw: 0, base: 0, elbow: 0, stretch: 1 };
    this.tongueRate = 9;
    this.legSeg = { L1: 4.6, L2: 5.6 };
  }

  plantFeet() {
    this.root.updateMatrixWorld(true);
    for (const l of this.legs) {
      const home = new V3(Math.sin(l.ang) * 6.6, 0, Math.cos(l.ang) * 6.6);
      l.planted.copy(this.root.localToWorld(home)); l.planted.y = 0;
      l.stepT = -1;
    }
  }

  /** Per-frame procedural animation. vel = world velocity of the root. */
  update(dt, vel) {
    this.time += dt;
    const t = this.time;
    this.lift += (this.liftTarget - this.lift) * (1 - Math.exp(-dt * 7));
    this.tilt.lerp(this.tiltTarget, 1 - Math.exp(-dt * 5));
    const shakeX = this.shake > 0 ? Math.sin(t * 61) * 0.06 * this.shake : 0;
    const shakeZ = this.shake > 0 ? Math.cos(t * 53) * 0.06 * this.shake : 0;
    this.shake = Math.max(0, this.shake - dt * 1.5);
    const breathe = Math.sin(t * 1.3) * 0.08;
    this.bell.position.set(shakeX, this.lift + breathe, shakeZ);
    this.bell.rotation.set(this.tilt.x + Math.sin(t * 0.9) * 0.015, 0, this.tilt.z + Math.cos(t * 0.7) * 0.015);

    const tp = this.tonguePose, tt = this.tongueTarget, k = 1 - Math.exp(-dt * this.tongueRate);
    for (const key of ['yaw', 'base', 'elbow', 'stretch']) tp[key] += (tt[key] - tp[key]) * k;
    this.tongueYaw.rotation.y = tp.yaw;
    this.tongueBase.rotation.x = tp.base + Math.sin(t * 1.7) * 0.05;
    this.tongueElbow.rotation.x = tp.elbow + Math.sin(t * 2.1) * 0.04;
    this.stretch.scale.y = tp.stretch;
    this.hammer.position.y = -1.6 * tp.stretch;

    // legs: IK from bell attach point to planted foot
    this.root.updateMatrixWorld(true);
    this.bell.updateMatrixWorld(true);
    const { L1, L2 } = this.legSeg;
    const pairs = [[0, 2], [1, 3]];
    for (let i = 0; i < 4; i++) {
      const l = this.legs[i];
      // home foot position, leading with velocity
      const home = new V3(Math.sin(l.ang) * 6.6, 0, Math.cos(l.ang) * 6.6);
      if (this.folded > 0) home.lerp(new V3(Math.sin(l.ang) * 3.4, this.lift + 2.0, Math.cos(l.ang) * 3.4), this.folded);
      const homeW = this.root.localToWorld(home.clone());
      if (this.folded <= 0.001) homeW.y = 0;
      homeW.addScaledVector(vel, 0.35);
      if (this.folded > 0.001) {
        l.planted.copy(homeW); l.stepT = -1;
      } else if (l.stepT < 0) {
        const partner = this.legs[pairs[i % 2][0] === i ? pairs[i % 2][1] : pairs[i % 2][0]];
        const othersStepping = this.legs.some((o, j) => j !== i && o.stepT >= 0 && j !== this.legs.indexOf(partner));
        if (l.planted.distanceTo(homeW) > 1.9 && !othersStepping) {
          l.from.copy(l.planted); l.to.copy(homeW); l.stepT = 0;
        }
      }
      let foot = l.planted;
      if (l.stepT >= 0) {
        l.stepT += dt / 0.5;
        const s = Math.min(1, l.stepT);
        const e = s * s * (3 - 2 * s);
        foot = tmpV2.copy(l.from).lerp(l.to, e);
        foot.y += Math.sin(s * Math.PI) * 1.4;
        if (s >= 1) { l.planted.copy(l.to); l.planted.y = 0; l.stepT = -1; l.justLanded = true; }
      }
      const hip = this.bell.localToWorld(l.attach.clone());
      this.root.worldToLocal(hip);
      const footL = this.root.worldToLocal(foot.clone());
      // 2-bone IK with outward+up pole
      const dir = tmpV.subVectors(footL, hip);
      let d = dir.length();
      d = Math.min(Math.max(d, Math.abs(L1 - L2) + 0.05), L1 + L2 - 0.05);
      dir.normalize();
      const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
      const pole = new V3(Math.sin(l.ang), 1.1, Math.cos(l.ang)).normalize();
      const n = pole.sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
      const kneeP = hip.clone().addScaledVector(dir, a).addScaledVector(n, h);
      const footP = hip.clone().addScaledVector(dir, d);
      this._seg(l.upper, hip, kneeP, [l.um, l.fin]);
      this._seg(l.lower, kneeP, footP, [l.lm]);
      l.knee.position.copy(kneeP);
      l.foot.position.copy(footP);
      l.foot.rotation.y = l.ang;
    }
  }

  _seg(group, a, b, meshes) {
    const len = a.distanceTo(b);
    group.position.copy(a).add(b).multiplyScalar(0.5);
    tmpQ.setFromUnitVectors(UP, tmpV2.subVectors(b, a).normalize());
    group.quaternion.copy(tmpQ);
    for (const m of meshes) m.scale.y = len;
  }

  /** World-space position of the hammer head. */
  hammerWorld(out = new V3()) { return this.hammer.getWorldPosition(out); }
}
