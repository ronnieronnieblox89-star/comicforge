const $=s=>document.querySelector(s),uid=()=>crypto.randomUUID(),esc=s=>String(s??'').replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`);
const STYLES=['Superhero comic','Manga','Cartoon','Anime','Realistic 3D','Fantasy','Webtoon','Black and white','Cinematic graphic novel'];
let db,ready=false,comic=null,page=0,sel=0,undo=[],redo=[],abort=null,mode='ai';
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const store=(n,m='readonly')=>db.transaction(n,m).objectStore(n);
const all=n=>req(store(n).getAll()),put=(n,v)=>req(store(n,'readwrite').put(v)),del=(n,id)=>req(store(n,'readwrite').delete(id));
const save=()=>{comic.updated=Date.now();return put('comics',comic).catch(e=>alert('Save failed: '+e.message))};

async function api(body){const r=await fetch('/api/generate',{method:'POST',headers:{'Content-Type':'application/json','x-app-password':localStorage.pw||''},body:JSON.stringify(body),signal:abort?.signal});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error(d.error||'Request failed ('+r.status+')');return d}
const shrink=file=>new Promise((ok,no)=>{if(!/png|jpeg|webp/.test(file.type))return no(Error('Use PNG, JPG or WebP'));const i=new Image();i.onload=()=>{const k=Math.min(1,768/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*k;c.height=i.height*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(i.src);ok(c.toDataURL('image/webp',.85))};i.onerror=()=>no(Error('Could not read image'));i.src=URL.createObjectURL(file)});
const cache={},load=src=>cache[src]??=new Promise(ok=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>ok(null);i.src=src});

/* page rendering: the same code draws the editor, reader and exports */
function layout(p){const rows=[];for(const n of p.panels){const last=rows.at(-1);if(!n.wide&&last?.length==1&&!last[0].wide)last.push(n);else rows.push([n])}
 const total=rows.reduce((s,r)=>s+Math.max(...r.map(n=>n.h)),0);let y=20;const out=new Map();
 for(const r of rows){const h=(1160-12*(rows.length-1))*Math.max(...r.map(n=>n.h))/total;r.forEach((n,i)=>{const w=r[0].wide?760:374;out.set(n,[20+i*386,y,w,h])});y+=h+12}return out}
function wrap(g,t,w){const lines=[];let l='';for(const word of t.split(/\s+/)){const next=l?l+' '+word:word;if(l&&g.measureText(next).width>w){lines.push(l);l=word}else l=next}return lines.concat(l)}
async function draw(cv,p){await document.fonts.ready;const imgs=await Promise.all(p.panels.map(n=>n.img?load(n.img):null));
 cv.width=800;cv.height=1200;const g=cv.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,800,1200);const L=layout(p);
 p.panels.forEach((n,k)=>{const[x,y,w,h]=L.get(n),i=imgs[k];g.save();g.beginPath();g.rect(x,y,w,h);g.clip();g.fillStyle=n.bg;g.fillRect(x,y,w,h);
  if(i){const s=Math.max(w/i.width,h/i.height);g.drawImage(i,x+(w-i.width*s)/2,y+(h-i.height*s)/2,i.width*s,i.height*s)}
  if(n.pending&&!i){g.fillStyle='#111';g.font='700 20px sans-serif';g.textAlign='center';g.fillText('Art not drawn yet',x+w/2,y+h/2)}
  if(n.narr){g.font='700 19px "Comic Neue",cursive';const l=wrap(g,n.narr,w-30);g.fillStyle='#ffe98a';g.fillRect(x+8,y+8,w-16,l.length*22+10);g.fillStyle='#111';g.textAlign='left';l.forEach((t,j)=>g.fillText(t,x+15,y+29+j*22))}
  for(const b of n.bubbles){g.font=`${b.size}px ${b.font}`;const bw=Math.min(w*.8,300),l=wrap(g,b.t,bw-24),lh=b.size*1.15,bh=l.length*lh+20,bx=x+b.x*(w-bw),by=y+b.y*Math.max(0,h-bh);
   g.fillStyle='#fff';g.strokeStyle='#111';g.lineWidth=3;g.beginPath();g.roundRect(bx,by,bw,bh,22);g.fill();g.stroke();g.fillStyle=b.color;g.textAlign='center';l.forEach((t,j)=>g.fillText(t,bx+bw/2,by+10+(j+.8)*lh));b.box=[bx,by,bw,bh]}
  if(n.sfx){g.font='56px Bangers,Impact';g.textAlign='right';g.lineWidth=8;g.strokeStyle='#111';g.strokeText(n.sfx,x+w-14,y+h-18);g.fillStyle='#ff3d5e';g.fillText(n.sfx,x+w-14,y+h-18)}
  g.restore();g.lineWidth=cv.id=='page'&&k==sel?9:5;g.strokeStyle=cv.id=='page'&&k==sel?'#8b3dff':'#111';g.strokeRect(x,y,w,h)})}

/* generation */
const bubble=t=>({t,x:.5,y:.6,size:21,color:'#111111',font:'"Comic Neue",cursive'});
const panel=(o={})=>({id:uid(),h:1,wide:false,bg:['#35d0ff','#8b3dff','#ff7a59','#2bd9a0'][Math.random()*4|0],img:'',scene:'',narr:'',sfx:'',bubbles:[],...o});
function demoScript(f){const beats=f.story.split(/(?<=[.!?])\s+/).filter(Boolean),lines=f.dialogue.split('\n').filter(Boolean);let k=0;
 return{pages:Array.from({length:f.pages},()=>({panels:Array.from({length:f.per},()=>{const i=k++;return{scene:beats[i%beats.length]||f.setting,narration:beats[i]||'',dialogue:lines[i]?[lines[i]]:[],sfx:i%3==2?'BOOM!':''}})}))}}
const info=f=>`Title: ${f.title}\nStory: ${f.story}\nGenre: ${f.genre}\nSetting: ${f.setting}\nAudience: ${f.audience}\nTone: ${f.tone}\nDialogue: ${f.dialogue}\nCharacters: ${f.cast.map(c=>`${c.name} (${c.desc}; outfit: ${c.outfit}; powers: ${c.powers})`).join('; ')}`;
const small=(src,max=768)=>load(src).then(i=>{if(!i)throw Error('The image could not be read');const k=Math.min(1,max/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=i.width*k;c.height=i.height*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);return c.toDataURL('image/webp',.85)});
async function image(prompt,refs=[]){const d=await api({type:'image',prompt,refs});if(!d.image?.startsWith('data:image/'))throw Error('The image API returned no image');return small(d.image)}
async function art(c,n){const refs=c.form.cast.filter(x=>x.img&&n.chars?.includes(x.name)).slice(0,4);
 return image(`${c.style} comic panel. No text, captions or speech bubbles. ${n.prompt||n.scene}\nScene: ${n.scene}\nAction and expressions: ${n.action||''}\nCamera: ${n.camera||''}\nBackground and lighting: ${n.light||''}\nReference images, in order: ${refs.map(x=>`${x.name} (${x.desc}; wearing ${x.outfit})`).join(', ')}. Keep each face, hairstyle, clothing, colours and distinctive features exactly as referenced.`,await Promise.all(refs.map(x=>small(x.img,511))))}
function fail(stage,e){const d=$('#err');d.hidden=false;d.innerHTML=`<p>${esc(stage)} failed: ${esc(e.message)}. Your story and finished panels are kept.</p><button>Retry</button><button>Dismiss</button>`;const[r,x]=d.querySelectorAll('button');x.onclick=()=>d.hidden=true;r.onclick=()=>{d.hidden=true;retry()}}
let retry=()=>{};
async function job(fn){if(abort)return note('Generation is already running');abort=new AbortController();$('#err').hidden=true;const s=$('#status');s.hidden=false;let stage='Generation';
 const step=(t,v,max)=>{stage=t;s.querySelector('span').textContent=t;const p=s.querySelector('progress');if(max){p.max=max;p.value=v}else p.removeAttribute('value')};
 try{step('Working');await fn(step)}catch(e){fail(stage,e.name=='AbortError'?Error('Cancelled'):e)}finally{abort=null;s.hidden=true;refresh()}}
function refresh(){if(location.hash!='#editor'||!comic)return;if(/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName))draw($('#page'),comic.pages[page]);else views.editor()}
function build(f,style,script){const cast=f.cast.map(x=>({...x}));for(const s of script.characters)if(!cast.some(x=>x.name==s.name))cast.push({name:s.name,desc:s.appearance,outfit:'',powers:'',img:''});
 return{id:uid(),title:f.title,style,story:script.story,form:{...f,cast},pages:script.pages.map(p=>({panels:p.panels.map(q=>panel({scene:q.scene,chars:q.characters,action:q.action,camera:q.camera,light:q.lighting,prompt:q.imagePrompt,pending:true,narr:q.narration,bubbles:q.dialogue.map((t,i)=>({...bubble(t),y:.55+i*.3}))}))}))}}
async function draw_all(c,step){const need=c.form.cast.filter(x=>!x.img&&c.pages.some(p=>p.panels.some(n=>n.chars?.includes(x.name))));
 for(const x of need){abort.signal.throwIfAborted();step(`Preparing characters: ${x.name}`);x.img=await image(`${c.style} character reference sheet, one character only, full body, plain background, no text. ${x.name}: ${x.desc}. Outfit: ${x.outfit}`);await put('comics',c);if(x.id){const saved=await req(store('chars').get(x.id));if(saved&&!saved.img)await put('chars',{...saved,img:x.img})}}
 for(let i=0;i<c.pages.length;i++)for(const{id,pending}of[...c.pages[i].panels]){if(!pending)continue;abort.signal.throwIfAborted();step(`Generating page ${i+1} of ${c.pages.length}`,i,c.pages.length);
  const find=()=>c.pages.flatMap(p=>p.panels).find(n=>n.id==id),n=find();if(!n)continue;const img=await art(c,n),now=find();if(now){now.img=img;now.pending=false}c.updated=Date.now();await put('comics',c);refresh()}
 step('Comic ready',1,1)}
const resume=c=>{retry=()=>resume(c);return job(step=>draw_all(c,step))};
function generate(f,style){if(!ready)return setupMsg();retry=()=>generate(f,style);return job(async step=>{step('Writing story and comic script');const script=await api({type:'script',pages:f.pages,per:f.per,prompt:info(f)});
 step('Assembling comic pages');const c=build(f,style,script);await put('comics',{...c,updated:Date.now()});comic=c;page=sel=0;undo=[];redo=[];retry=()=>resume(c);location.hash='editor';views.editor();await draw_all(c,step)})}
const setupMsg=()=>note('AI is not connected, so no comic was generated. On your computer, put CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in the .env file and restart node local.js. On Vercel, add them and APP_PASSWORD under Project > Settings > Environment Variables, then redeploy.');
function demo(f,style){const s=demoScript(f);comic={id:uid(),title:'DEMO: '+f.title,style,form:f,pages:s.pages.map(p=>({panels:p.panels.map(q=>panel({scene:q.scene,narr:q.narration,img:f.cast.find(x=>x.img)?.img||'',bubbles:q.dialogue.map(bubble)}))}))};page=sel=0;undo=[];redo=[];save().then(()=>location.hash='editor')}

/* views */
const app=$('#app'),on=(s,e,f)=>app.querySelectorAll(s).forEach(el=>el.addEventListener(e,ev=>f(el,ev)));
const card=(href,t,d)=>`<a class="card" href="#${href}"><h3>${t}</h3><p>${d}</p></a>`;
const views={
home(){app.innerHTML=`<h1>Forge your own comic universe</h1><div class="grid">${card('create','✨ Create New Comic','Start from a story or drawings')}${card('chars','🦸 Character Studio','Build your cast')}${card('story','📝 Story Generator','Turn an idea into a script')}${card('editor','🎨 Comic Editor','Arrange panels and words')}${card('library','📚 My Comic Library','Continue, read, export')}${card('settings','⚙️ Settings','API connection')}</div>`},
create(){app.innerHTML=`<h2>Choose how to create</h2><div class="grid">${card('story','🤖 AI Comic Generator','Describe characters and a storyline')}${card('chars','✏️ Upload Drawing Reference','Upload and name your drawings, then write the story')}</div>`;on('.card','click',a=>mode=a.hash=='#chars'?'ref':'ai')},
async chars(){const cs=await all('chars');app.innerHTML=`<h2>Character Studio</h2><label>Upload drawings (one character each)<input type="file" id="up" multiple accept="image/png,image/jpeg,image/webp"></label><button id="new">Add without drawing</button> <a href="#story"><button class="go">Next: write the story</button></a><div class="grid">${cs.map(c=>`<div class="card" data-id="${c.id}">${c.img?`<img class="ref" src="${c.img}" alt="${esc(c.name)}">`:''}${['name','desc','powers','outfits','outfit'].map((k,i)=>`<label>${['Name','Personality and appearance','Powers and abilities','Saved outfits (one per line)','Outfit to wear now'][i]}<textarea rows="${i?2:1}" data-k="${k}">${esc(c[k])}</textarea></label>`).join('')}<label>Add or replace drawing<input type="file" class="rep" accept="image/png,image/jpeg,image/webp"></label><button class="rmimg">Remove drawing</button><button class="rm">Delete</button></div>`).join('')}</div>`;
 const add=async(name,img='')=>put('chars',{id:uid(),name,img,desc:'',powers:'',outfits:'',outfit:''}),get=el=>cs.find(c=>c.id==el.closest('[data-id]').dataset.id),again=()=>views.chars();
 on('#new','click',async()=>{await add('New hero');again()});
 on('#up','change',async el=>{try{for(const f of el.files)await add(f.name.replace(/\.\w+$/,''),await shrink(f))}catch(e){alert(e.message)}again()});
 on('[data-k]','change',(el)=>{const c=get(el);c[el.dataset.k]=el.value;put('chars',c)});
 on('.rep','change',async el=>{const c=get(el);try{c.img=await shrink(el.files[0]);await put('chars',c)}catch(e){alert(e.message)}again()});
 on('.rmimg','click',async el=>{const c=get(el);c.img='';await put('chars',c);again()});
 on('.rm','click',async el=>{if(confirm('Delete this character?')){await del('chars',get(el).id);again()}})},
async story(){const cs=await all('chars'),f=(n,l,v='')=>`<label>${l}<input name="${n}" value="${v}"></label>`;
 app.innerHTML=`<h2>Story Creator</h2><form>${f('title','Comic title','Untitled')}<label>Story description<textarea name="story" rows="5" required></textarea></label>${mode=='ai'?'<label>Describe your characters<textarea name="extra"></textarea></label>':''}<p>Saved characters</p>${cs.map(c=>`<label><input type="checkbox" name="cast" value="${c.id}" ${mode=='ref'?'checked':''}> ${esc(c.name)}</label>`).join('')||'<a href="#chars">Add characters in the studio</a>'}${f('genre','Genre','Adventure')}${f('setting','Setting')}${f('audience','Target audience','All ages')}${f('tone','Story tone','Exciting')}<label>Dialogue (one line per bubble)<textarea name="dialogue"></textarea></label><label>Pages<input type="number" name="pages" value="2" min="1" max="12"></label><label>Panels per page<input type="number" name="per" value="4" min="1" max="6"></label><h3>Art style</h3><div class="grid">${STYLES.map((s,i)=>`<label class="card"><input type="radio" name="style" value="${s}" ${i?'':'checked'}> ${s}</label>`).join('')}</div><button type="button" id="expand">✨ Expand into script</button><button type="button" id="gen" class="go">Generate comic</button><button type="button" id="demo">Try demo layout (no AI)</button></form><pre id="out" style="white-space:pre-wrap"></pre>`;
 const form=app.querySelector('form'),read=()=>{const d=new FormData(form),o=Object.fromEntries(d);o.cast=cs.filter(c=>d.getAll('cast').includes(c.id));if(o.extra)o.cast.push({name:'Described cast',desc:o.extra,outfit:'',powers:''});o.pages=Math.min(12,+o.pages||1);o.per=Math.min(6,+o.per||4);return o};
 const draft=JSON.parse(sessionStorage.draft||'{}');for(const[k,v]of Object.entries(draft)){const el=form.elements[k];if(el&&k!='cast')el.value=v}
 form.oninput=()=>sessionStorage.draft=JSON.stringify(Object.fromEntries(new FormData(form)));on('form','submit',(_,e)=>e.preventDefault());
 const go=fn=>{if(!form.reportValidity())return;const o=read();fn(o,o.style)};on('#gen','click',()=>go(generate));on('#demo','click',()=>go(demo));
 on('#expand','click',()=>{if(!ready)return setupMsg();if(!form.reportValidity())return;retry=()=>app.querySelector('#expand')?.click();job(async step=>{step('Writing story and comic script');const o=read(),s=await api({type:'script',pages:o.pages,per:o.per,prompt:info(o)});$('#out').textContent=s.story+'\n\n'+s.pages.map((p,i)=>`PAGE ${i+1}\n`+p.panels.map((q,j)=>`Panel ${j+1} (${q.camera}): ${q.scene}\n ${q.narration}\n ${q.dialogue.join(' / ')}`).join('\n')).join('\n\n')})})},
async library(){const list=(await all('comics')).sort((a,b)=>b.updated-a.updated);app.innerHTML=`<h2>My Comic Library</h2><input id="q" placeholder="Search by title"><div class="grid">${list.map(c=>`<div class="card" data-id="${c.id}"><h3>${esc(c.title)}</h3><p>${c.pages.length} pages, ${esc(c.style)}</p>${['Edit','Read','Rename','Duplicate','Delete'].map(a=>`<button>${a}</button>`).join('')}</div>`).join('')||'<p>No comics yet. <a href="#create">Create your first.</a></p>'}</div>`;
 on('#q','input',el=>app.querySelectorAll('[data-id]').forEach(d=>d.hidden=!d.querySelector('h3').textContent.toLowerCase().includes(el.value.toLowerCase())));
 on('[data-id] button','click',async b=>{const c=list.find(c=>c.id==b.parentNode.dataset.id),a=b.textContent;if(a=='Edit'){comic=c;page=sel=0;undo=[];redo=[];location.hash='editor';return}if(a=='Read')return reader(c);
  if(a=='Rename'){const t=prompt('New title',c.title);if(t)await put('comics',{...c,title:t})}if(a=='Duplicate')await put('comics',{...structuredClone(c),id:uid(),title:c.title+' copy'});if(a=='Delete'&&confirm('Delete this comic?')){await del('comics',c.id);if(comic?.id==c.id)comic=null}views.library()})},
editor(){if(!comic){app.innerHTML='<h2>Comic Editor</h2><p><a href="#library">Open a comic</a> or <a href="#create">create one</a>.</p>';return}
 page=Math.min(page,comic.pages.length-1);const P=comic.pages[page];sel=Math.min(sel,P.panels.length-1);const n=P.panels[sel],b=n.bubbles;
 app.innerHTML=`<h2>${esc(comic.title)}</h2><div>${['◀ Page','Page ▶','Add page','Add cover','Delete page','Undo','Redo','Read','PNG','All PNGs','PDF','Regenerate comic','Retry missing art'].map(a=>`<button data-a="${a}">${a}</button>`).join('')} Page ${page+1}/${comic.pages.length}</div><div class="edit"><canvas id="page"></canvas><div class="card"><h3>Panel ${sel+1}</h3>${['Add panel','Remove panel','Move earlier','Move later','Toggle width','Regenerate panel','Remove art'].map(a=>`<button data-a="${a}">${a}</button>`).join('')}<label>Height<input type="range" data-n="h" min="0.5" max="3" step="0.25" value="${n.h}"></label><label>Scene to draw<textarea data-n="scene">${esc(n.scene)}</textarea></label><label>Narration<textarea data-n="narr">${esc(n.narr)}</textarea></label><label>Sound effect<input data-n="sfx" value="${esc(n.sfx)}"></label><label>Background <input type="color" data-n="bg" value="${n.bg}"></label><label>Upload image<input type="file" id="img" accept="image/png,image/jpeg,image/webp"></label><button data-a="Add bubble">Add speech bubble</button><p>Drag bubbles on the page to move them.</p>${b.map((q,i)=>`<fieldset data-b="${i}"><textarea data-q="t">${esc(q.t)}</textarea><label>Size<input type="range" data-q="size" min="12" max="48" value="${q.size}"></label><input type="color" data-q="color" value="${q.color}"><select data-q="font">${[['Comic','"Comic Neue",cursive'],['Bangers','Bangers'],['Clean','Sora']].map(([l,v])=>`<option value="${esc(v)}" ${v==q.font?'selected':''}>${l}</option>`).join('')}</select><button data-a="Delete bubble">Delete</button></fieldset>`).join('')}</div></div>`;
 const cv=$('#page');draw(cv,P);
 const mark=()=>{undo.push(JSON.stringify(comic.pages));undo=undo.slice(-30);redo=[]},done=()=>{save();views.editor()};
 on('[data-n]','change',el=>{mark();n[el.dataset.n]=el.type=='range'?+el.value:el.value;done()});
 on('[data-q]','change',el=>{mark();b[el.closest('[data-b]').dataset.b][el.dataset.q]=el.type=='range'?+el.value:el.value;done()});
 on('#img','change',async el=>{try{const s=await shrink(el.files[0]);mark();n.img=s;done()}catch(e){alert(e.message)}});
 on('[data-a]','click',el=>{const a=el.dataset.a,i=sel;
  if(a=='◀ Page'||a=='Page ▶'){page=Math.max(0,Math.min(comic.pages.length-1,page+(a[0]=='◀'?-1:1)));sel=0;return views.editor()}
  if(a=='Read')return reader(comic);if(a=='PNG')return png(page);if(a=='All PNGs')return comic.pages.reduce((p,_,i)=>p.then(()=>png(i)),Promise.resolve());if(a=='PDF')return pdf();
  if(a=='Regenerate comic'){if(confirm('Create a fresh copy from the original story?'))generate(comic.form,comic.style);return}
  if(a=='Retry missing art'){if(!ready)return setupMsg();return resume(comic)}
  if(a=='Regenerate panel'){if(!ready)return setupMsg();const c=comic;retry=()=>el.click();return job(async step=>{step('Redrawing panel');const img=await art(c,n),now=c.pages.flatMap(p=>p.panels).find(x=>x.id==n.id);if(now){mark();now.img=img;now.pending=false;await put('comics',c)}})}
  if(a=='Undo'||a=='Redo'){const[from,to]=a=='Undo'?[undo,redo]:[redo,undo];if(from.length){to.push(JSON.stringify(comic.pages));comic.pages=JSON.parse(from.pop());done()}return}
  mark();
  if(a=='Add page'){comic.pages.splice(++page,0,{panels:[panel()]});sel=0}
  if(a=='Add cover'){comic.pages.unshift({panels:[panel({wide:true,scene:'Front cover: '+comic.title,sfx:comic.title})]});page=sel=0}
  if(a=='Delete page'&&comic.pages.length>1)comic.pages.splice(page,1);
  if(a=='Add panel'&&P.panels.length<8){P.panels.push(panel());sel=P.panels.length-1}
  if(a=='Remove panel'&&P.panels.length>1)P.panels.splice(i,1);
  const j=i+(a=='Move earlier'?-1:a=='Move later'?1:0);if(j!=i&&P.panels[j]){[P.panels[i],P.panels[j]]=[P.panels[j],n];sel=j}
  if(a=='Toggle width')n.wide=!n.wide;if(a=='Remove art')n.img='';if(a=='Add bubble')b.push(bubble('Type here'));if(a=='Delete bubble')b.splice(el.closest('[data-b]').dataset.b,1);done()});
 const pos=e=>{const r=cv.getBoundingClientRect();return[(e.clientX-r.left)*800/r.width,(e.clientY-r.top)*1200/r.height]},inside=([x,y],[a,c,w,h])=>x>=a&&x<=a+w&&y>=c&&y<=c+h;let drag;
 cv.onpointerdown=e=>{const p=pos(e),L=layout(P);for(const[k,q]of P.panels.entries())for(const u of q.bubbles)if(u.box&&inside(p,u.box)){mark();sel=k;drag={u,p,x:u.x,y:u.y,r:L.get(q)};cv.setPointerCapture(e.pointerId);return}const k=P.panels.findIndex(q=>inside(p,L.get(q)));if(k>=0){sel=k;views.editor()}};
 cv.onpointermove=e=>{if(!drag)return;const p=pos(e),{u,r}=drag,c=v=>Math.max(0,Math.min(1,v));u.x=c(drag.x+(p[0]-drag.p[0])/(r[2]-u.box[2]||1));u.y=c(drag.y+(p[1]-drag.p[1])/(r[3]-u.box[3]||1));draw(cv,P)};
 cv.onpointerup=cv.onpointercancel=()=>{if(drag){drag=null;done()}}},
settings(){app.innerHTML=`<h2>Settings</h2><p>API: ${ready?'connected':'not configured (demo mode)'}</p><label>App password (matches APP_PASSWORD on the server)<input type="password" id="pw" value="${esc(localStorage.pw)}"></label><p>API keys are set in your Vercel project, never here. See README.md.</p>`;on('#pw','change',el=>localStorage.pw=el.value)}};
async function png(i){const c=document.createElement('canvas');await draw(c,comic.pages[i]);const a=document.createElement('a');a.href=c.toDataURL('image/png');a.download=`${comic.title}-${i+1}.png`;a.click();await new Promise(r=>setTimeout(r,300))}
async function pdf(){if(!window.jspdf)return alert('PDF library did not load. Check your connection.');const d=new jspdf.jsPDF({unit:'px',format:[800,1200],hotfixes:['px_scaling']});for(const[i,p]of comic.pages.entries()){const c=document.createElement('canvas');await draw(c,p);if(i)d.addPage();d.addImage(c.toDataURL('image/jpeg',.92),'JPEG',0,0,800,1200)}d.save(comic.title+'.pdf')}
async function reader(c){const r=$('#reader');r.hidden=false;r.innerHTML='<button>Close</button>';r.firstChild.onclick=()=>{r.hidden=true;if(document.fullscreenElement)document.exitFullscreen()};r.requestFullscreen?.().catch(()=>{});for(const p of c.pages){const cv=document.createElement('canvas');r.append(cv);await draw(cv,p)}}
const route=()=>(views[location.hash.slice(1)]||views.home)();
$('#cancel').onclick=()=>abort?.abort();
const open=indexedDB.open('comicforge',1);open.onupgradeneeded=()=>['comics','chars'].forEach(n=>open.result.createObjectStore(n,{keyPath:'id'}));
req(open).then(async d=>{db=d;ready=await fetch('/api/generate').then(r=>r.json()).then(d=>!!d.ready).catch(()=>false);if(!ready)$('#banner').textContent='DEMO MODE: no AI connected. Scripts are your own text split into panels, and art is your uploads or flat colour.';addEventListener('hashchange',route);route()}).catch(e=>$('#app').textContent='Storage unavailable: '+e.message);
