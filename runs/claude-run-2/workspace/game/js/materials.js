// Stylized material kit: cel-band toon ramps, inverted-hull ink outlines,
// and procedural canvas textures (flagstones with kintsugi seams, timber,
// bronze patina, paper lantern ribs). Everything is generated at runtime.
import * as THREE from 'three';

let _ramp = null;
/** 4-band cel ramp for MeshToonMaterial. */
export function toonRamp() {
  if (_ramp) return _ramp;
  const data = new Uint8Array([46, 118, 196, 255]);
  _ramp = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
  _ramp.minFilter = THREE.NearestFilter;
  _ramp.magFilter = THREE.NearestFilter;
  _ramp.generateMipmaps = false;
  _ramp.needsUpdate = true;
  return _ramp;
}

export function toon(color, opts = {}) {
  return new THREE.MeshToonMaterial({ color, gradientMap: toonRamp(), ...opts });
}

const _outlineCache = new Map();
/** Inverted-hull ink outline: back faces pushed out along the normal. */
export function outlineMaterial(thickness = 0.022, color = 0x1a0f0a) {
  const key = thickness.toFixed(4) + ':' + color;
  if (_outlineCache.has(key)) return _outlineCache.get(key);
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>\n transformed += normalize(normal) * ${thickness.toFixed(4)};`
    );
  };
  m.customProgramCacheKey = () => 'outline' + key;
  _outlineCache.set(key, m);
  return m;
}

/** Adds an ink hull to every mesh under root (skips meshes flagged noOutline). */
export function addOutlines(root, thickness = 0.022, color = 0x1a0f0a) {
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && !o.userData.noOutline && !o.userData.isOutline) meshes.push(o); });
  for (const m of meshes) {
    const hull = new THREE.Mesh(m.geometry, outlineMaterial(m.userData.outline ?? thickness, color));
    hull.userData.isOutline = true;
    hull.castShadow = false;
    hull.receiveShadow = false;
    hull.raycast = () => {};
    m.add(hull);
  }
}

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}

/** Seeded PRNG so procedural art is identical on every load. */
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function jaggedLine(ctx, x0, y0, x1, y1, r, segs = 10, jitter = 10) {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    ctx.lineTo(x0 + (x1 - x0) * t + (r() - 0.5) * jitter, y0 + (y1 - y0) * t + (r() - 0.5) * jitter);
  }
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** Radial flagstone belfry floor with grout, wear, and gold-seamed cracks. */
export function floorTexture(size = 1024) {
  const [c, g] = canvas(size, size);
  const r = rng(51);
  const cx = size / 2, cy = size / 2;
  g.fillStyle = '#5b5148';
  g.fillRect(0, 0, size, size);
  const rings = [0, 0.09, 0.18, 0.28, 0.38, 0.48, 0.58, 0.7, 0.82, 0.95];
  for (let i = 0; i < rings.length - 1; i++) {
    const r0 = rings[i] * size / 2, r1 = rings[i + 1] * size / 2;
    const n = Math.max(6, Math.floor((r1 * 2 * Math.PI) / 70));
    const off = r() * Math.PI;
    for (let k = 0; k < n; k++) {
      const a0 = off + (k / n) * Math.PI * 2, a1 = off + ((k + 1) / n) * Math.PI * 2;
      const shade = 70 + r() * 34;
      g.fillStyle = `rgb(${shade + 22},${shade + 12},${shade})`;
      g.beginPath();
      g.arc(cx, cy, r1 - 2, a0 + 0.004, a1 - 0.004);
      g.arc(cx, cy, r0 + 2, a1 - 0.004, a0 + 0.004, true);
      g.closePath();
      g.fill();
      // speckle wear
      for (let s = 0; s < 14; s++) {
        const aa = a0 + (a1 - a0) * r(), rr = r0 + (r1 - r0) * r();
        g.fillStyle = `rgba(30,20,15,${0.06 + r() * 0.08})`;
        g.beginPath(); g.arc(cx + Math.cos(aa) * rr, cy + Math.sin(aa) * rr, 1 + r() * 4, 0, 7); g.fill();
      }
    }
  }
  // grout lines
  g.strokeStyle = 'rgba(25,18,14,0.85)';
  g.lineWidth = 3;
  for (const rr of rings) { g.beginPath(); g.arc(cx, cy, rr * size / 2, 0, Math.PI * 2); g.stroke(); }
  // inlaid bronze ring + compass ticks under the bell
  g.strokeStyle = '#9c6b32'; g.lineWidth = 7;
  g.beginPath(); g.arc(cx, cy, 0.18 * size / 2, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 3;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const r0 = 0.19 * size / 2, r1 = (k % 6 === 0 ? 0.26 : 0.225) * size / 2;
    g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); g.stroke();
  }
  // dark cracks
  g.strokeStyle = 'rgba(18,12,10,0.9)'; g.lineWidth = 2;
  for (let k = 0; k < 26; k++) {
    const a = r() * Math.PI * 2, rr = (0.2 + r() * 0.7) * size / 2, len = 30 + r() * 90, b = a + (r() - 0.5) * 2;
    const x0 = cx + Math.cos(a) * rr, y0 = cy + Math.sin(a) * rr;
    jaggedLine(g, x0, y0, x0 + Math.cos(b) * len, y0 + Math.sin(b) * len, r, 7, 9);
  }
  // a few old kintsugi seams — someone mended this floor long ago
  for (let k = 0; k < 7; k++) {
    const a = r() * Math.PI * 2, rr = (0.3 + r() * 0.55) * size / 2, len = 60 + r() * 110, b = a + (r() - 0.5) * 2.4;
    const x0 = cx + Math.cos(a) * rr, y0 = cy + Math.sin(a) * rr;
    g.strokeStyle = 'rgba(40,24,8,0.9)'; g.lineWidth = 6;
    const seed = r() * 1e6;
    const rr2 = rng(seed);
    jaggedLine(g, x0, y0, x0 + Math.cos(b) * len, y0 + Math.sin(b) * len, rr2, 9, 12);
    g.strokeStyle = '#e8b64a'; g.lineWidth = 3;
    const rr3 = rng(seed);
    jaggedLine(g, x0, y0, x0 + Math.cos(b) * len, y0 + Math.sin(b) * len, rr3, 9, 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export function woodTexture(seed = 3) {
  const [c, g] = canvas(256, 256);
  const r = rng(seed);
  g.fillStyle = '#6e4a2c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 70; i++) {
    const x = r() * 256;
    g.strokeStyle = `rgba(${40 + r() * 30},${24 + r() * 16},${12},${0.25 + r() * 0.35})`;
    g.lineWidth = 1 + r() * 3;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= 256; y += 32) g.lineTo(x + Math.sin(y * 0.05 + i) * 3 + (r() - 0.5) * 2, y);
    g.stroke();
  }
  for (let i = 0; i < 5; i++) { // knots
    g.fillStyle = 'rgba(40,22,10,0.6)';
    g.beginPath(); g.ellipse(r() * 256, r() * 256, 4 + r() * 5, 8 + r() * 8, 0, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Bronze with engraved bands and verdigris weeping down from each band. */
export function bronzeTexture() {
  const [c, g] = canvas(1024, 512);
  const r = rng(77);
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#a8743c'); grad.addColorStop(0.5, '#b98545'); grad.addColorStop(1, '#8e5e2c');
  g.fillStyle = grad; g.fillRect(0, 0, 1024, 512);
  // hammered texture
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = r() < 0.5 ? `rgba(255,220,160,${r() * 0.06})` : `rgba(60,30,10,${r() * 0.08})`;
    g.beginPath(); g.arc(r() * 1024, r() * 512, 2 + r() * 6, 0, 7); g.fill();
  }
  // bands (v runs bottom->top of the lathe profile)
  const bands = [40, 70, 300, 318, 420];
  for (const y of bands) {
    g.fillStyle = 'rgba(50,28,10,0.75)'; g.fillRect(0, y, 1024, 5);
    g.fillStyle = 'rgba(255,214,150,0.35)'; g.fillRect(0, y + 5, 1024, 2);
    // verdigris drips
    for (let k = 0; k < 40; k++) {
      const x = r() * 1024, len = 20 + r() * 90, w = 3 + r() * 8;
      const dg = g.createLinearGradient(0, y, 0, y + (y > 256 ? -len : len));
      dg.addColorStop(0, 'rgba(70,150,128,0.65)'); dg.addColorStop(1, 'rgba(70,150,128,0)');
      g.fillStyle = dg;
      g.fillRect(x, y > 256 ? y - len : y, w, len);
    }
  }
  // repeating relief of wave/cloud motifs in the waist band
  g.strokeStyle = 'rgba(60,32,12,0.55)'; g.lineWidth = 3;
  for (let x = 0; x < 1024; x += 64) {
    g.beginPath();
    g.arc(x + 32, 360, 22, Math.PI, 0); g.arc(x + 32, 360, 12, 0, Math.PI, true);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

/** Ribbed red paper for chōchin lanterns. */
export function lanternTexture() {
  const [c, g] = canvas(128, 256);
  const grad = g.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, '#c2361c'); grad.addColorStop(0.5, '#ff8a3d'); grad.addColorStop(1, '#c2361c');
  g.fillStyle = grad; g.fillRect(0, 0, 128, 256);
  g.strokeStyle = 'rgba(90,20,8,0.55)'; g.lineWidth = 3;
  for (let y = 8; y < 256; y += 16) { g.beginPath(); g.moveTo(0, y); g.lineTo(128, y); g.stroke(); }
  g.fillStyle = 'rgba(30,8,4,0.85)';
  g.font = 'bold 64px serif';
  g.textAlign = 'center';
  g.fillText('継', 64, 150);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Soft round sprite for particles. */
export function softDot() {
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  return t;
}

/** Vertical gradient sky dome with stars, sun glow, and horizon haze. */
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uSunDir: { value: new THREE.Vector3(-0.55, 0.08, -0.83).normalize() },
    },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main(){
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vDir;
      uniform float uTime;
      uniform vec3 uSunDir;
      float hash(vec3 p){ p = fract(p*0.3183099+.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){
        float h = vDir.y;
        vec3 zen = vec3(0.055,0.05,0.16);
        vec3 mid = vec3(0.26,0.14,0.36);
        vec3 hor = vec3(1.0,0.50,0.30);
        vec3 low = vec3(0.16,0.08,0.14);
        vec3 col = mix(mid, zen, smoothstep(0.12, 0.75, h));
        col = mix(hor, col, smoothstep(-0.02, 0.26, h));
        col = mix(low, col, smoothstep(-0.25, -0.01, h));
        float s = max(dot(vDir, uSunDir), 0.0);
        col += vec3(1.0,0.55,0.25) * pow(s, 18.0) * 0.55;
        col += vec3(1.0,0.75,0.45) * pow(s, 400.0) * 1.6;
        // stars
        vec3 q = floor(vDir*220.0);
        float st = step(0.9965, hash(q)) * smoothstep(0.25, 0.7, h);
        float tw = 0.6 + 0.4*sin(uTime*2.0 + hash(q+1.0)*40.0);
        col += vec3(0.9,0.9,1.0) * st * tw * 0.9;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
}
