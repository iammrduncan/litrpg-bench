// Three.js renderer for the Bell Court. Pure presentation: reads game state, plays FX on events.
import * as THREE from '../vendor/three.module.min.js';
import { ARENA } from './logic.js';

const C = { gold: 0xE8C66A, vellum: 0xF3E9D2, crimson: 0xD2475A, cyan: 0x6FD3E0, night: 0x07080D, bronze: 0x8a6a35 };

function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function glowTex() {
  return canvasTex(128, 128, (x, w) => {
    const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, w, w);
  });
}
function textSprite(text, color = '#E8C66A', size = 64, font = '600 {s}px Georgia, serif') {
  const pad = 16;
  const m = document.createElement('canvas').getContext('2d');
  m.font = font.replace('{s}', size); const tw = Math.ceil(m.measureText(text).width) + pad * 2;
  const tex = canvasTex(tw, size + pad * 2, (x, w, h) => {
    x.font = font.replace('{s}', size); x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = color; x.shadowBlur = 18; x.fillStyle = color; x.fillText(text, w / 2, h / 2);
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.set(tw / 60, (size + pad * 2) / 60, 1);
  return s;
}

export function createRenderer3D(container) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw new Error('no webgl');
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(C.night);
  scene.fog = new THREE.FogExp2(0x07080D, 0.018);
  const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 300);
  const glow = glowTex();

  // ---------------- lights
  scene.add(new THREE.HemisphereLight(0x4a5a9a, 0x0b0805, 0.55));
  const key = new THREE.SpotLight(0xffe2a8, 900, 90, Math.PI / 5, 0.5, 1.6);
  key.position.set(0, 42, -2); key.target.position.set(0, 0, -2); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024); scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0x6fd3e0, 0.45); rim.position.set(-20, 14, 24); scene.add(rim);

  // ---------------- floor
  const floorTex = canvasTex(1024, 1024, (x, w) => {
    const cx = w / 2;
    const g = x.createRadialGradient(cx, cx, 30, cx, cx, cx); g.addColorStop(0, '#2a2416'); g.addColorStop(0.7, '#141218'); g.addColorStop(1, '#0a0a10');
    x.fillStyle = g; x.fillRect(0, 0, w, w);
    x.strokeStyle = 'rgba(232,198,106,.55)'; x.lineWidth = 3;
    for (const r of [500, 470, 360, 250, 120]) { x.beginPath(); x.arc(cx, cx, r, 0, Math.PI * 2); x.stroke(); }
    x.lineWidth = 1.2; x.strokeStyle = 'rgba(232,198,106,.25)';
    for (let i = 0; i < 72; i++) { const a = i / 72 * Math.PI * 2; x.beginPath(); x.moveTo(cx + Math.cos(a) * 360, cx + Math.sin(a) * 360); x.lineTo(cx + Math.cos(a) * 470, cx + Math.sin(a) * 470); x.stroke(); }
    x.fillStyle = 'rgba(232,198,106,.5)'; x.font = '600 22px Georgia, serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < 72; i++) {
      const a = i / 72 * Math.PI * 2 - Math.PI / 2; x.save(); x.translate(cx + Math.cos(a) * 415, cx + Math.sin(a) * 415); x.rotate(a + Math.PI / 2); x.fillText(String(i + 1), 0, 0); x.restore();
    }
    x.font = 'italic 26px Georgia, serif'; x.fillStyle = 'rgba(243,233,210,.22)';
    const words = 'THE CLIMBERS · JOINTLY AND SEVERALLY · OF THE OTHER PART · '.repeat(2);
    for (let i = 0; i < words.length; i++) {
      const a = i / words.length * Math.PI * 2; x.save(); x.translate(cx + Math.cos(a) * 300, cx + Math.sin(a) * 300); x.rotate(a + Math.PI / 2); x.fillText(words[i], 0, 0); x.restore();
    }
  });
  const floor = new THREE.Mesh(new THREE.CircleGeometry(ARENA.radius + 1.5, 96), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.35 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  // gallery tiers
  const tierMat = new THREE.MeshStandardMaterial({ color: 0x15131b, roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.CylinderGeometry(ARENA.radius + 3 + i * 2.2, ARENA.radius + 3 + i * 2.2, 0.8 + i * 0.9, 96, 1, true), tierMat);
    t.position.y = (0.8 + i * 0.9) / 2; t.material.side = THREE.DoubleSide; scene.add(t);
    const lip = new THREE.Mesh(new THREE.TorusGeometry(ARENA.radius + 3 + i * 2.2, 0.06, 6, 120), new THREE.MeshBasicMaterial({ color: C.gold, transparent: true, opacity: 0.35 }));
    lip.rotation.x = Math.PI / 2; lip.position.y = 0.8 + i * 0.9; scene.add(lip);
  }
  // 287 climbers in the gallery (instanced silhouettes)
  const climberGeo = new THREE.CapsuleGeometry(0.28, 0.9, 3, 6);
  const climbers = new THREE.InstancedMesh(climberGeo, new THREE.MeshStandardMaterial({ color: 0x0c0d14, roughness: 1, emissive: 0x05060a }), 287);
  const m4 = new THREE.Matrix4(); const climberBase = [];
  for (let i = 0; i < 287; i++) {
    const tier = i % 4, a = (i / 287) * Math.PI * 2 * 1.0 + tier * 0.03;
    if (Math.abs(Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2))) < 0.22) { /* leave gap behind the bench */ }
    const r = ARENA.radius + 3.6 + tier * 2.2, y = 0.8 + tier * 0.9 + 0.75;
    climberBase.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    m4.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r); climbers.setMatrixAt(i, m4);
  }
  scene.add(climbers);

  // ---------------- bench, dock, lectern
  const stone = new THREE.MeshStandardMaterial({ color: 0x22202a, roughness: 0.7, metalness: 0.2 });
  const bench = new THREE.Mesh(new THREE.BoxGeometry(14, 4.2, 3), stone); bench.position.set(ARENA.bench.x, 2.1, ARENA.bench.z); bench.castShadow = true; scene.add(bench);
  const benchTrim = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.15, 3.2), new THREE.MeshBasicMaterial({ color: C.gold })); benchTrim.position.set(0, 4.25, ARENA.bench.z); scene.add(benchTrim);
  const lect = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.3, 1.3, 8), stone); post.position.y = 0.65; lect.add(post);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.1, 1.0), stone); top.position.y = 1.35; top.rotation.x = -0.35; lect.add(top);
  const page = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 1.0), new THREE.MeshBasicMaterial({ color: C.vellum }));
  page.position.set(0, 1.42, 0.02); page.rotation.x = -Math.PI / 2 + 0.35 + Math.PI / 2 - Math.PI / 2; page.rotation.x = -1.22; lect.add(page);
  const lectGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: C.gold, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 }));
  lectGlow.scale.set(3.4, 3.4, 1); lectGlow.position.y = 1.5; lect.add(lectGlow);
  const lectRing = new THREE.Mesh(new THREE.RingGeometry(ARENA.lectern.r - 0.12, ARENA.lectern.r, 64), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0.0, side: THREE.DoubleSide }));
  lectRing.rotation.x = -Math.PI / 2; lectRing.position.y = 0.03; lect.add(lectRing);
  lect.position.set(ARENA.lectern.x, 0, ARENA.lectern.z); scene.add(lect);
  const lectLabel = textSprite('LECTERN · CL.31', '#6FD3E0', 34, '600 {s}px Menlo, monospace'); lectLabel.position.set(ARENA.lectern.x, 2.6, ARENA.lectern.z); lectLabel.material.opacity = 0; scene.add(lectLabel);

  // ---------------- 72 bells
  const bellProfile = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; bellProfile.push(new THREE.Vector2(0.15 + 0.85 * Math.pow(t, 1.8) + (t > 0.9 ? (t - 0.9) * 1.2 : 0), 1.6 - t * 1.6)); }
  const bellGeo = new THREE.LatheGeometry(bellProfile, 20);
  const bronze = new THREE.MeshStandardMaterial({ color: 0xa47a3a, metalness: 0.9, roughness: 0.32, emissive: 0x2a1a05 });
  const bells = new THREE.InstancedMesh(bellGeo, bronze, 72);
  const bellData = [];
  const ropePts = [];
  for (let i = 0; i < 72; i++) {
    const a = i / 72 * Math.PI * 2, ring = i % 3, r = 9 + ring * 5.5 + (i % 5) * 0.4;
    const y = 13 + ring * 2.5 + Math.sin(i * 1.7) * 1.5, sc = 0.7 + ((i * 37) % 10) / 14;
    bellData.push({ x: Math.cos(a) * r, y, z: Math.sin(a) * r - 2, sc, phase: Math.random() * 6 });
    ropePts.push(Math.cos(a) * r, y + 1.6 * sc, Math.sin(a) * r - 2, Math.cos(a) * r, 40, Math.sin(a) * r - 2);
  }
  scene.add(bells);
  const ropeGeo = new THREE.BufferGeometry(); ropeGeo.setAttribute('position', new THREE.Float32BufferAttribute(ropePts, 3));
  scene.add(new THREE.LineSegments(ropeGeo, new THREE.LineBasicMaterial({ color: 0x3a3226, transparent: true, opacity: 0.6 })));

  // ---------------- dust motes
  const motesN = 500, motePos = new Float32Array(motesN * 3);
  for (let i = 0; i < motesN; i++) { const r = Math.random() * 24, a = Math.random() * 6.28; motePos.set([Math.cos(a) * r, Math.random() * 26, Math.sin(a) * r], i * 3); }
  const motesGeo = new THREE.BufferGeometry(); motesGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motes = new THREE.Points(motesGeo, new THREE.PointsMaterial({ size: 0.12, map: glow, color: C.gold, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(motes);

  // ---------------- the Bailiff
  const bailiff = new THREE.Group();
  const bodyProfile = [];
  for (let i = 0; i <= 20; i++) { const t = i / 20; bodyProfile.push(new THREE.Vector2(0.5 + 2.6 * Math.pow(t, 1.6), 7.2 - t * 7.2)); }
  const bMat = new THREE.MeshStandardMaterial({ color: 0x8c6630, metalness: 0.95, roughness: 0.28, emissive: 0x1a0f02 });
  const body = new THREE.Mesh(new THREE.LatheGeometry(bodyProfile, 32), bMat); body.castShadow = true; bailiff.add(body);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), bMat); hood.position.y = 7.6; bailiff.add(hood);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.75, 24), new THREE.MeshBasicMaterial({ color: 0x050407 })); face.position.set(0, 7.45, 0.86); bailiff.add(face);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffd27a });
  for (const sx of [-0.27, 0.27]) { const e = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.05), eyeMat); e.position.set(sx, 7.5, 0.9); bailiff.add(e); }
  const eyeGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffb347, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 }));
  eyeGlow.scale.set(2.2, 1.0, 1); eyeGlow.position.set(0, 7.5, 1.0); bailiff.add(eyeGlow);
  // chains draped as torus links
  const linkGeo = new THREE.TorusGeometry(0.22, 0.06, 6, 12), linkMat = new THREE.MeshStandardMaterial({ color: 0x6b5d4b, metalness: 0.9, roughness: 0.4 });
  const links = new THREE.InstancedMesh(linkGeo, linkMat, 96); const lq = new THREE.Quaternion(), lm = new THREE.Matrix4();
  for (let i = 0; i < 96; i++) {
    const loop = Math.floor(i / 32), t = (i % 32) / 32, a = t * Math.PI * 2, y = 2 + loop * 1.7 - Math.sin(t * Math.PI * 2) * 0.3, r = 0.5 + 2.6 * Math.pow(1 - y / 7.2, 1.6) + 0.12;
    lq.setFromEuler(new THREE.Euler(i % 2 ? Math.PI / 2 : 0, a, 0));
    lm.compose(new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r), lq, new THREE.Vector3(1, 1, 1)); links.setMatrixAt(i, lm);
  }
  bailiff.add(links);
  // gavel arm
  const arm = new THREE.Group(); arm.position.set(2.2, 5.6, 0.4);
  const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 3.6, 10), bMat); fore.position.y = -1.6; arm.add(fore);
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 2.0, 16), bMat); head.rotation.z = Math.PI / 2; head.position.y = -3.6; arm.add(head);
  arm.rotation.x = -0.6; bailiff.add(arm);
  const bossAura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: C.gold, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.25 }));
  bossAura.scale.set(14, 14, 1); bossAura.position.y = 4; bailiff.add(bossAura);
  bailiff.position.set(ARENA.boss.x, 0, ARENA.boss.z); scene.add(bailiff);
  const stayDome = new THREE.Mesh(new THREE.SphereGeometry(4.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0, wireframe: true, depthWrite: false }));
  stayDome.position.copy(bailiff.position); scene.add(stayDome);
  const stayLabel = textSprite('STAY OF PROCEEDINGS', '#6FD3E0', 40, '700 {s}px Menlo, monospace'); stayLabel.position.set(ARENA.boss.x, 10, ARENA.boss.z); stayLabel.material.opacity = 0; scene.add(stayLabel);
  const fnLabel = textSprite('✱', '#FFF2B8', 110); fnLabel.position.set(ARENA.boss.x + 2.4, 9.4, ARENA.boss.z); fnLabel.material.opacity = 0; scene.add(fnLabel);
  const discLabel = textSprite('DISCLOSED', '#6FD3E0', 34, '600 {s}px Menlo, monospace'); discLabel.position.set(ARENA.boss.x, 8.8, ARENA.boss.z + 1); discLabel.material.opacity = 0; scene.add(discLabel);
  const insLabel = textSprite('INSOLVENT', '#6FD3E0', 64, '700 {s}px Georgia, serif'); insLabel.position.set(ARENA.boss.x, 10.5, ARENA.boss.z); insLabel.material.opacity = 0; scene.add(insLabel);

  // ---------------- people
  function person(color, height = 1.7, accent = null) {
    const g = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.75, emissive: 0x000000 });
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, height * 0.62, 10), mat); torso.position.y = height * 0.31 + 0.1; torso.castShadow = true; g.add(torso);
    const headM = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), new THREE.MeshStandardMaterial({ color: 0xe9c9a8, roughness: 0.6 })); headM.position.y = height * 0.62 + 0.38; g.add(headM);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x14110f })); hair.position.copy(headM.position); hair.position.y += 0.03; g.add(hair);
    if (accent) { const sash = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.04, 6, 20), new THREE.MeshBasicMaterial({ color: accent })); sash.rotation.x = Math.PI / 2; sash.position.y = height * 0.45; g.add(sash); }
    g.userData.mat = mat;
    return g;
  }
  const hayun = person(0xc8b08a, 1.65, C.gold);
  const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), new THREE.MeshBasicMaterial({ color: C.gold })); pen.position.set(0.38, 1.0, 0.2); pen.rotation.z = 0.9; hayun.add(pen);
  const hyAura = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: C.gold, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.35 }));
  hyAura.scale.set(3.2, 3.2, 1); hyAura.position.y = 1.0; hayun.add(hyAura);
  const hyLight = new THREE.PointLight(0xffd88a, 18, 9, 2); hyLight.position.y = 1.6; hayun.add(hyLight);
  const hyFn = textSprite('✱', '#FFF2B8', 80); hyFn.position.y = 2.6; hyFn.material.opacity = 0; hayun.add(hyFn);
  const aimLine = new THREE.Mesh(new THREE.PlaneGeometry(0.06, 3), new THREE.MeshBasicMaterial({ color: C.gold, transparent: true, opacity: 0.35, depthWrite: false }));
  aimLine.rotation.x = -Math.PI / 2; aimLine.position.y = 0.05; scene.add(aimLine);
  scene.add(hayun);

  const ren = person(0x1d2a4a, 1.85, C.cyan);
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 1.9), new THREE.MeshStandardMaterial({ color: 0xcfe9f2, emissive: 0x3aa7b8, emissiveIntensity: 0.8, metalness: 1, roughness: 0.2 }));
  blade.position.set(0.32, 1.2, 0.6); ren.add(blade);
  const guardFx = new THREE.Mesh(new THREE.CircleGeometry(1.1, 6), new THREE.MeshBasicMaterial({ color: C.cyan, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  guardFx.position.set(0, 1.1, -0.7); ren.add(guardFx);
  ren.position.set(ARENA.renPost.x, 0, ARENA.renPost.z); ren.lookAt(ARENA.boss.x, 0, ARENA.boss.z); scene.add(ren);
  const renTag = textSprite('CLAUSE 7 · NO RETREAT', '#6FD3E0', 26, '600 {s}px Menlo, monospace'); renTag.position.set(ARENA.renPost.x, 3.0, ARENA.renPost.z); renTag.material.opacity = 0.55; scene.add(renTag);

  const geumja = person(0x6b3f3a, 1.5, 0xf1d38c); geumja.position.set(ARENA.geumja.x, 1.7, ARENA.geumja.z); scene.add(geumja);
  const bada = person(0x2b3b2b, 1.55); bada.position.set(ARENA.bada.x, 1.7, ARENA.bada.z); scene.add(bada);
  const lantern = new THREE.PointLight(0xffb35c, 30, 14, 2); lantern.position.set(ARENA.bada.x - 0.4, 3.3, ARENA.bada.z - 0.4); scene.add(lantern);
  const lanternGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffb35c, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.9 }));
  lanternGlow.scale.set(2.2, 2.2, 1); lanternGlow.position.copy(lantern.position); scene.add(lanternGlow);
  const wren = person(0x6f737f, 1.7, C.vellum); wren.position.set(ARENA.wrenGallery.x, 1.7, ARENA.wrenGallery.z); scene.add(wren);
  const wrenGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: C.vellum, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0 }));
  wrenGlow.scale.set(3, 3, 1); wrenGlow.position.y = 1.2; wren.add(wrenGlow);

  // ---------------- dynamic pools
  const sparks = [];
  const sparkMatCache = {};
  function spark(x, y, z, color, n = 10, speed = 6, life = 0.6, size = 0.5) {
    for (let i = 0; i < n; i++) {
      const key = color;
      if (!sparkMatCache[key]) sparkMatCache[key] = new THREE.SpriteMaterial({ map: glow, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
      const s = new THREE.Sprite(sparkMatCache[key].clone()); s.position.set(x, y, z); s.scale.setScalar(size);
      const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1;
      s.userData = { v: new THREE.Vector3(Math.cos(a) * Math.sqrt(1 - u * u), Math.abs(u) + 0.3, Math.sin(a) * Math.sqrt(1 - u * u)).multiplyScalar(speed * (0.4 + Math.random())), life, max: life };
      scene.add(s); sparks.push(s);
    }
  }
  const boltMeshes = [];
  const boltMat = new THREE.SpriteMaterial({ map: glow, color: C.gold, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const ringMeshes = new Map();
  const ringMat = () => new THREE.MeshBasicMaterial({ color: C.gold, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false });
  const telegraphs = [];
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1, 6, 1, true), new THREE.MeshBasicMaterial({ color: C.crimson, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  chain.visible = false; scene.add(chain);
  const rice = [];
  const riceMat = new THREE.MeshStandardMaterial({ color: 0xf6f1e4, emissive: 0x333028 });
  const filingBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 1.4, 40, 24, 1, true), new THREE.MeshBasicMaterial({ color: C.gold, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  filingBeam.position.set(ARENA.lectern.x, 20, ARENA.lectern.z); scene.add(filingBeam);

  let shake = 0, flashBoss = 0, bellSwing = 0, tollPulse = 0;
  const camPos = new THREE.Vector3(0, 24, 26), camLook = new THREE.Vector3(0, 0, 0);
  const raycaster = new THREE.Raycaster(), groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  let W = 1, H = 1;

  function resize() {
    W = container.clientWidth || window.innerWidth; H = container.clientHeight || window.innerHeight;
    renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
  }
  resize();

  const dummy = new THREE.Object3D();
  function render(g, dt) {
    const t = performance.now() / 1000;
    // camera: 3/4 top-down, follow player but keep the Bailiff framed
    const hy = g.hy;
    const fx = hy.x * 0.6 + ARENA.boss.x * 0.4, fz = hy.z * 0.6 + ARENA.boss.z * 0.4;
    camPos.lerp(new THREE.Vector3(fx, 25, fz + 19), 1 - Math.pow(0.02, dt));
    camLook.lerp(new THREE.Vector3(fx, 1.5, fz - 1), 1 - Math.pow(0.02, dt));
    camera.position.copy(camPos);
    if (shake > 0) { camera.position.x += (Math.random() - .5) * shake; camera.position.y += (Math.random() - .5) * shake; shake = Math.max(0, shake - dt * 2.4); }
    camera.lookAt(camLook);

    // bells
    bellSwing = Math.max(0, bellSwing - dt * 0.5); tollPulse = Math.max(0, tollPulse - dt);
    const swingAmp = 0.04 + bellSwing * 0.35 + (g.phase === 'foreclosure' && !g.boss.insolvent ? 0.08 : 0);
    for (let i = 0; i < 72; i++) {
      const b = bellData[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(Math.sin(t * (1.6 + (i % 4) * 0.2) + b.phase) * swingAmp, 0, Math.cos(t * 1.3 + b.phase) * swingAmp);
      dummy.scale.setScalar(b.sc); dummy.updateMatrix(); bells.setMatrixAt(i, dummy.matrix);
    }
    bells.instanceMatrix.needsUpdate = true;
    bronze.emissive.setHex(tollPulse > 0 ? 0x6a4310 : 0x2a1a05);
    motes.rotation.y += dt * 0.02;

    // bailiff
    const b = g.boss;
    flashBoss = Math.max(0, flashBoss - dt * 5);
    bMat.emissive.setRGB(0.1 + b.hitFlash * 3 + flashBoss, 0.06 + b.hitFlash * 2.2 + flashBoss * 0.8, 0.01 + b.hitFlash);
    if (b.insolvent) { bMat.color.setHex(0x5b5a60); bMat.metalness = 0.4; eyeMat.color.setHex(0x3b6c74); eyeGlow.material.color.setHex(0x3b6c74); bossAura.material.color.setHex(C.cyan); }
    else { bMat.color.setHex(0x8c6630); bMat.metalness = 0.95; eyeMat.color.setHex(g.phase === 'foreclosure' ? 0xff5a6e : 0xffd27a); eyeGlow.material.color.setHex(g.phase === 'foreclosure' ? 0xff3355 : 0xffb347); bossAura.material.color.setHex(g.phase === 'foreclosure' ? C.crimson : C.gold); }
    bailiff.position.y = Math.sin(t * 1.4) * 0.12 + (b.alive ? 0 : -Math.min(6, (g.t - (g._downT ??= g.t)) * 3));
    bailiff.rotation.y = Math.atan2(hy.x - b.x, hy.z - b.z) * 0.15;
    const toGavel = b.nextGavel - g.t;
    const windup = b.gavelWindup ? 1 - Math.max(0, toGavel) / 0.65 : 0;
    arm.rotation.x = b.gavelWindup ? -0.6 - windup * 1.6 : arm.rotation.x + (-0.1 - arm.rotation.x) * Math.min(1, dt * 10);
    links.visible = !b.insolvent;
    const stayed = g.t < b.cannotStrikeUntil;
    stayDome.material.opacity += ((stayed ? 0.35 : 0) - stayDome.material.opacity) * Math.min(1, dt * 8);
    stayDome.rotation.y += dt * 0.6; stayLabel.material.opacity = stayed ? 0.9 : Math.max(0, stayLabel.material.opacity - dt * 3);
    fnLabel.material.opacity = g.t < b.footnoteUntil ? 0.7 + Math.sin(t * 8) * 0.3 : 0;
    discLabel.material.opacity = g.t < b.disclosedUntil ? 0.75 : 0;
    insLabel.material.opacity = b.insolvent && b.alive ? 0.9 : 0;

    // player
    hayun.position.set(hy.x, 0, hy.z);
    hayun.rotation.y = -hy.face + Math.PI / 2;
    const hyMat = hayun.userData.mat;
    hyMat.emissive.setRGB(hy.hitFlash * 4, hy.hitFlash * 1.2, hy.hitFlash * 1.2);
    hyAura.material.opacity = 0.25 + (g.channel ? 0.5 + Math.sin(t * 12) * 0.2 : 0) + (g.t < hy.iframeUntil ? 0.4 : 0);
    hyAura.material.color.setHex(g.t < hy.stunnedUntil ? C.crimson : g.t < hy.cannotStrikeUntil ? C.cyan : C.gold);
    hyFn.material.opacity = g.t < hy.footnoteUntil ? 0.85 : 0;
    hayun.visible = hy.alive || Math.floor(t * 6) % 2 === 0;
    aimLine.position.set(hy.x + Math.cos(hy.face) * 2, 0.05, hy.z + Math.sin(hy.face) * 2);
    aimLine.rotation.z = -hy.face + Math.PI / 2;
    aimLine.material.opacity = g.t < hy.cannotStrikeUntil ? 0.1 : 0.35;

    // Ren
    const rm = ren.userData.mat; rm.emissive.setRGB(g.ren.hitFlash * 4, g.ren.hitFlash, g.ren.hitFlash);
    blade.rotation.x = g.ren.swing > 0 ? -1.2 + (0.25 - g.ren.swing) * 8 : 0;
    guardFx.material.opacity = g.t < g.ren.guardUntil ? 0.35 : 0;
    ren.visible = g.ren.alive; renTag.visible = g.ren.alive;
    if (!g.ren.alive) { /* fallen */ }

    // Wren
    wren.position.set(g.wren.x, g.wren.present || g.wren.arriving ? 0 : 1.7, g.wren.z);
    if (g.wren.arriving && !g.wren.present) wren.position.y = Math.max(0, 1.7 * (Math.hypot(g.wren.x, g.wren.z) - ARENA.radius) / 5);
    wrenGlow.material.opacity = g.wren.present ? 0.6 : g.wren.arriving ? 0.3 : 0;
    const showLect = g.wren.present && g.filedAt === null;
    lectRing.material.opacity = showLect ? 0.55 + Math.sin(t * 5) * 0.25 : 0.0;
    lectLabel.material.opacity = showLect ? 0.9 : 0;
    lectGlow.material.opacity = showLect ? 0.9 : 0.35;
    filingBeam.material.opacity = g.channel ? 0.18 + Math.sin(t * 20) * 0.05 : Math.max(0, filingBeam.material.opacity - dt * 0.5);

    // gallery reaction
    if (g.filedAt !== null) {
      for (let i = 0; i < 287; i++) { const p = climberBase[i]; m4.makeTranslation(p[0], p[1] + Math.abs(Math.sin(t * 5 + i)) * 0.25, p[2]); climbers.setMatrixAt(i, m4); }
      climbers.instanceMatrix.needsUpdate = true;
    }
    geumja.position.y = 1.7 + (g.t < g.gj.chainedUntil ? 0 : Math.abs(Math.sin(t * 2)) * 0.05);
    lantern.intensity = 26 + Math.sin(t * 7) * 3 + Math.sin(t * 13) * 2;

    // bolts
    while (boltMeshes.length < g.bolts.length) { const s = new THREE.Sprite(boltMat); s.scale.setScalar(0.9); scene.add(s); boltMeshes.push(s); }
    boltMeshes.forEach((s, i) => { const bo = g.bolts[i]; s.visible = !!bo; if (bo) s.position.set(bo.x, 1.2, bo.z); });

    // rings
    for (const ring of g.rings) {
      let m = ringMeshes.get(ring);
      if (!m) { m = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 96), ringMat()); m.rotation.x = -Math.PI / 2; m.position.set(b.x, 0.12, b.z); scene.add(m); ringMeshes.set(ring, m); }
      const r = Math.max(0.1, ring.r); m.scale.set(r, r, 1); m.material.opacity = 0.9 * (1 - ring.r / ARENA.tollMaxRadius * 0.6);
    }
    for (const [ring, m] of ringMeshes) if (!g.rings.includes(ring)) { scene.remove(m); m.geometry.dispose(); m.material.dispose(); ringMeshes.delete(ring); }

    // telegraphs
    for (const tg of telegraphs) { tg.life -= dt; tg.mesh.material.opacity = Math.max(0, 0.75 * (1 - tg.life / tg.max)); if (tg.life <= 0) scene.remove(tg.mesh); }
    for (let i = telegraphs.length - 1; i >= 0; i--) if (telegraphs[i].life <= 0) telegraphs.splice(i, 1);

    // lien chain
    if (b.lien) {
      const tgt = g[b.lien.target]; const tpos = new THREE.Vector3(tgt.x, b.lien.target === 'gj' ? 2.6 : 1.0, tgt.z);
      const from = new THREE.Vector3(b.x, 3.2, b.z); const mid = from.clone().add(tpos).multiplyScalar(0.5);
      chain.visible = true; chain.position.copy(mid); chain.scale.set(1, from.distanceTo(tpos), 1);
      chain.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tpos.clone().sub(from).normalize());
      chain.material.opacity = 0.65 + Math.sin(t * 14) * 0.3;
    } else chain.visible = false;

    // rice balls
    for (const f of g.riceFlights) {
      if (!f._m) { f._m = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), riceMat); scene.add(f._m); rice.push(f); }
    }
    for (let i = rice.length - 1; i >= 0; i--) {
      const f = rice[i]; const k = Math.min(1, (g.t - f.start) / f.dur), tg = g[f.to];
      f._m.position.set(f.from.x + (tg.x - f.from.x) * k, 2.6 + Math.sin(k * Math.PI) * 5 - k * 1.2, f.from.z + (tg.z - f.from.z) * k);
      if (f.done || k >= 1) { scene.remove(f._m); rice.splice(i, 1); }
    }

    // sparks
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i], u = s.userData; u.life -= dt;
      s.position.addScaledVector(u.v, dt); u.v.y -= 9 * dt; u.v.multiplyScalar(1 - dt * 1.5);
      s.material.opacity = Math.max(0, u.life / u.max);
      if (u.life <= 0) { scene.remove(s); s.material.dispose(); sparks.splice(i, 1); }
    }
    renderer.render(scene, camera);
  }

  function fx(e, g) {
    const b = g.boss;
    switch (e.type) {
      case 'damage':
        if (e.who === 'boss') { spark(e.x + (Math.random() - .5) * 2, 3 + Math.random() * 3, e.z + 2.4, e.source === 'ren' ? C.cyan : C.gold, e.footnote ? 26 : 8, e.footnote ? 10 : 6); if (e.footnote) { shake = 0.6; flashBoss = 1; } }
        else { spark(e.x, 1.2, e.z, C.crimson, 10, 5); if (e.who === 'hy') shake = Math.max(shake, e.source === 'toll' ? 0.9 : 0.6); }
        break;
      case 'heal': spark(e.x, 1.3, e.z, 0xb8f09a, 14, 3, 0.9); break;
      case 'pen': break;
      case 'spark': spark(e.x, 1.2, e.z, C.gold, 5, 4, 0.35, 0.35); break;
      case 'tollWarn': bellSwing = 1; break;
      case 'toll': tollPulse = 1; shake = Math.max(shake, 0.5); break;
      case 'gavelWindup': {
        const m = new THREE.Mesh(new THREE.RingGeometry(0.2, 2.6, 48), new THREE.MeshBasicMaterial({ color: C.crimson, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
        m.rotation.x = -Math.PI / 2; m.position.set(e.x, 0.08, e.z); scene.add(m); telegraphs.push({ mesh: m, life: e.lead, max: e.lead }); break;
      }
      case 'gavel': shake = Math.max(shake, 0.8); spark(e.x, 0.3, e.z, 0xffc070, 18, 7); break;
      case 'cast':
        if (e.key === 'read_the_fine_print') spark(b.x, 6, b.z + 2, C.cyan, 20, 5, 0.8);
        if (e.key === 'footnote') { spark(b.x + 2.4, 9, b.z, 0xfff2b8, 16, 3, 0.8); spark(g.hy.x, 2.4, g.hy.z, 0xfff2b8, 8, 2, 0.6); }
        if (e.key === 'mutual_clause') { spark(b.x, 4, b.z, C.cyan, 30, 7, 0.9); spark(g.hy.x, 1.5, g.hy.z, C.cyan, 10, 3, 0.7); }
        if (e.key === 'strike_through') { spark(b.x, 3, b.z, C.vellum, 40, 9, 1.0); shake = 0.5; }
        break;
      case 'default': spark(g.hy.x, 1.4, g.hy.z, C.crimson, 40, 8, 1.1); shake = 1.0; break;
      case 'filed': spark(ARENA.lectern.x, 1.5, ARENA.lectern.z, C.gold, 80, 12, 1.6, 0.8); shake = 1.2; filingBeam.material.opacity = 0.7; break;
      case 'phase': shake = 0.9; spark(b.x, 7, b.z, e.phase === 'foreclosure' ? C.crimson : C.gold, 40, 10, 1.2); break;
      case 'lien': spark(g[e.target].x, 1.2, g[e.target].z, C.crimson, 16, 4); break;
      case 'down': if (e.who === 'boss') { shake = 1.6; spark(b.x, 4, b.z, C.cyan, 120, 14, 2.0, 0.8); } break;
      case 'dodge': spark(e.x, 0.6, e.z, C.vellum, 8, 3, 0.4); break;
      case 'evade': spark(e.x, 1.2, e.z, C.vellum, 6, 2, 0.4); break;
    }
  }

  function project(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(camera);
    if (v.z > 1) return null;
    const r = renderer.domElement.getBoundingClientRect();
    return { x: r.left + (v.x * 0.5 + 0.5) * r.width, y: r.top + (-v.y * 0.5 + 0.5) * r.height };
  }
  function screenToGround(mx, my) {
    const r = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((mx - r.left) / r.width) * 2 - 1, -((my - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const p = new THREE.Vector3();
    return raycaster.ray.intersectPlane(groundPlane, p) ? { x: p.x, z: p.z } : null;
  }
  function reset() {
    for (const s of sparks) scene.remove(s); sparks.length = 0;
    for (const [, m] of ringMeshes) scene.remove(m); ringMeshes.clear();
    for (const f of rice) scene.remove(f._m); rice.length = 0;
    for (let i = 0; i < 287; i++) { const p = climberBase[i]; m4.makeTranslation(p[0], p[1], p[2]); climbers.setMatrixAt(i, m4); }
    climbers.instanceMatrix.needsUpdate = true;
  }
  return { name: `Three.js r${THREE.REVISION} (WebGL)`, render, fx, project, screenToGround, resize, reset, canvas: renderer.domElement };
}
