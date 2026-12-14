import {fields,groups,presets,suggestions,priceLabel,sortCatalog} from './studio-data.js';
import {productMarkup} from './product.js';
const $=q=>document.querySelector(q);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const dash=$('#dash'),editor=$('#editor'),modal=$('#modal'),login=$('#login');
const btn=(label,action,css='')=>`<button type="button" class="${css}" data-do="${action}">${esc(label)}</button>`;
const options=(values,active)=>values.map(v=>`<option ${v===active?'selected':''}>${esc(v)}</option>`).join('');
const unique=values=>[...new Map(values.map(s=>s.trim()).filter(Boolean).map(s=>[s.toLowerCase(),s])).values()];
const cacheKey='hs:recovery:2';
let rows=[],studio,revision,draft,filter='All',dirty=false,working=false,pending=0,history=[],generation=0,sessionLost=false;
let previewTimer,storeTimer,watch=0;
const originalPhotos=new WeakMap();
function message(text){$('#admin-message').textContent=text;}
function screen(node){
  for(const el of [dash,editor,login])el.hidden=el!==node;
  $('#signout').hidden=node!==dash;
  window.scrollTo(0,0);
}
async function api(path='catalog',body){
  const res=await fetch('/api/'+path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,cache:'no-store'});
  const data=await res.json().catch(()=>({error:'Studio services are unavailable.'}));
  if(res.status===401){
    modal.close();sessionLost=!!draft;screen(login);
  }
  if(!res.ok||data.error)throw Error(data.error||'Please try again.');
  return data;
}
async function run(fn){
  if(working)return;
  working=true;
  try{await fn();}
  catch(e){if(!modal.open&&draft&&!editor.hidden)status(e.message);
    else if(modal.open)$('#dialog-error').textContent=e.message;
    else message(e.message);}
  finally{working=false;}
}
function dialog(title,html,kind=''){
  modal.className=kind;
  modal.innerHTML=`<div class="bar"><h2>${esc(title)}</h2>${btn('Close','close')}</div><p id="dialog-error" role="alert"></p>${html}`;
  modal.querySelector('[data-do=close]').onclick=()=>modal.close();
  modal.showModal();modal.scrollTop=0;
}
function status(text){$('#progress').textContent=text;}
function recovery(){
  try{return JSON.parse(localStorage.getItem(cacheKey));}catch{return null;}
}
function stash(){
  clearTimeout(storeTimer);
  if(!draft||!dirty)return;
  try{localStorage.setItem(cacheKey,JSON.stringify({draft,revision}));$('#saved').textContent='Backed up on this device';}
  catch{$('#saved').textContent='Backup unavailable · Save a draft';}
}
function discard(){try{localStorage.removeItem(cacheKey);}catch{}}
function changed(){
  dirty=true;$('#saved').textContent='Editing…';clearTimeout(storeTimer);
  storeTimer=setTimeout(stash,450);clearTimeout(previewTimer);
  previewTimer=setTimeout(renderSide,220);
}
window.addEventListener('pagehide',stash);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stash();});
window.addEventListener('beforeunload',ev=>{if(dirty||pending){stash();ev.preventDefault();ev.returnValue='';}});
function reset(){
  generation++;dirty=false;pending=0;draft=null;revision=null;history=[];
  clearTimeout(previewTimer);clearTimeout(storeTimer);editor.replaceChildren();
}
async function dashboard(){
  const data=await api();
  studio=data.studio;rows=sortCatalog(data.items,studio.data.order);
  $('#security').hidden=!data.needsSetup;
  screen(dash);renderRows();
}
function renderRows(){
  const cached=recovery();
  $('#resume').innerHTML=cached?`<div class="recover">Unfinished · ${esc(cached.draft.title||'New product')} ${btn('Resume','resume')} ${btn('Discard','discard')}</div>`:'';
  $('#filters').innerHTML=['All','Published','Draft','Preorders','Archived'].map(v=>`<button aria-pressed="${filter===v}">${v}</button>`).join('');
  const q=$('#search').value.trim().toLowerCase();
  const visible=rows.filter(i=>i.title.toLowerCase().includes(q)&&(filter==='All'||filter===i.status||filter==='Preorders'&&i.availability==='Preorder'));
  $('#rows').innerHTML=visible.map(i=>{
    const live=i.status==='Published',closed=i.closeAt&&Date.parse(i.closeAt)<=Date.now()&&i.availability==='Preorder';
    return `<article data-id="${i.id}">
      ${i.hasPhoto?`<img loading="lazy" alt="" src="/api/catalog?thumb=${i.id}">`:'<span class="no-photo">No photo</span>'}
      <div><small>${esc(i.status)} · ${esc(i.category)}${live&&i.featured?' · ★ Featured':''}</small>
      <h3>${esc(i.title)}</h3><p>${esc([i.price,closed?'Preorder closed':i.availability].filter(Boolean).join(' · '))}</p></div>
      <div class="commands">${btn('Edit','edit','primary')}${btn('Copy','copy')}
      ${live?btn(i.featured?'Unfeature':'Feature','feature')+`<a target="_blank" rel="noopener" href="../designs/${i.id}/index.html">View ↗</a>`:''}
      ${btn(i.status==='Archived'?'Restore draft':'Archive','archive')}</div></article>`;
  }).join('')||'<p>No products found. Try another filter or add a product.</p>';
}
function slots(id){return rows.filter(i=>i.id!==id&&i.status==='Published'&&i.featured).length;}
async function report(result,text,id){
  message(text+' Checking the site…');
  const token=++watch;
  for(let n=0;n<48&&token===watch;n++){
    await new Promise(r=>setTimeout(r,5000));
    if(token!==watch)return;
    try{
      const data=await (await fetch('../release.json',{cache:'no-store'})).json();
      if(token!==watch)return;
      if(data.commits.includes(result.commit)){
        message(text+' Site updated.');
        if(id){const a=document.createElement('a');a.href='../designs/'+id+'/index.html';a.textContent=' View product ↗';a.target='_blank';$('#admin-message').append(a);}
        return;
      }
    }catch{}
  }
  if(token===watch)message(text+' Still waiting for the site update. Check Netlify before retrying.');
}
async function refreshAfter(result,text,id){
  watch++;message(text);screen(dash);
  try{await dashboard();}catch{$('#rows').replaceChildren();message(text+' Refresh to see the updated list.');return;}
  void report(result,text,id);
}
async function saveStudio(data){
  const result=await api('catalog',{studio:data,sha:studio.sha});
  studio=result;sortCatalog(rows,studio.data.order);renderRows();modal.close();
  if(draft){
    const menu=$('#template');
    menu.innerHTML='<option value="">Choose a template (optional)</option>'+allTemplates().map((t,n)=>`<option value="${n}">${esc(t.name)}</option>`).join('');
    status('Template saved.');
  }else message('Studio settings saved.');
  return result;
}
function newItem(){
  return {id:'',title:'',description:'',category:'Apparel',status:'Draft',availability:'Made to order',featured:false,rank:10,price:'',pricing:null,closeAt:'',prompt:'Name or initials',photos:[],...Object.fromEntries(Object.keys(fields).map(k=>[k,[]]))};
}
function start(item,sha,restore=false){
  if(!restore&&recovery()){
    if(!confirm('Replace your unfinished work on this device? Choose Cancel to resume it first.'))return;
    discard();
  }
  watch++;reset();revision=sha;draft=item;message('');screen(editor);
  buildEditor();if(restore||!sha&&draft.title)changed();
}
$('#add').onclick=()=>start(newItem(),null);
$('#search').oninput=renderRows;
$('#filters').onclick=e=>{if(e.target.matches('button')){filter=e.target.textContent;renderRows();}};
$('#resume').onclick=e=>{
  const c=recovery();
  if(e.target.dataset.do==='resume'&&c)start(c.draft,c.revision,true);
  if(e.target.dataset.do==='discard'&&confirm('Discard your local backup?')){discard();renderRows();}
};
$('#rows').onclick=e=>{
  const action=e.target.dataset.do;if(!action)return;
  const id=e.target.closest('article').dataset.id;
  run(async()=>{
    const {item,sha}=await api('catalog?id='+id);
    if(action==='edit')return start(item,sha);
    if(action==='copy')return start({...item,id:'',title:(item.title.slice(0,93)+' (copy)'),featured:false,status:'Draft',closeAt:''},null);
    if(action==='feature'){
      if(!item.featured&&slots(id)>=4)throw Error('Four homepage spots are filled. Unfeature a product first.');
      item.featured=!item.featured;
    }else{
      if(item.status!=='Archived'&&!confirm('Archive “'+item.title+'”? It will leave the storefront.'))return;
      item.status=item.status==='Archived'?'Draft':'Archived';item.featured=false;
    }
    await refreshAfter(await api('catalog',{id,item,sha}),'Product updated.');
  });
};
function movable(box,values,render,move){
  box.innerHTML=values.map((v,i)=>`<div class="move" draggable="true" data-n="${i}">${render(v,i)}<button type="button" aria-label="Move up" data-step="-1" ${i?'':'disabled'}>↑</button><button type="button" aria-label="Move down" data-step="1" ${i===values.length-1?'disabled':''}>↓</button></div>`).join('');
  let from;
  box.ondragstart=e=>{from=+e.target.closest('.move').dataset.n;e.dataTransfer.setData('text/plain',String(from));};
  box.ondragover=e=>e.preventDefault();
  box.ondrop=e=>{e.preventDefault();const row=e.target.closest('.move');if(row&&Number.isInteger(from))move(from,+row.dataset.n);from=null;};
  box.ondragend=()=>from=null;
  box.onclick=e=>{if(e.target.dataset.step){const i=+e.target.closest('.move').dataset.n;move(i,i+Number(e.target.dataset.step));}};
}
function moveTo(arr,a,b){arr.splice(b,0,...arr.splice(a,1));}
$('#reorder').onclick=()=>{
  const order=[...rows];
  dialog('Display order','<p>Drag or use arrows. Featured products follow this order.</p><div id="order"></div>'+btn('Save order','order','primary'));
  function draw(){movable($('#order'),order,i=>`<span>${esc(i.title)} · ${esc(i.status)}</span>`,(a,b)=>{moveTo(order,a,b);draw();});}
  draw();
  $('[data-do=order]').onclick=()=>run(async()=>{const result=await saveStudio({...studio.data,order:order.map(i=>i.id)});void report(result,'Order saved.');});
};
const names={...fields,prompts:'Personalization prompts'};
$('#library').onclick=()=>{
  const data=structuredClone(studio.data);
  data.samples??={};
  dialog('Studio library',`<p>Save favorites to reuse across products. Removing a favorite won’t change existing listings.</p>
    <div id="favorites"></div>
    <details><summary>Stitched sample photos</summary><p>Upload a labeled chart for each group. These are shared on every product offering that group.</p>
    ${['fonts','monograms'].map(k=>`<label>${names[k]}<input type="file" data-sample="${k}" accept="image/*,.heic,.heif"></label><div id="chart-${k}"></div>`).join('')}</details><h3>My templates</h3><div id="templates"></div>${btn('Save library','library','primary')}`);
  function draw(){
    $('#favorites').innerHTML=Object.entries(names).map(([k,v])=>`<details><summary>${v} · ${data.library[k].length}</summary>
      <label>One per line<textarea rows="5" data-list="${k}">${esc(data.library[k].join('\n'))}</textarea></label></details>`).join('');
    drawTemplates();
  }
  function drawTemplates(){
    $('#templates').innerHTML=data.templates.map((v,n)=>`<div class="bar">${esc(v.name)}${btn('Remove','remove'+n)}</div>`).join('')||'<p>Use “Save as template” when editing a product.</p>';
  }
  draw();
  for(const field of modal.querySelectorAll('[data-sample]')){
    const key=field.dataset.sample;
    const box=$('#chart-'+key);
    function show(){
      box.innerHTML=data.samples[key]?`<img width="160" alt="" src="${esc(data.samples[key])}">${btn('Remove sample','remove')}`:'';
      box.onclick=e=>{if(e.target.matches('button')){delete data.samples[key];field.value='';show();}};
    }
    show();
    field.onchange=()=>run(async()=>{
      if(!field.files.length)return;
      const save=modal.querySelector('[data-do=library]');
      save.disabled=true;box.textContent='Preparing sample…';
      try{data.samples[key]=await prepareStudioPhoto(field.files[0]);}
      finally{show();save.disabled=false;}
    });
  }
  $('#templates').onclick=e=>{if(e.target.dataset.do){data.templates.splice(+e.target.dataset.do.slice(6),1);drawTemplates();}};
  $('[data-do=library]').onclick=()=>run(async()=>{
    for(const el of modal.querySelectorAll('textarea'))data.library[el.dataset.list]=unique(el.value.split('\n'));
    await saveStudio(data);
  });
};
const dollar=n=>n==null?'':(n/100).toFixed(2);
const cents=v=>v===''?null:Math.round(Number(v)*100);
const priceInput=(key,label,value)=>`<label>${esc(label)}<input type="number" min="0" step=".01" max="99999.99" inputmode="decimal" data-price="${key}" value="${dollar(value)}"></label>`;
const allTemplates=()=>[...studio.data.templates,...presets];
function buildEditor(){
  const i=draft;
  const template=allTemplates().map((t,n)=>`<option value="${n}">${esc(t.name)}</option>`).join('');
  const local=i.closeAt?new Date(Date.parse(i.closeAt)-new Date(i.closeAt).getTimezoneOffset()*60000).toISOString().slice(0,16):'';
  editor.innerHTML=`<div class="bar"><button type="button" id="back">‹ Products</button><h1>${revision?'Edit product':'New product'}</h1></div>
    <div class="workspace"><form id="entry" novalidate>
    <label>Start with a template<select id="template"><option value="">Choose a template (optional)</option>${template}</select></label>
    <details open><summary>Photos <small id="count"></small></summary>
      <div class="uploads"><label>＋ Add photos<input id="upload" type="file" multiple accept="image/*,.heic,.heif"></label>
      <label>Camera<input type="file" accept="image/*" capture="environment"></label></div>
      <p id="photo-state" role="status">First photo is the cover. Add up to six.</p>
      <div id="photos"></div>${btn('Undo photo change','undo')}</details>
    <details open><summary>Product details</summary>
      <label>Product name<input name="title" maxlength="100" placeholder="Monogrammed sweatshirt" value="${esc(i.title)}"></label>
      <label>Category<select name="category">${options(['Apparel','Gifts'],i.category)}</select></label>
      <label>Description<textarea name="description" rows="3" maxlength="2400" placeholder="Fabric, fit and the details that make it special">${esc(i.description)}</textarea></label>
      <label>Pricing<select id="price-mode">
      <option value="fixed">Fixed price</option><option value="starting">Starting at</option><option value="garment">By garment</option><option value="quote">Contact for pricing</option><option value="text">Custom price text</option></select></label>
      <div id="prices"></div></details>
    <details id="personal"><summary>Personalization <small id="option-count"></small></summary>
      <p>Tap to include a choice. Each group you include is required when requesting a design.</p>
      <div id="choices"></div>
      <label>Ask for a name or initials<input name="prompt" list="prompts" placeholder="Leave blank for none" maxlength="160" value="${esc(i.prompt)}"></label>
      <datalist id="prompts">${options(unique([...studio.data.library.prompts,...suggestions.prompts]))}</datalist>
      <p>Leave blank to skip lettering. Add a labeled sample photo to show fonts and monograms.</p>
      ${btn('Save as template','template')}</details>
    <details open><summary>Publishing</summary>
      <label>Availability<select name="availability">${options(['Made to order','Preorder','Design idea','Unavailable'],i.availability)}</select></label>
      <label id="deadline">Preorder closes · your local time<input type="datetime-local" name="closeAt" value="${local}"></label>
      <label class="check"><input type="checkbox" name="featured" ${i.featured?'checked':''}>Feature on homepage · ${Math.max(0,4-slots(i.id))} spots available for this product</label>
      <p id="checklist"></p>
      <small>Saved products, including drafts and photos, are stored in the public GitHub repository. Only published items appear in the shop.</small>
      ${revision?btn('Delete product','delete','danger'):''}</details>
    </form><aside><small>Storefront preview</small><div id="side"></div></aside></div>
    <div class="dock"><div id="progress" role="status"></div><small id="saved">${esc(i.status)}</small>
    <div class="dockbuttons">${btn('Preview','preview')}${btn(i.status==='Published'?'Unpublish':'Save draft','save')}${btn(i.status==='Published'?'Update':'Publish','publish','primary')}</div></div>`;
  $('#price-mode').value=i.pricing?.mode||(i.price==='Contact for pricing'?'quote':i.price?'text':'fixed');
  if(!i.price&&!i.pricing&&!revision)i.pricing={mode:'fixed',base:null,rates:[],extra:0};
  if(!i.price&&!i.pricing)$('#price-mode').value='text';
  $('#deadline').hidden=i.availability!=='Preorder';
  drawOptions();drawPrices();drawPhotos();renderSide();
  $('#entry').onsubmit=e=>e.preventDefault();
  $('#entry').oninput=e=>{
    const el=e.target;
    if(el.name){
      if(el.name==='closeAt')i.closeAt=el.value?new Date(el.value).toISOString():'';
      else i[el.name]=el.type==='checkbox'?el.checked:el.value;
      if(el.name==='availability'){
        $('#deadline').hidden=i.availability!=='Preorder';
        if($('#deadline').hidden){i.closeAt='';$('[name=closeAt]').value='';}
      }
      if(el.name==='prompt')syncExtra();
    }else if(el.dataset.price){
      const key=el.dataset.price;
      if(key==='text')i.price=el.value;
      else if(key.startsWith('rate'))i.pricing.rates[Number(key.slice(4))]=cents(el.value);
      else i.pricing[key]=cents(el.value)??(key==='extra'?0:null);
    }else return;
    changed();
  };
  $('#price-mode').onchange=e=>{
    const mode=e.target.value;
    i.price=mode==='quote'?'Contact for pricing':'';
    i.pricing=['text','quote'].includes(mode)?null:{mode,base:i.pricing?.base??null,rates:i.styles.map(()=>null),extra:i.pricing?.extra||0};
    drawPrices();changed();
  };
  $('#template').onchange=e=>{
    if(e.target.value==='')return;
    if(pending){e.target.value='';return status('Finish adding photos before applying a template.');}
    const t=allTemplates()[Number(e.target.value)];
    e.target.value='';
    if((dirty||revision)&&!confirm('Replace options, category, availability and pricing? Your photos, name and description will stay.'))return;
    const {name,...values}=structuredClone(t);
    const next={...newItem(),...values};
    for(const k of [...Object.keys(fields),'availability','price','pricing','prompt','category','closeAt'])i[k]=next[k];
    buildEditor();changed();
  };
  for(const el of editor.querySelectorAll('[type=file]'))el.onchange=()=>{const files=[...el.files];el.value='';void addFiles(files);};
  $('#back').onclick=()=>{
    if(pending||working)return status('Please wait for this operation to finish.');
    if(dirty&&!confirm('Return to products? Your unfinished changes remain on this device.'))return;
    stash();if(dirty&&!recovery()&&!confirm('Backup unavailable. Discard your changes?'))return;
    reset();screen(dash);renderRows();
  };
}
function drawPrices(){
  const p=draft.pricing;
  $('#prices').innerHTML=p?
    (p.mode==='garment'?(draft.styles.map((s,n)=>priceInput('rate'+n,s+' ($)',p.rates[n])).join('')||btn('Choose garment styles below','styles')):priceInput('base','Price ($)',p.base))+
    '<div id="fee">'+priceInput('extra','Optional lettering fee ($)',p.extra||null)+'</div>':
    $('#price-mode').value==='text'?`<label>Price text<input data-price="text" maxlength="70" value="${esc(draft.price)}" placeholder="From $25"></label>`:'';
  syncExtra();
}
function syncExtra(){if($('#fee'))$('#fee').hidden=!draft.prompt.trim();}
function drawOptions(){
  $('#choices').innerHTML=Object.entries(fields).map(([k,label])=>{
    const defaults=unique([...suggestions[k],...studio.data.library[k],...draft[k]]);
    return `<section data-key="${k}"><div class="bar"><h3>${label}</h3>${draft[k].length?btn('Clear','clear'):''}</div>
      ${k==='sizes'?Object.keys(groups).map(g=>btn('+ '+g,'group')).join(''):''}
      <div class="chips">${defaults.map(v=>`<button type="button" data-do="chip" aria-pressed="${draft[k].includes(v)}">${esc(v)}</button>`).join('')}</div>
      <div class="bar"><input aria-label="Add ${label}" placeholder="Add a choice" maxlength="100">${btn('Add','option')}</div></section>`;
  }).join('');
  for(const chip of document.querySelectorAll('[data-key=colors] .chips button,[data-key=fabrics] .chips button')){
    const color=chip.textContent.trim();
    if(/^(#[a-f0-9]{3}|#[a-f0-9]{6}|[a-z]+)$/i.test(color)&&CSS.supports('color',color)){
      chip.classList.add('thread-chip');chip.style.setProperty('--chip',color);
    }
  }
  $('#choices').onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('input')){e.preventDefault();e.target.nextElementSibling.click();}};
}
function editChoices(button,action){
  const section=button.closest('section'),k=section.dataset.key;
  const old=draft[k],value=button.textContent;
  let next;
  if(action==='clear')next=[];
  if(action==='group')next=unique([...old,...groups[value.slice(2)]]);
  if(action==='chip')next=old.includes(value)?old.filter(v=>v!==value):unique([...old,value]);
  if(action==='option')next=unique([...old,...section.querySelector('input').value.split(',')]);
  if(next.length>30)return status('Select up to 30 choices per group.');
  draft[k]=next;
  if(k==='styles'&&draft.pricing?.mode==='garment'){
    draft.pricing.rates=next.map(v=>draft.pricing.rates[old.indexOf(v)]??null);
    drawPrices();
  }
  const waiting=Object.fromEntries([...$('#choices').querySelectorAll('section')].map(s=>[s.dataset.key,s.querySelector('input').value]));
  drawOptions();
  for(const el of $('#choices').querySelectorAll('section'))if(k!==el.dataset.key)el.querySelector('input').value=waiting[el.dataset.key];
  if(action==='option')$('#choices [data-key="'+k+'"] input').focus();
  changed();
}
function saveTemplate(){
  const name=prompt('Name this template. It saves options and pricing, without photos or dates.')?.trim();
  if(!name)return;
  const data=structuredClone(studio.data);
  const index=data.templates.findIndex(t=>t.name.toLowerCase()===name.toLowerCase());
  if(index>=0&&!confirm('Replace this template?'))return;
  const template={name};
  for(const k of ['category','availability','price','pricing','prompt',...Object.keys(fields)])template[k]=draft[k];
  data.templates[index<0?data.templates.length:index]=template;
  return saveStudio(data);
}

const source=p=>p.src.startsWith('data:')?p.src:'/api/catalog?art='+encodeURIComponent(p.src);
function rememberPhotos(){
  history.push([...draft.photos]);if(history.length>8)history.shift();
}
function drawPhotos(){
  const photos=draft.photos;
  $('#count').textContent=photos.length+' / 6';
  $('[data-do=undo]').hidden=!history.length;
  movable($('#photos'),photos,(p,n)=>`<div class="shot"><img src="${esc(source(p))}" alt="" draggable="false">
    <div><strong>${n?'Photo '+(n+1):'★ Cover'}</strong>
    <div>${n?btn('Make cover','cover'):''}${btn('Edit','crop')}${btn('Remove','remove')}</div></div>
    <input aria-label="Photo ${n+1} description" maxlength="240" placeholder="Describe this view" value="${esc(p.alt)}"></div>`,
    (a,b)=>{rememberPhotos();moveTo(photos,a,b);drawPhotos();changed();});
  $('#photos').oninput=e=>{photos[+e.target.closest('.move').dataset.n].alt=e.target.value;changed();};
}
async function addFiles(files){
  if(!files.length)return;
  if(pending||working)return status('Please finish the current upload before adding more.');
  const ticket=generation,failures=[];
  const note=$('#photo-state');
  pending++;
  for(const [n,file] of files.entries()){
    if(draft.photos.length>=6){failures.push('Six photos selected. Remove one to add more.');break;}
    note.textContent=`Preparing ${n+1} of ${files.length} · ${file.name}`;
    try{
      const src=await prepareStudioPhoto(file);
      if(ticket!==generation)return;
      const photo={src,alt:''};draft.photos.push(photo);history=[];drawPhotos();changed();
    }catch{failures.push(file.name+' could not be added. Try a JPEG.');}
  }
  pending--;note.textContent=failures.join(' ')||'Photos ready. Tap Edit to rotate or crop.';
}
async function crop(n){
  if(pending)return status('Finish adding photos first.');
  const old=draft.photos[n],image=new Image();
  image.src=originalPhotos.get(old)||source(old);await image.decode();
  dialog('Adjust photo',`<canvas id="canvas"></canvas>
    <div class="bar">${btn('Rotate','rotate')}<select aria-label="Crop shape" id="shape"><option value="0">Original</option><option value=".8">Portrait 4:5</option><option value="1">Square</option><option value="1.25">Landscape</option></select></div>
    ${['Zoom','Horizontal','Vertical'].map((v,i)=>`<label>${v}<input type="range" min="${i?0:100}" max="${i?100:300}" value="${i?50:100}"></label>`).join('')}
    ${btn('Apply changes','apply','primary')}`);
  const canvas=$('#canvas'),ctx=canvas.getContext('2d');
  const [zoom,x,y]=modal.querySelectorAll('input');
  let turns=0;
  function paint(){
    const w=turns%2?image.height:image.width,h=turns%2?image.width:image.height;
    const aspect=Number($('#shape').value)||w/h;
    canvas.width=Math.round(Math.min(w,h*aspect));canvas.height=Math.round(canvas.width/aspect);
    const scale=Math.max(canvas.width/w,canvas.height/h)*zoom.value/100;
    ctx.save();ctx.translate((canvas.width-w*scale)*x.value/100+w*scale/2,(canvas.height-h*scale)*y.value/100+h*scale/2);
    ctx.rotate(turns*Math.PI/2);ctx.scale(scale,scale);ctx.drawImage(image,-image.width/2,-image.height/2);ctx.restore();
  }
  for(const el of [zoom,x,y,$('#shape')])el.oninput=paint;
  $('[data-do=rotate]').onclick=()=>{turns++;paint();};paint();
  $('[data-do=apply]').onclick=()=>run(async()=>{
    const file=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.95));
    const src=await prepareStudioPhoto(file);
    if(!modal.open||!draft||draft.photos[n]!==old)return;
    rememberPhotos();const next={src,alt:old.alt};originalPhotos.set(next,image.src);
    draft.photos[n]=next;modal.close();drawPhotos();changed();
  });
}
function problems(){
  const i=draft,p=i.pricing,issues=[];
  if(!i.title.trim())issues.push('Add a product name');
  if(!i.photos.length)issues.push('Add a photo');
  if(p&&(p.mode==='garment'?(!i.styles.length||p.rates.some(v=>v===null)):p.base===null))issues.push('Complete pricing');
  if(i.availability==='Preorder'&&(!i.closeAt||Date.parse(i.closeAt)<=Date.now()&&i.status!=='Published'))issues.push('Choose a future closing time');
  if(i.featured&&slots(i.id)>=4)issues.push('Free a homepage spot or turn off featuring');
  return issues;
}
function cleanCopy(){
  const i=structuredClone(draft);
  i.title=i.title.trim();
  if(!i.prompt.trim()){i.prompt='';if(i.pricing)i.pricing.extra=0;}
  i.price=priceLabel(i);
  i.photos.forEach((p,n)=>{if(!p.alt.trim())p.alt=(i.title||'Product')+(n?' · view '+(n+1):'');});
  return i;
}
function renderSide(){
  if(!draft)return;
  const issues=problems();
  $('#checklist').textContent=issues.length?'Before publishing · '+issues.join(' · '):'✓ Ready to publish';
  $('#option-count').textContent=Object.keys(fields).filter(k=>draft[k].length).length+' groups';
  const i=cleanCopy();
  $('#side').classList.toggle('landscape',rows.some(r=>r.status==='Published'&&r.illustration&&r.id!==draft.id)||['bow.webp','pumpkin.webp'].includes(i.photos[0]?.src));
  $('#side').innerHTML=`<div class="card-img">${i.photos.length?`<img src="${esc(source(i.photos[0]))}" alt="">`:'Your cover photo'}</div>
    <small>${esc(i.category)}</small><h3>${esc(i.title||'Product name')}</h3>
    <p>${esc([i.availability,i.price].filter(Boolean).join(' · '))}</p><p>${esc(i.description)}</p>
    ${btn('See full product','preview')}`;
}
function preview(){
  const i=cleanCopy();
  i.samples=studio.data.samples;
  i.title||='Product name';
  if(!i.photos.length)i.photos.push({src:'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%204%205%22/%3E',alt:''});
  for(const p of i.photos)p.src=p.src.startsWith('data:')?p.src:'../art/'+encodeURIComponent(p.src);
  dialog('Customer preview',productMarkup(i,''),'full');
  const form=modal.querySelector('form');
  form.onsubmit=e=>e.preventDefault();
  form.querySelector('[type=submit]').disabled=true;
  for(const link of modal.querySelectorAll('a'))link.target='_blank';
  window.mountProduct(modal,form);
  window.refreshAvailability();
}
async function save(action){
  if(pending)return status('Wait for photos to finish.');
  const i=cleanCopy();
  if(action==='delete'){
    if(!confirm('Delete this product permanently? Use Archive on the dashboard to keep it.'))return;
  }else{
    if(!i.title){
      const field=$('#entry [name=title]');field.closest('details').open=true;field.focus();
      return status('Enter a product name first.');
    }
    for(const field of $('#entry').querySelectorAll('input:invalid'))field.closest('details').open=true;
    if(!$('#entry').reportValidity())return status('Check the highlighted field.');
    const waiting=[...document.querySelectorAll('#choices input')].find(el=>el.value.trim());
    if(waiting){$('#personal').open=true;waiting.focus();return status('Tap Add to include your new choice or clear the box.');}
    if(action==='publish'&&problems().length){
      const section=!i.photos.length?$('#photos'):problems().includes('Complete pricing')?$('#prices'):$('#checklist');
      section.closest('details').open=true;
      section.scrollIntoView({block:'center'});
      return status(problems().join(' · '));
    }
    if(action==='save'&&i.status==='Published'&&!confirm('This will remove the product from the storefront and save it as a draft. Continue?'))return;
    i.status=action==='publish'?'Published':'Draft';
    if(!i.id)i.id=draft.id='design-'+crypto.randomUUID();
    if(new Blob([JSON.stringify(i)]).size>970000)return status('Photos too large together. Re-crop or remove a photo.');
  }
  stash();status('Saving…');editor.inert=true;
  let result;
  try{result=await api('catalog',{id:i.id,sha:revision,...(action==='delete'?{remove:true}:{item:i})});}
  finally{editor.inert=false;}
  const live=action==='publish';
  discard();reset();filter='All';$('#search').value='';
  await refreshAfter(result,live?'Product saved.':action==='delete'?'Product deleted.':'Draft saved.',live?i.id:null);
}
editor.onclick=e=>{
  const action=e.target.dataset.do;
  if(!action||working)return;
  if(pending&&['remove','undo','cover','crop'].includes(action))return status('Wait for the photos to finish first.');
  if(['clear','chip','group','option'].includes(action))return editChoices(e.target,action);
  if(action==='styles'){$('#personal').open=true;$('#personal').scrollIntoView();return;}
  if(action==='template')return run(saveTemplate);
  if(action==='preview')return preview();
  if(['save','publish','delete'].includes(action))return run(()=>save(action));
  const n=Number(e.target.closest('.move')?.dataset.n);
  if(action==='crop')return run(()=>crop(n));
  if(action==='undo')draft.photos=history.pop();
  else if(action==='cover'||action==='remove'){
    rememberPhotos();
    if(action==='cover')moveTo(draft.photos,n,0);else draft.photos.splice(n,1);
  }else return;
  drawPhotos();changed();
};
login.onsubmit=e=>{
  e.preventDefault();
  run(async()=>{
    await api('login',{password:login.elements.password.value});login.reset();message('');
    if(sessionLost&&draft){sessionLost=false;screen(editor);status('Signed back in. Save again when ready.');}
    else await dashboard();
  });
};
$('#signout').onclick=()=>run(async()=>{
  if(recovery()&&!confirm('Signing out clears unfinished changes on this device. Continue?'))return;
  await api('login',{logout:true});watch++;discard();reset();rows=[];studio=null;$('#rows').replaceChildren();$('#resume').replaceChildren();message('');screen(login);
});
run(async()=>{message('');await dashboard();});
