/* ============================================================
   app.js — stages, orbit + zoom, part picking, motion labs, physics
   ============================================================ */
const $ = (s, c = document) => c.querySelector(s);
const $$ = (s, c = document) => [...c.querySelectorAll(s)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const OPT = { auto: .55, grid: true, wire: false, quality: 'auto' };
const dpr = () => OPT.quality === 'auto' ? Math.min(devicePixelRatio || 1, 2) : +OPT.quality;

/* ---------- studio environment for metal reflections ---------- */
function envMap(r) {
  try {
    const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(r);
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: 0x1c3040, side: THREE.BackSide })));
    [[0, 12, 0, 14, 1, 14, 2.4], [-12, 4, 6, 1, 8, 10, 1.5], [12, 3, -6, 1, 8, 10, 1.2]].forEach(([x, y, z, w, h, d, i]) => {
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
  r.toneMappingExposure = 1.12;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;

  const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, 1, .05, 200);
  sc.environment = envMap(r);
  sc.add(new THREE.HemisphereLight(0xd7ecf4, 0x0c1620, .55));
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.position.set(5, 9, 4); key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 40 });
  key.shadow.bias = -.0006;
  sc.add(key);
  const rim = new THREE.DirectionalLight(0x5fb3a6, 1.1);
  rim.position.set(-6, 4, -6); sc.add(rim);

  const ground = new THREE.Group(); sc.add(ground);
  const fl = new THREE.Mesh(new THREE.CircleGeometry(10, 64), new THREE.ShadowMaterial({ opacity: .4 }));
  fl.rotation.x = -PI / 2; fl.receiveShadow = true; ground.add(fl);
  [[4.3, 4.34, .38], [6.4, 6.43, .16]].forEach(([a, b, o]) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(a, b, 128), new THREE.MeshBasicMaterial({ color: 0x5fb3a6, transparent: true, opacity: o, side: 2 }));
    ring.rotation.x = -PI / 2; ground.add(ring);
  });
  const grid = new THREE.GridHelper(13, 26, 0x3a6076, 0x243c4d);
  grid.material.transparent = true; grid.material.opacity = .5; grid.position.y = .01; ground.add(grid);
  ground.visible = OPT.grid;

  const S = {
    id, wrap, cv, r, sc, cam, obj: null, ground, tick: null,
    az: opts.az ?? .75, el: opts.el ?? .3, zoom: 1, auto: opts.auto !== false,
    vis: true, drag: false, center: new THREE.Vector3(0, -.2, 0), radius: 3, sel: null, onPick: null,
    w: 0, h: 0
  };
  stages.push(S);

  S.set = (build, o = {}) => {
    if (S.obj) S.sc.remove(S.obj);
    S.obj = build();
    S.sc.add(S.obj);
    S.obj.rotation.order = 'YXZ';
    S.obj.traverse(m => {
      if (!m.isMesh) return;
      const tr = m.material && m.material.transparent;
      m.castShadow = !tr; m.receiveShadow = true;
      if (OPT.wire) (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => { if ('wireframe' in x) x.wireframe = true; });
    });
    const box = new THREE.Box3().setFromObject(S.obj);
    const sp = box.getBoundingSphere(new THREE.Sphere());
    S.center.copy(sp.center);
    S.radius = Math.max(.9, sp.radius);
    S.ground.position.y = box.min.y - .05;
    S.zoom = 1; S.az = o.az ?? S.az; S.el = o.el ?? S.el;
    S.sel = null; clearOutline(S);
    syncZoom(S);
  };

  /* orbit */
  let px = 0, py = 0, moved = 0;
  cv.addEventListener('pointerdown', e => {
    S.drag = true; px = e.clientX; py = e.clientY; moved = 0;
    cv.setPointerCapture(e.pointerId); wrap.classList.add('grabbing');
  });
  cv.addEventListener('pointermove', e => {
    if (!S.drag) return;
    const dx = e.clientX - px, dy = e.clientY - py;
    moved += Math.abs(dx) + Math.abs(dy);
    S.az -= dx * .008;
    S.el = clamp(S.el + dy * .006, .03, 1.32);
    px = e.clientX; py = e.clientY;
  });
  const release = () => { S.drag = false; wrap.classList.remove('grabbing'); };
  cv.addEventListener('pointerup', e => { release(); if (moved < 7) pick(S, e); });
  cv.addEventListener('pointercancel', release);

  /* zoom */
  cv.addEventListener('wheel', e => {
    e.preventDefault();
    S.zoom = clamp(S.zoom * Math.exp(-e.deltaY * .0012), .5, 4);
    syncZoom(S);
  }, { passive: false });

  new IntersectionObserver(es => { S.vis = es[0].isIntersecting; }, { rootMargin: '80px' }).observe(cv);
  return S;
}

function syncZoom(S) {
  const z = S.wrap.querySelector('[data-zoom]');
  if (z) z.textContent = Math.round(S.zoom * 100) + '%';
}

function clearOutline(S) {
  if (S.outline) {
    S.sc.remove(S.outline);
    if (S.outline.geometry) S.outline.geometry.dispose();
    S.outline = null;
  }
}
function outline(S, part) {
  clearOutline(S);
  if (!S.obj || !part) return;
  const b = new THREE.Box3();
  S.obj.traverse(m => { if (m.isMesh && m.userData.part === part) b.expandByObject(m); });
  if (b.isEmpty()) return;
  const h = new THREE.Box3Helper(b.expandByScalar(.035), 0x8fe3d4);
  h.material.depthTest = false;
  h.renderOrder = 999;
  S.sc.add(h);
  S.outline = h;
}

/* ---------- picking + info panel ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function pick(S, e) {
  if (!S.obj) return;
  const b = S.cv.getBoundingClientRect();
  ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
  ray.setFromCamera(ndc, S.cam);
  const hits = ray.intersectObject(S.obj, true);
  for (const h of hits) {
    let p = h.object;
    while (p && !p.userData.part) p = p.parent;
    if (p && p.userData.part) {
      showInfo(S, p.userData.part);
      if (S.onPick) S.onPick(p.userData.part);
      return;
    }
  }
  showInfo(S, null);
}

function showInfo(S, key) {
  const el = S.wrap.querySelector('.info');
  if (!el) return;
  const d = key && PARTS[key];
  if (!d) { el.hidden = true; return; }
  const dots = '●'.repeat(d.imp) + '○'.repeat(5 - d.imp);
  el.innerHTML = `<button class="x" aria-label="Close">×</button>
    <span class="tag">${d.cat}</span>
    <h4>${d.n}</h4>
    <p class="spec">${d.spec}</p>
    <p class="role">${d.r}</p>
    <div class="imp"><span>Importance</span><b>${dots}</b><em>${d.imp}/5</em></div>`;
  el.hidden = false;
  el.querySelector('.x').onclick = () => { el.hidden = true; };
}

/* ---------- shared render loop ---------- */
const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), .05);
  for (const S of stages) {
    if (!S.vis) continue;
    const w = S.cv.clientWidth, h = S.cv.clientHeight;
    if (w && h && (w !== S.w || h !== S.h)) {
      S.w = w; S.h = h;
      S.r.setSize(w, h, false);
      S.cam.aspect = w / h;
      S.cam.updateProjectionMatrix();
    }
    if (S.auto && !S.drag && OPT.auto > 0) S.az += dt * .22 * OPT.auto * 1.7;
    const fit = S.radius / Math.sin(THREE.MathUtils.degToRad(S.cam.fov / 2)) / Math.min(1, S.cam.aspect || 1) * .86;
    const d = fit / S.zoom;
    S.cam.position.set(
      S.center.x + d * Math.cos(S.el) * Math.sin(S.az),
      S.center.y + d * Math.sin(S.el),
      S.center.z + d * Math.cos(S.el) * Math.cos(S.az)
    );
    S.cam.lookAt(S.center);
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
    n: 'Multirotor', f: quad,
    d: 'Quad-, hexa- or octocopters with fixed-pitch propellers. Attitude and position are controlled only by changing motor speed, so no mechanical linkage is needed for steering.',
    rows: [['Lift source', 'Four fixed-pitch rotors'], ['Span / mass', '0.6 m · 1.2 kg'], ['Endurance', '15–40 min'], ['Hover', 'Excellent'], ['Typical use', 'Photography, inspection, surveying']]
  },
  fixed: {
    n: 'Fixed-wing', f: plane,
    d: 'The wing generates lift from forward airspeed. One propeller gives thrust while ailerons, elevator and rudder move under servos to control roll, pitch and yaw.',
    rows: [['Lift source', 'Wing — needs airspeed'], ['Span / mass', '5.0 m · 4.8 kg'], ['Endurance', '1 h to several hours'], ['Hover', 'Not possible'], ['Typical use', 'Mapping, patrol, long-range survey']]
  },
  heli: {
    n: 'Single-rotor', f: heli,
    d: 'One large main rotor and a tail rotor that cancels its torque. A servo-driven swashplate changes blade pitch collectively for lift and cyclically for direction.',
    rows: [['Lift source', 'Main rotor, variable pitch'], ['Span / mass', '2.8 m rotor · 6.5 kg'], ['Endurance', '30–90 min'], ['Hover', 'Excellent'], ['Typical use', 'Heavy payload, LiDAR, agriculture']]
  },
  vtol: {
    n: 'Hybrid VTOL', f: vtol,
    d: 'Takes off and lands vertically on four lift rotors, then tilts to wing-borne cruise on a pusher propeller — the advantages of both concepts in one airframe.',
    rows: [['Lift source', 'Rotors for take-off, wing for cruise'], ['Span / mass', '5.0 m · 6.0 kg'], ['Endurance', '1–3 hours'], ['Hover', 'Yes, rotor phase'], ['Typical use', 'Pipeline patrol, medical delivery']]
  }
};
const S1 = makeStage('c1', { el: .28 });
tabs($('#tabs'), Object.keys(TYPES), k => TYPES[k].n, k => {
  const t = TYPES[k];
  S1.set(t.f);
  const inf = S1.wrap.querySelector('.info');
  if (inf) inf.hidden = true;
  $('#tscale').textContent = `${t.n.toLowerCase()} · ${t.rows[1][1].split('·')[0].trim()}`;
  $('#tn').textContent = t.n;
  $('#td').textContent = t.d;
  $('#tl').innerHTML = t.rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}, 'multi');

/* ============================================================
   2) Anatomy — exploded view + part list
   ============================================================ */
const EXPLODE = { fc: 1.0, gps: 1.85, battery: -1.0, prop: .62, motor: .3, esc: .24, gimbal: -.42, gear: -.62 };
const S2 = makeStage('c2', { el: .26, az: .8 });
S2.set(quad);
S2.ex = 0; S2.exT = 0; S2.exLast = -1;

const EXPLODE_KEYS = ['frame', 'motor', 'prop', 'esc', 'fc', 'battery', 'gps', 'gimbal', 'gear'];
$('#plist').innerHTML = EXPLODE_KEYS.map(k => `<button type="button" data-p="${k}">${PARTS[k].n}</button>`).join('');

function selectPart(key, fromPick) {
  S2.sel = key;
  outline(S2, key);
  $$('#plist button').forEach(b => b.classList.toggle('on', b.dataset.p === key));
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
});
S2.tick = dt => {
  if (!S2.obj) return;
  S2.ex += (S2.exT - S2.ex) * Math.min(1, dt * 8);
  (S2.obj.userData.groups || []).forEach(o => {
    o.position.y = o.userData.baseY + (EXPLODE[o.userData.part] || 0) * S2.ex;
  });
  if (S2.sel && Math.abs(S2.ex - S2.exLast) > .002) {
    S2.exLast = S2.ex;
    outline(S2, S2.sel);
    if (!S2.wrap.querySelector('.info').hidden) showInfo(S2, S2.sel);
  }
};
selectPart('fc', false);

/* ============================================================
   3) Motion lab — one simulation per airframe class
   ============================================================ */
const SIMS = {
  quad: {
    bars: ['M1 front right', 'M2 front left', 'M3 rear left', 'M4 rear right'],
    items: {
      hover: { n: 'Hover', d: 'Total thrust equals weight (T = W). Net force is zero, so altitude stays constant and all four rotors sit at the same RPM.', v: { t: .5, p: 0, r: 0, y: 0 } },
      climb: { n: 'Climb', d: 'All four motors speed up together. Thrust exceeds weight and the net upward force accelerates the aircraft up.', v: { t: .76, p: 0, r: 0, y: 0 } },
      descend: { n: 'Descend', d: 'All motors slow down. Weight exceeds thrust, so the aircraft sinks. Descent near its own downwash is the least stable phase.', v: { t: .3, p: 0, r: 0, y: 0 } },
      pitch: { n: 'Pitch forward', d: 'Rear motors speed up and front motors slow down. The nose drops, the thrust vector tilts forward and the aircraft accelerates forward.', v: { t: .6, p: .34, r: 0, y: 0 } },
      roll: { n: 'Roll right', d: 'Left motors speed up and right motors slow down. The body rolls right and the thrust vector tilts sideways.', v: { t: .58, p: 0, r: .32, y: 0 } },
      yaw: { n: 'Yaw', d: 'The two counter-clockwise motors speed up and the two clockwise motors slow down. Net reaction torque turns the body about the vertical axis.', v: { t: .58, p: 0, r: 0, y: .55 } }
    }
  },
  plane: {
    bars: ['Throttle', 'Aileron', 'Elevator', 'Rudder'],
    items: {
      cruise: { n: 'Cruise', d: 'Thrust balances drag, the wing carries the weight and the tail holds the attitude. This is the most efficient state of the flight.', v: { thr: .58, p: .03, r: 0, y: 0 } },
      climb: { n: 'Climb', d: 'Throttle rises and the elevator pulls the nose up. The wing angle of attack grows, so lift rises above weight and the aircraft climbs.', v: { thr: .82, p: .3, r: 0, y: 0 } },
      descent: { n: 'Descent', d: 'Throttle falls and the elevator lowers the nose. Lift drops below weight and the aircraft loses altitude with speed.', v: { thr: .34, p: -.24, r: 0, y: 0 } },
      roll: { n: 'Roll right', d: 'The ailerons move in opposite directions: one raises, one lowers. The wing rolls and the lift vector tilts, so the aircraft also starts to turn.', v: { thr: .62, p: .04, r: .5, y: 0 } },
      turn: { n: 'Banked turn', d: 'Roll and rudder work together. The bank tilts the lift vector, its horizontal part turns the aircraft, and the elevator holds the nose level.', v: { thr: .68, p: .06, r: .45, y: .4 } },
      slow: { n: 'Slow flight', d: 'Throttle is low and the nose is high. The wing works at a large angle of attack close to stall, so lift is high but drag grows fast.', v: { thr: .32, p: .22, r: 0, y: 0 } }
    }
  },
  heli: {
    bars: ['Collective', 'Cyclic pitch', 'Cyclic roll', 'Pedal'],
    items: {
      hover: { n: 'Hover', d: 'Collective pitch is set so the main rotor thrust equals the weight. The tail rotor cancels main-rotor torque, so the heading holds.', v: { thr: .5, p: 0, r: 0, y: 0 } },
      climb: { n: 'Climb', d: 'Collective pitch and throttle rise. The main rotor pushes more air down, thrust exceeds weight and the aircraft climbs vertically.', v: { thr: .74, p: 0, r: 0, y: 0 } },
      descend: { n: 'Descend', d: 'Collective pitch falls. Thrust is less than weight and the helicopter sinks. Fast descent through its own downwash causes vortex-ring state.', v: { thr: .3, p: 0, r: 0, y: 0 } },
      pitch: { n: 'Cyclic forward', d: 'The swashplate tilts forward. Blade pitch changes through each rotation, the disc tilts and the thrust vector pulls the aircraft forward.', v: { thr: .56, p: .3, r: 0, y: 0 } },
      roll: { n: 'Cyclic right', d: 'The swashplate tilts right. The disc tilts right, the thrust vector leans sideways and the helicopter accelerates to the right.', v: { thr: .56, p: 0, r: .3, y: 0 } },
      yaw: { n: 'Pedal yaw', d: 'Tail-rotor pitch changes. Its sideways thrust turns the nose while the main rotor keeps the aircraft in the air.', v: { thr: .56, p: 0, r: 0, y: .55 } }
    }
  },
  vtol: {
    bars: ['Lift rotors', 'Pusher'],
    items: {
      hover: { n: 'Hover (rotor phase)', d: 'Four lift rotors point up and carry the full weight. The wing gives no lift because airspeed is zero.', v: { thr: .58, trans: 0 } },
      transition: { n: 'Transition', d: 'The lift rotors tilt forward while the pusher accelerates the aircraft. The wing takes over the lift as airspeed rises.', v: { thr: .74, trans: .5 } },
      cruise: { n: 'Wing-borne cruise', d: 'The lift rotors stop and tilt fully forward. The wing carries the weight and the pusher only has to beat drag, so endurance is high.', v: { thr: .6, trans: 1 } },
      climb: { n: 'Vertical climb', d: 'Lift rotors stay vertical and increase thrust. This is used for take-off, obstacle clearance and landing.', v: { thr: .82, trans: .1 } },
      descend: { n: 'Landing approach', d: 'Thrust falls and the aircraft descends. Near the ground the rotors re-enter the hover phase for a soft touchdown.', v: { thr: .32, trans: .05 } }
    }
  }
};
const CLS = { quad, plane, heli, vtol };
const S3 = makeStage('c3', { auto: false, az: .55, el: .24 });
let cls = 'quad', man = 'hover', st = {};

function buildBars() {
  $('#bars').innerHTML = SIMS[cls].bars.map(n => `<div class="bar"><span>${n}</span><i><u></u></i><em>0%</em></div>`).join('');
}
function setManeuver(k) {
  man = k;
  const m = SIMS[cls].items[k];
  $$('#mtabs button').forEach(b => b.classList.toggle('on', b.dataset.k === k));
  $('#mn').textContent = m.n;
  $('#md').textContent = m.d;
}
function loadClass(c) {
  cls = c;
  $('#mscale').textContent = CLASS_NAME[c].toLowerCase();
  S3.set(CLS[c]);
  st = { thr: .5, p: 0, r: 0, y: 0, trans: 0 };
  $('#mtabs').innerHTML = Object.keys(SIMS[c].items).map(k => `<button type="button" data-k="${k}">${SIMS[c].items[k].n}</button>`).join('');
  buildBars();
  setManeuver(Object.keys(SIMS[c].items)[0]);
}
$('#mtabs').addEventListener('click', e => {
  const b = e.target.closest('button[data-k]');
  if (b) setManeuver(b.dataset.k);
});
const CLASS_NAME = { quad: 'Multirotor', plane: 'Fixed-wing', heli: 'Single-rotor', vtol: 'Hybrid VTOL' };
tabs($('#classtabs'), Object.keys(SIMS), k => CLASS_NAME[k], loadClass, 'quad');

S3.tick = dt => {
  const o = S3.obj;
  if (!o || !o.userData) return;
  const m = SIMS[cls].items[man], k = Math.min(1, dt * 4), bars = $('#bars').children;
  for (const key in m.v) st[key] += (m.v[key] - st[key]) * Math.min(1, dt * 2.6);

  const push = vals => vals.forEach((v, i) => {
    if (!bars[i]) return;
    const p = Math.round(clamp(v, 0, 1) * 100);
    bars[i].querySelector('u').style.width = p + '%';
    bars[i].querySelector('em').textContent = p + '%';
  });
  const s = st;

  if (cls === 'quad') {
    const vals = [
      s.thr - s.p * .8 - s.r * .8 + s.y * .8,
      s.thr - s.p * .8 + s.r * .8 - s.y * .8,
      s.thr + s.p * .8 + s.r * .8 + s.y * .8,
      s.thr + s.p * .8 - s.r * .8 - s.y * .8
    ];
    (o.userData.pr || []).forEach((pm, i) => { pm.rotation.y += (i % 2 ? -1 : 1) * (.25 + vals[i]) * 70 * dt; });
    o.rotation.x += (-s.p * .45 - o.rotation.x) * k;
    o.rotation.z += (-s.r * .45 - o.rotation.z) * k;
    o.rotation.y += s.y * 1.8 * dt;
    o.position.y += ((s.thr - .5) * 2.6 - o.position.y) * Math.min(1, dt * 3);
    push(vals);
  } else if (cls === 'plane') {
    o.rotation.x += (-s.p * .7 - o.rotation.x) * k;
    o.rotation.z += (-s.r * .85 - o.rotation.z) * k;
    o.rotation.y -= s.y * .9 * dt;
    o.position.y += ((s.thr - .55) * 1.6 - o.position.y) * Math.min(1, dt * 2);
    (o.userData.spin || []).forEach(([pg, ax, v]) => { pg.rotation[ax] += v * dt * (.3 + s.thr); });
    const c = o.userData.ctrl;
    if (c) {
      c.ailR.rotation.x = (s.r * .45 - c.ailR.rotation.x) * k;
      c.ailL.rotation.x = (-s.r * .45 - c.ailL.rotation.x) * k;
      c.elv.rotation.x = (s.p * .45 - c.elv.rotation.x) * k;
      c.rud.rotation.y = (s.y * .45 - c.rud.rotation.y) * k;
    }
    push([s.thr, .5 + s.r * .5, .5 + s.p * .5, .5 + s.y * .5]);
  } else if (cls === 'heli') {
    (o.userData.spin || []).forEach(([pg, ax, v]) => { pg.rotation[ax] += v * dt * (.4 + s.thr); });
    o.rotation.x += (-s.p * .4 - o.rotation.x) * k;
    o.rotation.z += (-s.r * .4 - o.rotation.z) * k;
    o.rotation.y += s.y * 1.6 * dt;
    o.position.y += ((s.thr - .5) * 2.4 - o.position.y) * Math.min(1, dt * 3);
    const c = o.userData.ctrl;
    if (c) {
      c.tilt.rotation.x += (s.p * .22 - c.tilt.rotation.x) * k;
      c.tilt.rotation.z += (-s.r * .22 - c.tilt.rotation.z) * k;
      c.swash.rotation.x += (s.p * .4 - c.swash.rotation.x) * k;
      c.swash.rotation.z += (-s.r * .4 - c.swash.rotation.z) * k;
    }
    push([s.thr, .5 + s.p * .5, .5 + s.r * .5, .5 + s.y * .5]);
  } else if (cls === 'vtol') {
    (o.userData.spin || []).forEach(([pg, ax, v]) => { pg.rotation[ax] += v * dt * (.3 + s.thr * .8); });
    (o.userData.tilt || []).forEach(t => {
      t.g.rotation.x = s.trans * PI / 2;
      t.pm.rotation.y += t.dir * (.5 + s.thr) * 70 * dt;
    });
    o.rotation.x += ((s.trans > .6 ? -.06 : 0) - o.rotation.x) * Math.min(1, dt * 2);
    o.position.y += ((s.thr - .5) * 3 - o.position.y) * Math.min(1, dt * 3);
    push([1 - s.trans * .85, s.trans * s.thr + (1 - s.trans) * .1]);
  }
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
    (Array.isArray(m.material) ? m.material : [m.material]).forEach(x => { if ('wireframe' in x) x.wireframe = OPT.wire; });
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
  if (act === 'full') {
    wrap.classList.toggle('is-full');
    document.body.classList.toggle('locked', $$('.is-full').length > 0);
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
  $('#cnt').textContent = `${String(cs + 1).padStart(2, '0')} / ${String(secs.length).padStart(2, '0')}`;
  $('#pg').style.width = ((cs + 1) / secs.length * 100) + '%';
  $$('.links a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + secs[cs].id));
}), { rootMargin: '-45% 0px -45% 0px' });
secs.forEach(s => io.observe(s));

addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    $$('.is-full').forEach(w => w.classList.remove('is-full'));
    document.body.classList.remove('locked');
    return;
  }
  if (/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)) return;
  const n = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1 }[e.key];
  if (!n) return;
  e.preventDefault();
  secs[clamp(cs + n, 0, secs.length - 1)].scrollIntoView({ behavior: 'smooth' });
});
