import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validate,validateStudio} from '../server/model.mjs';
import {sortCatalog} from '../public/studio-data.js';
import catalog from '../netlify/functions/catalog.mjs';
import {issue} from '../server/auth.mjs';

const product={id:'concept',title:'Gift',rank:1,price:'From $24',category:'Gifts',
  description:'',status:'Published',featured:false,availability:'Made to order',prompt:'Name',
  closeAt:'',styles:['Short','Long'],colors:[],sizes:[],photos:[{src:'bow.webp',alt:'Bow'}]};
test('legacy prices, photo limits and required prices',()=>{
  assert.equal(validate(product).price,product.price);
  const item={...product,photos:Array(6).fill(product.photos[0]),
    pricing:{mode:'garment',rates:[2000,3000],extra:400}};
  assert.equal(validate(item).price,'From $20 · +$4 for personalization');
  assert.throws(()=>validate({...item,photos:[...item.photos,product.photos[0]]}));
  assert.throws(()=>validate({...item,pricing:{...item.pricing,rates:[0,null]}}));
  assert.throws(()=>validate({...item,pricing:{...item.pricing,extra:-1}}));
});
test('templates omit photos and new products follow manually ordered products',()=>{
  const settings=validateStudio({order:['b'],library:{sizes:['Small']},templates:[{...product,name:'Gift'}]});
  assert.equal(settings.templates[0].photos,undefined);
  assert.equal(sortCatalog([{id:'a',rank:1},{id:'b',rank:3}],settings.order)[0].id,'b');
});
test('catalog handler reads and writes studio and product data using simulated storage',async t=>{
  Object.assign(process.env,{GIFT_PREVIEW_READY:'yes',CONTEXT:'production',SESSION_SECRET:'unit-test-only',CATALOG_TOKEN:'mock',CATALOG_REPO:'sample/test'});
  const files=new Map([['studio.json',{library:{},templates:[],order:[]}],['content/concept.json',product]]);
  const sha='1'.repeat(40);
  t.mock.method(globalThis,'fetch',async (url,opts)=>{
    const key=new URL(url).pathname.split('/contents/')[1];
    if(opts.method==='PUT'){
      const payload=JSON.parse(opts.body);
      if(payload.sha!==sha)return new Response(null,{status:409});
      files.set(key,JSON.parse(Buffer.from(payload.content,'base64')));
      return Response.json({content:{sha},commit:{sha}});
    }
    if(key==='content')return Response.json([{type:'file',name:'concept.json'}]);
    return Response.json({sha,content:Buffer.from(JSON.stringify(files.get(key))).toString('base64')});
  });
  const req=body=>catalog(new Request('https://example.test/api/catalog',{headers:{cookie:'hs_admin='+issue(),origin:'https://example.test'},method:body?'POST':'GET',body:body?JSON.stringify(body):undefined}));
  assert.equal((await catalog(new Request('https://example.test/api/catalog'))).status,401);
  const {items,studio}=await (await req()).json();
  assert.equal(items[0].price,product.price);
  studio.data.order=['concept'];
  assert.equal((await req({studio:studio.data,sha})).status,200);
  assert.equal((await req({id:product.id,item:product,sha})).status,200);
  assert.equal((await req({id:product.id,item:product,sha:'0'.repeat(40)})).status,409);
  assert.equal(files.get('studio.json').order[0],product.id);
});
