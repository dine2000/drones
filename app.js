/* ============================================================
   app.js — stages, orbit + zoom, part notes, motion lab, physics
   ============================================================ */
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const damp = (to, from, rate, dt) => from + (to - from) * Math.min(1, dt * rate);

const OPT = { auto: .55, grid: true, wire: false, quality: 'auto' };
const dpr = () => OPT.quality === 'auto' ? Math.min(devicePixelRatio || 1, 2) : +OPT.quality;

/* ---------- studio environment for metal reflections ---------- */
function envMap(r) {
  try {
    const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x122430, side: THREE.BackSide })));
    [[0, 12, 0, 12, 1, 12, 1.05], [-12, 4, 6, 1, 8, 10, .75], [12, 3, -6, 1, 8, 10, .6]].forEach(([x, y, z, w, h, d, i]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(i) }));
      m.position.set(x, y, z); s.add(m);
    });
    const t = pm.fromScene(s, .04).texture;
    pm.dispose();
    return t;
  } catch (e) { return null; }
}

/* ---------- stage ---------- */
const stages = [];
function makeStage(id, opts = {}) {
  const wrap = $(`[data-stage="${id}"]`), cv = wrap.querySelector('canvas');
  const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
  r.setPixelRatio(dpr());
  r.outputEncoding = THREE.sRGBEncoding;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = .98;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;

  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .05, 200);
  sc.environment = envMap(r);
  sc.add(new THREE.HemisphereLight(0xcfe8f5, 0x0a1620, .48));
  const key = new THREE.DirectionalLight(0xffffff, 1.3);
  key.position.set(5, 9, 4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  key.shadow.bias = -.0006;
  sc.add(key);
  const rim = new THREE.DirectionalLight(0x3cc8f2, .7);
  rim.position.set(-6, 4, -6); sc.add(rim);

  const ground = new THREE.Group(); sc.add(ground);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(10, 64), new THREE.ShadowMaterial({ opacity: .45 }));
  fl.rotation.x = -PI / 2; fl.receiveShadow = true; ground.add(fl);
  [[4.3, 4.34, .34], [6.4, 6.43, .15]].forEach(([a, b, o]) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(a, b, 128), new THREE.MeshBasicMaterial({ color: 0x3cc8f2, transparent: true, opacity: o, side: 2 }));
    ring.rotation.x = -PI / 2; ground.add(ring);
  });
  const grid = new THREE.GridHelper(13, 26, 0x2f5a70, 0x1d3745);
  grid.material.transparent = true; grid.material.opacity = .55; grid.position.y = .01; ground.add(grid);
  ground.visible = OPT.grid;

  /* part note that points at the part */
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true;
  tip.innerHTML = '<span class="tt"></span><b class="tn"></b><span class="ts"></span><span class="ti"><b></b></span><i class="ta"></i>';
  wrap.appendChild(tip);

  const side = document.createElement('div');
  side.className = 'fs-side';
  wrap.appendChild(side);

  /* fullscreen part card, in the corner opposite the side controls */
  const fsCard = document.createElement('div');
  fsCard.className = 'part-card fs-card';
  fsCard.hidden = true;
  wrap.appendChild(fsCard);

  const S = {
    id, wrap, cv, r, sc, cam, obj: null, ground, tick: null, leds: [], side,
    az: opts.az ?? .75, el: opts.el ?? .3, zoom: 1, auto: opts.auto !== false,
    vis: true, drag: false, center: new THREE.Vector3(0, -.2, 0), radius: 3, sel: null, onPick: null,
    w: 0, h: 0, tip, fsCard, card: document.getElementById('card' + id.slice(1)), infoKey: null
  };
  stages.push(S);

  S.set = (build, o = {}) => {
    if (S.obj) S.sc.remove(S.obj);
    S.obj = build();
    S.sc.add(S.obj);
    S.obj.rotation.order = 'YXZ';
    S.leds = [];
    S.obj.traverse(m => {
      if (!m.isMesh) return;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      const tr = mats.some(x => x && x.transparent);
      m.castShadow = !tr; m.receiveShadow = true;
      mats.forEach(x => { if (x && 'wireframe' in x) x.wireframe = OPT.wire; });
      mats.forEach(x => { if (x && x.emissive && x.emissiveIntensity > 1.5) S.leds.push(x); });
    });
    const box = new THREE.Box3().setFromObject(S.obj);
    const sp = box.getBoundingSphere(new THREE.Sphere());
    S.center.copy(sp.center);
    S.radius = Math.max(.9, sp.radius);
    S.ground.position.y = box.min.y - .05;
    S.zoom = 1; S.az = o.az ?? S.az; S.el = o.el ?? S.el;
    S.sel = null; clearOutline(S); hideTip(S);
    if (S.card) S.card.hidden = true;
    if (S.fsCard) { S.fsCard.hidden = true; S.fsCard.innerHTML = ''; }
    S.infoKey = null;
    syncZoom(S);
  };

  /* orbit + hover */
  let px = 0, py = 0, moved = 0, hoverAt = 0;
  cv.addEventListener('pointerdown', e => {
    S.auto = false;                        /* any press in the window stops the slow turn */
    S.drag = true; px = e.clientX; py = e.clientY; moved = 0;
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic event */ }
    wrap.classList.add('grabbing');
    hideTip(S);
  });
  cv.addEventListener('pointermove', e => {
    if (S.drag) {
      const dx = e.clientX - px, dy = e.clientY - py;
      moved += Math.abs(dx) + Math.abs(dy);
      S.az -= dx * .008;
      S.el = clamp(S.el + dy * .006, -.6, 1.32);
      px = e.clientX; py = e.clientY;
      return;
    }
    const now = performance.now();
    if (now - hoverAt > 55) { hoverAt = now; hover(S, e); }
  });
  const release = () => { S.drag = false; wrap.classList.remove('grabbing'); };
  cv.addEventListener('pointerup', e => { release(); if (moved < 7) pick(S, e); });
  cv.addEventListener('pointercancel', release);
  cv.addEventListener('pointerleave', () => { hideTip(S); wrap.classList.remove('over'); });

  /* zoom */
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    S.zoom = clamp(S.zoom * Math.exp(-e.deltaY * .0012), .5, 4);
    syncZoom(S);
  }, { passive: false });

  /* two quick clicks on empty space toggle a close-up */
  cv.addEventListener('dblclick', e => {
    if (hitPart(S, e)) return;
    S.zoom = S.zoom > 1.2 ? 1 : 1.9;
    syncZoom(S);
  });

  new IntersectionObserver(es => { S.vis = es[0].isIntersecting; }, { rootMargin: '80px' }).observe(cv);
  return S;
}

function syncZoom(S) {
  const z = S.wrap.querySelector('[data-zoom]');
  if (z) z.textContent = Math.round(S.zoom * 100) + '%';
}

/* the selected part takes the page accent colour, so it reads at a glance */
function clearOutline(S) {
  if (!S.tint) return;
  S.tint.forEach(t => { t.mesh.material = t.orig; t.mat.dispose(); });
  S.tint = null;
}
function outline(S, part) {
  clearOutline(S);
  if (!S.obj || !part) return;
  const col = new THREE.Color(0xff3b30);
  S.tint = [];
  S.obj.traverse(m => {
    if (!m.isMesh || m.userData.part !== part) return;
    const src = Array.isArray(m.material) ? m.material : [m.material];
    if (src.some(x => !x || x.transparent)) return;
    const wasArray = Array.isArray(m.material);
    const tinted = src.map(x => {
      const c = x.clone();
      if (c.emissive) {
        c.emissive = col.clone(); c.emissiveIntensity = .3;
        c.color.lerp(col, .42);
      } else c.color.lerp(col, .55);
      S.tint.push({ mesh: m, orig: m.material, mat: c });
      return c;
    });
    m.material = wasArray ? tinted : tinted[0];
  });
}

/* ---------- picking, hover note, info panel ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function hitPart(S, e) {
  if (!S.obj) return null;
  const b = S.cv.getBoundingClientRect();
  ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
  ray.setFromCamera(ndc, S.cam);
  const hits = ray.intersectObject(S.obj, true);
  for (const h of hits) {
    let p = h.object;
    while (p && !p.userData.part) p = p.parent;
    if (p && p.userData.part) return { key: p.userData.part, point: h.point, box: b };
  }
  return null;
}

function hideTip(S) {
  if (S.tip && !S.tip.hidden) S.tip.hidden = true;
}

function hover(S, e) {
  const hit = hitPart(S, e);
  const tip = S.tip;
  if (!hit) { hideTip(S); S.wrap.classList.remove('over'); return; }
  const d = PARTS[hit.key];
  if (!d) { hideTip(S); return; }
  S.wrap.classList.add('over');
  const b = hit.box, pts = '●'.repeat(d.imp) + '○'.repeat(5 - d.imp);
  tip.querySelector('.tt').textContent = d.cat;
  tip.querySelector('.tn').textContent = d.n;
  tip.querySelector('.ts').textContent = d.spec;
  tip.querySelector('.ti b').textContent = pts + '  ' + d.imp + '/5';
  tip.hidden = false;

  const v = hit.point.clone().project(S.cam);
  const x = clamp((v.x * .5 + .5) * b.width, 0, b.width);
  const y = clamp((-v.y * .5 + .5) * b.height, 0, b.height);
  const tw = tip.offsetWidth, th = tip.offsetHeight;
  const below = y - th - 16 < 6;
  const left = clamp(x - tw / 2, 8, b.width - tw - 8);
  tip.classList.toggle('below', below);
  tip.style.left = left + 'px';
  tip.style.top = (below ? y + 16 : y - th - 16) + 'px';
  tip.style.setProperty('--ax', clamp(x - left, 13, tw - 13) + 'px');
}

function pick(S, e) {
  const hit = hitPart(S, e);
  hideTip(S);
  if (hit) {
    showInfo(S, hit.key);
    if (S.onPick) S.onPick(hit.key);
    return;
  }
  showInfo(S, null);
}

function showInfo(S, key) {
  S.infoKey = key || null;
  const d = key && PARTS[key];
  if (S.card) S.card.hidden = true;
  if (S.fsCard) { S.fsCard.hidden = true; S.fsCard.innerHTML = ''; }
  if (!d) return;
  const full = S.wrap.classList.contains('is-full');
  const target = full ? S.fsCard : S.card;
  if (!target) return;
  const dots = '●'.repeat(d.imp) + '○'.repeat(5 - d.imp);
  target.innerHTML = `<button class="x" aria-label="Close">×</button>
    <span class="tag">${d.cat}</span>
    <h4>${d.n}</h4>
    <p class="spec">${d.spec}</p>
    <p class="role">${d.r}</p>
    <div class="imp"><span>Importance</span><b>${dots}</b><em>${d.imp}/5</em></div>`;
  target.hidden = false;
  target.querySelector('.x').onclick = () => { target.hidden = true; S.infoKey = null; };
}

/* ---------- shared render loop ---------- */
const clock = new THREE.Clock();
let tNow = 0;
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .05);
  tNow += dt;
  for (const S of stages) {
    if (!S.vis) continue;
    const w = S.cv.clientWidth, h = S.cv.clientHeight;
    if (w && h && (w !== S.w || h !== S.h)) {
      S.w = w; S.h = h;
      S.r.setSize(w, h, false);
      S.cam.aspect = w / h;
      S.cam.updateProjectionMatrix();
    }
    if (S.auto && !S.drag && OPT.auto > 0) S.az += dt * .37 * OPT.auto;
    S.ground.visible = OPT.grid && S.el > -.04;
    const fit = S.radius / Math.sin(THREE.MathUtils.degToRad(S.cam.fov / 2)) / Math.min(1, S.cam.aspect || 1) * .86;
    const d = fit / S.zoom;
    S.cam.position.set(
      S.center.x + d * Math.cos(S.el) * Math.sin(S.az),
      S.center.y + d * Math.sin(S.el),
      S.center.z + d * Math.cos(S.el) * Math.cos(S.az)
    );
    S.cam.lookAt(S.center);
    S.leds.forEach((m, i) => { m.emissiveIntensity = 1.5 + 1.1 * (.5 + .5 * Math.sin(tNow * 2.2 + i * 1.7)); });
    if (S.tick) S.tick(dt);
    S.r.render(S.sc, S.cam);
  }
}
frame();

/* ---------- tabs ---------- */
function tabs(box, keys, label, cb, initial) {
  box.innerHTML = keys.map(k => `<button type="button" data-k="${k}">${label(k)}</button>`).join('');
  box.addEventListener('click', e => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    $$('button', box).forEach(x => x.classList.toggle('on', x === b));
    cb(b.dataset.k);
    b.blur();
  });
  const first = box.querySelector(`[data-k="${initial || keys[0]}"]`);
  if (first) first.click();
}

/* ============================================================
   0) Hero + 1) Types
   ============================================================ */
const S0 = makeStage('c0', { az: .65, el: .3 });
S0.set(quad);

const TYPES = {
  multi: {
    n: 'Multirotor', f: quad, span: '0.6 m',
    d: 'Quad-, hexa- or octocopters with fixed-pitch propellers. Attitude and position are controlled only by changing motor speed, so no mechanical linkage is needed for steering.',
    rows: [['Lift source', 'Four fixed-pitch rotors'], ['Span / mass', '0.6 m · 1.2 kg'], ['Endurance', '15–40 min'], ['Hover', 'Excellent'], ['Typical use', 'Photography, inspection, surveying']]
  },
  fixed: {
    n: 'Fixed-wing', f: plane, span: '5.0 m',
    d: 'The wing generates lift from forward airspeed. One propeller gives thrust while ailerons, elevator and rudder move under servos to control roll, pitch and yaw.',
    rows: [['Lift source', 'Wing — needs airspeed'], ['Span / mass', '5.0 m · 4.8 kg'], ['Endurance', '1 h to several hours'], ['Hover', 'Not possible'], ['Typical use', 'Mapping, patrol, long-range survey']]
  },
  heli: {
    n: 'Single-rotor', f: heli, span: '2.8 m rotor',
    d: 'One large main rotor and a tail rotor that cancels its torque. A servo-driven swashplate changes blade pitch collectively for lift and cyclically for direction.',
    rows: [['Lift source', 'Main rotor, variable pitch'], ['Span / mass', '2.8 m rotor · 6.5 kg'], ['Endurance', '30–90 min'], ['Hover', 'Excellent'], ['Typical use', 'Heavy payload, LiDAR, agriculture']]
  },
  vtol: {
    n: 'Hybrid VTOL', f: vtol, span: '5.0 m',
    d: 'Takes off and lands vertically on four lift rotors, then tilts to wing-borne cruise on a pusher propeller — the advantages of both concepts in one airframe.',
    rows: [['Lift source', 'Rotors for take-off, wing for cruise'], ['Span / mass', '5.0 m · 6.0 kg'], ['Endurance', '1–3 hours'], ['Hover', 'Yes, rotor phase'], ['Typical use', 'Pipeline patrol, medical delivery']]
  }
};
const S1 = makeStage('c1', { el: .28 });
tabs($('#tabs'), Object.keys(TYPES), k => TYPES[k].n, k => {
  const t = TYPES[k];
  S1.set(t.f);
  $('#tscale').textContent = `${t.n.toLowerCase()} · ${t.span}`;
  $('#tn').textContent = t.n;
  $('#td').textContent = t.d;
  $('#tl').innerHTML = t.rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  markSide(S1, k);
}, 'multi');

/* ============================================================
   2) Anatomy — exploded view + part list
   ============================================================ */
/* explode offsets per airframe, in world units */
const EXPLODE = {
  quad: { fc: [0, 1, 0], gps: [0, 1.85, 0], battery: [0, -1, 0], prop: [0, .62, 0], motor: [0, .3, 0], esc: [0, .24, 0], gimbal: [0, -.42, 0], gear: [0, -.62, 0] },
  plane: { wing: [0, .55, 0], tail: [0, .35, -.6], prop: [0, 0, .8], gear: [0, -.6, 0], fuselage: [0, 0, 0] },
  heli: { rotor: [0, .9, 0], swash: [0, .45, 0], boom: [0, 0, -.6], tail: [0, .3, -1], tailrotor: [.5, .3, -1.05], skid: [0, -.65, 0], fuselage: [0, 0, 0] },
  vtol: { wing: [0, .55, 0], liftrotor: [0, .9, 0], tail: [0, .35, -.6], prop: [0, 0, .8], gear: [0, -.6, 0], fuselage: [0, 0, 0] }
};
const ANA_KEYS = {
  quad: ['frame', 'motor', 'prop', 'esc', 'fc', 'battery', 'gps', 'gimbal', 'gear'],
  plane: ['fuselage', 'wing', 'tail', 'prop', 'gear'],
  heli: ['fuselage', 'rotor', 'swash', 'tailrotor', 'boom', 'tail', 'skid'],
  vtol: ['fuselage', 'wing', 'liftrotor', 'prop', 'tail', 'gear']
};
let anat = 'quad';
const S2 = makeStage('c2', { el: .26, az: .8 });
S2.set(quad);
S2.ex = 0; S2.exT = 0; S2.exLast = -1;

function buildPartList() {
  $('#plist').innerHTML = ANA_KEYS[anat].map(k => `<button type="button" data-p="${k}">${PARTS[k].n}</button>`).join('');
}
buildPartList();

function selectPart(key, fromPick) {
  S2.sel = key;
  outline(S2, key);
  $$('#plist button').forEach(b => b.classList.toggle('on', b.dataset.p === key));
  markSideParts();
  const d = PARTS[key];
  $('#pn').textContent = d.n;
  $('#pd').textContent = d.r;
  $('#pimp').innerHTML = `<span>${d.cat}</span><b>${'●'.repeat(d.imp)}${'○'.repeat(5 - d.imp)}</b><em>importance ${d.imp}/5</em>`;
  if (!fromPick) showInfo(S2, key);
}
$('#plist').addEventListener('click', e => {
  const b = e.target.closest('button[data-p]');
  if (b) selectPart(b.dataset.p, false);
});
S2.onPick = key => selectPart(key, true);
$('#ex').addEventListener('input', e => {
  S2.exT = +e.target.value;
  $('#exv').textContent = Math.round(S2.exT * 100) + '%';
  const fsEx = S2.side.querySelector('.fs-ex');
  if (fsEx) fsEx.value = e.target.value;
});
S2.tick = dt => {
  if (!S2.obj) return;
  S2.ex = damp(S2.exT, S2.ex, 8, dt);
  const map = EXPLODE[anat] || {};
  (S2.obj.userData.groups || []).forEach(o => {
    const b = o.userData.base;
    if (!b) return;
    const off = map[o.userData.part] || [0, 0, 0];
    o.position.set(b.x + off[0] * S2.ex, b.y + off[1] * S2.ex, b.z + off[2] * S2.ex);
  });
  if (S2.sel && Math.abs(S2.ex - S2.exLast) > .002) {
    S2.exLast = S2.ex;
    outline(S2, S2.sel);
    if (S2.infoKey) showInfo(S2, S2.infoKey);
  }
};
selectPart('fc', false);

/* ============================================================
   3) Motion lab — one simulation per airframe class
   ============================================================ */
const SIMS = {
  quad: {
    bars: ['M1 front right', 'M2 front left', 'M3 rear left', 'M4 rear right'],
    read: [['Altitude', 'm'], ['Thrust', '%'], ['Pitch', '°'], ['Roll', '°']],
    items: {
      hover: {
        n: 'Hover', d: 'Total thrust equals weight. Net force is zero, so altitude holds and all four rotors run at the same RPM.',
        law: { t: 'Equilibrium', f: 'T = m · g', x: 'Thrust and weight cancel. The controller trims each motor until the accelerometer reads zero.' },
        v: { thr: .5, p: 0, r: 0, y: 0 }
      },
      climb: {
        n: 'Climb', d: 'All four motors speed up together. Thrust exceeds weight and the net upward force accelerates the aircraft up.',
        law: { t: 'Newton II', f: 'T − m·g = m·a', x: 'A steady climb needs thrust above weight. To hold the new altitude, thrust returns to weight.' },
        v: { thr: .76, p: 0, r: 0, y: 0 }
      },
      descend: {
        n: 'Descend', d: 'All motors slow down. Weight exceeds thrust, so the aircraft sinks. Descent near its own downwash is the least stable phase.',
        law: { t: 'Newton II', f: 'm·g − T = m·a', x: 'The net force points down. A slow descent through the rotor wake disturbs the inflow and reduces control authority.' },
        v: { thr: .3, p: 0, r: 0, y: 0 }
      },
      pitch: {
        n: 'Pitch forward', d: 'Rear motors speed up and front motors slow down. The nose drops, the thrust vector tilts forward and the aircraft accelerates forward.',
        law: { t: 'Tilt control', f: 'a = g · tan θ', x: 'The thrust vector tilts by θ. Only its horizontal part accelerates the aircraft, so a small tilt gives gentle motion.' },
        v: { thr: .6, p: .34, r: 0, y: 0 }
      },
      roll: {
        n: 'Roll right', d: 'Left motors speed up and right motors slow down. The body rolls right and the thrust vector tilts sideways.',
        law: { t: 'Tilt control', f: 'a = g · tan φ', x: 'Roll tilts the lift vector sideways. The aircraft then slides right, and the controller compensates the lost vertical lift.' },
        v: { thr: .58, p: 0, r: .32, y: 0 }
      },
      yaw: {
        n: 'Yaw', d: 'The two counter-clockwise motors speed up and the two clockwise motors slow down. Net reaction torque turns the body about the vertical axis.',
        law: { t: 'Newton III', f: 'ΣQ = 0 · Q ∝ ΔRPM', x: 'Every rotor pushes back on the frame. An imbalance in the two pairs turns the aircraft without changing thrust.' },
        v: { thr: .58, p: 0, r: 0, y: .55 }
      }
    }
  },
  plane: {
    bars: ['Throttle', 'Aileron', 'Elevator', 'Rudder'],
    read: [['Altitude', 'm'], ['Airspeed', 'km/h'], ['Pitch', '°'], ['Bank', '°']],
    items: {
      cruise: {
        n: 'Cruise', d: 'Thrust balances drag, the wing carries the weight and the tail holds the attitude. This is the most efficient state of flight.',
        law: { t: 'Drag balance', f: 'T = D', x: 'At constant speed the propeller thrust equals total drag. Any extra thrust becomes acceleration, not lift.' },
        v: { thr: .58, p: .03, r: 0, y: 0 }
      },
      climb: {
        n: 'Climb', d: 'Throttle rises and the elevator pulls the nose up. The wing angle of attack grows, so lift rises above weight and the aircraft climbs.',
        law: { t: 'Wing lift', f: 'L = ½·ρ·v²·S·C_L', x: 'More airspeed or a larger lift coefficient raises lift. The elevator sets the angle of attack that produces it.' },
        v: { thr: .82, p: .3, r: 0, y: 0 }
      },
      descent: {
        n: 'Descent', d: 'Throttle falls and the elevator lowers the nose. Lift drops below weight and the aircraft loses altitude with speed.',
        law: { t: 'Wing lift', f: 'L < m · g', x: 'When lift is below weight the aircraft sinks. Speed rises in the dive, so lift recovers and the descent flattens.' },
        v: { thr: .34, p: -.24, r: 0, y: 0 }
      },
      roll: {
        n: 'Roll right', d: 'The ailerons move in opposite directions: one raises, one lowers. The wing rolls and the lift vector tilts, so the aircraft also starts to turn.',
        law: { t: 'Lift vector', f: 'L_h = L · sin φ', x: 'The bank angle φ tilts lift. Its horizontal part turns the aircraft, and its vertical part falls, so the nose drops slightly.' },
        v: { thr: .62, p: .04, r: .5, y: 0 }
      },
      turn: {
        n: 'Banked turn', d: 'Roll and rudder work together. The bank tilts the lift vector, its horizontal part turns the aircraft, and the elevator holds the nose level.',
        law: { t: 'Turn radius', f: 'r = v² / (g · tan φ)', x: 'A steeper bank turns tighter. Load factor rises as 1/cos φ, so the wing must produce more lift in the turn.' },
        v: { thr: .68, p: .06, r: .45, y: .4 }
      },
      slow: {
        n: 'Slow flight', d: 'Throttle is low and the nose is high. The wing works at a large angle of attack close to stall, so lift is high but drag grows fast.',
        law: { t: 'Stall limit', f: 'C_L ≤ C_L max', x: 'Lift has a ceiling set by the aerofoil. Below the stall speed no angle of attack can carry the weight.' },
        v: { thr: .32, p: .22, r: 0, y: 0 }
      }
    }
  },
  heli: {
    bars: ['Collective', 'Cyclic pitch', 'Cyclic roll', 'Pedal'],
    read: [['Altitude', 'm'], ['Collective', '%'], ['Pitch', '°'], ['Bank', '°']],
    items: {
      hover: {
        n: 'Hover', d: 'Collective pitch is set so the main rotor thrust equals the weight. The tail rotor cancels main-rotor torque, so the heading holds.',
        law: { t: 'Equilibrium + torque', f: 'T = m·g · ΣQ = 0', x: 'Thrust carries the weight and the tail rotor cancels the torque of the main disc, so the fuselage stays still.' },
        v: { thr: .5, p: 0, r: 0, y: 0 }
      },
      climb: {
        n: 'Climb', d: 'Collective pitch and throttle rise. The main rotor pushes more air down, thrust exceeds weight and the aircraft climbs vertically.',
        law: { t: 'Newton II', f: 'T − m·g = m·a', x: 'Collective pitch changes thrust almost directly. The climb rate settles when thrust returns to weight.' },
        v: { thr: .74, p: 0, r: 0, y: 0 }
      },
      descend: {
        n: 'Descend', d: 'Collective pitch falls. Thrust is less than weight and the helicopter sinks. Fast descent through its own downwash causes vortex-ring state.',
        law: { t: 'Momentum theory', f: 'T = 2ρA·v_i²', x: 'In a fast descent the induced velocity collapses. Thrust falls further and vibration rises, so pilots descend at an angle.' },
        v: { thr: .3, p: 0, r: 0, y: 0 }
      },
      pitch: {
        n: 'Cyclic forward', d: 'The swashplate tilts forward. Blade pitch changes through each rotation, the disc tilts and the thrust vector pulls the aircraft forward.',
        law: { t: 'Cyclic tilt', f: 'a = g · tan θ', x: 'Cyclic tilts the rotor disc, not the body. The fuselage follows the disc, so the whole aircraft leans to move.' },
        v: { thr: .56, p: .3, r: 0, y: 0 }
      },
      roll: {
        n: 'Cyclic right', d: 'The swashplate tilts right. The disc tilts right, the thrust vector leans sideways and the helicopter accelerates to the right.',
        law: { t: 'Cyclic tilt', f: 'a = g · tan φ', x: 'The same cyclic input, applied 90° around the disc, produces roll instead of pitch.' },
        v: { thr: .56, p: 0, r: .3, y: 0 }
      },
      yaw: {
        n: 'Pedal yaw', d: 'Tail-rotor pitch changes. Its sideways thrust turns the nose while the main rotor keeps the aircraft in the air.',
        law: { t: 'Newton III', f: 'Q_tail = −Q_main + Q_yaw', x: 'The tail rotor pushes air sideways, and the reaction turns the nose. Collective must be trimmed as torque changes.' },
        v: { thr: .56, p: 0, r: 0, y: .55 }
      }
    }
  },
  vtol: {
    bars: ['Lift rotors', 'Pusher'],
    read: [['Altitude', 'm'], ['Lift rotors', '%'], ['Tilt', '°'], ['Pusher', '%']],
    items: {
      hover: {
        n: 'Hover (rotor phase)', d: 'Four lift rotors point up and carry the full weight. The wing gives no lift because airspeed is zero.',
        law: { t: 'Equilibrium', f: 'T_lift = m · g', x: 'All lift comes from the rotors. The wing contributes nothing until forward speed builds up.' },
        v: { thr: .58, trans: 0 }
      },
      transition: {
        n: 'Transition', d: 'The lift rotors tilt forward while the pusher accelerates the aircraft. The wing takes over the lift as airspeed rises.',
        law: { t: 'Lift sharing', f: 'L + T·cos θ = m·g', x: 'Part of the weight moves from rotors to wing. The tilt angle and airspeed must change together or the aircraft sinks.' },
        v: { thr: .74, trans: .5 }
      },
      cruise: {
        n: 'Wing-borne cruise', d: 'The lift rotors stop and tilt fully forward. The wing carries the weight and the pusher only has to beat drag, so endurance is high.',
        law: { t: 'Lift and drag', f: 'L = m·g · T = D', x: 'The wing carries all the weight at the design cruise speed, and the pusher only balances drag.' },
        v: { thr: .6, trans: 1 }
      },
      climb: {
        n: 'Vertical climb', d: 'Lift rotors stay vertical and increase thrust. This is used for take-off, obstacle clearance and landing.',
        law: { t: 'Newton II', f: 'T_lift − m·g = m·a', x: 'Vertical thrust above weight lifts the aircraft. Low forward speed keeps the wing out of the load path.' },
        v: { thr: .82, trans: .1 }
      },
      descend: {
        n: 'Landing approach', d: 'Thrust falls and the aircraft descends. Near the ground the rotors re-enter the hover phase for a soft touchdown.',
        law: { t: 'Newton II', f: 'm·g − T_lift = m·a', x: 'The descent rate is controlled by thrust. Below 2 m the rotors tilt back to vertical for the final hover.' },
        v: { thr: .32, trans: .05 }
      }
    }
  }
};
const CLS = { quad, plane, heli, vtol };
const CLASS_NAME = { quad: 'Multirotor', plane: 'Fixed-wing', heli: 'Single-rotor', vtol: 'Hybrid VTOL' };
const S3 = makeStage('c3', { auto: false, az: .55, el: .24 });
const MLV = $('#mlv');
let cls = 'quad', man = 'hover', st = {}, ro = [];

/* short flight path, so the motion reads as travel and not only as tilt */
const TRAIL_N = 70, trailPts = [];
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TRAIL_N * 3), 3));
const trail = new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: 0x3cc8f2, transparent: true, opacity: .4 }));
trail.frustumCulled = false;
S3.sc.add(trail);

function buildBars() {
  $('#bars').innerHTML = SIMS[cls].bars.map(n => `<div class="bar"><span>${n}</span><i><u></u></i><em>0%</em></div>`).join('');
}
function buildReadout() {
  $('#readout').innerHTML = SIMS[cls].read.map(([n, u]) => `<div><span>${n} · ${u}</span><b>—</b></div>`).join('');
  ro = $$('#readout b');
}
function setManeuver(k) {
  man = k;
  const m = SIMS[cls].items[k];
  $$('#mtabs button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  $('#mn').textContent = m.n;
  $('#md').textContent = m.d;
  $('#mlk').textContent = m.law.t;
  $('#mlf').textContent = m.law.f;
  $('#mlt').textContent = m.law.x;
  MLV.textContent = '';
  const fm = $('#fsmotion');
  if (fm) fm.innerHTML = `<span class="tag">${m.law.t}</span><h4>${m.n}</h4><p>${m.d}</p><p class="formula">${m.law.f}</p><p class="law-text">${m.law.x}</p><p class="law-live" id="fslive"></p>`;
  markSide(S3, k);
}
function loadClass(c) {
  cls = c;
  $('#mscale').textContent = CLASS_NAME[c];
  S3.set(CLS[c]);
  S3.alt = 0; S3.T = 0;
  trailPts.length = 0;
  st = { thr: .5, p: 0, r: 0, y: 0, trans: 0 };
  $('#mtabs').innerHTML = Object.keys(SIMS[c].items).map(k => `<button type="button" data-k="${k}">${SIMS[c].items[k].n}</button>`).join('');
  buildBars(); buildReadout();
  fillMans();
  markSide(S3, c);
  setManeuver(Object.keys(SIMS[c].items)[0]);
}
$('#mtabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]');
  if (b) setManeuver(b.dataset.k);
});
tabs($('#classtabs'), Object.keys(SIMS), k => CLASS_NAME[k], loadClass, 'quad');

/* ---------- fullscreen side controls: airframe + manoeuvre ---------- */
const SIDE_KEYS = { quad: 'Quad', plane: 'Wing', heli: 'Heli', vtol: 'VTOL' };
const SPAN = { quad: '0.6 m', plane: '5.0 m', heli: '2.8 m rotor', vtol: '5.0 m' };
function setScale(S, k) {
  const el = S.wrap.querySelector('.scale');
  if (el) el.textContent = `${CLASS_NAME[k].toLowerCase()} · ${SPAN[k]}`;
}
const SIDE_TYPES = { multi: 'Quad', fixed: 'Wing', heli: 'Heli', vtol: 'VTOL' };

function markSide(S, sel) {
  if (!S.side) return;
  const isMan = !!S.side.querySelector(`[data-m="${sel}"]`);
  S.side.querySelectorAll('button').forEach(b => {
    if (isMan) { if (b.dataset.m) b.classList.toggle('on', b.dataset.m === sel); }
    else if (b.dataset.t) b.classList.toggle('on', b.dataset.t === sel);
  });
}
function buildSide(S, keys, onType, withMans) {
  S.side.innerHTML = '<span class="fs-title">Airframe</span><div class="fs-types">' +
    Object.keys(keys).map(k => `<button type="button" data-t="${k}">${keys[k]}</button>`).join('') + '</div>' +
    (withMans ? '<span class="fs-title">Manoeuvre</span><div class="fs-mans"></div>' : '');
  S.side.querySelectorAll('[data-t]').forEach(b => { b.onclick = () => onType(b.dataset.t); });
}
/* the anatomy window shows its own controls: parts and the explode slider */
function buildSideParts() {
  S2.side.innerHTML = '<span class="fs-title">Parts</span><div class="fs-parts"></div>' +
    '<span class="fs-title">Explode</span><input type="range" class="fs-ex" min="0" max="1" step=".01" value="0">';
  const ex = S2.side.querySelector('.fs-ex');
  ex.value = S2.exT;
  ex.oninput = e => {
    S2.exT = +e.target.value;
    $('#ex').value = e.target.value;
    $('#exv').textContent = Math.round(S2.exT * 100) + '%';
  };
  fillSideParts();
}
function fillSideParts() {
  const box = S2.side.querySelector('.fs-parts');
  if (!box) return;
  box.innerHTML = ANA_KEYS[anat].map(k => `<button type="button" data-p="${k}">${PARTS[k].n}</button>`).join('');
  box.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => selectPart(b.dataset.p, false); });
  markSideParts();
}
function markSideParts() {
  if (!S2.side) return;
  S2.side.querySelectorAll('[data-p]').forEach(b => b.classList.toggle('on', b.dataset.p === S2.sel));
}
function fillMans() {
  const box = S3.side.querySelector('.fs-mans');
  if (!box) return;
  box.innerHTML = Object.keys(SIMS[cls].items).map(k => `<button type="button" data-m="${k}">${SIMS[cls].items[k].n}</button>`).join('');
  box.querySelectorAll('[data-m]').forEach(b => {
    b.onclick = () => { const t = $(`#mtabs [data-k="${b.dataset.m}"]`); if (t) t.click(); };
  });
  markSide(S3, man);
}
function setAnatomyType(k) {
  anat = k;
  S2.set(CLS[k]);
  S2.ex = 0; S2.exT = 0; S2.exLast = -1;
  $('#ex').value = 0;
  $('#exv').textContent = '0%';
  buildPartList();
  fillSideParts();
  selectPart(ANA_KEYS[k][0], false);
  setScale(S2, k);
}

buildSide(S0, SIDE_KEYS, k => { S0.set(CLS[k]); setScale(S0, k); markSide(S0, k); });
markSide(S0, 'quad');
buildSide(S1, SIDE_TYPES, k => { const b = $(`#tabs [data-k="${k}"]`); if (b) b.click(); });
markSide(S1, 'multi');
buildSideParts();
tabs($('#anatabs'), Object.keys(SIDE_KEYS), k => CLASS_NAME[k], k => setAnatomyType(k), 'quad');
buildSide(S3, SIDE_KEYS, k => { const b = $(`#classtabs [data-k="${k}"]`); if (b) b.click(); }, true);
markSide(S3, cls);
fillMans();

S3.tick = dt => {
  const o = S3.obj;
  if (!o || !o.userData) return;
  const m = SIMS[cls].items[man], k = Math.min(1, dt * 3.2), bars = $('#bars').children;
  S3.T += dt;
  for (const key in m.v) st[key] = damp(m.v[key], st[key], 2.4, dt);
  const s = st;
  const push = vals => vals.forEach((v, i) => {
    const row = bars[i];
    if (!row) return;
    const p = Math.round(clamp(v, 0, 1) * 100);
    row.querySelector('u').style.width = p + '%';
    row.querySelector('em').textContent = p + '%';
  });
  const deg = v => (v * 180 / PI);

  if (cls === 'quad') {
    const vals = [
      s.thr - s.p * .8 - s.r * .8 + s.y * .8,
      s.thr - s.p * .8 + s.r * .8 - s.y * .8,
      s.thr + s.p * .8 + s.r * .8 + s.y * .8,
      s.thr + s.p * .8 - s.r * .8 - s.y * .8
    ];
    (o.userData.pr || []).forEach((pm, i) => {
      pm.rotation.y += (i % 2 ? -1 : 1) * (.28 + clamp(vals[i], 0, 1)) * 62 * dt;
      if (pm.userData.disc) pm.userData.disc.material.opacity = .03 + clamp(vals[i], 0, 1) * .15;
    });
    o.rotation.x = damp(-s.p * .45, o.rotation.x, 4, dt);
    o.rotation.z = damp(-s.r * .45, o.rotation.z, 4, dt);
    o.rotation.y += s.y * 1.7 * dt;
    o.position.x = damp(-s.r * .95, o.position.x, 1.5, dt);
    o.position.z = damp(s.p * 1.15, o.position.z, 1.5, dt);
    S3.alt = Math.max(.06, damp(.9 + (s.thr - .5) * 2.6, S3.alt, 2.2, dt));
    o.position.y = S3.alt + Math.sin(S3.T * 2.4) * .018 * (1 - Math.min(1, Math.abs(s.thr - .5) * 4))
      + Math.sin(S3.T * 46) * .0035 * (.4 + Math.abs(s.thr - .5));
    if (o.userData.wash) o.userData.wash.forEach((w, i) => {
      const sp = .4 + clamp(vals[i], 0, 1) * .75;
      w.scale.setScalar(sp);
      w.material.opacity = clamp((clamp(vals[i], 0, 1) - .2) * .22, 0, .16) * clamp(1 - S3.alt, .25, 1);
    });
    if (o.userData.gim) {
      o.userData.gim.rotation.x = damp(-o.rotation.x, o.userData.gim.rotation.x, 8, dt);
      o.userData.gim.rotation.z = damp(-o.rotation.z, o.userData.gim.rotation.z, 8, dt);
    }
    push(vals);
    const tw = s.thr / .5, th = Math.abs(deg(o.rotation.x));
    MLV.textContent = `T/W ${tw.toFixed(2)} · θ ${th.toFixed(1)}° · a_h ${(9.81 * Math.tan(th * PI / 180)).toFixed(1)} m/s²`;
    if (ro.length) {
      ro[0].textContent = (S3.alt * .5).toFixed(2);
      ro[1].textContent = Math.round(vals.reduce((a, b) => a + b, 0) / 4 * 100);
      ro[2].textContent = deg(o.rotation.x).toFixed(1);
      ro[3].textContent = deg(o.rotation.z).toFixed(1);
    }
  } else if (cls === 'plane') {
    o.rotation.x = damp(-s.p * .7, o.rotation.x, 3, dt);
    o.rotation.z = damp(-s.r * .85, o.rotation.z, 3.4, dt);
    o.rotation.y -= s.y * .9 * dt;
    S3.alt = Math.max(.06, damp(.9 + (s.thr - .55) * 2.2, S3.alt, 1.6, dt));
    o.position.y = S3.alt + Math.sin(S3.T * 1.1) * .03;
    o.position.x = damp(s.r * 1.4, o.position.x, 1.2, dt);
    (o.userData.spin || []).forEach(([pg, ax, v]) => {
      pg.rotation[ax] += v * dt * (.25 + s.thr * 1.1);
      if (pg.userData.disc) pg.userData.disc.material.opacity = .03 + s.thr * .14;
    });
    if (o.userData.wing) o.userData.wing.rotation.z = damp(-s.r * .06 + (s.thr - .55) * .02, o.userData.wing.rotation.z, 3, dt);
    const c = o.userData.ctrl;
    if (c) {
      c.ailR.rotation.x = damp(s.r * .45, c.ailR.rotation.x, 6, dt);
      c.ailL.rotation.x = damp(-s.r * .45, c.ailL.rotation.x, 6, dt);
      c.elv.rotation.x = damp(s.p * .45, c.elv.rotation.x, 6, dt);
      c.rud.rotation.y = damp(s.y * .45, c.rud.rotation.y, 6, dt);
    }
    push([s.thr, .5 + s.r * .5, .5 + s.p * .5, .5 + s.y * .5]);
    MLV.textContent = `v ${Math.round(48 + s.thr * 62)} km/h · L/W ${(s.thr / .55).toFixed(2)} · φ ${Math.abs(deg(o.rotation.z)).toFixed(0)}°`;
    if (ro.length) {
      ro[0].textContent = (2.4 + S3.alt).toFixed(2);
      ro[1].textContent = Math.round(48 + s.thr * 62);
      ro[2].textContent = deg(o.rotation.x).toFixed(1);
      ro[3].textContent = deg(o.rotation.z).toFixed(1);
    }
  } else if (cls === 'heli') {
    (o.userData.spin || []).forEach(([pg, ax, v]) => {
      pg.rotation[ax] += v * dt * (.35 + s.thr * .95);
      if (pg.userData.disc) pg.userData.disc.material.opacity = .03 + s.thr * .13;
    });
    o.rotation.x = damp(-s.p * .4, o.rotation.x, 3, dt);
    o.rotation.z = damp(-s.r * .4, o.rotation.z, 3, dt);
    o.rotation.y += s.y * 1.5 * dt;
    S3.alt = Math.max(.06, damp(.9 + (s.thr - .5) * 2.8, S3.alt, 2, dt));
    o.position.y = S3.alt + Math.sin(S3.T * 3) * .02;
    o.position.x = damp(-s.r * .9, o.position.x, 1.4, dt);
    o.position.z = damp(s.p * 1.0, o.position.z, 1.4, dt);
    const c = o.userData.ctrl;
    if (c) {
      c.tilt.rotation.x = damp(s.p * .22, c.tilt.rotation.x, 4, dt);
      c.tilt.rotation.z = damp(-s.r * .22, c.tilt.rotation.z, 4, dt);
      c.swash.rotation.x = damp(s.p * .3, c.swash.rotation.x, 5, dt);
      c.swash.rotation.z = damp(-s.r * .3, c.swash.rotation.z, 5, dt);
    }
    push([s.thr, .5 + s.p * .5, .5 + s.r * .5, .5 + s.y * .5]);
    MLV.textContent = `T/W ${(s.thr / .5).toFixed(2)} · collective ${Math.round(s.thr * 100)}% · θ ${Math.abs(deg(o.rotation.x)).toFixed(1)}°`;
    if (ro.length) {
      ro[0].textContent = (S3.alt * .5).toFixed(2);
      ro[1].textContent = Math.round(s.thr * 100);
      ro[2].textContent = deg(o.rotation.x).toFixed(1);
      ro[3].textContent = deg(o.rotation.z).toFixed(1);
    }
  } else if (cls === 'vtol') {
    (o.userData.spin || []).forEach(([pg, ax, v]) => {
      pg.rotation[ax] += v * dt * (.25 + s.thr);
      if (pg.userData.disc) pg.userData.disc.material.opacity = .03 + s.thr * .12;
    });
    (o.userData.tilt || []).forEach(t => {
      t.g.rotation.x = damp(s.trans * PI / 2, t.g.rotation.x, 3, dt);
      const w = s.trans > .9 ? .08 : (.45 + s.thr);
      t.pm.rotation.y += t.dir * w * 62 * dt;
      if (t.pm.userData.disc) t.pm.userData.disc.material.opacity = .03 + (1 - s.trans * .85) * .13;
    });
    if (o.userData.wing) o.userData.wing.rotation.z = damp((s.trans - .5) * .04, o.userData.wing.rotation.z, 3, dt);
    o.rotation.x = damp(s.trans > .6 ? -.05 : 0, o.rotation.x, 2, dt);
    S3.alt = Math.max(.06, damp(.9 + (s.thr - .5) * 3.4, S3.alt, 2, dt));
    o.position.y = S3.alt;
    o.position.z = damp(s.trans * 1.2, o.position.z, .9, dt);
    push([1 - s.trans * .85, s.trans * s.thr + (1 - s.trans) * .1]);
    MLV.textContent = `lift ${Math.round((1 - s.trans * .85) * 100)}% · tilt ${Math.round(deg(s.trans * PI / 2))}° · pusher ${Math.round((s.trans * s.thr + (1 - s.trans) * .1) * 100)}%`;
    if (ro.length) {
      ro[0].textContent = (S3.alt * .5).toFixed(2);
      ro[1].textContent = Math.round((1 - s.trans * .85) * 100);
      ro[2].textContent = Math.round(deg(s.trans * PI / 2));
      ro[3].textContent = Math.round((s.trans * s.thr + (1 - s.trans) * .1) * 100);
    }
  }

  trailPts.push(o.position.clone());
  if (trailPts.length > TRAIL_N) trailPts.shift();
  const arr = trailGeo.attributes.position.array;
  for (let i = 0; i < TRAIL_N; i++) {
    const p = trailPts[Math.min(i, trailPts.length - 1)] || o.position;
    arr[i * 3] = p.x; arr[i * 3 + 1] = p.y; arr[i * 3 + 2] = p.z;
  }
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.setDrawRange(0, Math.max(2, trailPts.length));
  const fl = $('#fslive');
  if (fl) fl.textContent = MLV.textContent;
};

/* ============================================================
   4) Hover calculator
   ============================================================ */
const G0 = 9.81, RHO = 1.225;
function calc() {
  const m = +$('#m').value, dia = +$('#dia').value, n = +$('#n').value,
    cap = +$('#cap').value, cell = +$('#cell').value, eff = +$('#eff').value;
  const W = m * G0;
  const A = n * PI * Math.pow(dia * .0254 / 2, 2);
  const P = Math.pow(W, 1.5) / Math.sqrt(2 * RHO * A);
  const Pe = P / eff;
  const Wh = cap / 1000 * cell * 3.7;
  const t = Wh * .8 / Pe * 60;
  $('#mv').textContent = m.toFixed(2);
  $('#dv').textContent = dia;
  $('#nv').textContent = n;
  $('#capv').textContent = cap;
  $('#cellv').textContent = cell;
  $('#effv').textContent = Math.round(eff * 100) + '%';
  $('#oW').textContent = W.toFixed(1) + ' N';
  $('#oTh').textContent = (2 * W).toFixed(1) + ' N';
  $('#oPer').textContent = (2 * W / n / G0 * 1000).toFixed(0) + ' gf';
  $('#oDisc').textContent = (W / A).toFixed(0) + ' N/m²';
  $('#oPow').textContent = P.toFixed(0) + ' W';
  $('#oElec').textContent = Pe.toFixed(0) + ' W';
  $('#oWh').textContent = Wh.toFixed(1) + ' Wh';
  $('#oTime').textContent = t.toFixed(0) + ' min';
  $('#oTilt').textContent = '60° · 17.0 m/s²';
}
$('#calcForm').addEventListener('input', calc);
calc();

/* ============================================================
   5) Display settings
   ============================================================ */
$('#oauto').value = Math.round(OPT.auto * 100);
$('#oautov').textContent = Math.round(OPT.auto * 100) + '%';
$('#oauto').addEventListener('input', e => {
  OPT.auto = +e.target.value / 100;
  $('#oautov').textContent = e.target.value + '%';
});
$('#ogrid').addEventListener('change', e => {
  OPT.grid = e.target.checked;
  stages.forEach(S => { S.ground.visible = OPT.grid; });
});
$('#owire').addEventListener('change', e => {
  OPT.wire = e.target.checked;
  stages.forEach(S => S.obj && S.obj.traverse(m => {
    if (!m.isMesh) return;
    (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => { if (x && 'wireframe' in x) x.wireframe = OPT.wire; });
  }));
});
$('#oquality').addEventListener('change', e => {
  OPT.quality = e.target.value;
  stages.forEach(S => { S.r.setPixelRatio(dpr()); S.w = 0; });
});

/* ============================================================
   6) Stage dock buttons + theme + presentation controls
   ============================================================ */
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-act]');
  if (!btn) return;
  const wrap = btn.closest('.stage-wrap');
  const S = stages.find(x => x.wrap === wrap);
  if (!S) return;
  const act = btn.dataset.act;
  if (act === 'in') S.zoom = clamp(S.zoom * 1.35, .5, 4);
  if (act === 'out') S.zoom = clamp(S.zoom / 1.35, .5, 4);
  if (act === 'reset') { S.zoom = 1; S.az = .75; S.el = .3; }
  if (act === 'under') {
    if (S.el > 0) { S.underEl = S.el; S.el = -.42; }
    else S.el = S.underEl ?? .3;
  }
  if (act === 'full') {
    wrap.classList.toggle('is-full');
    document.body.classList.toggle('locked', $$('.is-full').length > 0);
    S.w = 0;
    showInfo(S, S.infoKey);
  }
  syncZoom(S);
});

const themeBtn = $('#theme');
const setTheme = t => {
  document.documentElement.dataset.theme = t;
  themeBtn.textContent = t === 'light' ? '☾' : '☀';
  try { localStorage.setItem('drone-theme', t); } catch (e) { /* storage blocked */ }
};
let savedTheme = 'dark';
try { savedTheme = localStorage.getItem('drone-theme') || 'dark'; } catch (e) { /* storage blocked */ }
setTheme(savedTheme);
themeBtn.addEventListener('click', () => setTheme(document.documentElement.dataset.theme === 'light' ? 'dark' : 'light'));

const secs = $$('main > section');
let cs = 0;
const io = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return;
  cs = secs.indexOf(e.target);
  $('#pg').style.width = ((cs + 1) / secs.length * 100) + '%';
  $$('.links a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + secs[cs].id));
}), { rootMargin: '-45% 0px -45% 0px' });
secs.forEach(s => io.observe(s));

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    $$('.is-full').forEach(w => w.classList.remove('is-full'));
    document.body.classList.remove('locked');
    stages.forEach(S => { S.w = 0; });
    return;
  }
});
