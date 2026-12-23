"use strict";
const $=id=>document.getElementById(id), canvas=$("treeCanvas"), ctx=canvas.getContext("2d"), W=1080,H=1920;
const KEY="winterd-tree-v1", ROOM="winterd-tree-room-v2", API=location.hostname==="harukyang.github.io"?"https://winterd-christmas-tree.tintedoffer4.chatgpt.site/api/tree":"/api/tree", palette=[
 {name:"크리스마스 레드",hex:"#b72d42",light:"#f27886",dark:"#72182b"},
 {name:"샴페인 골드",hex:"#ba8d39",light:"#f3d690",dark:"#76521b"},
 {name:"로즈 핑크",hex:"#d16a8c",light:"#ffc1d0",dark:"#8b3557"},
 {name:"에메랄드",hex:"#21866a",light:"#88d6b8",dark:"#115143"},
 {name:"아이스 블루",hex:"#4388b0",light:"#abdff2",dark:"#23567c"},
 {name:"펄 화이트",hex:"#e4e2d9",light:"#fffef4",dark:"#96968f"}];
const defaultState=()=>({title:"겨우디와 함께하는 크리스마스",subtitle:"우츠동과 함께 만든 특별한 크리스마스",treeScale:72,showText:false,snow:false,countLabel:false,version:2,items:[]});
const output=mode==="overlay", params=new URLSearchParams(location.hash.slice(1));
let key=params.get(output?"view":"edit")||"",readKey="",rev="",busy=false,queued="",active=false,blocked=false;
if(!key&&!output&&mode!=="dock")try{
 const saved=localStorage.getItem(ROOM);
 if(/^[a-f0-9]{64}$/.test(saved||"")){key=saved;history.replaceState(null,"","#edit="+key)}
}catch{}
const statusLabel=t=>{$("syncStatus").textContent=$("dockStatus").textContent=$("saveStatus").textContent=t};
let state=defaultState(),needsMigration=false;
if(!key&&!output&&mode!=="dock")try{const raw=JSON.parse(localStorage.getItem(KEY)||localStorage.getItem("winter-tree-obs-day")||"null");if(raw&&Array.isArray(raw.items)){state={...state,...raw,items:raw.items.slice(0,45).filter(x=>x&&typeof x.name==="string")};if(raw.version!==2){needsMigration=true;state.version=2;state.treeScale=72;state.showText=false;state.snow=false;state.countLabel=false;state.items.forEach(o=>o.manual=false);}state.treeScale=clamp(Number(state.treeScale)||72,40,95);}}catch{}
let currentShape="ball",currentColor=0,selected=null,drag=null,toastTimer=null,ready=false,frame=0,lastTime=0,presenting=false;
const bg=new Image();bg.onload=()=>{ready=true;draw();};bg.onerror=()=>{toast("트리 배경을 불러오지 못했습니다.");draw();};bg.src="tree.png?v=2";
function persist(){
 if(output)return;
 if(!key){try{localStorage.setItem(KEY,JSON.stringify(state));statusLabel("기기 저장됨")}catch{}return}
 if(active){queued=JSON.stringify(state);sendChanges()}
}
function toast(message){$("toast").textContent=message;$("toast").classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("toast").classList.remove("show"),2400);}
const id=()=>globalThis.crypto?.randomUUID?.()??String(Date.now()+Math.random());
function clamp(x,a,b){return Math.min(b,Math.max(a,x))}
function treeRect(){
 const h=Math.min(H*state.treeScale/100, W*.98*1586/992),w=h*992/1586;
 return {x:(W-w)/2,y:(H-h)/2,w,h};
}
function rowsCount(){let n=state.items.length;return n<=6?3:n<=15?5:n<=28?7:9;}
function dimensions(){const t=treeRect(),r=rowsCount();let f=r===3?.19:r===5?.14:r===7?.105:.081;return {w:t.w*f,h:t.w*f*.46};}
function makeSlots(){
 const t=treeRect(),rows=rowsCount(),slots=[];
 for(let i=0;i<rows;i++){
  const f=0.27+i*(0.88-0.27)/(rows-1),y=t.y+t.h*f,count=i+1;
  const usable=t.w*(0.20+f*0.63);
  const step=count>1?usable/count:0;
  for(let j=0;j<count;j++)slots.push({x:W/2+(j-(count-1)/2)*step,y});
 }
 return slots;
}
function layout(reset=false){let slots=makeSlots(),taken=new Set(); if(reset)state.items.forEach(o=>o.manual=false);
 // Reserve nearby automatic positions for manually moved ornaments.
 for(const o of state.items.filter(x=>x.manual)){let near=-1,dist=Infinity; slots.forEach((s,i)=>{if(!taken.has(i)){const d=(s.x-o.x)**2+(s.y-o.y)**2;if(d<dist){dist=d;near=i;}}});if(near>=0)taken.add(near);}
 let j=0;
 for(const o of state.items){if(o.manual)continue;while(taken.has(j))j++;let pos=slots[j]||{x:W/2,y:H*.75};o.x=pos.x;o.y=pos.y;taken.add(j++);}
}
if(needsMigration||state.items.some(o=>!Number.isFinite(o.x)||!Number.isFinite(o.y))){layout(true);persist();}
function pathRound(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
function fitText(text,base,maxWidth,weight="700",font='"Noto Sans KR","Malgun Gothic",sans-serif'){let size=base;ctx.font=weight+" "+size+"px "+font;while(ctx.measureText(text).width>maxWidth&&size>12){size-=1;ctx.font=weight+" "+size+"px "+font;}return size;}
function textAt(text,x,y,base,maxWidth,color,weight="700"){ctx.textAlign="center";ctx.textBaseline="middle";fitText(text,base,maxWidth,weight);ctx.fillStyle=color;ctx.fillText(text,x,y);}
function glow(x,y,r,color){let g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,"transparent");ctx.fillStyle=g;ctx.fillRect(x-r,y-r,r*2,r*2);}
function background(){
 ctx.clearRect(0,0,W,H);
 const t=treeRect();
 if(ready)ctx.drawImage(bg,t.x,t.y,t.w,t.h);else{
 ctx.fillStyle="#305e3b";ctx.beginPath();ctx.moveTo(W/2,t.y+40);ctx.lineTo(t.x+t.w*.10,t.y+t.h*.95);ctx.lineTo(t.x+t.w*.90,t.y+t.h*.95);ctx.closePath();ctx.fill();
 }
}
let seed=25;function rand(){seed=(seed*16807)%2147483647;return seed/2147483647;}const flakes=Array.from({length:55},()=>({x:rand()*W,y:rand()*H,r:1.5+rand()*3,s:8+rand()*18,phase:rand()*8,opacity:.25+rand()*.4}));
function snow(time){if(!state.snow)return;ctx.save();for(const p of flakes){const y=(p.y+time*p.s)%H,x=p.x+Math.sin(time*.4+p.phase)*20;ctx.fillStyle="rgba(255,255,255,"+p.opacity+")";ctx.beginPath();ctx.arc(x,y,p.r,0,Math.PI*2);ctx.fill();}ctx.restore();}
function ornament(o,clean){
 const {w,h}=dimensions(), p=palette[o.color]||palette[0], x=o.x,y=o.y,x0=-w/2,y0=-h/2;
 ctx.save();ctx.translate(x,y);
 // Small hanging thread and gold metal cap.
 ctx.strokeStyle="#ddbd82";ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,-h/2-22);ctx.quadraticCurveTo(5,-h/2-10,0,-h/2+3);ctx.stroke();
 pathRound(-10,-h/2-6,20,12,3);ctx.fillStyle="#e9c680";ctx.fill();ctx.strokeStyle="#806236";ctx.lineWidth=1;ctx.stroke();
 const grad=ctx.createLinearGradient(-w/3,-h/2,w/2,h/2);grad.addColorStop(0,p.light);grad.addColorStop(.28,p.hex);grad.addColorStop(1,p.dark);
 ctx.shadowColor="#00140bba";ctx.shadowBlur=12;ctx.shadowOffsetY=6;ctx.fillStyle=grad;ctx.strokeStyle="#f7d89b";ctx.lineWidth=2;
 if(o.shape==="tag"){pathRound(x0,y0,w,h,12);}
 else if(o.shape==="heart"){ctx.beginPath();ctx.moveTo(0,-h*.27);ctx.bezierCurveTo(-w*.27,-h*.83,-w*.58,-h*.45,-w*.48,-h*.04);ctx.bezierCurveTo(-w*.42,h*.28,-w*.17,h*.36,0,h*.57);ctx.bezierCurveTo(w*.17,h*.36,w*.42,h*.28,w*.48,-h*.04);ctx.bezierCurveTo(w*.58,-h*.45,w*.27,-h*.83,0,-h*.27);ctx.closePath();}
 else {ctx.beginPath();ctx.ellipse(0,0,w/2,h/2,0,0,Math.PI*2);}
 ctx.fill();ctx.shadowColor="transparent";ctx.shadowOffsetY=0;ctx.stroke();
 ctx.save();ctx.globalAlpha=.43;ctx.strokeStyle="#fff6e5";ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(-w*.23,-h*.25,w*.09,h*.07,-.25,Math.PI,Math.PI*2);ctx.stroke();ctx.restore();
 const isWhite=o.color===5||o.color===1;ctx.textAlign="center";ctx.textBaseline="middle";ctx.shadowBlur=isWhite?0:3;ctx.shadowColor="#0009";fitText(o.name,Math.round(h*.41),w*.84,"800");ctx.lineWidth=2;ctx.strokeStyle=isWhite?"#f6e6b277":"#0004";ctx.strokeText(o.name,0,o.shape==="heart"?2:0);ctx.fillStyle=isWhite?"#382a16":"#fffdf7";ctx.fillText(o.name,0,o.shape==="heart"?2:0);ctx.shadowBlur=0;
 if(!clean&&selected===o.id&&!presenting){ctx.setLineDash([8,5]);ctx.strokeStyle="#fff6c7";ctx.lineWidth=3;pathRound(x0-8,y0-13,w+16,h+21,15);ctx.stroke();ctx.setLineDash([]);}
 ctx.restore();
}
function draw(clean=false,time=lastTime){
 background();snow(time);
 if(state.showText&&state.title.trim()){ctx.save();ctx.shadowBlur=12;ctx.shadowColor="#00160ddf";textAt(state.title,W/2,100,56,W*.9,"#ffedc7","800");ctx.restore();}
 if(state.showText&&state.subtitle.trim()){ctx.save();ctx.shadowBlur=8;ctx.shadowColor="#00160ddf";textAt(state.subtitle,W/2,H-110,34,W*.9,"#fff3db","700");ctx.restore();}
 if(state.countLabel){ctx.save();ctx.shadowBlur=5;ctx.shadowColor="#001b10";textAt("함께한 우츠동  "+state.items.length+"명",W/2,H-50,28,W*.85,"#ead7a9","700");ctx.restore();}
 state.items.forEach(o=>ornament(o,clean));
}
function animate(t){lastTime=t/1000;if(state.snow&&!drag&&t-frame>65){frame=t;draw();}requestAnimationFrame(animate);}
function renderList(){
 const list=$("viewerList");list.replaceChildren();$("capacity").textContent=state.items.length+" / 45개";$("countBadge").textContent=state.items.length;
 $("addForm").querySelector("button[type=submit]").disabled=state.items.length===45;
 $("rearrange").disabled=state.items.length===0;$("clear").disabled=state.items.length===0;$("demo").disabled=state.items.length>40;
 if(!state.items.length){let p=document.createElement("p");p.className="empty";p.textContent="아직 장식이 없습니다. 시청자의 이름을 걸어주세요.";list.append(p);}
 state.items.forEach(o=>{let chip=document.createElement("div");chip.className="viewer-chip"+(o.id===selected?" active":"");let dot=document.createElement("span");dot.className="color";dot.style.background=palette[o.color]?.hex||palette[0].hex;let name=document.createElement("button");name.type="button";name.className="name";name.textContent=o.name;name.title=o.name+" 장식 수정";name.onclick=()=>select(o.id);let remove=document.createElement("button");remove.className="remove";remove.type="button";remove.title=o.name+" 장식 삭제";remove.setAttribute("aria-label",o.name+" 삭제");remove.textContent="×";remove.onclick=()=>removeItem(o.id);chip.append(dot,name,remove);list.append(chip);});
}
function updateChoices(){document.querySelectorAll("[data-shape]").forEach(b=>{b.classList.toggle("selected",b.dataset.shape===currentShape);b.setAttribute("aria-pressed",b.dataset.shape===currentShape);});document.querySelectorAll("[data-color]").forEach(b=>{b.classList.toggle("selected",+b.dataset.color===currentColor);b.setAttribute("aria-pressed",+b.dataset.color===currentColor);});}
function select(id){selected=id;const o=state.items.find(a=>a.id===id);$("selection").hidden=!o;if(o){$("editName").value=o.name;currentShape=o.shape;currentColor=o.color;updateChoices();}renderList();draw();}
function changed(){persist();renderList();draw();}
function removeItem(id){state.items=state.items.filter(o=>o.id!==id);if(selected===id){selected=null;$("selection").hidden=true;}layout();changed();toast("장식을 삭제했습니다.");}
function addItem(name,shape=currentShape,color=currentColor){if(state.items.length>=45)return false;state.items.push({id:id(),name,shape,color,x:W/2,y:H*.35,manual:false});layout();return true;}
palette.forEach((p,i)=>{let b=document.createElement("button");b.type="button";b.className="swatch";b.dataset.color=i;b.style.background=p.hex;b.title=p.name;b.setAttribute("aria-label",p.name);b.onclick=()=>{currentColor=i;updateChoices();};$("colors").append(b);});
document.querySelectorAll("[data-shape]").forEach(b=>b.onclick=()=>{currentShape=b.dataset.shape;updateChoices();});updateChoices();
$("nickname").addEventListener("input",()=>{$("charCount").textContent=$("nickname").value.length+"/24";});
$("addForm").addEventListener("submit",e=>{e.preventDefault();let name=$("nickname").value.trim();if(!name)return;if(!addItem(name)){toast("최대 45개까지 추가할 수 있습니다.");return;}selected=null;$("selection").hidden=true;$("nickname").value="";$("charCount").textContent="0/24";changed();toast(name+" 님의 장식을 걸었습니다.");$("nickname").focus();});
$("deselect").onclick=()=>select(null);
$("apply").onclick=()=>{let o=state.items.find(x=>x.id===selected),name=$("editName").value.trim();if(!o||!name){toast("닉네임을 입력해주세요.");return;}o.name=name;o.shape=currentShape;o.color=currentColor;changed();toast("장식을 수정했습니다.");};
$("deleteSelected").onclick=()=>{if(selected)removeItem(selected);};
for(const field of ["title","subtitle"]){$(field).value=state[field];$(field).oninput=()=>{state[field]=$(field).value;persist();draw();};}
for(const field of ["snow","countLabel","showText"]){$(field).checked=state[field];$(field).onchange=()=>{state[field]=$(field).checked;if(field==="showText")$("textSettings").hidden=!state.showText;persist();draw();};}
$("textSettings").hidden=!state.showText;
$("treeScale").value=state.treeScale;$("sizeValue").textContent=state.treeScale+"%";
$("treeScale").oninput=()=>{
 const old=treeRect();state.treeScale=+($("treeScale").value);const next=treeRect();
 state.items.filter(o=>o.manual).forEach(o=>{o.x=clamp(next.x+(o.x-old.x)/old.w*next.w,30,W-30);o.y=clamp(next.y+(o.y-old.y)/old.h*next.h,30,H-30);});
 layout();$("sizeValue").textContent=state.treeScale+"%";persist();draw();
};
$("rearrange").onclick=()=>{layout(true);changed();toast("장식을 자동 정렬했습니다.");};
$("clear").onclick=()=>{if(confirm("트리에 걸린 장식을 모두 삭제할까요? 제목과 설정은 유지됩니다.")){state.items=[];selected=null;$("selection").hidden=true;changed();toast("트리를 초기화했습니다.");}};
$("demo").onclick=()=>{for(const [i,n] of ["예시 우츠동","예시 산타","예시 루돌프","예시 별빛","예시 눈꽃"].entries())addItem(n,["ball","tag","heart"][i%3],i%palette.length);changed();toast("예시 장식 5개를 추가했습니다.");};
function coords(e){const rect=canvas.getBoundingClientRect();return {x:(e.clientX-rect.left)*W/rect.width,y:(e.clientY-rect.top)*H/rect.height};}
function hit(p){const {w,h}=dimensions();return [...state.items].reverse().find(o=>Math.abs(p.x-o.x)<=w/2+7&&Math.abs(p.y-o.y)<=h/2+9);}
canvas.addEventListener("pointerdown",e=>{if(output||presenting)return;const p=coords(e),o=hit(p);if(!o){select(null);return;}e.preventDefault();select(o.id);drag={id:o.id,dx:p.x-o.x,dy:p.y-o.y,originalX:o.x,originalY:o.y,pointer:e.pointerId};canvas.setPointerCapture(e.pointerId);canvas.style.cursor="grabbing";});
canvas.addEventListener("pointermove",e=>{const p=coords(e);if(!drag){canvas.style.cursor=presenting?"default":hit(p)?"grab":"default";return;}let o=state.items.find(x=>x.id===drag.id);if(!o)return;const {w,h}=dimensions();o.x=clamp(p.x-drag.dx,w/2+8,W-w/2-8);o.y=clamp(p.y-drag.dy,h/2+22,H-h/2-8);if(Math.hypot(o.x-drag.originalX,o.y-drag.originalY)>3)o.manual=true;draw();});
function stopDrag(){if(drag){drag=null;canvas.style.cursor="grab";persist();draw();}}canvas.addEventListener("pointerup",stopDrag);canvas.addEventListener("pointercancel",stopDrag);
$("download").onclick=()=>{if(!ready){toast("배경 이미지가 준비되지 않았습니다.");return;}draw(true);canvas.toBlob(blob=>{if(!blob){toast("이미지 저장에 실패했습니다.");return;}let url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="겨우디_크리스마스_트리_"+new Date().toISOString().slice(0,10)+".png";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),3000);toast("1080×1920 투명 PNG 저장을 시작했습니다.");},"image/png");draw();};
function endPresent(){presenting=false;document.body.classList.remove("present");if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});draw();}
$("present").onclick=()=>{presenting=true;document.body.classList.add("present");draw(true);if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});};
document.addEventListener("fullscreenchange",()=>{if(!document.fullscreenElement&&presenting){presenting=false;document.body.classList.remove("present");draw();}});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&presenting){endPresent();return;}if(e.key==="Escape"&&selected)select(null);});
$("presentHint").onclick=endPresent;
renderList();draw();requestAnimationFrame(animate);
function receive(next){
 if(!next||next.version!==2||!Array.isArray(next.items)||JSON.stringify(next)===JSON.stringify(state))return;
 state=next;selected=null;$("selection").hidden=true;
 for(const k of ["title","subtitle","treeScale"])$(k).value=state[k];
 for(const k of ["showText","snow","countLabel"])$(k).checked=state[k];
 $("sizeValue").textContent=state.treeScale+"%";$("textSettings").hidden=!state.showText;
 renderList();draw(true);
}
function address(type){
 const u=new URL(location.pathname,location.origin);
 if(type!=='edit'){u.searchParams.set('obs',type);u.searchParams.set('v','6')}
 u.hash=type==='overlay'?'view='+readKey:'edit='+key
 return u.href
}
async function api(method='GET',body){
 const r=await fetch(API,{method,cache:'no-store',headers:{'X-Tree-Key':key,'X-Tree-Role':output?'view':'edit','Content-Type':'application/json'},body})
 if(!r.ok)throw Error(String(r.status))
 return r.json()
}
function connected(r){
 rev=r.rev;readKey=r.read;active=true;if(!output)try{localStorage.setItem(ROOM,key)}catch{};$('controls').hidden=false;$('create').hidden=true;
 $('guide').textContent='관리·조작 주소를 가진 사람은 트리를 수정할 수 있습니다. 관리 주소를 따로 보관하고 방송에는 출력 주소만 사용하세요.';
 statusLabel('클라우드 연결됨')
}
async function sendChanges(){
 if(!queued||busy||blocked)return
 busy=true;let value=queued;queued='';statusLabel('저장 중')
 try{let r=await api('PUT',JSON.stringify({state:JSON.parse(value),rev}));rev=r.rev;statusLabel('저장 완료')}
 catch(e){if(e.message==='409'){queued='';statusLabel('다른 창에서 수정됨 · 다시 불러오는 중');location.reload();return}
 queued=queued||value;statusLabel('저장 실패 · 재시도 중');setTimeout(()=>{busy=false;sendChanges()},2500);return}
 busy=false;sendChanges()
}
async function poll(){
 if(!busy&&!queued&&!drag&&!$('editName').matches(':focus')){
 const before=rev,requestKey=key
 try{const r=await api()
 if(requestKey!==key){setTimeout(poll,1200);return}
 if(!busy&&!queued&&!drag&&before===rev&&rev!==r.rev){receive(r.state);connected(r)}
 if(!busy&&!queued)statusLabel('클라우드 연결됨')
 document.body.inert=false
 }catch(e){statusLabel(e.message==='404'?'주소를 확인하세요':'연결 재시도 중');
 if(e.message==='404'&&!active&&!output&&mode!=='dock'){
  try{localStorage.removeItem(ROOM)}catch{}
  history.replaceState(null,'',location.pathname);key='';location.reload();return
 }
 }
 }
 setTimeout(poll,output?1200:3000)
}
async function create(fresh){
 if(busy||queued||(!fresh&&active))return
 if(fresh&&!confirm('기존 관리 주소를 보관했나요? 새 빈 트리를 엽니다.'))return
 const previous=key;busy=true;document.body.inert=true
 key=Array.from(crypto.getRandomValues(new Uint8Array(32)),v=>v.toString(16).padStart(2,'0')).join('')
 statusLabel('트리 생성 중')
 try{
 const next=fresh?defaultState():state
 const r=await api('PUT',JSON.stringify({state:next,rev:''}))
 receive(next);connected(r);history.pushState(null,'',address('edit'));toast('개인 트리가 생성되었습니다. 관리 주소를 보관하세요.');if(!previous)poll()
 }catch{key=previous;statusLabel('생성 실패 · 다시 시도');toast('트리 생성에 실패했습니다. 잠시 후 다시 시도하세요.')}
 busy=false;document.body.inert=false
}
$('create').onclick=()=>create(false);$('fresh').onclick=()=>create(true)
for(const type of ['edit','dock','overlay'])$(type+'URL').onclick=async()=>{
 const url=address(type);$('copyFallback').hidden=true
 try{await navigator.clipboard.writeText(url);toast('주소를 복사했습니다.')}catch{let f=$('copyFallback');f.hidden=false;f.value=url;f.select()}
}
window.addEventListener('popstate',()=>location.reload())
if(output){canvas.style.pointerEvents='none';document.title='트리 출력'}
if(key){document.body.inert=true;statusLabel('불러오는 중');poll()}
else if(output||mode==='dock'){
 window.addEventListener('storage',e=>{if(e.key===KEY&&e.newValue)receive(JSON.parse(e.newValue))})
 try{receive(JSON.parse(localStorage.getItem(KEY)))}catch{}
 statusLabel('이전 주소 · 새 출력/조작 주소 필요')
}else statusLabel('내 트리 만들기 필요')
