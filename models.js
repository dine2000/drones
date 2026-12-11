const PI=Math.PI,C={carbon:0x222c34,slate:0x3b5163,steel:0xaab8c4,sand:0xe8d9b5,pcb:0x1f5e57,acc:0x5fb3a6,black:0x10171d,glass:0x0b1620};
const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.45,metalness:.3},o));
const MT=c=>M(c,{metalness:.9,roughness:.28}),LED=c=>M(c,{emissive:c,emissiveIntensity:2.5});
const add=(p,g,m,pos=[0,0,0],rot)=>{const o=new THREE.Mesh(g,m);o.position.set(...pos);if(rot)o.rotation.set(...rot);p.add(o);return o};
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d),Y=(r,h,s=32)=>new THREE.CylinderGeometry(r,r,h,s),SP=(r,s=24)=>new THREE.SphereGeometry(r,s,s/2|0);
const wrap=(p,ax,pos)=>{const w=new THREE.Group();w.rotation[ax]=PI/2;w.position.set(...pos);w.add(p);return w};
const lathe=a=>{const g=new THREE.LatheGeometry(a.map(([r,y])=>new THREE.Vector2(r,y)),48);g.rotateX(PI/2);return g};

/* twisted, tapered airfoil-like propeller blade (rotating CCW seen from above when dir = 1) */
function blade(R,cs){
  const n=12,s=new THREE.Shape(),t=i=>.12+.88*i/n,c=u=>cs*(.2*Math.sin(PI*Math.pow(u,.75))+.05);
  s.moveTo(t(0)*R,c(t(0))*.65);
  for(let i=1;i<=n;i++)s.lineTo(t(i)*R,c(t(i))*.65);
  for(let i=n;i>=0;i--)s.lineTo(t(i)*R,-c(t(i))*.35);
  const g=new THREE.ExtrudeGeometry(s,{depth:.02,bevelEnabled:false});g.rotateX(-PI/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i),f=.5-.45*x/R,co=Math.cos(f),si=Math.sin(f);p.setY(i,y*co-z*si);p.setZ(i,y*si+z*co)}
  g.computeVertexNormals();return g}
function prop(R,dir=1,cs=1){
  const g=new THREE.Group(),m=M(C.sand,{roughness:.5,metalness:.1,side:2}),bg=blade(R,cs);
  [0,PI].forEach(a=>{const b=add(g,bg,m);b.rotation.y=a;b.scale.z=dir});
  add(g,Y(.1,.07),MT(C.steel),[0,.02,0]);add(g,new THREE.ConeGeometry(.09,.12,32),MT(C.steel),[0,.1,0]);
  add(g,new THREE.CircleGeometry(R,64),M(C.acc,{transparent:true,opacity:.07,side:2,depthWrite:false}),[0,.01,0],[-PI/2,0,0]);
  return g}

/* half wing with NACA-style section, taper and sweep (span along +x, leading edge forward = +z) */
function foil(c,t,span,taper,sweep){
  const s=new THREE.Shape(),N=24,f=x=>5*t*(.2969*Math.sqrt(x)-.126*x-.3516*x*x+.2843*x**3-.1015*x**4);
  for(let i=0;i<=N;i++){const x=i/N;i?s.lineTo(x*c,f(x)*c):s.moveTo(0,0)}
  for(let i=N-1;i>0;i--){const x=i/N;s.lineTo(x*c,-f(x)*c*.7)}
  const g=new THREE.ExtrudeGeometry(s,{depth:span,bevelEnabled:false});g.rotateY(PI/2);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){const u=p.getX(i)/span,k=1-(1-taper)*u;p.setZ(i,-.25*c+(p.getZ(i)+.25*c)*k-sweep*u);p.setY(i,p.getY(i)*k)}
  g.computeVertexNormals();return g}
function fin(l,h,sw,w){const s=new THREE.Shape();s.moveTo(0,0);s.lineTo(l,0);s.lineTo(l-sw,h);s.lineTo(l*.3,h);
  const g=new THREE.ExtrudeGeometry(s,{depth:w,bevelEnabled:false});g.rotateY(PI/2);g.translate(-w/2,0,0);return g}
function armGeo(L){const s=new THREE.Shape();s.moveTo(0,-.2);s.lineTo(L,-.11);s.lineTo(L,.11);s.lineTo(0,.2);
  const g=new THREE.ExtrudeGeometry(s,{depth:.07,bevelEnabled:false});g.rotateX(-PI/2);g.translate(0,-.035,0);return g}

/* ---------- Quadcopter (front = -z). Tagged groups are used by the exploded view ---------- */
function quad(){
  const g=new THREE.Group(),P={fc:[],esc:[],motor:[],prop:[],bat:[],gps:[]},spin=[],pr=[],L=2.3;
  const G=(k,x,y,z,par)=>{const o=new THREE.Group();o.position.set(x,y,z);(par||g).add(o);o.userData.b=y;P[k].push(o);return o};
  const cf=()=>M(C.carbon,{roughness:.35,metalness:.5});
  add(g,Y(1.05,.06,8),cf(),[0,0,0],[0,PI/8,0]);
  [[1,1],[1,-1],[-1,1],[-1,-1]].forEach(([a,b])=>{add(g,Y(.04,.2,16),MT(C.steel),[.4*a,.13,.4*b]);add(g,Y(.07,.03,16),M(C.black),[.4*a,.245,.4*b])});
  const fc=G('fc',0,.29,0);
  add(fc,B(.9,.04,.9),M(C.pcb,{roughness:.5,metalness:.1}));
  add(fc,B(.26,.05,.26),M(C.black),[.12,.04,.05]);add(fc,B(.11,.04,.11),M(C.sand),[-.22,.035,.18]);
  add(fc,B(.6,.07,.07),M(C.black),[0,.05,-.34]);add(fc,B(.2,.08,.14),MT(C.steel),[0,.05,.42]);
  [[.3,-.15],[.3,.2],[-.3,-.1]].forEach(([x,z])=>add(fc,Y(.045,.1,16),MT(C.steel),[x,.07,z]));
  add(fc,SP(.025,12),LED(C.acc),[-.35,.04,-.3]);
  const bt=G('bat',0,-.2,0);
  add(bt,B(1.3,.3,.56),M(0x2a3f52,{roughness:.55}));add(bt,B(.6,.31,.57),M(C.sand,{roughness:.6}));
  [-.4,.4].forEach(x=>add(bt,B(.1,.34,.6),M(C.black,{roughness:.8}),[x,0,0]));add(bt,B(.18,.12,.16),M(C.sand),[.72,0,0]);
  add(g,Y(.022,.62,12),MT(C.steel),[0,.4,.62]);
  const gp=G('gps',0,.78,.62);
  add(gp,Y(.3,.06,48),M(C.black));add(gp,Y(.26,.03,48),M(C.sand,{roughness:.6}),[0,.045,0]);add(gp,Y(.05,.035,24),M(C.black),[0,.065,0]);
  [-1,1].forEach(s=>add(g,Y(.012,.55,8),M(C.black),[.3*s,.3,.78],[0,0,-.45*s]));
  add(g,B(.35,.08,.3),M(C.black),[0,-.07,-.8]);add(g,SP(.17,32),cf(),[0,-.22,-.82]);
  add(g,Y(.1,.16),M(C.glass,{metalness:1,roughness:.05}),[0,-.22,-.97],[PI/2,0,0]);add(g,Y(.12,.03),M(C.sand),[0,-.22,-.91],[PI/2,0,0]);
  [-1,1].forEach(s=>{add(g,Y(.03,1.5),MT(C.steel),[0,-.95,.6*s],[0,0,PI/2]);[-1,1].forEach(t=>add(g,Y(.03,.9),MT(C.steel),[.6*t,-.5,.6*s]))});
  const ag=armGeo(L);
  for(let i=0;i<4;i++){const a=new THREE.Group(),d=i%2?-1:1;a.rotation.y=PI/4+i*PI/2;g.add(a);
    add(a,ag,cf());add(a,Y(.3,.045,40),cf(),[L,.035,0]);add(a,B(L*.45,.03,.08),M(C.black),[L*.78,.08,0]);
    const es=G('esc',L*.42,.075,0,a);add(es,B(.6,.08,.22),M(C.black,{roughness:.8}));add(es,B(.34,.085,.23),M(C.sand,{roughness:.7}),[.05,0,0]);add(es,Y(.045,.14,16),MT(C.steel),[-.2,.07,0]);
    const mo=G('motor',L,.07,0,a),vm=M(C.black);
    add(mo,Y(.15,.1),vm,[0,.02,0]);add(mo,Y(.21,.2,48),MT(C.steel),[0,.17,0]);add(mo,Y(.215,.04,48),M(C.acc,{metalness:.8,roughness:.3}),[0,.28,0]);add(mo,Y(.05,.07,6),vm,[0,.34,0]);
    for(let k=0;k<8;k++){const t=k*PI/4;add(mo,B(.04,.1,.03),vm,[.21*Math.cos(t),.15,.21*Math.sin(t)],[0,-t,0])}
    const pg=prop(1.05,d),pp=G('prop',L,.47,0,a);pp.add(pg);pr.push(pg);spin.push([pg,'y',d*45]);
    add(a,SP(.04,12),LED(i<2?C.acc:C.sand),[L*.86,.09,.2*(i%2?-1:1)])}
  g.userData={P,spin,pr};return g}

/* ---------- Fixed-wing (nose = +z) ---------- */
function plane(){
  const g=new THREE.Group(),body=M(C.slate,{roughness:.35,metalness:.4}),wm=M(C.sand,{roughness:.45,side:2}),ac=M(C.acc,{roughness:.4,side:2});
  add(g,lathe([[0,2],[.1,1.96],[.21,1.8],[.29,1.4],[.32,.5],[.3,-.5],[.2,-1.5],[.09,-2.3],[.03,-2.6]]),body);
  add(g,new THREE.SphereGeometry(.3,32,16,0,2*PI,0,PI/2),M(C.glass,{metalness:1,roughness:.08}),[0,.2,.7]).scale.set(1,.8,2.2);
  const w=foil(1.15,.1,2.9,.55,.35),st=foil(.6,.08,.9,.6,.1);
  [1,-1].forEach(s=>{
    add(g,w,wm,[0,.05,.75]).scale.x=s;add(g,st,wm,[0,.06,-1.5]).scale.x=s;
    add(g,B(1,.035,.2),ac,[2.15*s,.05,-.28]);add(g,B(.7,.03,.14),ac,[.5*s,.06,-2.03]);
    add(g,SP(.04,12),LED(s>0?C.acc:C.sand),[2.88*s,.06,.0])});
  add(g,fin(.8,.8,.25,.05),wm,[0,.2,-1.4]);add(g,B(.04,.55,.16),ac,[0,.55,-2.12]);
  const p=prop(.8,1,.9);g.add(wrap(p,'x',[0,0,2.05]));
  g.userData={spin:[[p,'y',70]]};return g}

/* ---------- Single-rotor helicopter (nose = +z) ---------- */
function heli(){
  const g=new THREE.Group(),body=M(C.slate,{roughness:.35,metalness:.4}),dk=M(C.carbon,{roughness:.5}),st=MT(C.steel),sp=[];
  add(g,lathe([[0,1.3],[.3,1.2],[.55,.9],[.68,.3],[.7,-.3],[.55,-.9],[.28,-1.4],[.14,-1.8]]),body);
  add(g,new THREE.SphereGeometry(.66,32,16,0,2*PI,0,PI/2),M(C.glass,{metalness:1,roughness:.06}),[0,.04,.35]).scale.set(1,.9,1.15);
  add(g,SP(.4,24),body,[0,.62,-.3]).scale.set(1,.6,1.5);
  add(g,new THREE.CylinderGeometry(.045,.1,2.2,24),body,[0,.1,-2.8],[-PI/2,0,0]);
  add(g,fin(.55,.9,.15,.05),body,[0,.1,-3.4]);add(g,B(.9,.04,.25),dk,[0,.2,-3.3]);
  add(g,Y(.07,.55),st,[0,1.12,-.3]);add(g,Y(.2,.04),st,[0,1.0,-.3]);add(g,Y(.15,.03),dk,[0,1.05,-.3]);
  [-1,1].forEach(s=>add(g,Y(.012,.3,8),st,[.12*s,1.2,-.3]));add(g,B(.5,.1,.14),dk,[0,1.45,-.3]);
  const R=prop(2.8,1,.7);R.position.set(0,1.51,-.3);g.add(R);sp.push([R,'y',35]);
  const t=prop(.5,-1,.8);g.add(wrap(t,'z',[.14,.45,-3.7]));sp.push([t,'y',-60]);
  [-1,1].forEach(s=>{add(g,Y(.035,2.1),st,[.62*s,-.95,0],[PI/2,0,0]);[-.45,.45].forEach(z=>add(g,Y(.03,.53),st,[.54*s,-.7,z],[0,0,.33*s]))});
  g.userData={spin:sp};return g}

/* ---------- Hybrid VTOL: fixed-wing + four lift rotors on twin booms ---------- */
function vtol(){
  const g=plane(),sp=g.userData.spin,bm=M(C.slate,{metalness:.5,roughness:.35});
  [-1.5,1.5].forEach(x=>{add(g,Y(.07,3.9),bm,[x,-.1,0],[PI/2,0,0]);
    [-1.45,1.45].forEach(z=>{add(g,SP(.07,16),bm,[x,-.1,z*1.35]);
      add(g,Y(.1,.2),MT(C.steel),[x,.05,z]);add(g,Y(.105,.03),M(C.acc,{metalness:.8,roughness:.3}),[x,.16,z]);
      const d=x*z>0?1:-1,p=prop(.65,d);p.position.set(x,.22,z);g.add(p);sp.push([p,'y',d*55])})});
  return g}
