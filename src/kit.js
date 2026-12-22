// 장면을 꾸밀 때 되풀이해 쓰는 도구: 모양과 색, 빛 번짐, 사람, 사진 음식, 카메라, 화면 맞추기.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { T };
const { sin, cos, PI, max, min, abs } = Math;

export function kit(canvas, { fov = 27, exposure = 1.1, still = false, onLost, seed = 7, shadow = 2048 } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = exposure; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.shadowMap.autoUpdate = false;
  const scene = new T.Scene(), camera = new T.PerspectiveCamera(fov, 1, 0.3, 140);
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = (a) => a[Math.floor(rnd() * a.length)];

  /* 모양과 색 */
  const mats = new Map();
  const mat = (color, roughness = 0.85, extra) => { const key = color + '/' + roughness + JSON.stringify(extra || 0); if (!mats.has(key)) mats.set(key, new T.MeshStandardMaterial({ color, roughness, ...extra })); return mats.get(key); };
  const lit = (color, power = 1) => mat(color, 0.6, { emissive: color, emissiveIntensity: power });
  const metal = (color = 0xc9ced2, rough = 0.3) => mat(color, rough, { metalness: 0.7 });
  const add = (geometry, material, x, y, z, parent = scene, cast = true) => { const m = new T.Mesh(geometry, typeof material === 'number' ? mat(material) : material); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const box = (w, h, d, c, x, y, z, parent, cast) => add(new T.BoxGeometry(w, h, d), c, x, y, z, parent, cast);
  const soft = (w, h, d, c, x, y, z, parent, r = 0.04) => add(new RoundedBoxGeometry(w, h, d, 2, min(r, w / 2.01, h / 2.01, d / 2.01)), c, x, y, z, parent);
  const tube = (r, h, c, x, y, z, parent, r2 = r, n = 18) => add(new T.CylinderGeometry(r2, r, h, n), c, x, y, z, parent);
  const ball = (r, c, x, y, z, parent, cast) => add(new T.SphereGeometry(r, 18, 13), c, x, y, z, parent, cast);
  const stick = (a, b, r, c, parent, r2 = r) => { const p = new T.Vector3(...a), q = new T.Vector3(...b), d = q.clone().sub(p), m = add(new T.CylinderGeometry(r2, r, d.length(), 8), c, 0, 0, 0, parent); m.position.copy(p).add(q).multiplyScalar(0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()); return m; };
  const wire = (pts, r, c, parent, n = 20) => add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), n, r, 5), c, 0, 0, 0, parent, false);
  const lathe = (pts, c, x, y, z, parent, n = 40) => add(new T.LatheGeometry(pts.map((p) => new T.Vector2(...p)), n), typeof c === 'number' ? mat(c, 0.4, { side: T.DoubleSide }) : c, x, y, z, parent);
  const group = (x = 0, y = 0, z = 0, turn = 0, parent = scene) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = turn; parent.add(g); return g; };

  /* 그림과 글자, 빛 번짐 */
  const paint = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const glow = paint(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,.42)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  const sky = (stops) => { scene.background = paint(16, 512, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); stops.forEach((s) => r.addColorStop(...s)); g.fillStyle = r; g.fillRect(0, 0, w, h); }); };
  const halo = (x, y, z, size, color, parent = scene, opacity = 0.6) => { const s = new T.Sprite(new T.SpriteMaterial({ map: glow, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false })); s.position.set(x, y, z); s.scale.setScalar(size); parent.add(s); return s; };
  const pool = (x, y, z, w, d, color, opacity, parent = scene) => { const p = new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: glow, color, blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity, fog: false })); p.rotation.x = -PI / 2; p.position.set(x, y, z); parent.add(p); return p; };
  // 글자판: bg 가 없으면 글자만 보인다. glowing 이면 불이 켜진 간판이다.
  const label = (w, h, bg, draw, glowing = false) => { const map = paint(Math.round(w * 200), Math.round(h * 200), (g, a, b) => { if (bg) { g.fillStyle = bg; g.fillRect(0, 0, a, b); } g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, a, b); }), m = glowing ? new T.MeshBasicMaterial({ map, transparent: !bg }) : new T.MeshStandardMaterial({ map, transparent: !bg, roughness: 0.9 }); return new T.Mesh(new T.PlaneGeometry(w, h), m); };
  const put = (mesh, x, y, z, turn = 0, parent = scene) => { mesh.position.set(x, y, z); mesh.rotation.y = turn; parent.add(mesh); return mesh; };

  /* 사람: 앉거나 서 있고, 손발을 따로 움직일 수 있다 */
  const skin = 0xf0bf9c;
  const person = (x, y, z, turn, { coat = 0x3c74c8, pants = 0x2b3157, hair = 0x2c2024, sit = false, apron, cap, bun, k = 1, parent = scene, bag } = {}) => {
    const p = group(x, y, z, turn, parent), still = group(0, 0, 0, 0, p), head = group(0, sit ? 1.18 : 1.36, 0, 0, p), hands = [], legs = []; p.scale.setScalar(k);
    const hip = sit ? 0.56 : 0.66, body = sit ? 0.85 : 0.98;
    add(new T.CapsuleGeometry(0.2, 0.3, 5, 16), coat, 0, body, 0, still).scale.set(1.06, 1, 0.82); if (apron) { soft(0.32, 0.5, 0.06, apron, 0, body - 0.1, 0.165, still, 0.03); }
    ball(0.17, skin, 0, 0, 0, head); const h = add(new T.SphereGeometry(0.187, 18, 12, 0, 7, 0, 1.75), hair, 0, 0.02, -0.022, head); h.rotation.x = -0.68; if (bun) ball(0.085, hair, 0, 0.17, -0.14, head); if (cap) { add(new T.SphereGeometry(0.195, 18, 10, 0, 7, 0, 1.35), cap, 0, 0.035, -0.01, head).rotation.x = -0.18; }
    for (const s of [-1, 1]) { ball(0.019, 0x2a1c18, s * 0.06, 0.005, 0.158, head, false); ball(0.03, 0xe8957c, s * 0.1, -0.05, 0.13, head, false); ball(0.032, skin, s * 0.17, -0.01, 0, head, false); }
    for (const s of [-1, 1]) { const a = group(s * 0.225, body + 0.16, 0.02, 0, p); add(new T.CapsuleGeometry(0.062, 0.24, 4, 10), coat, 0, -0.14, 0, a); const f = group(0, -0.28, 0, 0, a); add(new T.CapsuleGeometry(0.052, 0.17, 4, 10), coat, 0, -0.08, 0, f); ball(0.062, skin, 0, -0.2, 0, f); a.rotation.set(sit ? -0.75 : -0.15, 0, s * 0.1); f.rotation.x = sit ? -1.0 : -0.25; hands.push([a, f]); }
    for (const s of [-1, 1]) { const l = group(s * 0.1, hip, 0, 0, p); if (sit) { add(new T.CapsuleGeometry(0.085, 0.3, 4, 10), pants, 0, 0, 0.18, l).rotation.x = PI / 2; add(new T.CapsuleGeometry(0.07, 0.3, 4, 10), pants, 0, -0.24, 0.38, l); soft(0.13, 0.09, 0.24, 0xe9e6df, 0, -0.49, 0.43, l, 0.03); } else { add(new T.CapsuleGeometry(0.085, 0.42, 4, 10), pants, 0, -0.28, 0, l); soft(0.13, 0.1, 0.25, 0x3a3230, 0, -0.6, 0.04, l, 0.03); } legs.push(l); }
    if (bag) soft(0.3, 0.38, 0.17, bag, 0, body + 0.02, -0.24, still, 0.05);
    for (const g of [still, head, ...hands.flatMap(([a, f]) => { a.remove(f); pack(a); a.add(f); pack(f); return []; }), ...legs]) pack(g);
    return { p, head, hands, legs };
  };

  /* 부품 합치기: 무늬 없는 색은 한 덩어리로 묶어 그리는 횟수를 줄인다 */
  const plain = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.82 });
  const isPlain = (m) => m.isMeshStandardMaterial && !m.map && !m.transparent && !m.metalness && m.roughness > 0.45 && !(m.emissive.getHex() && m.emissiveIntensity) && m.side === T.FrontSide;
  const flatten = (list, base) => { const parts = list.map((m) => { const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); g.clearGroups(); g.applyMatrix4(base ? base.clone().multiply(m.matrixWorld) : m.matrixWorld); return g; }); return parts; };
  const colored = (g, c) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; } g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
  function pack(root, keep = new Set()) {   // root 안의 움직이지 않는 부품을 합친다. keep 에 넣은 묶음은 그대로 둔다.
    root.updateWorldMatrix(true, true); const inv = root.matrixWorld.clone().invert(), groups = new Map();
    const collect = (n) => { if (keep.has(n)) return; if (n.isMesh && !n.isInstancedMesh && !n.material.transparent && !n.userData.keep) { const key = (isPlain(n.material) ? 'plain' : n.material.uuid) + n.castShadow; if (!groups.has(key)) groups.set(key, []); groups.get(key).push(n); } n.children.forEach(collect); }; root.children.forEach(collect);
    const made = [];
    for (const list of groups.values()) { const flat = isPlain(list[0].material); if (list.length < 2 && !flat) { made.push(list[0]); continue; } const parts = flatten(list, inv); if (flat) parts.forEach((g, i) => colored(g, list[i].material.color)); const whole = new T.Mesh(mergeGeometries(parts), flat ? plain : list[0].material); whole.castShadow = list[0].castShadow; whole.receiveShadow = true; list.forEach((m) => { m.removeFromParent(); m.geometry.dispose(); }); parts.forEach((g) => g.dispose()); root.add(whole); made.push(whole); }
    return made;
  }
  // 젖은 바닥에 비치는 모습: 합친 부품을 뒤집어 바닥 아래에 한 번 더 그린다.
  const mirror = (list, y = 0) => { const g = new T.Group(); g.scale.y = -1; g.position.y = y * 2; list.forEach((m) => { if (m.userData.noMirror) return; const c = new T.Mesh(m.geometry, m.material); m.updateWorldMatrix(true, false); c.matrixAutoUpdate = false; c.matrix.copy(m.matrixWorld); g.add(c); }); scene.add(g); return g; };

  /* 사진 음식: 접시마다 오려 둔 사진 한 칸을 살짝 올록볼록한 면에 입힌다 */
  let photo = null, lum = null, cols = 4, rows = 2, foodMat = null;
  const loadFood = async (url, c, r) => {
    cols = c; rows = r; photo = await new T.TextureLoader().loadAsync(url); photo.colorSpace = T.SRGBColorSpace; photo.anisotropy = 8;
    const s = document.createElement('canvas'), n = 48; s.width = cols * n; s.height = rows * n; const g = s.getContext('2d', { willReadFrequently: true }); g.drawImage(photo.image, 0, 0, s.width, s.height); const d = g.getImageData(0, 0, s.width, s.height).data;
    lum = (cell, u, v) => { const px = min(n - 1, max(0, Math.floor(u * n))) + (cell % cols) * n, py = min(n - 1, max(0, Math.floor(v * n))) + Math.floor(cell / cols) * n, i = (py * s.width + px) * 4; return (d[i] * 0.4 + d[i + 1] * 0.5 + d[i + 2] * 0.1) / 255; };
    foodMat = new T.MeshStandardMaterial({ map: photo, roughness: 0.42, emissive: 0xffffff, emissiveMap: photo, emissiveIntensity: 0.1 });
  };
  // 둥근 음식: r 반지름, dome 가운데 높이, relief 올록볼록한 정도
  const food = (cell, r, { dome = 0.03, relief = 0.05, inset = 0.97, turn = 0, w = 0, d = 0 } = {}) => {
    const cu = cell % cols, cv = Math.floor(cell / cols), pos = [], uv = [], idx = [], A = 48, R = 14;
    const push = (x, z, u, v, edge) => { pos.push(x, dome * (1 - (1 - edge) ** 2) + relief * (lum(cell, u, v) - 0.45) * min(1, edge * 3), z); uv.push((cu + 0.5 + (u - 0.5) * inset) / cols, 1 - (cv + 0.5 + (v - 0.5) * inset) / rows); };
    if (w) { for (let j = 0; j <= 28; j++) for (let i = 0; i <= 28; i++) push((i / 28 - 0.5) * w, (j / 28 - 0.5) * d, i / 28, j / 28, min(i, j, 28 - i, 28 - j) / 14); for (let j = 0; j < 28; j++) for (let i = 0; i < 28; i++) { const a = j * 29 + i; idx.push(a, a + 29, a + 1, a + 1, a + 29, a + 30); } }
    else { for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++) { const q = j / R, a = i / A * PI * 2; push(cos(a) * q * r, sin(a) * q * r, 0.5 + cos(a) * q * 0.5, 0.5 + sin(a) * q * 0.5, 1 - q); } for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i; idx.push(a, a + 1, a + A + 1, a + 1, a + A + 2, a + A + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const m = new T.Mesh(g, foodMat); m.receiveShadow = true; m.rotation.y = turn; return m;
  };

  /* 김 */
  const puffs = [];
  const steam = (x, y, z, size = 1, n = 4, parent = scene, opacity = 0.3) => { for (let i = 0; i < n; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: glow, color: 0xfff6ea, transparent: true, depthWrite: false, opacity: 0, fog: false })); s.userData = { t: i / n, x, y, z, size, o: opacity, q: rnd() * 6 }; parent.add(s); puffs.push(s); } };
  const blow = (time) => { for (const s of puffs) { const u = s.userData, t = (u.t + time * 0.22) % 1; s.position.set(u.x + sin(t * 4 + u.q) * 0.12 * u.size, u.y + t * 1.1 * u.size, u.z + cos(t * 3 + u.q) * 0.06); s.scale.setScalar((0.3 + t * 0.8) * u.size); s.material.opacity = sin(PI * min(1, t * 1.15)) * u.o; } };

  /* 카메라와 화면. views 는 이름마다 (넓은 화면인지, 가로세로 비)를 받아 볼 곳을 돌려준다 */
  const now = { x: 0, y: 0, z: 0, a: 0, p: 0, r: 20, sx: 0, sy: 0 }, goal = {}; let views = {}, view = '', step = () => {}, wide = true, W = 1, H = 1;
  let yaw = 0, pitch = 0, wantYaw = 0, wantPitch = 0, hx = 0, hy = 0, frame = 0, last = 0, visible = true, dead = false, quality = 1, slow = 0, time = 0, limit = 0.5;
  const place = () => { const a = now.a + yaw, p = now.p + pitch; camera.position.set(now.x + sin(a) * cos(p) * now.r, now.y + sin(p) * now.r, now.z + cos(a) * cos(p) * now.r); camera.lookAt(now.x, now.y, now.z); camera.setViewOffset(W, H, now.sx * W, now.sy * H, W, H); };
  const draw = () => { place(); renderer.render(scene, camera); };
  const aim = (snap) => { if (!views[view]) return; Object.assign(goal, views[view](wide, W / H)); if (snap || still) Object.assign(now, goal); };
  const tick = (dt) => { time += dt; const k = 1 - Math.exp(-dt * 2.6), q = 1 - Math.exp(-dt * 6); for (const n in goal) now[n] += (goal[n] - now[n]) * k; yaw += (wantYaw + hx * 0.05 - yaw) * q; pitch += (wantPitch + hy * 0.025 - pitch) * q; blow(time); step(dt, time); };
  const resize = (snap = true) => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; W = w; H = h; wide = w / h > 1.05; renderer.setPixelRatio(min(devicePixelRatio || 1, wide ? 1.75 : 2) * quality); renderer.setSize(w, h, false); camera.aspect = w / h; aim(snap === true); camera.updateProjectionMatrix(); draw(); };
  const loop = (t) => { frame = 0; const gap = last ? t - last : 16; last = t; tick(min(0.05, gap / 1000)); draw(); slow = gap > 34 && gap < 400 ? slow + 1 : max(0, slow - 1); if (slow > 50 && quality > 0.5) { quality *= 0.75; slow = 0; resize(false); } wake(); };   // 느린 기기에서는 화질을 낮춘다
  const wake = () => { if (!still && visible && !dead && !document.hidden && !frame) frame = requestAnimationFrame(loop); };
  const settle = () => { renderer.shadowMap.needsUpdate = true; if (still) { for (let i = 0; i < 80; i++) tick(0.05); draw(); } else wake(); };
  const run = (o) => {
    views = o.views; view = o.view; step = o.step || step; limit = o.limit || limit; let drag = null;
    canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, yaw: wantYaw, pitch: wantPitch, id: e.pointerId }; if (e.pointerType === 'mouse') canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); if (drag && drag.id === e.pointerId) { wantYaw = max(-limit, min(limit, drag.yaw - (e.clientX - drag.x) / r.width * 1.6)); if (e.pointerType === 'mouse') wantPitch = max(-0.07, min(0.25, drag.pitch + (e.clientY - drag.y) / r.height * 0.7)); if (still) settle(); } else if (e.pointerType === 'mouse' && !still) { hx = -((e.clientX - r.left) / r.width - 0.5) * 2; hy = ((e.clientY - r.top) / r.height - 0.5) * 2; } });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, () => { drag = null; });
    canvas.addEventListener('webglcontextlost', () => { dead = true; if (onLost) onLost(); });
    document.addEventListener('visibilitychange', () => { last = 0; wake(); }); new IntersectionObserver(([e]) => { visible = e.isIntersecting; last = 0; wake(); }).observe(canvas); new ResizeObserver(() => resize()).observe(canvas); resize(); renderer.shadowMap.needsUpdate = true; settle();
  };
  const go = (name) => { view = name; wantYaw = wantPitch = 0; aim(false); settle(); };
  const jump = (s, snap = true) => { if (snap) aim(true); for (let i = 0; i < s * 20; i++) tick(0.05); renderer.shadowMap.needsUpdate = true; draw(); };
  const sun = (color, power, at, size = 14, far = 50) => { const l = new T.DirectionalLight(color, power); l.position.set(...at); l.castShadow = true; l.shadow.mapSize.set(shadow, shadow); l.shadow.radius = 4; l.shadow.bias = -0.0006; l.shadow.normalBias = 0.03; Object.assign(l.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far }); scene.add(l); return l; };
  return { renderer, scene, camera, rnd, pick, mat, lit, metal, add, box, soft, tube, ball, stick, wire, lathe, group, paint, glow, sky, halo, pool, label, put, person, pack, mirror, loadFood, food, steam, run, go, jump, settle, draw, sun, get view() { return view; }, get wide() { return wide; }, now };
}
