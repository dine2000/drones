/* ============================================================
   models.js — drone geometry library + part metadata
   1 world unit ≈ 0.5 m on the quadcopter (prop-tip to prop-tip 0.6 m)
   ============================================================ */
const PI = Math.PI;
const C = {
  carbon: 0x161d24, slate: 0x2c4152, steel: 0x9cafbd, sand: 0x9aa9b6,
  pcb: 0x1a4f4a, acc: 0x3cc8f2, black: 0x0c1217, glass: 0x081018
};
const M  = (c, o) => new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(c).convertSRGBToLinear(), roughness: .55, metalness: .25, envMapIntensity: .12 }, o));
const MT = c => M(c, { metalness: .9, roughness: .3, envMapIntensity: .6 });
const LED = c => M(c, { emissive: new THREE.Color(c).convertSRGBToLinear(), emissiveIntensity: 2.2, color: 0x0a0f13 });
const add = (p, g, m, pos = [0, 0, 0], rot) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(...pos);
  if (rot) o.rotation.set(...rot);
  p.add(o);
  return o;
};
const B  = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const Y  = (r, h, s = 32) => new THREE.CylinderGeometry(r, r, h, s);
const SP = (r, s = 24) => new THREE.SphereGeometry(r, s, Math.max(8, s / 2 | 0));
const wrap = (p, ax, pos) => {
  const w = new THREE.Group();
  w.rotation[ax] = PI / 2;
  w.position.set(...pos);
  w.add(p);
  return w;
};
const lathe = a => {
  const g = new THREE.LatheGeometry(a.map(([r, y]) => new THREE.Vector2(r, y)), 48);
  g.rotateX(PI / 2);
  return g;
};

/* ---------- part catalogue: name, spec, category, importance, why it matters ---------- */
const PARTS = {
  frame: { n: 'Carbon fibre frame', spec: '3K carbon plate · 4 mm arms', cat: 'Structure', imp: 5,
    r: 'Carries every load path. It must stay stiff, so the flight controller sees the true body motion and the motors waste no thrust.' },
  motor: { n: 'Brushless motor', spec: '2212 · 920 KV · 3S–4S', cat: 'Propulsion', imp: 5,
    r: 'Turns electrical power into torque and RPM. Motor KV and propeller size must match, or the ESC overheats and thrust drops.' },
  prop: { n: 'Propeller', spec: '10 × 4.5 in · fixed pitch', cat: 'Propulsion', imp: 5,
    r: 'Makes thrust from rotor torque. Diameter sets efficiency and pitch sets speed. A chipped blade causes vibration that corrupts gyro data.' },
  esc: { n: 'Electronic speed controller', spec: '30 A · DShot600', cat: 'Propulsion', imp: 4,
    r: 'Switches battery DC into three motor phases, thousands of times per second. It sets the motor response rate and is a common failure point.' },
  fc: { n: 'Flight controller + IMU', spec: 'F4 MCU · dual gyro · 8 kHz loop', cat: 'Control', imp: 5,
    r: 'Reads gyro, accelerometer and barometer, estimates attitude, runs the PID loops and commands every ESC. Without it the aircraft cannot stabilise itself.' },
  battery: { n: 'LiPo battery', spec: '4S · 5000 mAh · 30C', cat: 'Power', imp: 5,
    r: 'The energy store and the heaviest single item. Cell count sets voltage and RPM; capacity and C-rating set endurance and peak current. Never go below 3.5 V per cell.' },
  gps: { n: 'GNSS + compass', spec: 'M9N GPS · IST8310 magnetometer', cat: 'Navigation', imp: 3,
    r: 'Gives absolute position and heading. It enables position hold, waypoints and return-to-home, but works only outdoors with a clear sky view.' },
  gimbal: { n: 'Camera gimbal', spec: '3-axis · 4K sensor', cat: 'Payload', imp: 3,
    r: 'Keeps the camera steady while the frame rolls and pitches. It isolates the image from vibration, so the footage stays usable.' },
  gear: { n: 'Landing gear', spec: 'Carbon skids', cat: 'Structure', imp: 2,
    r: 'Absorbs the touchdown load and keeps the gimbal clear of the ground. It also sets ground clearance for take-off.' },
  wing: { n: 'Main wing', spec: 'NACA 2412 · 2.9 m span', cat: 'Lift', imp: 5,
    r: 'Generates lift from forward airspeed. The aerofoil, area and angle of attack decide how slow the aircraft can fly before stall.' },
  fuselage: { n: 'Fuselage', spec: 'Composite monocoque', cat: 'Structure', imp: 3,
    r: 'Holds the payload, avionics and battery. Its shape sets drag and its stiffness carries the wing and tail loads.' },
  tail: { n: 'Tail surfaces', spec: 'Fin + stabiliser + elevator', cat: 'Control', imp: 4,
    r: 'The stabiliser holds pitch and the fin holds yaw. Their control surfaces make the aircraft stable in a straight line and steerable in turns.' },
  servo: { n: 'Control servo', spec: 'Digital · 12 g · 0.10 s/60°', cat: 'Control', imp: 4,
    r: 'Turns a PWM pulse into a precise surface angle. Servo torque must beat the aerodynamic hinge moment at the highest speed.' },
  rotor: { n: 'Main rotor', spec: '2.8 m · collective + cyclic', cat: 'Lift', imp: 5,
    r: 'Lifts the aircraft and steers it. Collective changes blade pitch together for lift; cyclic changes pitch through the rotation to tilt the thrust vector.' },
  swash: { n: 'Swashplate', spec: '3-servo · 120° layout', cat: 'Control', imp: 4,
    r: 'Turns three servo inputs into collective and cyclic blade pitch. Any free play here becomes a wobble in flight.' },
  tailrotor: { n: 'Tail rotor', spec: '0.5 m · fixed pitch', cat: 'Control', imp: 4,
    r: 'Cancels main-rotor torque and sets the heading. Without it the fuselage would spin the opposite way to the blades.' },
  boom: { n: 'Tail boom', spec: 'Carbon tube · 2.2 m', cat: 'Structure', imp: 2,
    r: 'Moves the tail rotor away from the main disc so the two airflows do not interfere, and carries the tail load in bending.' },
  liftrotor: { n: 'Lift rotor', spec: 'Four · 1.2 m total disc', cat: 'Lift', imp: 4,
    r: 'Gives vertical thrust for take-off and landing, where the wing cannot. It works only in the hover phase and then stops.' },
  pusher: { n: 'Pusher propeller', spec: '9 in · forward thrust', cat: 'Propulsion', imp: 3,
    r: 'Drives the aircraft in wing-borne cruise, where the wing carries the weight and the propeller only overcomes drag.' },
  skid: { n: 'Landing skids', spec: 'Aluminium tube', cat: 'Structure', imp: 2,
    r: 'Absorbs the landing load and protects the tail rotor from ground strikes.' }
};

/* attach the nearest tagged group key to every mesh under it */
/* every tagged group keeps its rest position, so the explode slider can move it */
function groupParts(root) {
  const groups = [];
  root.traverse(o => {
    if (o.isGroup && o.userData.part) {
      o.userData.base = o.position.clone();
      groups.push(o);
    }
  });
  root.userData.groups = groups;
  return root;
}

function tagParts(root) {
  root.traverse(m => {
    if (!m.isMesh) return;
    let p = m.parent, key = null;
    while (p) { if (p.userData && p.userData.part) { key = p.userData.part; break; } p = p.parent; }
    if (key) m.userData.part = key;
  });
  return root;
}

/* ---------- propeller: twisted, tapered blade pair ---------- */
function blade(R, cs) {
  const n = 12, s = new THREE.Shape(), t = i => .12 + .88 * i / n,
    c = u => cs * (.2 * Math.sin(PI * Math.pow(u, .75)) + .05);
  s.moveTo(t(0) * R, c(t(0)) * .65);
  for (let i = 1; i <= n; i++) s.lineTo(t(i) * R, c(t(i)) * .65);
  for (let i = n; i >= 0; i--) s.lineTo(t(i) * R, -c(t(i)) * .35);
  const g = new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: false });
  g.rotateX(-PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i),
      f = .5 - .45 * x / R, co = Math.cos(f), si = Math.sin(f);
    p.setY(i, y * co - z * si);
    p.setZ(i, y * si + z * co);
  }
  g.computeVertexNormals();
  return g;
}
function prop(R, dir = 1, cs = 1) {
  const g = new THREE.Group(), m = M(C.sand, { roughness: .5, metalness: .1, side: 2 }), bg = blade(R, cs);
  [0, PI].forEach(a => { const b = add(g, bg, m); b.rotation.y = a; b.scale.z = dir; });
  add(g, Y(.1, .07), MT(C.steel), [0, .02, 0]);
  add(g, new THREE.ConeGeometry(.09, .12, 32), MT(C.steel), [0, .1, 0]);
  const disc = add(g, new THREE.CircleGeometry(R, 64), M(C.acc, { transparent: true, opacity: .07, side: 2, depthWrite: false }), [0, .01, 0], [-PI / 2, 0, 0]);
  disc.raycast = () => {};
  g.userData.disc = disc;
  return g;
}

/* half wing, NACA section, taper and sweep (span +x, leading edge +z) */
function foil(c, t, span, taper, sweep) {
  const s = new THREE.Shape(), N = 24,
    f = x => 5 * t * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1015 * x ** 4);
  for (let i = 0; i <= N; i++) { const x = i / N; i ? s.lineTo(x * c, f(x) * c) : s.moveTo(0, 0); }
  for (let i = N - 1; i > 0; i--) { const x = i / N; s.lineTo(x * c, -f(x) * c * .7); }
  const g = new THREE.ExtrudeGeometry(s, { depth: span, bevelEnabled: false });
  g.rotateY(PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) / span, k = 1 - (1 - taper) * u;
    p.setZ(i, -.25 * c + (p.getZ(i) + .25 * c) * k - sweep * u);
    p.setY(i, p.getY(i) * k);
  }
  g.computeVertexNormals();
  return g;
}
function fin(l, h, sw, w) {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.lineTo(l, 0); s.lineTo(l - sw, h); s.lineTo(l * .3, h);
  const g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false });
  g.rotateY(PI / 2);
  g.translate(-w / 2, 0, 0);
  return g;
}
function armGeo(L) {
  const s = new THREE.Shape();
  s.moveTo(0, -.2); s.lineTo(L, -.11); s.lineTo(L, .11); s.lineTo(0, .2);
  const g = new THREE.ExtrudeGeometry(s, { depth: .07, bevelEnabled: false });
  g.rotateX(-PI / 2);
  g.translate(0, -.035, 0);
  return g;
}

/* ============================================================
   QUADCOPTER — front is −z
   ============================================================ */
function quad() {
  const g = new THREE.Group(), spin = [], pr = [], wash = [], L = 2.25, groups = [];
  const cf = () => M(C.carbon, { roughness: .68, metalness: .12 });
  const mk = (key, x, y, z, parent) => {
    const o = new THREE.Group();
    o.userData.part = key;
    o.userData.baseY = y;
    o.userData.base = new THREE.Vector3(x, y, z);
    o.position.set(x, y, z);
    (parent || g).add(o);
    groups.push(o);
    return o;
  };

  const fr = new THREE.Group(); fr.userData.part = 'frame'; g.add(fr);
  add(fr, Y(1.02, .05, 8), cf(), [0, .06, 0], [0, PI / 8, 0]);
  add(fr, Y(1.0, .04, 8), cf(), [0, -.03, 0], [0, PI / 8, 0]);
  [[.44, .44], [.44, -.44], [-.44, .44], [-.44, -.44]].forEach(([x, z]) => {
    add(fr, Y(.035, .2, 16), MT(C.steel), [x, .12, z]);
    add(fr, Y(.07, .03, 16), M(C.black), [x, .235, z]);
  });
  add(fr, Y(.018, .6, 12), MT(C.steel), [0, .55, -.35]);

  /* fasteners, pads and antennas */
  [[.62, .62], [.62, -.62], [-.62, .62], [-.62, -.62]].forEach(([x, z]) => add(fr, Y(.045, .028, 10), MT(C.steel), [x, .10, z]));
  [[-.3, .3], [.3, .3], [-.3, -.3], [.3, -.3]].forEach(([x, z]) => add(fr, Y(.05, .03, 12), M(0x18222a, { roughness: .95 }), [x, -.06, z]));
  add(fr, Y(.012, .5, 8), M(C.black), [.34, .32, .42], [.35, 0, .12]);
  add(fr, SP(.022, 10), LED(C.sand), [.42, .56, .30]);
  add(fr, Y(.014, .34, 8), M(C.black), [-.3, .28, -.46], [-.3, 0, -.1]);

  const ag = armGeo(L);
  for (let i = 0; i < 4; i++) {
    const dir = i % 2 ? -1 : 1, a = new THREE.Group();
    a.rotation.y = PI / 4 + i * PI / 2;
    g.add(a);
    a.userData.part = 'frame';
    add(a, ag, cf());
    add(a, Y(.26, .045, 40), cf(), [L, .035, 0]);
    add(a, B(L * .3, .025, .06), M(C.black), [L * .72, .09, 0]);

    const es = mk('esc', L * .55, .1, 0, a);
    add(es, B(.6, .08, .22), M(C.black, { roughness: .85 }));
    add(es, B(.34, .085, .23), M(C.sand, { roughness: .7 }), [.06, .005, 0]);

    const mo = mk('motor', L, .115, 0, a);
    add(mo, Y(.15, .1), M(C.black), [0, .02, 0]);
    add(mo, Y(.21, .2, 48), MT(C.steel), [0, .17, 0]);
    add(mo, Y(.215, .04, 48), M(C.acc, { metalness: .8, roughness: .3 }), [0, .28, 0]);
    add(mo, Y(.05, .07, 6), M(C.black), [0, .34, 0]);
    for (let v = 0; v < 8; v++) {
      const ang = v / 8 * PI * 2;
      add(mo, B(.03, .11, .022), M(C.black), [Math.cos(ang) * .203, .17, Math.sin(ang) * .203], [0, -ang, 0]);
    }
    add(a, new THREE.CylinderGeometry(.014, .014, .52, 6), M(C.black), [L * .78, .18, .07], [0, 0, PI / 2]);

    const pg = mk('prop', L, .5, 0, a), pm = prop(1.05, dir);
    pg.add(pm); pr.push(pm); spin.push([pm, 'y', dir * 50]);
    const wsh = add(a, new THREE.RingGeometry(.3, .95, 40), M(C.acc, { transparent: true, opacity: .1, side: 2, depthWrite: false }), [L, .13, 0], [-PI / 2, 0, 0]);
    wsh.renderOrder = 4; wsh.raycast = () => {}; wash.push(wsh);
    add(a, SP(.04, 12), LED(i < 2 ? C.acc : C.sand), [L * .86, .09, .2 * (i % 2 ? -1 : 1)]);
  }

  const bt = mk('battery', 0, -.19, 0);
  add(bt, B(1.3, .28, .56), M(0x1d2f3d, { roughness: .72, metalness: .1 }));
  add(bt, B(.62, .29, .57), M(C.sand, { roughness: .6 }));
  [-.42, .42].forEach(x => add(bt, B(.1, .32, .6), M(C.black, { roughness: .8 }), [x, 0, 0]));
  add(bt, B(.18, .12, .16), M(C.sand), [.72, 0, 0]);
  add(bt, B(.9, .03, .6), M(C.black, { roughness: .85 }), [0, .16, 0]);
  add(bt, B(.3, .02, .1), M(C.acc, { roughness: .5 }), [0, .17, .2]);
  add(bt, new THREE.CylinderGeometry(.02, .02, .5, 8), M(C.black), [-.6, -.06, .16], [0, 0, PI / 2.2]);

  const fc = mk('fc', 0, .31, 0);
  add(fc, B(.9, .04, .9), M(C.pcb, { roughness: .5, metalness: .1 }));
  add(fc, B(.26, .06, .26), M(C.black), [.12, .04, .05]);
  add(fc, B(.11, .05, .11), M(C.sand), [-.22, .04, .18]);
  add(fc, B(.6, .07, .07), M(C.black), [0, .05, -.34]);
  add(fc, B(.2, .08, .14), MT(C.steel), [0, .05, .42]);
  add(fc, SP(.025, 12), LED(C.acc), [-.35, .04, -.3]);
  add(fc, B(.05, .03, .16), M(C.sand), [-.18, .045, -.28]);
  add(fc, B(.28, .02, .05), M(C.black), [.14, .045, -.34]);

  const gp = mk('gps', 0, .87, -.35);
  add(gp, Y(.28, .05, 48), M(C.black));
  add(gp, Y(.24, .025, 48), M(C.sand, { roughness: .6 }), [0, .04, 0]);
  add(gp, Y(.05, .03, 24), M(C.black), [0, .055, 0]);

  const gm = mk('gimbal', 0, -.28, -.9);
  add(gm, B(.3, .07, .26), M(C.black));
  add(gm, SP(.14, 32), cf(), [0, -.16, -.02]);
  add(gm, Y(.09, .15), M(C.glass, { metalness: 1, roughness: .06 }), [0, -.17, -.16], [PI / 2, 0, 0]);
  add(gm, Y(.11, .03), M(C.sand), [0, -.17, -.1], [PI / 2, 0, 0]);
  add(gm, Y(.065, .02), M(C.acc, { metalness: .9, roughness: .2 }), [0, -.17, -.17], [PI / 2, 0, 0]);
  add(gm, B(.12, .1, .06), M(C.black), [0, -.26, .1]);

  const lg = mk('gear', 0, -.62, 0);
  [-1, 1].forEach(s => {
    add(lg, Y(.03, 1.3), MT(C.steel), [0, -.2, .55 * s], [0, 0, PI / 2]);
    [-1, 1].forEach(t => add(lg, Y(.03, .8), MT(C.steel), [.6 * t, -.55, .55 * s]));
  });

  g.userData = { spin, pr, wash, groups, gim: gm };
  return groupParts(tagParts(g));
}

/* ============================================================
   FIXED-WING — nose is +z
   ============================================================ */
function plane() {
  const g = new THREE.Group(), ctrl = {}, spin = [];
  const body = M(C.slate, { roughness: .34, metalness: .45 }),
    wm = M(C.sand, { roughness: .45, side: 2 }),
    ac = M(C.acc, { roughness: .4, metalness: .5 });

  const fus = new THREE.Group(); fus.userData.part = 'fuselage'; g.add(fus);
  add(fus, lathe([[0, 2], [.1, 1.96], [.21, 1.8], [.29, 1.4], [.32, .5], [.3, -.5], [.2, -1.5], [.09, -2.3], [.03, -2.6]]), body);
  add(fus, new THREE.SphereGeometry(.3, 32, 16, 0, 2 * PI, 0, PI / 2), M(C.glass, { metalness: 1, roughness: .08 }), [0, .2, .7]).scale.set(1, .8, 2.2);

  const pr = new THREE.Group(); pr.userData.part = 'prop'; g.add(pr);
  add(pr, new THREE.ConeGeometry(.13, .3, 24), M(C.sand), [0, 0, 2.05], [PI / 2, 0, 0]);
  const pm = prop(.8, 1, .9);
  pr.add(wrap(pm, 'x', [0, 0, 2.15]));
  spin.push([pm, 'y', 60]);

  const wg = new THREE.Group(); wg.userData.part = 'wing'; g.add(wg);
  const w = foil(1.15, .1, 2.9, .55, .35);
  [1, -1].forEach(s => {
    const half = new THREE.Group(); half.scale.x = s; wg.add(half);
    add(half, w, wm, [0, .05, .75]);
    const ap = new THREE.Group(); ap.position.set(2.12, .05, -.28); half.add(ap);
    ctrl[s > 0 ? 'ailR' : 'ailL'] = ap;
    add(ap, B(.95, .03, .18), ac);
    add(half, SP(.04, 12), LED(s > 0 ? C.acc : C.sand), [2.88, .05, .05]);
  });

  const tg = new THREE.Group(); tg.userData.part = 'tail'; g.add(tg);
  add(tg, fin(.8, .8, .25, .05), wm, [0, .2, -1.4]);
  add(tg, B(1.9, .035, .42), wm, [0, .05, -1.9]);
  const ep = new THREE.Group(); ep.position.set(0, .05, -2.08); tg.add(ep); ctrl.elv = ep;
  add(ep, B(1.84, .03, .16), ac);
  const rp = new THREE.Group(); rp.position.set(0, .43, -2.05); tg.add(rp); ctrl.rud = rp;
  add(rp, B(.032, .72, .16), ac);

  const lg = new THREE.Group(); lg.userData.part = 'gear'; g.add(lg);
  [-1, 1].forEach(s => {
    add(lg, Y(.03, .5), MT(C.steel), [.6 * s, -.3, .35], [0, 0, .45 * s]);
    add(lg, Y(.02, .32), MT(C.steel), [.78 * s, -.47, .35], [0, 0, PI / 2]);
    add(lg, SP(.12, 20), M(C.black), [.95 * s, -.5, .35]).scale.y = .35;
  });
  add(lg, Y(.025, .35), MT(C.steel), [0, -.36, 1.6]);
  add(lg, SP(.1, 20), M(C.black), [0, -.55, 1.6]).scale.y = .35;

  /* air data probe, antennas and service hatches */
  add(fus, Y(.012, .4, 8), MT(C.steel), [.14, -.12, 1.92], [PI / 2, 0, 0]);
  add(fus, B(.05, .09, .2), M(C.black), [.1, -.25, -.9]);
  add(fus, B(.05, .09, .2), M(C.black), [-.16, -.24, -1.5]);
  add(fus, B(.2, .04, .28), M(C.sand, { roughness: .6 }), [-.2, .29, .35], [0, 0, .1]);
  add(fus, B(.3, .02, .5), M(C.black), [0, -.26, .1]);
  add(wg, B(.14, .04, .22), M(C.black), [1.15, .12, .68]);
  add(wg, B(.14, .04, .22), M(C.black), [-1.15, .12, .68]);

  g.userData = { spin, ctrl, wing: wg };
  return groupParts(tagParts(g));
}

/* ============================================================
   SINGLE-ROTOR HELICOPTER — nose is +z
   ============================================================ */
function heli() {
  const g = new THREE.Group(), ctrl = {}, spin = [];
  const body = M(C.slate, { roughness: .35, metalness: .4 }),
    dk = M(C.carbon, { roughness: .5 }), st = MT(C.steel);

  const fus = new THREE.Group(); fus.userData.part = 'fuselage'; g.add(fus);
  add(fus, lathe([[0, 1.3], [.3, 1.2], [.55, .9], [.68, .3], [.7, -.3], [.55, -.9], [.28, -1.4], [.14, -1.8]]), body);
  add(fus, new THREE.SphereGeometry(.66, 32, 16, 0, 2 * PI, 0, PI / 2), M(C.glass, { metalness: 1, roughness: .06 }), [0, .04, .35]).scale.set(1, .85, 1.15);
  add(fus, SP(.4, 24), body, [0, .56, -.35]).scale.set(1, .55, 1.5);
  add(fus, B(.6, .1, .5), dk, [0, -.62, 0]);
  add(fus, Y(.05, .3), st, [0, 1.05, -.3]);
  add(fus, Y(.23, .04, 48), dk, [0, 1.0, -.3]);

  const bm = new THREE.Group(); bm.userData.part = 'boom'; g.add(bm);
  add(bm, new THREE.CylinderGeometry(.045, .1, 2.2, 24), body, [0, .1, -2.65], [-PI / 2, 0, 0]);
  add(bm, B(.08, .35, .5), dk, [0, .12, -1.55]);

  const tg = new THREE.Group(); tg.userData.part = 'tail'; g.add(tg);
  add(tg, fin(.55, .95, .2, .05), body, [0, .1, -3.35]);
  add(tg, B(.9, .035, .22), body, [0, .2, -3.3]);

  add(g, Y(.07, .55), st, [0, 1.12, -.3]);
  const tl = new THREE.Group(); tl.position.set(0, 1.4, -.3); tl.userData.part = 'rotor'; g.add(tl); ctrl.tilt = tl;
  add(tl, Y(.22, .03, 48), M(C.acc, { metalness: .8, roughness: .3 }));
  const spinG = new THREE.Group(); tl.add(spinG); ctrl.rotor = spinG;
  const main = prop(2.55, 1, .6); spinG.add(main); spin.push([main, 'y', 34]);

  const sw = new THREE.Group(); sw.position.set(0, 1.0, -.3); sw.userData.part = 'swash'; g.add(sw); ctrl.swash = sw;
  add(sw, Y(.19, .04, 40), M(C.black));
  add(sw, Y(.16, .03, 40), M(C.sand), [0, .045, 0]);
  add(sw, Y(.08, .1), st);

  const tr = new THREE.Group(); tr.userData.part = 'tailrotor'; g.add(tr);
  const tp = prop(.48, -1, .85);
  tr.add(wrap(tp, 'z', [.14, .45, -3.7]));
  spin.push([tp, 'y', -55]);
  add(tr, Y(.1, .16), st, [.14, .45, -3.7], [0, 0, PI / 2]);

  const sk = new THREE.Group(); sk.userData.part = 'skid'; g.add(sk);
  [-1, 1].forEach(s => {
    add(sk, Y(.035, 2.0), st, [.55 * s, -.95, 0], [PI / 2, 0, 0]);
    [-.45, .45].forEach(z => add(sk, Y(.03, .55), st, [.48 * s, -.68, z], [0, 0, .3 * s]));
    add(sk, SP(.05, 12), M(C.black), [.55 * s, -.95, .98]);
  });

  /* exhaust, rotor linkage, antennas */
  add(fus, new THREE.CylinderGeometry(.06, .08, .34, 16), MT(0x6d7b83), [.2, .42, -1.25], [PI / 2, 0, 0]);
  add(tl, Y(.16, .02, 32), dk, [0, .05, 0]);
  add(tl, Y(.05, .16), st, [.22, -.02, 0], [0, 0, PI / 2]);
  add(tl, Y(.05, .16), st, [-.22, -.02, 0], [0, 0, PI / 2]);
  add(fus, Y(.01, .34, 6), M(C.black), [.3, .8, -.1], [0, 0, .3]);
  add(tg, Y(.01, .5, 6), M(C.black), [0, .75, -3.3]);
  add(fus, B(.16, .12, .1), M(C.sand), [0, -.58, .62]);

  g.userData = { spin, ctrl };
  return groupParts(tagParts(g));
}

/* ============================================================
   HYBRID VTOL — fixed-wing + four tilting lift rotors
   ============================================================ */
function vtol() {
  const g = plane(), tilt = [];
  const bm = M(C.slate, { metalness: .5, roughness: .35 });
  [-1.45, 1.45].forEach(x => {
    add(g, Y(.06, 3.6), bm, [x, -.12, -.2], [PI / 2, 0, 0]);
    [-1.3, 1.3].forEach(z => {
      add(g, SP(.07, 16), bm, [x, -.12, z]);
      const pg = new THREE.Group();
      pg.userData.part = 'liftrotor';
      pg.position.set(x, .06, z);
      g.add(pg);
      add(pg, Y(.11, .22), MT(C.steel));
      add(pg, Y(.115, .03), M(C.acc, { metalness: .8, roughness: .3 }), [0, .1, 0]);
      const dir = x * z > 0 ? 1 : -1, pm = prop(.62, dir);
      pm.position.y = .14;
      pg.add(pm);
      tilt.push({ g: pg, pm, dir });
    });
  });
  g.userData.tilt = tilt;
  return groupParts(tagParts(g));
}
