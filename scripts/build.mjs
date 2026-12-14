import {mkdir,rm,readdir,readFile,writeFile,cp} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {validate} from '../server/model.mjs';
const out='dist';
await rm(out,{recursive:true,force:true});await mkdir(out,{recursive:true});
if(process.env.NETLIFY && (process.env.GIFT_PREVIEW_READY!=='yes'||process.env.CONTEXT!=='production')){
  await writeFile(out+'/index.html','<!doctype html><html lang="en"><meta name="robots" content="noindex"><title>Private preview</title><p>This preview is offline.</p></html>');
  console.log('Neutral holding page built. See DEPLOYMENT.md to enable your private preview.');
  process.exit(0);
}
const esc=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const rawFiles=(await readdir('content')).filter(f=>f.endsWith('.json'));
const items=(await Promise.all(rawFiles.map(async f=>validate(JSON.parse(await readFile('content/'+f,'utf8')))))).filter(i=>i.status==='Published').sort((a,b)=>a.rank-b.rank||a.title.localeCompare(b.title));
const excludedArt = new Set([
  'hs.svg', 'spool-and-needle.webp',
  'studio-spool.webp', 'sewing-engraving-360.webp', 'sewing-engraving-760.webp',
  'pumpkin.webp', 'bow.webp'
]);
await cp('public', out, {
  recursive: true,
  filter: src => !excludedArt.has(path.basename(src))
});
await mkdir(out+'/vendor',{recursive:true});
await cp('node_modules/heic-to/dist/heic-to.min.js',out+'/vendor/heic-to.mjs');
await cp('node_modules/heic-to/LICENSE',out+'/vendor/heic-to-LICENSE.txt');
await mkdir(out+'/photos',{recursive:true});
for(const i of items)for(const [n,p] of i.photos.entries()){
  if(p.src.startsWith('data:')){const file='photos/'+i.id+'-'+n+(p.src.startsWith('data:image/jpeg')?'.jpg':'.webp');await writeFile(out+'/'+file,Buffer.from(p.src.split(',')[1],'base64'));p.src=file;}
  else{await cp('public/art/'+p.src,out+'/art/'+p.src);p.src='art/'+p.src;}
}
const hero = 'art/stitched-landscape-1920.webp';
const portrait = 'art/rachel-family-960.webp';
const facebookPage = 'https://www.facebook.com/people/Hutzell-Stitches-Embroidery/61586900660490/';
// Meta's plugin resolves the numeric permalink even when the /people/ URL yields an empty widget.
const timeline = new URL('https://www.facebook.com/plugins/page.php');
timeline.search = new URLSearchParams({
  href: 'https://www.facebook.com/61586900660490', tabs: 'timeline', height: '540',
  small_header: 'true', hide_cover: 'true', show_facepile: 'false', adapt_container_width: 'true'
}).toString();
function isIllustration(photo) {
  return ['art/pumpkin.webp', 'art/bow.webp'].includes(photo.src);
}
function selectionPreview(item, root) {
  const photo = item.photos[0];
  return '<template id="preview-' + esc(item.id) + '"><a class="selected-piece" href="' + root +
    'designs/' + esc(item.id) + '/index.html"><img width="80" height="80" alt="" src="' +
    esc(root + photo.src) + '"><span>View design</span></a></template>';
}
const pages=[['Home','index.html'],['About Us','about/index.html'],['Apparel & Gifts','apparel-and-gifts/index.html'],['Contact Us','contact/index.html']];
const formId=process.env.ENABLE_FORMSPREE==='yes'?process.env.FORMSPREE_FORM_ID:'';
if(process.env.ENABLE_FORMSPREE==='yes'&&!/^[a-zA-Z0-9]{6,32}$/.test(formId??''))throw Error('Set a valid FORMSPREE_FORM_ID before enabling submissions.');
let commits=[];
try{commits=execFileSync('git',['log','-100','--format=%H'],{stdio:['ignore','pipe','ignore']}).toString().trim().split('\n');}catch{}
if(process.env.COMMIT_REF)commits.unshift(process.env.COMMIT_REF);
await writeFile(out+'/release.json',JSON.stringify({commits}));
function button(label,href,secondary=false){return '<a class="btn '+(secondary?'outline':'')+'" href="'+esc(href)+'">'+esc(label)+'</a>';}
function intro(k,title,desc){return '<div class="intro"><p class="eyebrow">'+k+'</p><h1>'+title+'</h1><p>'+desc+'</p></div>';}
const brand = root => `<span class="brand">
  <img class="spool" src="${root}art/spool.svg" width="56" height="56" alt="">
  <span class="brand-name"><img class="signature" src="${root}art/studio-wordmark.webp" width="195" height="54" alt="Hutzell Stitches"><small>Embroidery</small></span>
</span>`;
async function page(file,active,title,desc,render,photo='art/studio-share.jpg'){
 const r=file==='404.html'?'/':'../'.repeat(file.split('/').length-1);const url=(process.env.URL||'').replace(/\/$/,'');
 const section = file.startsWith('designs/') ? 'design' : file.split('/')[0].replace('index.html', 'home');
 const menu=pages.map(([n,f])=>'<a '+(active===n?'aria-current="page" ':'')+'href="'+r+f+'">'+esc(n)+'</a>').join('');
 const html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>'+esc(title)+' · Hutzell Stitches Embroidery</title><meta name="description" content="'+esc(desc)+'"><meta property="og:title" content="'+esc(title)+'"><meta property="og:description" content="'+esc(desc)+'"><meta property="og:image" content="'+esc(url?url+'/'+photo:r+photo)+'"><link rel="icon" href="'+r+'art/spool-favicon.svg"><link rel="stylesheet" href="'+r+'style.css"><script src="'+r+'site.js" defer></script></head><body class="page-'+section+'"><a href="#main" class="skip">Skip to content</a><header><div class="wrap header"><a class="brandlink" href="'+r+'index.html">'+brand(r)+'</a><nav aria-label="Main navigation">'+menu+'</nav></div></header><main id="main">'+render(r)+'</main><footer><div class="wrap foot"><a class="seal" href="'+r+'index.html"><img src="'+r+'art/spool-patch.svg" width="68" height="68" alt="Hutzell Stitches home"></a><span>Monroe, Georgia</span><div><a href="'+facebookPage+'">Facebook</a><a href="https://www.instagram.com/hutzellstitches/">Instagram</a><a href="'+r+'admin/index.html">Admin</a></div></div></footer></body></html>';
 await mkdir(path.dirname(out+'/'+file),{recursive:true});await writeFile(out+'/'+file,html);
}
const collection = 'apparel-and-gifts/index.html';
const contact = 'contact/index.html';
const icons = {
  Apparel: 'M23 12 12 16 4 31l11 6 3-6-2 24q16 3 32 0l-2-24 3 6 11-6-8-15-11-4c-1 11-17 11-18 0ZM22 12q10 5 20 0M16 51q16 3 32 0M6 28l10 6m32 0 10-6M34 28q2-5 5 0 4-5 5 0t-5 8q-6-5-5-8Z',
  Gifts: 'M10 29v26h44V29M6 19h52v10H6zM27 19v36m10 0V19M32 19C6 17 14-9 32 19c22-28 23 0 0 0Zm0 0-15-8m15 8 14-7M21 33l-4 7 5-1 2 4 1-9',
  Custom: 'M7 56 50 9c8-8 13-1 6 6ZM49 16l6-6M54 11C47 4 18 5 17 19c-1 10 14 8 10-1C21 4-3 31 12 39s18 24 34 15c12-6-3-14-6-6s14 14 21 8',
  Home: 'M5 31 32 8l27 23M12 26v30h40V26M26 56V37h12v19M29 23h6v6h-6zM17 17V9h6v4'
};
function icon(name) {
  return `<svg viewBox="0 0 64 64" aria-hidden="true" width="54" height="54" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round"><path d="${icons[name]}"/></svg>`;
}
function categories() {
  const links = ['Apparel','Gifts'].filter(name => items.some(item => item.category===name))
    .map(name => `<a href="${collection}?category=${name}">${icon(name)}${name}</a>`);
  if (!links.length) return '';
  return `<div class="departments wrap" role="group" aria-label="Browse by category">
    ${links.join('')}<a href="${contact}">${icon('Custom')}Custom orders</a>
  </div>`;
}
const featured = items.filter(i => i.featured).slice(0, 4);
const needle = `<svg class="needle" viewBox="0 0 210 50" fill="none" aria-hidden="true">
  <path d="M2 33C34 44 54 3 75 19C91 32 55 40 56 21C57 4 97 38 128 24L145 15" stroke="#a65e6a" stroke-width="1.4" stroke-linecap="round"/>
  <path d="M206 44L141 15Q135 11 143 12Z" stroke="#706348" fill="#ebddba" stroke-linejoin="round"/>
  <path d="M142 14l6 2.7" stroke="#75444f" stroke-linecap="round"/>
</svg>`;
function card(item, root, heading='h3') {
  const cover = item.photos[0];
  return `<article class="card" data-category="${item.category}">
    <a href="${root}designs/${item.id}/index.html">
      <div class="card-img${isIllustration(cover) ? ' illustration' : ''}"><img loading="lazy" src="${root+cover.src}" alt="${esc(cover.alt)}"></div>
      <div class="card-info">
        <small>${item.category}${isIllustration(cover) ? ' <span>Design illustration</span>' : ''}</small>
        <${heading}>${esc(item.title)}</${heading}>
        <span data-availability="${esc(item.availability)}" data-close="${esc(item.closeAt)}">${esc(item.availability)}</span>${item.price ? ' · '+esc(item.price) : ''}
      </div>
    </a>
  </article>`;
}
function portraitPhoto(root, lazy=false) {
  return `<figure class="family-portrait">
    <img ${lazy?'loading="lazy"':''} src="${root+portrait}" srcset="${root}art/rachel-family-560.webp 560w, ${root+portrait} 960w" sizes="(max-width:700px) 76vw, (max-width:1100px) 38vw, 440px" width="960" height="1440" alt="Rachel with her family beneath a magnolia tree">
    <figcaption>Rachel &amp; her family</figcaption>
  </figure>`;
}
function invitation(root) {
  return `<section class="invitation">
    <div class="wrap">
      <img class="crest" src="${root}art/spool-patch.svg" alt="" width="76" height="76">
      <h2>Have a piece <em>in mind?</em></h2>
      <p>Tell me who it’s for and what you’d like stitched.</p>
      ${button('Start a custom order',root+contact)}
    </div>
  </section>`;
}
await page('index.html','Home','Personalized embroidery in Monroe, Georgia','Personalized apparel, embroidered gifts and custom designs from Rachel’s in-home studio in Monroe, Georgia.',r=>`
<section class="thread-hero">
  <picture class="thread-art" aria-hidden="true">
    <source media="(max-width:700px)" srcset="art/stitched-landscape-phone.webp">
    <img width="1920" height="768" src="${hero}" srcset="art/stitched-landscape-960.webp 960w, ${hero} 1920w" sizes="100vw" alt="">
  </picture>
  <div class="wrap hero-inner">
    <div class="thread-intro">
      <p class="eyebrow">Monroe, Georgia</p>
      <h1>Embroidery,<br><em>made personal.</em></h1>
      <p>Personalized apparel and keepsakes from Rachel’s home studio.</p>
      <div class="actions">${button('Apparel & Gifts',collection)}<a class="textlink" href="${contact}">Custom orders</a></div>
    </div>
  </div>
</section>
${featured.length ? `<section class="wrap block feature count-${featured.length}">
  <div class="feature-title">
    <p class="eyebrow">The collection</p>
    <h2>Featured <em>designs</em></h2>
    <a class="textlink" href="${collection}">Explore the collection</a>
  </div>
  <div class="cards">${featured.map(i=>card(i,r)).join('')}</div>
</section>` : ''}
${categories()}
<section class="maker-band">
  <div class="wrap maker">
    ${portraitPhoto(r,true)}
    <div>
      <p class="eyebrow">Behind the stitches</p>
      <h2>Hi, I’m <em>Rachel.</em></h2>
      <p>Welcome to my embroidery studio in Monroe, Georgia. I make personalized apparel and gifts here at home, one name and one design at a time.</p>
      <a class="textlink" href="about/index.html">Meet the studio</a>
    </div>
  </div>
</section>
<section class="wrap feed-panel" aria-labelledby="studio-heading">
  <div class="feed-copy">
    <p class="eyebrow">Latest on Facebook</p>
    <h2 id="studio-heading">From the <em>studio</em></h2>
    <p>See what I’ve been stitching lately, from personalized gifts to seasonal designs.</p>
    <a class="textlink" href="${facebookPage}">Visit Hutzell Stitches on Facebook</a>
  </div>
  <div class="timeline" id="studio-feed" data-timeline="${esc(timeline.href)}" hidden></div>
</section>
${invitation(r)}`);
await page('about/index.html','About Us','About the studio','Meet Rachel and her Monroe, Georgia embroidery studio.',r=>`
<section class="wrap maker story">
  ${portraitPhoto(r)}
  <div>
    <p class="eyebrow">About the studio</p>
    <h1>Hi, I’m <em>Rachel.</em></h1>
    <p class="lead">Hutzell Stitches is my in-home embroidery studio in Monroe, Georgia.</p>
    <p>I offer personalized apparel and gifts through custom orders, made-to-order designs, and seasonal preorders.</p>
    <p>You can start with a design you see here or bring me an idea of your own. A name, a pair of initials, or a favorite color is a lovely place to begin.</p>
    <a class="textlink" href="${r+collection}">Explore the designs</a>
  </div>
</section>
${invitation(r)}`,portrait);
await page(collection,'Apparel & Gifts','Apparel & gifts','Browse embroidery designs for personalized apparel and gifts.',r=>`
<section class="wrap block swatchbook">
  ${intro('The design collection','Apparel <em>&</em> gifts','Choose a design to explore the personalization options.')}
  <div class="filters" role="group" aria-label="Filter designs">
    ${['All','Apparel','Gifts'].map((v,i)=>'<button type="button" data-filter="'+v+'" aria-pressed="'+(!i)+'">'+v+'</button>').join('')}
  </div>
  <div class="cards">${items.map(i=>card(i,r,'h2')).join('')}</div>
  <p id="empty" role="status" ${items.length?'hidden':''}>There are no designs in this category yet. <a href="${r+contact}">Ask about a custom piece</a></p>
</section>
${invitation(r)}`);
function select(label,name,values){
  if (values.length && (values.length<=8 || ['color','fabric'].includes(name))) {
    return `<fieldset class="choices" data-choice="${name}"><legend>${label}</legend>
      ${values.map(value=>`<label><input type="radio" required name="${name}" value="${esc(value)}"><span>${esc(value)}</span></label>`).join('')}
    </fieldset>`;
  }
return values.length?'<label>'+label+'<select name="'+name+'" required><option value="">Choose an option</option>'+values.map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></label>':'';}
for(const i of items)await page('designs/'+i.id+'/index.html','Apparel & Gifts',i.title,i.description,r=>`
<div class="wrap block design-sheet"><a class="textlink back" href="${r}apparel-and-gifts/index.html">Back to Apparel & Gifts</a><div class="detail"><div class="gallery"><a class="full-photo" id="full-photo" href="${r+i.photos[0].src}" aria-label="Open full-size image"><img class="product-main" id="main-photo" src="${r+i.photos[0].src}" alt="${esc(i.photos[0].alt)}"></a><p class="photo-caption"><span id="media-kind">${isIllustration(i.photos[0])?'Design illustration · ':''}</span><a id="full-photo-link" href="${r+i.photos[0].src}">View full size</a></p>${i.photos.length>1?'<div class="thumbs">'+i.photos.map((p,n)=>'<button type="button" aria-pressed="'+(n===0)+'" data-illustration="'+isIllustration(p)+'" aria-label="View '+esc(p.alt)+'" data-photo="'+r+p.src+'" data-alt="'+esc(p.alt)+'"><img src="'+r+p.src+'" alt=""></button>').join('')+'</div>':''}</div><div class="specs"><p class="eyebrow">${i.category}</p><h1>${esc(i.title)}</h1><p data-availability="${esc(i.availability)}" data-close="${esc(i.closeAt)}">${esc(i.availability)}</p>${i.description?'<p class="description">'+esc(i.description)+'</p>':''}${i.price?'<p><strong>'+esc(i.price)+'</strong></p>':''}${i.availability==='Preorder'&&i.closeAt?'<p>Preorder closes <time datetime="'+i.closeAt+'">'+esc(new Date(i.closeAt).toLocaleString('en-US',{timeZone:'America/New_York',timeZoneName:'short'}))+'</time></p>':''}<form class="stack product-form" action="${r}contact/index.html" data-state="${i.availability}" data-close="${esc(i.closeAt)}"><input type="hidden" name="design" value="${esc(i.title)}"><input type="hidden" name="id" value="${i.id}"><div class="option-fields">${select('Garment style','style',i.styles)}${select('Garment color','fabric',i.fabrics)}${select('Design color','color',i.colors)}${select('Embroidery font','font',i.fonts)}${select('Monogram style','monogram',i.monograms)}${select('Size','size',i.sizes)}${i.prompt?'<label>'+esc(i.prompt)+'<input name="personalization" maxlength="150" autocomplete="off"></label><div class="proof" hidden><small>Check the spelling</small><bdi></bdi></div>':''}</div><button class="btn" type="submit">Request this design</button></form></div></div></div>`,i.photos[0].src);
await page('contact/index.html','Contact Us','Custom orders & contact','Tell the studio about your custom embroidery idea.',r=>`<section class="wrap block contact-layout"><div>${needle}${intro('Contact us','Start a <em>custom</em> order','A name, a favorite color, or an occasion is a good place to start. Include any garment details and the date you have in mind.')}</div><div class="formcard"><form id="inquiry" class="stack" data-endpoint="${esc(formId?'https://formspree.io/f/'+formId:'')}"><h2>Your inquiry</h2><p id="form-status" role="status">${formId?'':'Custom order inquiries are currently closed.'}</p><div id="selection" hidden></div>${items.map(item => selectionPreview(item,r)).join('')}<label>Inquiry type<select name="type"><option>Custom order</option><option>General question</option></select></label><label>Your name<input name="name" autocomplete="name" maxlength="120" required></label><label>Email address<input name="email" type="email" autocomplete="email" required></label><div class="pair" id="order-fields"><label>Quantity<input type="number" name="quantity" min="1" step="1" value="1"></label><label>Needed by (optional)<input type="date" name="needed_by"></label></div><label>Message<textarea name="message" rows="4" required maxlength="4000"></textarea></label><div class="trap" aria-hidden="true"><input name="_gotcha" tabindex="-1" autocomplete="off" aria-label="Leave empty"></div><button type="button" id="send-inquiry" class="btn" ${formId?'':'disabled'}>${formId?'Send inquiry':'Submissions disabled'}</button></form></div></section>`);
await page('admin/index.html','', 'Studio admin','Manage studio designs.',r=>`<section class="wrap block admin"><h1>Catalog editor</h1><p id="admin-message" role="status" aria-live="polite"></p><div id="login-box" class="formcard"><form id="login" class="stack"><label>Password<input name="password" type="password" autocomplete="current-password" required></label><button class="btn">Sign in</button></form></div><div id="dashboard" hidden><div class="tools"><button class="btn" id="add">Add item</button><button class="btn outline" id="signout">Sign out</button></div><label>Find a design<input id="search" type="search" placeholder="Search by name"></label><div id="rows"></div></div><div id="editor" class="formcard" hidden></div><script src="${r}photo-upload.js" defer></script><script src="${r}admin.js" defer></script></section>`);
await page('404.html','','Page not found','Return to Hutzell Stitches.',r=>`
  <section class="wrap block lost">
    ${icon('Custom')}<p class="eyebrow">404</p>
    <h1>We lost the <em>thread.</em></h1>
    <p>That page may have moved. Let’s pick up where you left off.</p>
    ${button('Back to the studio',r+'index.html')}
  </section>`);
await writeFile(out+'/robots.txt','User-agent: *\nDisallow: /\n');
console.log('Built '+items.length+' published designs and the studio website.');
