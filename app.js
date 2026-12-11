const $=s=>document.querySelector(s);

function envMap(r){try{const s=new THREE.Scene(),pm=new THREE.PMREMGenerator(r);
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20,32,16),new THREE.MeshBasicMaterial({color:0x1c3040,side:THREE.BackSide})));
  [[0,12,0,14,1,14,2.4],[-12,4,6,1,8,10,1.5],[12,3,-6,1,8,10,1.2]].forEach(([x,y,z,w,h,d,i])=>{
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),new THREE.MeshBasicMaterial({color:new THREE.Color(0xffffff).multiplyScalar(i)}));m.position.set(x,y,z);s.add(m)});
  const t=pm.fromScene(s,.04).texture;pm.dispose();return t}catch(e){return null}}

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
  const S={cv,r,sc,cam,el:.3,az:.8,d:o.d||14,defaultD:o.d||14,auto:o.auto!==false,vis:false,drag:false,wasDrag:false,spinMul:1,onPartClick:null};
  S.set=f=>{if(S.obj)sc.remove(S.obj);S.obj=f();sc.add(S.obj);S.obj.traverse(m=>{if(m.isMesh){m.castShadow=!m.material.transparent;m.receiveShadow=true}})};S.set(fn);
  let dx=0,dy=0;
  cv.onpointerdown=e=>{S.drag=true;S.wasDrag=false;dx=e.clientX;dy=e.clientY;cv.setPointerCapture(e.pointerId)};
  cv.onpointermove=e=>{if(!S.drag)return;const mx=e.clientX-dx,my=e.clientY-dy;if(Math.abs(mx)>3||Math.abs(my)>3)S.wasDrag=true;S.az-=mx*.008;S.el=Math.max(.05,Math.min(1.25,S.el+my*.006));dx=e.clientX;dy=e.clientY};
  cv.onpointerup=cv.onpointercancel=()=>S.drag=false;
  cv.addEventListener('wheel',e=>{e.preventDefault();S.d=Math.max(4,Math.min(35,S.d*(1+e.deltaY*.001)))},{passive:false});
  cv.addEventListener('click',e=>{if(S.wasDrag||!S.onPartClick)return;const rect=cv.getBoundingClientRect(),mouse=new THREE.Vector2(((e.clientX-rect.left)/rect.width)*2-1,-((e.clientY-rect.top)/rect.height)*2+1);const ray=new THREE.Raycaster();ray.setFromCamera(mouse,S.cam);const hits=ray.intersectObject(S.obj,true);if(hits.length){let obj=hits[0].object;while(obj&&!obj.userData.partId)obj=obj.parent;if(obj&&obj.userData.partId){S.onPartClick(obj.userData.partId);return}}S.onPartClick(null)});
  new IntersectionObserver(e=>S.vis=e[0].isIntersecting).observe(cv);
  stages.push(S);return S}

const clk=new THREE.Clock();
(function loop(){requestAnimationFrame(loop);const dt=Math.min(clk.getDelta(),.05);
  stages.forEach(S=>{if(!S.vis)return;
    const w=S.cv.clientWidth,h=S.cv.clientHeight;
    if(S.cv.width!==Math.round(w*S.r.getPixelRatio())){S.r.setSize(w,h,false);S.cam.aspect=w/h;S.cam.updateProjectionMatrix()}
    if(S.auto&&!S.drag)S.az+=dt*.25;
    S.cam.position.set(S.d*Math.cos(S.el)*Math.sin(S.az),S.d*Math.sin(S.el),S.d*Math.cos(S.el)*Math.cos(S.az));S.cam.lookAt(0,-.2,0);
    S.tick&&S.tick(dt);
    const mul=S.spinMul||1;(S.obj.userData.spin||[]).forEach(([o,a,s])=>o.rotation[a]+=s*mul*dt);
    S.r.render(S.sc,S.cam)})})();

const tabs=(box,items,cb)=>{box.innerHTML=Object.keys(items).map(k=>`<button data-k="${k}">${items[k].n}</button>`).join('');
  box.onclick=e=>{const k=e.target.dataset.k;if(!k)return;[...box.children].forEach(b=>b.classList.toggle('on',b.dataset.k===k));cb(k);e.target.blur()};
  box.firstChild.click()};

function highlightPart(stage,partId){
  if(stage.obj)stage.obj.traverse(m=>{if(m.isMesh&&m.material.emissive&&!m.material.transparent){m.material.emissive.setHex(0);m.material.emissiveIntensity=0}});
  if(partId&&stage.obj){const P=stage.obj.userData.P;if(P&&P[partId])P[partId].forEach(group=>{group.traverse(m=>{if(m.isMesh&&m.material.emissive&&!m.material.transparent){m.material.emissive.setHex(0x5fb3a6);m.material.emissiveIntensity=.6}})})}}

function showPartInfo(partId){
  const info=PARTS[partId];if(!info){$('#pn').textContent='Select a Component';$('#pd').textContent='Click on any part of the drone in the 3D view to see details.';$('#pCat').textContent='';$('#pStars').textContent='';$('#pl').innerHTML='';$('#partCard').classList.remove('active');document.querySelectorAll('.part-btn').forEach(b=>b.classList.remove('on'));return}
  $('#pn').textContent=info.name;$('#pd').textContent=info.desc;$('#pCat').textContent=info.category;
  $('#pStars').textContent='★'.repeat(info.importance)+'☆'.repeat(5-info.importance);
  $('#pl').innerHTML=Object.entries(info.specs).map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('#partCard').classList.add('active');
  document.querySelectorAll('.part-btn').forEach(b=>b.classList.toggle('on',b.dataset.part===partId))}

/* ---- Hero ---- */
stage('c0',quad,{d:15});

/* ---- Types section ---- */
const T1={
  multi:{n:'Multirotor',f:quad,d:'Quad-, hexa- or octocopters with fixed-pitch propellers. Attitude and position are controlled only by changing the speed of each motor, so no mechanical linkages are needed for steering.',l:'Rotors (RPM vectoring)',e:'15–40 min',h:'Excellent',u:'Photography, inspection, surveying, light delivery'},
  fixed:{n:'Fixed-wing',f:plane,d:'The wing generates lift from forward airspeed. One propeller provides thrust, while ailerons, elevator and rudder are moved by servos to control roll, pitch and yaw.',l:'Wing (needs forward airspeed)',e:'1 h to several hours',h:'Not possible',u:'Mapping, long-range survey, patrol'},
  heli:{n:'Single-rotor',f:heli,d:'One large main rotor and a tail rotor that cancels its torque. A servo-driven swashplate changes blade pitch collectively (lift) and cyclically (direction).',l:'Main rotor with variable blade pitch',e:'30–90 min',h:'Excellent',u:'Heavy payloads, LiDAR survey, agriculture'},
  vtol:{n:'Hybrid VTOL',f:vtol,d:'Takes off and lands vertically on lift rotors, then transitions to wing-borne cruise with a forward propeller, combining the advantages of both concepts.',l:'Rotors for take-off, wing for cruise',e:'1–3 hours',h:'Yes (rotor phase)',u:'Pipeline and power-line inspection, medical delivery'}};

const SIM={
  multi:{hover:{n:'Hover',d:'Total thrust equals weight. The drone holds altitude with slight corrections.',y:0,pitch:0,roll:0,yaw:0,bob:.06,freq:2,pOsc:.02,rOsc:.02,propMul:1},forward:{n:'Forward',d:'Rear motors faster than front → nose pitches down → thrust vector tilts forward.',y:.3,pitch:-.18,roll:0,yaw:0,bob:.02,freq:3,pOsc:.01,rOsc:0,propMul:1.2},turn:{n:'Turn',d:'CW/CCW motor speed imbalance creates yaw torque. The drone banks into the turn.',y:0,pitch:-.05,roll:.25,yaw:1.2,bob:.03,freq:2,pOsc:0,rOsc:.02,propMul:1.1},land:{n:'Land',d:'All motors reduce thrust gradually. The drone descends smoothly.',y:-1.2,pitch:.02,roll:0,yaw:.3,bob:.01,freq:1,pOsc:0,rOsc:0,propMul:.6}},
  fixed:{cruise:{n:'Cruise',d:'Steady level flight. Lift equals weight, thrust equals drag.',y:0,pitch:-.03,roll:0,yaw:0,bob:.04,freq:1.5,pOsc:.01,rOsc:.01,propMul:1},climb:{n:'Climb',d:'Elevator deflects up → tail down → nose up → flight path curves upward.',y:.8,pitch:-.15,roll:0,yaw:0,bob:.02,freq:2,pOsc:0,rOsc:0,propMul:1.3},bank:{n:'Bank Turn',d:'Aileron input rolls the aircraft. The horizontal lift component turns it.',y:0,pitch:-.05,roll:.35,yaw:.8,bob:.03,freq:1.5,pOsc:0,rOsc:0,propMul:1.1},land:{n:'Land',d:'Reduce throttle, nose down slightly, descend to runway.',y:-1,pitch:.08,roll:0,yaw:0,bob:.01,freq:1,pOsc:0,rOsc:0,propMul:.7}},
  heli:{hover:{n:'Hover',d:'Collective pitch maintains altitude. Tail rotor cancels main rotor torque.',y:0,pitch:0,roll:0,yaw:0,bob:.05,freq:2.5,pOsc:.015,rOsc:.015,propMul:1},forward:{n:'Forward',d:'Cyclic pitch tilts the main rotor disc forward → thrust vector tilts → aircraft accelerates.',y:.2,pitch:-.12,roll:0,yaw:0,bob:.02,freq:3,pOsc:.01,rOsc:0,propMul:1.15},turn:{n:'Turn',d:'Pedal input changes tail rotor thrust → yaw. Cyclic coordinates the turn.',y:0,pitch:-.05,roll:.15,yaw:1.5,bob:.03,freq:2,pOsc:0,rOsc:.02,propMul:1.1},fast:{n:'Fast Fwd',d:'Maximum cyclic forward. Nose drops significantly, airspeed increases.',y:.4,pitch:-.2,roll:0,yaw:0,bob:.01,freq:4,pOsc:0,rOsc:0,propMul:1.3}},
  vtol:{hover:{n:'Hover',d:'Lift rotors hold the aircraft stationary. Like a multirotor.',y:0,pitch:0,roll:0,yaw:0,bob:.05,freq:2,pOsc:.02,rOsc:.02,propMul:1},transition:{n:'Transition',d:'Gradually tilting from hover to forward flight. Rotors + wing share the load.',y:.3,pitch:-.1,roll:0,yaw:0,bob:.03,freq:2,pOsc:.02,rOsc:0,propMul:1.15},cruise:{n:'Cruise',d:'Wing-borne flight. Forward propeller provides thrust, wing provides lift.',y:0,pitch:-.04,roll:0,yaw:0,bob:.03,freq:1.5,pOsc:.01,rOsc:.01,propMul:1},land:{n:'Land',d:'Transition back to hover, then descend vertically.',y:-1,pitch:.05,roll:0,yaw:0,bob:.01,freq:1,pOsc:0,rOsc:0,propMul:.6}}};

let currentType='multi',currentSim='hover';
const S1=stage('c1',quad,{d:14});

S1.tick=dt=>{const obj=S1.obj;if(!obj)return;const sim=(SIM[currentType]&&SIM[currentType][currentSim])||SIM.multi.hover;const t=performance.now()/1000;const k=Math.min(1,dt*3);
  const targetY=sim.y+Math.sin(t*sim.freq)*sim.bob;obj.position.y+=(targetY-obj.position.y)*k;
  obj.rotation.order='YXZ';obj.rotation.x+=(sim.pitch+Math.sin(t*sim.freq*.7)*(sim.pOsc||0)-obj.rotation.x)*k;obj.rotation.z+=(sim.roll+Math.sin(t*sim.freq*.5)*(sim.rOsc||0)-obj.rotation.z)*k;obj.rotation.y+=sim.yaw*dt;
  S1.spinMul=sim.propMul||1;
  const label=T1[currentType].n+' — '+(SIM[currentType][currentSim].n||currentSim);$('#viewLabel').textContent=label};

tabs($('#tabs'),T1,k=>{currentType=k;const t=T1[k];S1.set(t.f);S1.d=k=='heli'?16:14;S1.defaultD=S1.d;$('#tn').textContent=t.n;$('#td').textContent=t.d;
  $('#tl').innerHTML=[['Lift source',t.l],['Endurance',t.e],['Hovering',t.h],['Typical uses',t.u]].map(([a,b])=>`<dt>${a}</dt><dd>${b}</dd>`).join('');
  currentSim=Object.keys(SIM[k])[0];updateSimBtns(k);if(S1.obj){S1.obj.position.set(0,0,0);S1.obj.rotation.set(0,0,0)}});

function updateSimBtns(type){const sims=SIM[type];const keys=Object.keys(sims);$('#simBtns').innerHTML=keys.map(k=>`<button class="sim-btn${k===currentSim?' on':''}" data-sim="${k}">${sims[k].n}</button>`).join('');$('#simDesc').textContent=sims[currentSim].d}
$('#simBtns').onclick=e=>{const k=e.target.dataset.sim;if(!k)return;currentSim=k;[...$('#simBtns').children].forEach(b=>b.classList.toggle('on',b.dataset.sim===k));$('#simDesc').textContent=SIM[currentType][k].d};
updateSimBtns('multi');

/* ---- Explorer section ---- */
const D={frame:0,fc:1.1,gps:1.7,bat:-1.1,prop:1,motor:.45,esc:.75,camera:-1.2};
let selPart='fc',ex=0,tg=0;
const S2=stage('c2',quad,{d:16});
S2.onPartClick=partId=>{selPart=partId;highlightPart(S2,partId);showPartInfo(partId)};
$('#ex').oninput=e=>tg=+e.target.value;
S2.tick=()=>{ex+=(tg-ex)*.12;const P=S2.obj.userData.P;if(!P)return;for(const k in P)P[k].forEach(o=>{if(D[k]!==undefined)o.position.y=o.userData.b+D[k]*ex});if(selPart)highlightPart(S2,selPart)};

const partsList=['frame','fc','esc','motor','prop','bat','gps','camera'];
$('#partsNav').innerHTML=partsList.map(k=>{const p=PARTS[k];return`<button class="part-btn" data-part="${k}"><span class="part-dot"></span>${p.name}<span class="part-stars">${'★'.repeat(p.importance)}</span></button>`}).join('');
$('#partsNav').onclick=e=>{const k=e.target.closest('.part-btn')?.dataset.part;if(!k)return;selPart=k;highlightPart(S2,k);showPartInfo(k)};

/* ---- Dynamics section ---- */
const mo=(n,d,o)=>({n,d,t:.5,p:0,r:0,y:0,...o});
const MO={hover:mo('Hover','Total thrust equals weight (T = W). Net force is zero.'),up:mo('Climb','All four motors speed up. Thrust exceeds weight.',{t:.68}),down:mo('Descend','All motors slow down. Weight exceeds thrust.',{t:.34}),pitch:mo('Pitch forward','Rear motors faster, front slower. Nose pitches down.',{p:.12}),roll:mo('Roll right','Left motors faster, right slower. Drone rolls right.',{r:.12}),yaw:mo('Yaw','CCW motors faster, CW slower. Net torque turns the body.',{y:.1})};
let md=MO.hover;const cur=[.5,.5,.5,.5],bars=$('#bars');
bars.innerHTML=['M1 front right','M2 front left','M3 rear left','M4 rear right'].map(n=>`<div class="bar"><span>${n}</span><i><u></u></i><em></em></div>`).join('');
const S3=stage('c3',quad,{d:16,auto:false});S3.obj.userData.spin=[];S3.obj.rotation.order='YXZ';
S3.tick=dt=>{const{t,p,r,y}=md,o=S3.obj,k=Math.min(1,dt*4),v=[t-p-r+y,t-p+r-y,t+p+r+y,t+p-r-y];
  v.forEach((x,i)=>{cur[i]+=(x-cur[i])*Math.min(1,dt*5);o.userData.pr[i].rotation.y+=(i%2?-1:1)*cur[i]*90*dt;bars.children[i].children[1].firstChild.style.width=cur[i]*100+'%';bars.children[i].children[2].textContent=Math.round(cur[i]*100)+'%'});
  o.rotation.x+=(-p*3-o.rotation.x)*k;o.rotation.z+=(-r*3-o.rotation.z)*k;o.rotation.y-=y*6*dt;o.position.y+=((t-.5)*7-o.position.y)*Math.min(1,dt*3)};
tabs($('#mtabs'),MO,k=>{md=MO[k];$('#md').textContent=md.d});$('#md').textContent=md.d;

/* ---- Zoom controls ---- */
document.querySelectorAll('.canvas-wrap').forEach(w=>{const cv=w.querySelector('canvas'),zc=w.querySelector('.zoom-ctrl');if(!cv||!zc)return;const S=stages.find(s=>s.cv===cv);if(!S)return;
  zc.querySelectorAll('button').forEach(b=>{b.onclick=()=>{const z=b.dataset.z;if(z==='in')S.d=Math.max(4,S.d-2);if(z==='out')S.d=Math.min(35,S.d+2);if(z==='reset'){S.d=S.defaultD;S.el=.3;S.az=.8}}})});

/* ---- Calculator ---- */
function calc(){const m=+$('#m').value,dia=+$('#dia').value,W=m*9.81,A=4*PI*Math.pow(dia*.0254/2,2),P=Math.pow(W,1.5)/Math.sqrt(2*1.225*A);
  $('#mv').textContent=m.toFixed(2);$('#dv').textContent=dia;$('#w').textContent=W.toFixed(1);$('#th').textContent=(2*W).toFixed(1);$('#pm').textContent=Math.round(m*500);$('#pi').textContent=Math.round(P);$('#pe').textContent=Math.round(P/.55)}
$('#m').oninput=$('#dia').oninput=calc;calc();

/* ---- Presentation ---- */
const secs=[...document.querySelectorAll('section')];let cs=0;
const io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){cs=secs.indexOf(e.target);$('#cnt').textContent=`${cs+1} / ${secs.length}`;$('#pg').style.width=(cs+1)/secs.length*100+'%'}}),{rootMargin:'-45% 0px -45% 0px'});
secs.forEach(s=>io.observe(s));
addEventListener('keydown',e=>{const n={ArrowRight:1,PageDown:1,ArrowLeft:-1,PageUp:-1}[e.key];if(!n||/INPUT|BUTTON/.test(e.target.tagName))return;e.preventDefault();secs[Math.max(0,Math.min(secs.length-1,cs+n))].scrollIntoView()});
