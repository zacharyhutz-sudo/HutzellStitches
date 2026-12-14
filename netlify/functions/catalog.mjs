import {reply,authorized,sameOrigin,siteEnabled} from '../../server/auth.mjs';
import {safeId} from '../../server/model.mjs';
import {readStudio,saveStudio,list,read,change,builtinImage,thumbnail} from '../../server/github.mjs';
export const config={path:'/api/catalog'};
export default async function catalog(req){
  try{
    if(!siteEnabled())return reply(404,{error:'Unavailable.'});
    if(!authorized(req))return reply(401,{error:'Please sign in.'});
    if(req.method==='GET'){const art=new URL(req.url).searchParams.get('art');if(art)return await builtinImage(art);const thumb=new URL(req.url).searchParams.get('thumb');if(thumb)return safeId(thumb)?await thumbnail(thumb):reply(400,{error:'Invalid design.'});const id=new URL(req.url).searchParams.get('id');if(id&&!safeId(id))return reply(400,{error:'Invalid design.'});return reply(200,id?await read(id):{items:await list(),studio:await readStudio(),needsSetup:!process.env.ADMIN_PASSWORD_HASH});}
    if(req.method!=='POST'||!sameOrigin(req))return reply(403,{error:'Use the editor on this site.'});
    const raw=await req.text();if(raw.length>1050000)return reply(413,{error:'Choose smaller photos.'});
    const body=JSON.parse(raw);
    return reply(200,body.studio?await saveStudio(body):await change(body));
  }catch(e){return reply(e.status||500,{error:e.status?e.message:'The catalog request failed. Try again.'});}
}
