'use strict';
const params=new URLSearchParams(location.hash.startsWith('#selection=')?location.hash.slice(11):location.search);
function applyFilter(value){
  const valid=['All','Apparel','Gifts'].includes(value)?value:'All';
  let count=0;
  for(const card of document.querySelectorAll('.card[data-category]')){
    card.hidden=valid!=='All'&&card.dataset.category!==valid;
    if(!card.hidden)count++;
  }
  for(const b of document.querySelectorAll('[data-filter]'))b.setAttribute('aria-pressed',String(b.dataset.filter===valid));
  document.querySelector('#empty').hidden=count>0;
}
if(document.querySelector('.filters')){
  applyFilter(params.get('category'));
  for(const b of document.querySelectorAll('[data-filter]'))b.onclick=()=>{
    applyFilter(b.dataset.filter);
    if(location.protocol!=='file:'){const url=new URL(location.href);url.searchParams.set('category',b.dataset.filter);history.replaceState(null,'',url);}
  };
}
function closed(el){return el.dataset.close&&Date.parse(el.dataset.close)<=Date.now();}
function refreshAvailability(){
  document.querySelectorAll('[data-availability]').forEach(el=>{if(el.dataset.availability==='Preorder'&&closed(el))el.textContent='Preorder closed';});
  const form=document.querySelector('.product-form');
  if(form&&(form.dataset.state==='Unavailable'||(form.dataset.state==='Preorder'&&closed(form)))){
    form.querySelector('.option-fields').hidden=true;
    form.querySelectorAll('.option-fields input,.option-fields select').forEach(el=>el.disabled=true);
    form.querySelector('button').textContent='Ask about a similar design';
  }
}
const product=document.querySelector('.product-form');
if(product)product.addEventListener('submit',ev=>{
  ev.preventDefault();refreshAvailability();
  const target=new URL(product.action);
  target.hash='selection='+new URLSearchParams(new FormData(product)).toString();
  location.assign(target.href);
});
refreshAvailability();if(document.querySelector('[data-close]'))setInterval(refreshAvailability,30000);
function mountProduct(root,product){
  const pricing=JSON.parse(product.dataset.pricing||'null');
  const cost=root.querySelector('[data-cost]');
  if(pricing && cost) {
    const initial=cost.textContent;
    const amount=document.createElement('input');
    amount.type='hidden'; amount.name='estimate'; product.append(amount);
    const styles=Array.from(product.querySelectorAll('input[name=style],select[name=style] option:not([value=""])'));
    function quote(){
      const data=new FormData(product);
      const selected=styles.findIndex(el=>el.value===data.get('style'));
      const base=pricing.mode==='garment'?pricing.rates[selected]:pricing.base;
      if(base==null){cost.textContent=initial;amount.value='';return;}
      const fee=data.get('personalization')?.trim()?pricing.extra:0;
      const total=(pricing.mode==='starting'?'From ':'')+'$'+((base+fee)/100).toFixed(2);
      cost.textContent=total+(fee?' including personalization':pricing.extra?' · +$'+(pricing.extra/100).toFixed(2)+' for personalization':'');
      amount.value=total;
    }
    product.addEventListener('input',quote);quote();
  }
// Color names remain authoritative when a thread code has no CSS match.
for (const input of root.querySelectorAll('[data-choice="color"] input,[data-choice="fabric"] input')) {
  const value = input.value.trim().toLowerCase();
  if (/^(?:#[a-f0-9]{3}|#[a-f0-9]{6}|[a-z]+)$/.test(value) &&
      !/^(?:inherit|unset|initial|revert|transparent|currentcolor)$/.test(value) &&
      CSS.supports('color',value)) {
    const sample = input.nextElementSibling;
    sample.classList.add('swatch');
    sample.style.setProperty('--sample',value);
  }
}
const lettering = product?.elements.namedItem('personalization');
if (lettering) {
  const proof = product.querySelector('.proof');
  function updateProof() {
    proof.hidden = !lettering.value.trim();
    proof.querySelector('bdi').textContent = lettering.value;
  }
  lettering.addEventListener('input',updateProof);
  updateProof();
}
const thumbnails = root.querySelectorAll('[data-photo]');
for (const thumb of thumbnails) {
  thumb.onclick = () => {
    const photo = root.querySelector('#main-photo');
    const gallery = photo.closest('.gallery');
    gallery.classList.add('loading');
    photo.onload = photo.onerror = () => gallery.classList.remove('loading');
    photo.src = thumb.dataset.photo;
    photo.alt = thumb.dataset.alt;
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      photo.animate([{opacity:.4},{opacity:1}], {duration:240,easing:'ease-out'});
    }
    root.querySelector('#full-photo').href = photo.src;
    root.querySelector('#full-photo-link').href = photo.src;
    root.querySelector('#media-kind').textContent = thumb.dataset.illustration === 'true' ? 'Design illustration · ' : '';
    for (const other of thumbnails) other.setAttribute('aria-pressed', String(other === thumb));
  };
}
} 
if(product)mountProduct(document,product);
const form=document.querySelector('#inquiry');
if(form){
  const selected=document.querySelector('#selection');
  const details={design:'Design',style:'Garment style',color:'Design color',fabric:'Garment color',font:'Embroidery font',monogram:'Monogram style',size:'Size',personalization:'Personalization',estimate:'Estimated unit price'};
  for(const [key,label] of Object.entries(details)){
    const value=params.get(key);if(!value)continue;
    const line=document.createElement('p');line.textContent=label+' · '+value.slice(0,200);selected.append(line);
    const input=document.createElement('input');input.type='hidden';input.name=key;input.value=value.slice(0,200);form.append(input);
  }
  const preview = document.getElementById('preview-' + (params.get('id') || ''));
  if (preview?.tagName === 'TEMPLATE') selected.prepend(preview.content.cloneNode(true));
  selected.hidden = !selected.childElementCount;
  const type=form.elements.type;type.onchange=()=>{
    const general=type.value==='General question';
    form.querySelector('#order-fields').hidden=general;
    form.querySelectorAll('#order-fields input').forEach(i=>i.disabled=general);
  };
  const send=document.querySelector('#send-inquiry'),status=document.querySelector('#form-status');
  form.addEventListener('submit',ev=>{ev.preventDefault();if(form.dataset.endpoint&&!send.disabled)send.click();});
  send.onclick=async()=>{
    if(!form.dataset.endpoint||!form.reportValidity())return;
    send.disabled=true;
    try{const res=await fetch(form.dataset.endpoint,{method:'POST',body:new FormData(form),headers:{Accept:'application/json'}});
      if(!res.ok)throw Error();status.textContent='Your inquiry was sent. Thank you for sharing your idea!';send.textContent='Inquiry sent';
    }catch{status.textContent='Your inquiry could not be sent. Your entries are still here so you can try again.';send.disabled=false;}
    status.scrollIntoView({block:'nearest'});
  };
}

const timeline = document.querySelector('[data-timeline]');
if (timeline) {
  timeline.hidden = false;
  let resizeTimer;

  function renderFeed() {
    const width = Math.min(500, timeline.clientWidth);
    const height = timeline.clientHeight;
    if (width < 180 || !height) return;
    const frame = timeline.querySelector('iframe');
    if (frame && frame.width === String(width) && frame.height === String(height)) return;
    const url = new URL(timeline.dataset.timeline);
    url.searchParams.set('width', String(width));
    url.searchParams.set('height', String(height));
    const nextFrame = document.createElement('iframe');
    nextFrame.title = 'Recent Facebook posts from Hutzell Stitches Embroidery';
    nextFrame.loading = 'lazy';
    nextFrame.referrerPolicy = 'strict-origin-when-cross-origin';
    nextFrame.width = String(width);
    nextFrame.height = String(height);
    nextFrame.src = url.href;
    timeline.replaceChildren(nextFrame);
  }

  // Refit only when the space available for the embed changes.
  function scheduleFit() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(renderFeed, 150);
  }
  if ('ResizeObserver' in window) {
    new ResizeObserver(scheduleFit).observe(timeline);
  } else {
    window.addEventListener('resize', scheduleFit);
  }
  renderFeed();
}
