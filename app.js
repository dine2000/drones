const $=s=>document.querySelector(s);

/* ---------- procedural studio environment for realistic metal reflections ---------- */
function envMap(r){
  try{const s=new THREE.Scene(),pm=new THREE.PMREMGenerator(r);
    s.add(new THREE.Mesh(new THREE.SphereGeometry(20,32,16),new THREE.MeshBasicMaterial({color:0x1c3040,side:THREE.BackSide})));
    [[0,12,0,14,1,14,2.4],[-12,4,6,1,8,10,1.5],[12,3,-6,1,8,10,1.2]].forEach(([x,y,z,w,h,d,i])=>{
      const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:new THREE.Color(0xffffff).multiplyScalar(i)}));m.position.set(x,y,z);s.add(m)});
    const t=pm.fromScene(s,.04).texture;pm.dispose();return t}catch(e){return null}}

/* ---------- reusable stage: orbit camera, soft shadows, floor rings ---------- */
const stages=[];
function stage(id,fn,o={}){
  const cv=document.getElementById(id),r=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true});
  r.setPixelRatio(Math.min(devicePixelRatio,2));r.outputEncoding=THREE.sRGBEncoding;
  r.toneMapping=THREE.ACESFilmicToneMapping;r.toneMappingExposure=1.15;r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFSoftShadowMap;
  const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(36,1,.1,100);sc.environment=envMap(r);
  sc.add(new THREE.HemisphereLight(0xcfe8e4,0x0e1923,.5));
  const k=new THREE.DirectionalLight(0xffffff,1.6);k.position.set(5,9,5);k.castShadow=true;k.shadow.mapSize.set(1024,1024);
  Object.assign(k.shadow.camera,{left:-7,right:7,top:7,bottom:-7,near:1,far:30});k.shadow.bias=-.0005;sc.add(k);
  const rim=new THREE.DirectionalLight(0x5fb3a6,1.2);rim.position.set(-6,3,-6);sc.add(rim);
  const fl=new THREE.Mesh(new THREE.CircleGeometry(9,64),new THREE.ShadowMaterial({opacity:.4}));fl.rotation.x=-PI/2;fl.position.y=-1.8;fl.receiveShadow=true;sc.add(fl);
  [[4.6,4.64,.5],[7,7.03,.25]].forEach(([a,b,op])=>{const m=new THREE.Mesh(new THREE.RingGeometry(a,b,128),new THREE.MeshBasicMaterial({color:0x5fb3a6,transparent:true,opacity:op,side:2}));m.rotation.x=-PI/2;m.position.y=-1.79;sc.add(m)});
  const S={cv,r,sc,cam,el:.3,az:.8,d:o.d||14,auto:o.auto!==false,vis:false,drag:false};
  S.set=f=>{if(S.obj)sc.remove(S.obj);S.obj=f();sc.add(S.obj);S.obj.traverse(m=>{if(m.isMesh){m.castShadow=!m.material.transparent;m.receiveShadow=true}})};S.set(fn);
  let x=0,y=0;
  cv.onpointerdown=e=>{S.drag=true;x=e.clientX;y=e.clientY;cv.setPointerCapture(e.pointerId)};
  cv.onpointermove=e=>{if(!S.drag)return;S.az-=(e.clientX-x)*.008;S.el=Math.max(.05,Math.min(1.25,S.el+(e.clientY-y)*.006));x=e.clientX;y=e.clientY};
  cv.onpointerup=cv.onpointercancel=()=>S.drag=false;
  new IntersectionObserver(e=>S.vis=e[0].isIntersecting).observe(cv);
  stages.push(S);return S}

const clk=new THREE.Clock();
(function loop(){requestAnimationFrame(loop);const dt=Math.min(clk.getDelta(),.05);
  stages.forEach(S=>{if(!S.vis)return;
    const w=S.cv.clientWidth,h=S.cv.clientHeight;
    if(S.cv.width!==Math.round(w*S.r.getPixelRatio())){S.r.setSize(w,h,false);S.cam.aspect=w/h;S.cam.updateProjectionMatrix()}
    if(S.auto&&!S.drag)S.az+=dt*.25;
    S.cam.position.set(S.d*Math.cos(S.el)*Math.sin(S.az),S.d*Math.sin(S.el),S.d*Math.cos(S.el)*Math.cos(S.az));S.cam.lookAt(0,-.2,0);
    (S.obj.userData.spin||[]).forEach(([o,a,s])=>o.rotation[a]+=s*dt);
    S.tick&&S.tick(dt);S.r.render(S.sc,S.cam)})})();

const tabs=(box,items,cb)=>{
  box.innerHTML=Object.keys(items).map(k=>`<button data-k="${k}">${items[k].n}</button>`).join('');
  box.onclick=e=>{const k=e.target.dataset.k;if(!k)return;[...box.children].forEach(b=>b.classList.toggle('on',b.dataset.k===k));cb(k);e.target.blur()};
  box.firstChild.click()};

/* ---------- 1) Types ---------- */
stage('c0',quad,{d:15});
const T1={
  multi:{n:'Multirotor',f:quad,d:'Quad-, hexa- or octocopters with fixed-pitch propellers. Attitude and position are controlled only by changing the speed of each motor, so no mechanical linkages are needed for steering.',l:'Rotors (thrust vectoring by motor RPM)',e:'15–40 min',h:'Excellent',u:'Photography, inspection, surveying, light delivery'},
  fixed:{n:'Fixed-wing',f:plane,d:'The wing generates lift from forward airspeed. One propeller provides thrust, while ailerons, elevator and rudder are moved by servos to control roll, pitch and yaw.',l:'Wing (needs forward airspeed)',e:'1 h to several hours',h:'Not possible',u:'Mapping, long-range survey, patrol'},
  heli:{n:'Single-rotor',f:heli,d:'One large main rotor and a tail rotor that cancels its torque. A servo-driven swashplate changes blade pitch collectively (lift) and cyclically (direction).',l:'Main rotor with variable blade pitch',e:'30–90 min',h:'Excellent',u:'Heavy payloads, LiDAR survey, agriculture'},
  vtol:{n:'Hybrid VTOL',f:vtol,d:'Takes off and lands vertically on lift rotors, then transitions to wing-borne cruise with a forward propeller, combining the advantages of both concepts.',l:'Rotors for take-off, wing for cruise',e:'1–3 hours',h:'Yes (rotor phase)',u:'Pipeline and power-line inspection, medical delivery'}};
const S1=stage('c1',quad,{d:14});
tabs($('#tabs'),T1,k=>{const t=T1[k];S1.set(t.f);S1.d=k=='heli'?16:14;$('#tn').textContent=t.n;$('#td').textContent=t.d;
  $('#tl').innerHTML=[['Lift source',t.l],['Endurance',t.e],['Hovering',t.h],['Typical uses',t.u]].map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('')});

/* ---------- 2) Hardware (exploded view) ---------- */
const T2={
  fc:{n:'Flight controller + IMU',d:'The brain of the aircraft. A 32-bit microcontroller reads the IMU (3-axis gyroscope and 3-axis accelerometer, sampled up to several kHz) together with the barometer and compass, estimates attitude, runs the control loops and outputs a command for every motor.'},
  esc:{n:'ESC',d:'Electronic Speed Controller. It receives a throttle signal (PWM, OneShot or DShot) from the flight controller and switches the battery’s DC into three-phase drive for a brushless motor using MOSFETs. One ESC per motor, rated by maximum current (for example 30 A).'},
  motor:{n:'Brushless motor',d:'A BLDC outrunner: permanent magnets on the rotating bell turn around a fixed stator whose coils the ESC energises in sequence. The KV rating (RPM per volt) matches the motor to the propeller; half the motors spin clockwise and half counter-clockwise.'},
  prop:{n:'Propeller',d:'Converts motor torque into thrust. Diameter and pitch (for example 10×4.5 in) set its behaviour: large, slow propellers are efficient, small, high-pitch ones respond faster. Inspect for chips, cracks and balance before every flight.'},
  bat:{n:'LiPo battery',d:'The energy source. Nominal voltage is 3.7 V per cell, so 4S = 14.8 V. Capacity (mAh) sets endurance and the C-rating sets the maximum continuous current (capacity × C). Avoid discharging below about 3.5 V per cell and check for swelling.'},
  gps:{n:'GNSS + compass',d:'The GNSS receiver gives position and ground speed, and the magnetometer gives heading. They enable position hold, waypoint missions and return-to-home, and are mounted on a mast away from motors and power wires to avoid magnetic interference.'}};
const D={fc:1.1,gps:1.7,bat:-1.1,prop:1,motor:.45,esc:.75};
let sel='fc',ex=0,tg=0;
const S2=stage('c2',quad,{d:16});
$('#ex').oninput=e=>tg=+e.target.value;
S2.tick=()=>{ex+=(tg-ex)*.12;const P=S2.obj.userData.P;
  for(const k in P)P[k].forEach(o=>{o.position.y=o.userData.b+D[k]*ex;o.traverse(m=>{if(m.isMesh&&m.material.emissive&&!m.material.transparent){m.material.emissive.setHex(k===sel?0x5fb3a6:0);m.material.emissiveIntensity=.5}})})};
tabs($('#ptabs'),T2,k=>{sel=k;$('#pn').textContent=T2[k].n;$('#pd').textContent=T2[k].d});

/* ---------- 3) Flight dynamics ---------- */
const mo=(n,d,o)=>({n,d,t:.5,p:0,r:0,y:0,...o});
const MO={
  hover:mo('Hover','Total thrust equals weight (T = W). The net force is zero, so the drone holds its altitude.'),
  up:mo('Climb','All four motors speed up together. Thrust exceeds weight, producing a net upward force.',{t:.68}),
  down:mo('Descend','All motors slow down together. Weight exceeds thrust, so the drone sinks.',{t:.34}),
  pitch:mo('Pitch forward','Rear motors speed up and front motors slow down. The nose pitches down and the thrust vector tilts forward.',{p:.12}),
  roll:mo('Roll right','Left motors speed up and right motors slow down. The drone rolls right and the thrust vector tilts to the right.',{r:.12}),
  yaw:mo('Yaw','The two counter-clockwise motors speed up and the two clockwise motors slow down. The net reaction torque (Newton’s third law) turns the body about the vertical axis.',{y:.1})};
let md=MO.hover;const cur=[.5,.5,.5,.5],bars=$('#bars');
bars.innerHTML=['M1 front right','M2 front left','M3 rear left','M4 rear right'].map(n=>`<div class="bar"><span>${n}</span><i><u></u></i><em></em></div>`).join('');
const S3=stage('c3',quad,{d:16,auto:false});S3.obj.userData.spin=[];S3.obj.rotation.order='YXZ';
S3.tick=dt=>{const{t,p,r,y}=md,o=S3.obj,k=Math.min(1,dt*4),v=[t-p-r+y,t-p+r-y,t+p+r+y,t+p-r-y];
  v.forEach((x,i)=>{cur[i]+=(x-cur[i])*Math.min(1,dt*5);o.userData.pr[i].rotation.y+=(i%2?-1:1)*cur[i]*90*dt;
    bars.children[i].children[1].firstChild.style.width=cur[i]*100+'%';bars.children[i].children[2].textContent=Math.round(cur[i]*100)+'%'});
  o.rotation.x+=(-p*3-o.rotation.x)*k;o.rotation.z+=(-r*3-o.rotation.z)*k;o.rotation.y-=y*6*dt;
  o.position.y+=((t-.5)*7-o.position.y)*Math.min(1,dt*3)};
tabs($('#mtabs'),MO,k=>{md=MO[k];$('#md').textContent=md.d});

/* ---------- Hover calculator (momentum theory) ---------- */
function calc(){const m=+$('#m').value,dia=+$('#dia').value,W=m*9.81,A=4*PI*Math.pow(dia*.0254/2,2),P=Math.pow(W,1.5)/Math.sqrt(2*1.225*A);
  $('#mv').textContent=m.toFixed(2);$('#dv').textContent=dia;$('#w').textContent=W.toFixed(1);$('#th').textContent=(2*W).toFixed(1);
  $('#pm').textContent=Math.round(m*500);$('#pi').textContent=Math.round(P);$('#pe').textContent=Math.round(P/.55)}
$('#m').oninput=$('#dia').oninput=calc;calc();

/* ---------- Presentation controls: slide counter, progress bar, keyboard ---------- */
const secs=[...document.querySelectorAll('section')];let cs=0;
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){cs=secs.indexOf(e.target);$('#cnt').textContent=`${cs+1} / ${secs.length}`;$('#pg').style.width=(cs+1)/secs.length*100+'%'}}),{rootMargin:'-45% 0px -45% 0px'});
secs.forEach(s=>io.observe(s));
addEventListener('keydown',e=>{const n={ArrowRight:1,PageDown:1,ArrowLeft:-1,PageUp:-1}[e.key];if(!n||/INPUT|BUTTON/.test(e.target.tagName))return;
  e.preventDefault();secs[Math.max(0,Math.min(secs.length-1,cs+n))].scrollIntoView()});
