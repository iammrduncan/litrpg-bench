// Juice: pooled particles, smear arcs, gold-seam ribbons, ground telegraphs,
// shockwaves, floating numbers/callouts, trauma-based smooth camera shake.
import * as THREE from 'three';
import { softDot } from './materials.js';

/* ---------------- particles ---------------- */
export class Particles {
  constructor(scene, max = 1600) {
    this.max = max;
    this.n = 0;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 4);
    this.size = new Float32Array(max);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.data = [];
    for (let i = 0; i < max; i++) this.data.push({ alive: false });
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: softDot() }, scale: { value: 420 } },
      vertexShader: /* glsl */`
        attribute float size; attribute vec4 color; varying vec4 vC;
        uniform float scale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
          gl_PointSize = size * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */`
        uniform sampler2D map; varying vec4 vC;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC.rgb, vC.a * t.a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  setScale(h) { this.points.material.uniforms.scale.value = h * 0.65; }

  emit(p, n, o = {}) {
    for (let k = 0; k < n; k++) {
      let idx = -1;
      for (let i = 0; i < this.max; i++) { const j = (this._cursor = ((this._cursor || 0) + 1) % this.max); if (!this.data[j].alive) { idx = j; break; } }
      if (idx < 0) return;
      const d = this.data[idx];
      const sp = o.speed ?? 4, spread = o.spread ?? 1;
      const dir = new THREE.Vector3((Math.random() - 0.5) * 2 * spread, Math.random() * (o.up ?? 1), (Math.random() - 0.5) * 2 * spread);
      if (o.dir) dir.add(o.dir);
      dir.normalize().multiplyScalar(sp * (0.4 + Math.random() * 0.8));
      d.alive = true;
      d.p = new THREE.Vector3().copy(p).add(new THREE.Vector3((Math.random() - 0.5) * (o.jitter ?? 0.2), (Math.random() - 0.5) * (o.jitter ?? 0.2), (Math.random() - 0.5) * (o.jitter ?? 0.2)));
      d.v = dir;
      d.life = 0; d.max = (o.life ?? 0.7) * (0.6 + Math.random() * 0.8);
      d.g = o.gravity ?? -6; d.drag = o.drag ?? 1.5;
      d.c = o.color ? new THREE.Color(o.color) : new THREE.Color(1, 0.8, 0.4);
      d.int = o.intensity ?? 2.0;
      d.s0 = (o.size ?? 0.25) * (0.6 + Math.random() * 0.8);
      d.grow = o.grow ?? -0.6;
    }
  }

  update(dt) {
    let n = 0;
    for (let i = 0; i < this.max; i++) {
      const d = this.data[i];
      if (!d.alive) { this.size[i] = 0; continue; }
      d.life += dt;
      if (d.life >= d.max) { d.alive = false; this.size[i] = 0; continue; }
      d.v.y += d.g * dt;
      d.v.multiplyScalar(Math.exp(-d.drag * dt));
      d.p.addScaledVector(d.v, dt);
      if (d.p.y < 0.03) { d.p.y = 0.03; d.v.y *= -0.3; d.v.x *= 0.7; d.v.z *= 0.7; }
      const k = d.life / d.max;
      this.pos[i * 3] = d.p.x; this.pos[i * 3 + 1] = d.p.y; this.pos[i * 3 + 2] = d.p.z;
      const a = (1 - k) * (k < 0.1 ? k / 0.1 : 1);
      this.col[i * 4] = d.c.r * d.int; this.col[i * 4 + 1] = d.c.g * d.int; this.col[i * 4 + 2] = d.c.b * d.int; this.col[i * 4 + 3] = a;
      this.size[i] = Math.max(0, d.s0 * (1 + d.grow * k));
      n++;
    }
    this.n = n;
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.size.needsUpdate = true;
  }
}

/* ---------------- smear arcs (slash trails) ---------------- */
function arcTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 32;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,240,200,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 32);
  const gy = g.createLinearGradient(0, 0, 0, 32);
  gy.addColorStop(0, 'rgba(0,0,0,1)'); gy.addColorStop(0.45, 'rgba(0,0,0,0)'); gy.addColorStop(0.55, 'rgba(0,0,0,0)'); gy.addColorStop(1, 'rgba(0,0,0,1)');
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = gy; g.fillRect(0, 0, 256, 32);
  return new THREE.CanvasTexture(c);
}

export class Arcs {
  constructor(scene) { this.scene = scene; this.list = []; this.tex = arcTexture(); }
  /** A curved smear in a vertical-ish plane in front of `origin`, facing yaw. */
  spawn(origin, yaw, { radius = 1.3, width = 0.5, color = 0xfff0c8, life = 0.18, tilt = 0.5, sweep = 2.4, intensity = 2.2 } = {}) {
    const seg = 24;
    const geo = new THREE.BufferGeometry();
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, a = -sweep / 2 + t * sweep;
      for (const [rr, v] of [[radius - width / 2, 0], [radius + width / 2, 1]]) {
        pos.push(Math.sin(a) * rr, Math.cos(a) * rr * Math.sin(tilt), Math.cos(a) * rr * Math.cos(tilt));
        uv.push(t, v);
      }
      if (i < seg) { const b = i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    const mat = new THREE.MeshBasicMaterial({ map: this.tex, color: new THREE.Color(color).multiplyScalar(intensity), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(origin);
    mesh.rotation.y = yaw;
    this.scene.add(mesh);
    this.list.push({ mesh, life: 0, max: life });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const a = this.list[i];
      a.life += dt;
      const k = a.life / a.max;
      a.mesh.material.opacity = Math.max(0, 1 - k);
      a.mesh.scale.setScalar(1 + k * 0.25);
      if (k >= 1) { this.scene.remove(a.mesh); a.mesh.geometry.dispose(); a.mesh.material.dispose(); this.list.splice(i, 1); }
    }
  }
}

/* ---------------- ground telegraphs ---------------- */
const TELE_VS = /* glsl */`varying vec2 vUv; varying vec3 vP; void main(){ vUv = uv; vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);} `;
const TELE_FS = /* glsl */`
  uniform float uProg; uniform vec3 uColor; uniform float uInner; uniform float uOuter; uniform float uAlpha; uniform float uTime;
  varying vec3 vP;
  void main(){
    float r = length(vP.xy);
    float t = (r - uInner) / max(0.001, uOuter - uInner);
    if (t < 0.0 || t > 1.0) discard;
    float edge = smoothstep(0.0, 0.03, t) * (1.0 - smoothstep(0.96, 1.0, t));
    float border = 1.0 - smoothstep(0.0, 0.035, 1.0 - t);
    float fill = step(t, uProg);
    float stripes = 0.5 + 0.5*sin((vP.x + vP.y)*3.0 - uTime*6.0);
    float a = (0.16 + 0.12*stripes) * edge + fill * 0.3 + border * 0.9;
    gl_FragColor = vec4(uColor * (1.0 + fill*0.8 + border), a * uAlpha);
  }`;

export class Telegraphs {
  constructor(scene) { this.scene = scene; this.list = []; }
  /** ring or sector on the ground. angle = facing yaw; arc = half-angle (radians) or null for full ring. */
  add({ x, z, inner = 0, outer = 8, yaw = 0, arc = null, dur = 1, color = 0xff3b1f }) {
    const geo = arc ? new THREE.CircleGeometry(outer, 48, Math.PI / 2 - arc, arc * 2) : new THREE.CircleGeometry(outer, 72);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uProg: { value: 0 }, uColor: { value: new THREE.Color(color) }, uInner: { value: inner }, uOuter: { value: outer }, uAlpha: { value: 1 }, uTime: { value: 0 } },
      vertexShader: TELE_VS, fragmentShader: TELE_FS,
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    // Euler XYZ: local angle ψ lands at world (cos ψ, 0, -sin ψ); the sector is
    // centred on ψ = π/2 + rot.z, so rot.z = yaw + π faces world (sin yaw, 0, cos yaw).
    mesh.rotation.z = yaw + Math.PI;
    mesh.position.set(x, 0.05, z);
    mesh.renderOrder = 2;
    this.scene.add(mesh);
    const tg = { mesh, t: 0, dur, done: false, fade: 0 };
    this.list.push(tg);
    return tg;
  }
  remove(tg) { tg.done = true; }
  update(dt, time) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const tg = this.list[i];
      const u = tg.mesh.material.uniforms;
      u.uTime.value = time;
      if (!tg.done) { tg.t += dt; u.uProg.value = Math.min(1, tg.t / tg.dur); }
      else {
        tg.fade += dt * 6; u.uAlpha.value = Math.max(0, 1 - tg.fade);
        if (tg.fade >= 1) { this.scene.remove(tg.mesh); tg.mesh.geometry.dispose(); tg.mesh.material.dispose(); this.list.splice(i, 1); }
      }
    }
  }
}

/* ---------------- shockwave rings ---------------- */
export class Waves {
  constructor(scene) { this.scene = scene; this.list = []; }
  /** visual expanding ring; `speed` m/s; optional `onRadius(r)` called each frame (for hit tests). */
  add({ x, z, r0 = 1, r1 = 10, speed = 20, width = 0.6, color = 0xffd27a, intensity = 2.5, y = 0.08, onRadius = null, life = null }) {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.92, 1.0, 96), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    const w = { mesh, r: r0, r1, speed, width, onRadius, x, z };
    this.list.push(w);
    return w;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const w = this.list[i];
      w.r += w.speed * dt;
      const s = w.r;
      w.mesh.scale.set(s, s, s);
      // keep visual band width constant in metres
      const inner = Math.max(0, 1 - w.width / s);
      if (Math.abs(w.mesh.geometry.parameters.innerRadius - inner) > 0.01) {
        w.mesh.geometry.dispose(); w.mesh.geometry = new THREE.RingGeometry(inner, 1.0, 96);
      }
      const k = w.r / w.r1;
      w.mesh.material.opacity = Math.max(0, 1 - k * k);
      if (w.onRadius) w.onRadius(w.r, w);
      if (w.r >= w.r1) { this.scene.remove(w.mesh); w.mesh.geometry.dispose(); w.mesh.material.dispose(); this.list.splice(i, 1); }
    }
  }
}

/* ---------------- floating numbers & callouts (DOM) ---------------- */
export class Floaters {
  constructor(layer, camera) { this.layer = layer; this.camera = camera; this.list = []; this.v = new THREE.Vector3(); }
  add(worldPos, text, cls = 'dmg', life = 0.9) {
    const el = document.createElement('div');
    el.className = 'floater ' + cls;
    el.textContent = text;
    this.layer.appendChild(el);
    this.list.push({ el, p: worldPos.clone(), t: 0, life, dx: (Math.random() - 0.5) * 30 });
    if (this.list.length > 40) { const o = this.list.shift(); o.el.remove(); }
  }
  update(dt, w, h) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const f = this.list[i];
      f.t += dt;
      const k = f.t / f.life;
      this.v.copy(f.p); this.v.y += k * 1.2;
      this.v.project(this.camera);
      const vis = this.v.z < 1;
      const x = (this.v.x * 0.5 + 0.5) * w + f.dx * k, y = (-this.v.y * 0.5 + 0.5) * h;
      f.el.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%) scale(${k < 0.15 ? 0.6 + k * 4 : 1.2 - k * 0.3})`;
      f.el.style.opacity = vis ? String(Math.min(1, (1 - k) * 2.2)) : '0';
      if (k >= 1) { f.el.remove(); this.list.splice(i, 1); }
    }
  }
}

/* ---------------- camera shake (trauma, smooth noise) ---------------- */
function noise1(t, seed) {
  // smooth value noise from a few incommensurate sines
  return Math.sin(t * 1.7 + seed) * 0.5 + Math.sin(t * 3.1 + seed * 2.3) * 0.3 + Math.sin(t * 7.3 + seed * 4.1) * 0.2;
}
export class Shake {
  constructor() { this.trauma = 0; this.t = 0; this.offset = new THREE.Vector3(); this.roll = 0; this.enabled = true; }
  add(a) { this.trauma = Math.min(1, this.trauma + a); }
  update(dt) {
    this.t += dt * 22;
    this.trauma = Math.max(0, this.trauma - dt * 1.7);
    const s = this.enabled ? this.trauma * this.trauma : 0;
    this.offset.set(noise1(this.t, 1.1) * 0.55 * s, noise1(this.t, 7.7) * 0.4 * s, noise1(this.t, 3.3) * 0.55 * s);
    this.roll = noise1(this.t, 5.5) * 0.04 * s;
  }
}
