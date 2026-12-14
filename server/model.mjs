import {fields,priceLabel} from '../public/studio-data.js';
export const categories=['Apparel','Gifts'];
export const statuses=['Draft','Published','Archived'];
export const availability=['Made to order','Preorder','Design idea','Unavailable'];
export const safeId=id=>typeof id==='string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(id);
const fail=message=>{ throw Object.assign(new Error(message),{status:400}); };
export function validate(item){
  if(!item||!safeId(item.id)) fail('Invalid design ID.');
  for(const [key,limit] of Object.entries({title:100,description:2400,prompt:160,price:70,closeAt:30})){
    if(typeof item[key]!=='string'||item[key].length>limit) fail('Check '+key+'.');
  }
  if(!item.title.trim()||!categories.includes(item.category)||!statuses.includes(item.status)||!availability.includes(item.availability)) fail('Check the title, category and status.');
  if(typeof item.featured!=='boolean'||!Number.isInteger(item.rank)||item.rank<0||item.rank>999) fail('Check the display order.');
  if(item.closeAt && (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(item.closeAt)||!Number.isFinite(Date.parse(item.closeAt)))) fail('Check the preorder date.');
  if(item.availability==='Preorder'&&item.status==='Published'&&!item.closeAt) fail('Choose a closing time for the preorder.');
  item = {fabrics:[],fonts:[],monograms:[],...item};
  for(const key of ['styles','colors','sizes','fabrics','fonts','monograms']){
    if(!Array.isArray(item[key])||item[key].length>30||!item[key].every(s=>typeof s==='string'&&s.length>0&&s.length<=100)) fail('Check '+key+'.');
  }
  if(!Array.isArray(item.photos)||item.photos.length>6||(item.status==='Published'&&!item.photos.length)) fail('Choose at least one image to publish, up to six.');
  for(const photo of item.photos){
    if(!photo||typeof photo.alt!=='string'||photo.alt.length>240|| (item.status==='Published'&&!photo.alt.trim())) fail('Add a short image description.');
    if(!['pumpkin.webp','bow.webp'].includes(photo.src)){
      if(typeof photo.src!=='string'||photo.src.length>220000||!/^data:image\/(?:webp|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(photo.src)) fail('Use a smaller photo.');
      const bytes=Buffer.from(photo.src.split(',')[1],'base64');
      const webp=bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP';
      const jpeg=bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
      if(photo.src.startsWith('data:image/webp')?!webp:!jpeg) fail('Invalid image data.');
    }
  }
  item.pricing=validatePricing(item);
  item.price=priceLabel(item);
  return Object.fromEntries(['pricing','id','title','category','status','availability','featured','rank','price','closeAt','description','styles','colors','sizes','fabrics','fonts','monograms','prompt','photos'].map(k=>[k,item[k]]));
}

function validatePricing(item) {
  const p=item.pricing;
  if(!p) return null;
  const amount=n=>Number.isInteger(n)&&n>=0&&n<=9999999;
  const valid=n=>amount(n)||(item.status!=='Published'&&n===null);
  if(!['fixed','starting','garment'].includes(p.mode)||!amount(p.extra)) fail('Check pricing.');
  if(p.mode==='garment'){
    if(!Array.isArray(p.rates)||p.rates.length!==item.styles.length||!p.rates.every(valid)||
      (!p.rates.length&&item.status==='Published')) fail('Enter each garment price.');
  }else if(!valid(p.base)) fail('Enter a price.');
  return {mode:p.mode,base:p.mode==='garment'?null:p.base,rates:p.mode==='garment'?p.rates:[],extra:item.prompt?p.extra:0};
}

export function validateStudio(s) {
  if(!s||!Array.isArray(s.order)||!s.order.every(safeId)||s.order.length>1000||
    !Array.isArray(s.templates)||s.templates.length>60||!s.library) fail('Check studio settings.');
  const library={};
  for(const key of [...Object.keys(fields),'prompts']){
    const values=s.library[key]??[];
    if(!Array.isArray(values)||values.length>150||!values.every(v=>typeof v==='string'&&v.trim()&&v.length<=(key==='prompts'?160:100)))fail('Check library options.');
    library[key]=values;
  }
  const templates=s.templates.map(t=>{
    if(!t||typeof t.name!=='string'||!t.name.trim()||t.name.length>70)fail('Choose a template name.');
    const clean=validate({...t,status:'Draft',id:'template',title:t.name,description:'',rank:10,featured:false,photos:[],closeAt:''});
    return Object.fromEntries([['name',t.name],...['category','availability','prompt','price','pricing',...Object.keys(fields)].map(k=>[k,clean[k]])]);
  });
  const samples={};
  for(const key of ['fonts','monograms']){
    const src=s.samples?.[key];
    if(!src)continue;
    if(typeof src!=='string'||src.length>155000||!/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(src)||Buffer.from(src.split(',')[1],'base64').toString('hex',0,3)!=='ffd8ff')fail('Choose a smaller sample image.');
    samples[key]=src;
  }
  const clean={order:[...new Set(s.order)],library,templates,samples};
  if(Buffer.byteLength(JSON.stringify(clean))>500000) fail('Remove unused templates before saving.');
  return clean;
}
