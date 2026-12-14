const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
function isIllustration(photo) {
  return ['art/pumpkin.webp', 'art/bow.webp'].includes(photo.src);
}
function select(label,name,values){
  if (values.length && (values.length<=8 || ['color','fabric'].includes(name))) {
    return `<fieldset class="choices" data-choice="${name}"><legend>${label}</legend>
      ${values.map(value=>`<label><input type="radio" required name="${name}" value="${esc(value)}"><span>${esc(value)}</span></label>`).join('')}
    </fieldset>`;
  }
return values.length?'<label>'+label+'<select name="'+name+'" required><option value="">Choose an option</option>'+values.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>':'';}
function chart(item,key,root){
  const src=item.samples?.[key];
  if(!src||!item[key]?.length)return '';
  const label=key==='fonts'?'font':'monogram';
  return `<details class="sample-chart"><summary>View stitched ${label} examples</summary><a href="${esc(root+src)}" target="_blank" rel="noopener"><img loading="lazy" alt="Studio ${label} samples" src="${esc(root+src)}"></a></details>`;
}
export function productMarkup(i,r){return `<div class="detail"><div class="gallery"><a class="full-photo" id="full-photo" href="${r+i.photos[0].src}" aria-label="Open full-size image"><img class="product-main" id="main-photo" src="${r+i.photos[0].src}" alt="${esc(i.photos[0].alt)}"></a><p class="photo-caption"><span id="media-kind">${isIllustration(i.photos[0])?'Design illustration · ':''}</span><a id="full-photo-link" href="${r+i.photos[0].src}">View full size</a></p>${i.photos.length>1?'<div class="thumbs">'+i.photos.map((p,n)=>'<button type="button" aria-pressed="'+(n===0)+'" data-illustration="'+isIllustration(p)+'" aria-label="View '+esc(p.alt)+'" data-photo="'+r+p.src+'" data-alt="'+esc(p.alt)+'"><img src="'+r+p.src+'" alt=""></button>').join('')+'</div>':''}</div>
<div class="specs"><p class="eyebrow">${i.category}</p><h1>${esc(i.title)}</h1><p data-availability="${esc(i.availability)}" data-close="${esc(i.closeAt)}">${esc(i.availability)}</p>${i.description?'<p class="description">'+esc(i.description)+'</p>':''}${i.price?'<p><strong data-cost>'+esc(i.price)+'</strong></p>':''}${i.availability==='Preorder'&&i.closeAt?'<p>Preorder closes <time datetime="'+i.closeAt+'">'+esc(new Date(i.closeAt).toLocaleString('en-US',{timeZone:'America/New_York',timeZoneName:'short'}))+'</time></p>':''}<form data-pricing="${esc(JSON.stringify(i.pricing||null))}" class="stack product-form"  action="${r}contact/index.html" data-state="${i.availability}" data-close="${esc(i.closeAt)}"><input type="hidden" name="design" value="${esc(i.title)}"><input type="hidden" name="id" value="${i.id}"><div class="option-fields">${select('Garment style','style',i.styles)}${select('Garment color','fabric',i.fabrics)}${select('Design color','color',i.colors)}${select('Embroidery font','font',i.fonts)}${chart(i,'fonts',r)}${select('Monogram style','monogram',i.monograms)}${chart(i,'monograms',r)}${select('Size','size',i.sizes)}${i.prompt?'<label>'+esc(i.prompt)+'<input name="personalization" maxlength="150" autocomplete="off"></label><div class="proof" hidden><small>Check the spelling</small><bdi></bdi></div>':''}</div><button class="btn" type="submit">Request this design</button></form></div></div>`;}
