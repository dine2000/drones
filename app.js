const C={body:0x3b5163,steel:0x93a8b8,sand:0xe8d9b5,teal:0x2f7a70,acc:0x5fb3a6,dark:0x24323e},PI=Math.PI;
const $=s=>document.querySelector(s);
const M=(c,o)=>new THREE.MeshStandardMaterial(Object.assign({color:c,roughness:.5,metalness:.25,flatShading:true},o));
const add=(p,g,m,pos=[0,0,0],rot)=>{const o=new THREE.Mesh(g,m);o.position.set(...pos);if(rot)o.rotation.set(...rot);p.add(o);return o};
const B=(w,h,d)=>new THREE.BoxGeometry(w,h,d),Y=(r,h,s=16)=>new THREE.CylinderGeometry(r,r,h,s);
const wrap=(p,ax,pos)=>{const w=new THREE.Group();w.rotation[ax]=PI/2;w.position.set(...pos);w.add(p);return w};

/* ---------- المجسمات ---------- */
function prop(r,m){const g=new THREE.Group();add(g,B(2*r,.03,.14),m);add(g,Y(.07,.08),M(C.dark),[0,.03,0]);
  add(g,new THREE.CircleGeometry(r,32),M(C.sand,{transparent:true,opacity:.1,side:2}),[0,0,0],[-PI/2,0,0]);return g}

function quad(){
  const g=new THREE.Group(),m={fc:M(C.teal),esc:M(C.steel),motor:M(C.steel),prop:M(C.sand),bat:M(C.dark),gps:M(C.sand)},
    P={fc:[],esc:[],motor:[],prop:[],bat:[],gps:[]},spin=[],pr=[],L=2.2,fr=M(C.body);
  const T=(k,o)=>{o.userData.b=o.position.y;P[k].push(o);return o};
  add(g,B(1.5,.14,1.5),fr);
  const f=T('fc',add(g,B(.7,.08,.7),m.fc,[0,.11,0]));add(f,B(.2,.06,.2),M(C.sand),[0,.07,0]);
  T('bat',add(g,B(1.1,.28,.5),m.bat,[0,-.22,0]));
  add(g,Y(.03,.5),M(C.dark),[0,.4,-.55]);T('gps',add(g,Y(.28,.06,20),m.gps,[0,.7,-.55]));
  for(let i=0;i<4;i++){const a=new THREE.Group();a.rotation.y=PI/4+i*PI/2;g.add(a);
    add(a,B(L,.08,.16),fr,[L/2,0,0]);
    T('esc',add(a,B(.5,.07,.2),m.esc,[L*.5,.08,0]));
    T('motor',add(a,Y(.2,.26),m.motor,[L,.1,0]));
    const p=prop(1,m.prop);p.position.set(L,.3,0);a.add(p);T('prop',p);pr.push(p);spin.push([p,'y',(i%2?-1:1)*40])}
  g.userData={m,P,spin,pr};return g}

function plane(){
  const g=new THREE.Group(),b=M(C.body),w=M(C.sand),p=prop(.7,M(C.sand));
  add(g,Y(.28,3.2),b,[0,0,0],[PI/2,0,0]);add(g,new THREE.ConeGeometry(.28,.6,16),b,[0,0,1.9],[PI/2,0,0]);
  add(g,B(5.6,.07,.9),w,[0,.05,.3]);add(g,B(1.8,.06,.5),w,[0,.05,-1.4]);add(g,B(.07,.7,.5),w,[0,.4,-1.4]);
  g.add(wrap(p,'x',[0,0,2.25]));g.userData={spin:[[p,'y',60]]};return g}

function heli(){
  const g=new THREE.Group(),b=M(C.body),s=M(C.steel),sp=[];
  add(g,new THREE.SphereGeometry(.8,16,12),b).scale.set(1,.85,1.5);
  add(g,Y(.08,2.6),b,[0,.1,-2],[PI/2,0,0]);add(g,B(.06,.6,.4),M(C.sand),[0,.35,-3.2]);add(g,Y(.06,.5),M(C.dark),[0,.85,0]);
  const R=prop(2.5,M(C.sand));R.position.y=1.12;g.add(R);sp.push([R,'y',30]);
  const t=prop(.45,M(C.sand));g.add(wrap(t,'z',[.15,.35,-3.2]));sp.push([t,'y',50]);
  [-.55,.55].forEach(x=>{add(g,Y(.04,1.8),s,[x,-.9,0],[PI/2,0,0]);[-.4,.5].forEach(z=>add(g,Y(.03,.55),s,[x,-.65,z]))});
  g.userData={spin:sp};return g}

function vtol(){
  const g=plane(),sp=g.userData.spin;
  [-1.5,1.5].forEach(x=>{add(g,Y(.05,3.4),M(C.steel),[x,0,0],[PI/2,0,0]);
    [-1.2,1.2].forEach(z=>{const p=prop(.6,M(C.sand));p.position.set(x,.2,z);g.add(p);sp.push([p,'y',(x*z>0?1:-1)*45])})});
  return g}

/* ---------- المشهد ---------- */
const stages=[];
function stage(id,fn,o={}){
  const cv=document.getElementById(id),r=new THREE.WebGLRenderer({canvas:cv,antialias:true,alpha:true});
  r.setPixelRatio(Math.min(devicePixelRatio,2));
  const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(38,1,.1,100);
  cam.position.set(0,1.5,o.d||13);cam.lookAt(0,0,0);
  sc.add(new THREE.HemisphereLight(0xe6f4f0,0x1b2a37,1.1));
  const dl=new THREE.DirectionalLight(0xffffff,.9);dl.position.set(4,8,6);sc.add(dl);
  const root=new THREE.Group();sc.add(root);
  const S={cv,r,sc,cam,root,rx:.35,ry:.7,auto:o.auto!==false,vis:false,drag:false};
  S.set=f=>{if(S.obj)root.remove(S.obj);S.obj=f();root.add(S.obj)};S.set(fn);
  let x=0,y=0;
  cv.onpointerdown=e=>{S.drag=true;x=e.clientX;y=e.clientY;cv.setPointerCapture(e.pointerId)};
  cv.onpointermove=e=>{if(!S.drag)return;S.ry+=(e.clientX-x)*.01;S.rx=Math.max(-.2,Math.min(1.2,S.rx+(e.clientY-y)*.01));x=e.clientX;y=e.clientY};
  cv.onpointerup=cv.onpointercancel=()=>S.drag=false;
  new IntersectionObserver(e=>S.vis=e[0].isIntersecting).observe(cv);
  stages.push(S);return S}

const clk=new THREE.Clock();
(function loop(){requestAnimationFrame(loop);const dt=Math.min(clk.getDelta(),.05);
  stages.forEach(S=>{if(!S.vis)return;
    const w=S.cv.clientWidth,h=S.cv.clientHeight;
    if(S.cv.width!==Math.round(w*S.r.getPixelRatio())){S.r.setSize(w,h,false);S.cam.aspect=w/h;S.cam.updateProjectionMatrix()}
    if(S.auto&&!S.drag)S.ry+=dt*.3;S.root.rotation.set(S.rx,S.ry,0);
    (S.obj.userData.spin||[]).forEach(([o,a,s])=>o.rotation[a]+=s*dt);
    S.tick&&S.tick(dt);S.r.render(S.sc,S.cam)})})();

const tabs=(box,items,cb)=>{
  box.innerHTML=Object.keys(items).map(k=>`<button data-k="${k}">${items[k].n}</button>`).join('');
  box.onclick=e=>{const k=e.target.dataset.k;if(!k)return;[...box.children].forEach(b=>b.classList.toggle('on',b.dataset.k===k));cb(k)};
  box.firstChild.click()};

/* ---------- 1) الأنواع ---------- */
stage('c0',quad);
const T1={
  multi:{n:'متعدد الدوارات',f:quad,d:'الأكثر انتشاراً (Multirotor): أربعة دوارات أو أكثر، ويتحكم بحركته بتغيير سرعة كل محرك دون أجزاء ميكانيكية متحركة للتوجيه.',l:['إقلاع وهبوط عمودي وتحليق ثابت','بسيط ميكانيكياً ورخيص','زمن الطيران قصير (٢٠–٤٠ دقيقة)','للتصوير والتفتيش والمسح القريب']},
  fixed:{n:'ثابت الجناح',f:plane,d:'يولّد الرفع من حركته الأمامية فوق الجناح (Fixed-wing). محرك واحد للدفع وأسطح تحكم تحرّكها السيرفو.',l:['كفاءة عالية وطيران لساعات','سرعة ومدى كبيران','يحتاج مدرجاً أو إطلاقاً باليد ولا يحلّق ثابتاً','للمسح الخرائطي والمراقبة بعيدة المدى']},
  heli:{n:'مروحي',f:heli,d:'دوار رئيسي كبير ودوار ذيل يوازن عزم الدوران. تتغير زاوية ميل الريشات عبر السيرفو للتحكم بالرفع والاتجاه.',l:['يرفع حمولات أثقل ويطير أطول من الرباعي','ميكانيكا معقدة وصيانة أكثر','ريشاته الكبيرة أخطر عند الاقتراب','للحمولات الثقيلة ومسح LiDAR']},
  vtol:{n:'هجين VTOL',f:vtol,d:'يقلع ويهبط عمودياً بدوارات، ثم يتحول إلى طيران أمامي بجناح، فيجمع ميزتي النوعين.',l:['لا يحتاج مدرجاً ويطير مسافات طويلة','أثقل وأكثر تعقيداً','كفاءته أقل من ثابت الجناح الصرف','للخرائط وخطوط الأنابيب والإسعاف']}};
const S1=stage('c1',quad);
tabs($('#tabs'),T1,k=>{const t=T1[k];S1.set(t.f);$('#tn').textContent=t.n;$('#td').textContent=t.d;$('#tl').innerHTML=t.l.map(x=>`<li>${x}</li>`).join('')});

/* ---------- 2) المكونات والتحكم ---------- */
const T2={
  fc:{n:'المتحكم + IMU',d:'دماغ الطائرة. يقرأ الـIMU (مقياس تسارع وجيروسكوب) مئات المرات في الثانية، يقارن الوضع الفعلي بالمطلوب ويحسب سرعة كل محرك.'},
  esc:{n:'ESC',d:'المتحكم الإلكتروني بالسرعة: يحوّل إشارة FC (PWM أو DShot) إلى تيار ثلاثي الأطوار للمحرك عديم الفرش. محرك واحد لكل ESC.'},
  motor:{n:'المحركات',d:'محركات Brushless تدور بتبديل المجال المغناطيسي. قيمة KV هي عدد الدورات في الدقيقة لكل فولت، ويدور نصفها مع عقارب الساعة والنصف الآخر عكسها.'},
  prop:{n:'المراوح',d:'تحوّل دوران المحرك إلى دفع. المراوح الأكبر والأبطأ أعلى كفاءة، والأصغر أسرع استجابة.'},
  bat:{n:'البطارية',d:'بطارية LiPo مصدر الطاقة. الرقم S هو عدد الخلايا (٣٫٧ فولت لكل خلية)، وتُقاس السعة بـ mAh وقدرة التفريغ بـ C.'},
  gps:{n:'GPS والبوصلة',d:'تحدد الموقع والاتجاه، وبهما يثبت الدرون مكانه ويعود تلقائياً إلى نقطة الإقلاع.'}};
const D={fc:1.1,gps:1.9,bat:-1.2,prop:.9,motor:.35,esc:.6};
let sel='fc',ex=0,tg=0;
const S2=stage('c2',quad,{d:15});
$('#ex').oninput=e=>tg=+e.target.value;
S2.tick=()=>{ex+=(tg-ex)*.12;const u=S2.obj.userData;
  for(const k in u.P){u.m[k].emissive.setHex(k===sel?C.acc:0);u.m[k].emissiveIntensity=.55;u.P[k].forEach(o=>o.position.y=o.userData.b+D[k]*ex)}};
tabs($('#ptabs'),T2,k=>{sel=k;$('#pn').textContent=T2[k].n;$('#pd').textContent=T2[k].d});

/* ---------- 3) الفيزياء ---------- */
const mo=(n,d,o)=>({n,d,t:.5,p:0,r:0,y:0,...o});
const MO={
  hover:mo('تحليق','مجموع دفع المحركات يساوي الوزن، فتتوازن القوى ويبقى الدرون ثابتاً.'),
  up:mo('صعود','زيادة سرعة المحركات الأربعة معاً: الرفع أكبر من الوزن.',{t:.68}),
  down:mo('هبوط','إنقاص سرعة المحركات معاً: الوزن أكبر من الرفع.',{t:.34}),
  pitch:mo('ميل أمامي','تسريع المحركين الخلفيين وإبطاء الأماميين: ينحني الأنف ويتحرك الدرون للأمام.',{p:.12}),
  roll:mo('ميل جانبي','تسريع المحركين الأيسرين وإبطاء الأيمنين: يميل يميناً ويتحرك في اتجاهه.',{r:.12}),
  yaw:mo('دوران Yaw','تسريع زوج المحركات القطريين المتشابهين في الاتجاه: عزم رد الفعل يدير الجسم حول محوره.',{y:.1})};
let md=MO.hover;const cur=[.5,.5,.5,.5],bars=$('#bars');
bars.innerHTML=[1,2,3,4].map(i=>`<div class="bar"><span>M${i}</span><i><u></u></i><em></em></div>`).join('');
const S3=stage('c3',quad,{d:15,auto:false});S3.obj.userData.spin=[];S3.obj.rotation.order='YXZ';
S3.tick=dt=>{const{t,p,r,y}=md,o=S3.obj,k=Math.min(1,dt*4),
  v=[t-p-r+y,t-p+r-y,t+p+r+y,t+p-r-y];
  v.forEach((x,i)=>{cur[i]+=(x-cur[i])*Math.min(1,dt*5);o.userData.pr[i].rotation.y+=(i%2?-1:1)*cur[i]*80*dt;
    bars.children[i].children[1].firstChild.style.width=cur[i]*100+'%';bars.children[i].children[2].textContent=Math.round(cur[i]*100)+'%'});
  o.rotation.x+=(-p*3-o.rotation.x)*k;o.rotation.z+=(-r*3-o.rotation.z)*k;o.rotation.y-=y*6*dt;
  o.position.y+=((t-.5)*7-o.position.y)*Math.min(1,dt*3)};
tabs($('#mtabs'),MO,k=>{md=MO[k];$('#md').textContent=md.d});

$('#m').oninput=e=>{const m=+e.target.value,w=m*9.81;
  $('#mv').textContent=m.toFixed(2);$('#w').textContent=w.toFixed(1);$('#th').textContent=(w*2).toFixed(1);$('#pm').textContent=Math.round(m*500)};
$('#m').oninput({target:$('#m')});
