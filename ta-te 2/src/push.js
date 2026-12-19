const encoder = new TextEncoder();
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const fromB64 = (value) => {
  const raw=String(value||'').replace(/-/g,'+').replace(/_/g,'/');
  const padded=raw+'='.repeat((4-raw.length%4)%4);
  return Uint8Array.from(atob(padded),c=>c.charCodeAt(0));
};
const concat=(...parts)=>{const size=parts.reduce((n,p)=>n+p.length,0);const out=new Uint8Array(size);let at=0;for(const p of parts){out.set(p,at);at+=p.length;}return out;};
const digest=async(value)=>new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
const b64urlJson=(value)=>toB64(encoder.encode(JSON.stringify(value)));
const allowedHost=(hostname)=>['fcm.googleapis.com','push.apple.com','push.services.mozilla.com','notify.windows.com'].some(domain=>hostname===domain||hostname.endsWith('.'+domain));
const cookieToken=(request)=>{const item=(request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('__Host-ta_te_session='));return item?item.slice('__Host-ta_te_session='.length):'';};
async function currentPlayer(request,env){
 const token=cookieToken(request);if(!/^[a-f0-9]{64}$/.test(token))return null;
 const hash=[...await digest(token)].map(b=>b.toString(16).padStart(2,'0')).join('');
 return env.DB.prepare("SELECT p.id,p.username FROM sessions s JOIN players p ON p.id=s.player_id WHERE s.token_hash=? AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(hash).first();
}
function originAllowed(request){const origin=request.headers.get('Origin');return !origin||origin===new URL(request.url).origin;}
export async function readBody(request,maxBytes=16000){
 const declared=request.headers.get('Content-Length');
 if(declared!==null&&(!/^\d+$/.test(declared)||Number(declared)>maxBytes))throw new Error('too_large');
 const reader=request.body?.getReader();
 if(!reader)throw new Error('invalid_body');
 const chunks=[];let total=0;
 try{
  while(true){
   const {done,value}=await reader.read();if(done)break;
   total+=value.byteLength;
   if(total>maxBytes){await reader.cancel();throw new Error('too_large');}
   chunks.push(value);
  }
 }finally{reader.releaseLock();}
 if(!total)throw new Error('invalid_body');
 const bytes=new Uint8Array(total);let offset=0;
 for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength;}
 return JSON.parse(new TextDecoder().decode(bytes));
}
function endpointIsAllowed(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&!u.hash&&allowedHost(u.hostname);}catch{return false;}}
async function hmac(key,data){const k=await crypto.subtle.importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']);return new Uint8Array(await crypto.subtle.sign('HMAC',k,data));}
async function hkdfExpand(prk,info,length){let out=new Uint8Array(0),previous=new Uint8Array(0),counter=1;while(out.length<length){previous=await hmac(prk,concat(previous,info,new Uint8Array([counter++])));out=concat(out,previous);}return out.slice(0,length);}
async function hkdfExtract(salt,ikm){return hmac(salt,ikm);}
export async function vapidToken(endpoint,env){
 const publicKey=fromB64(env.VAPID_PUBLIC_KEY),privateKey=fromB64(env.VAPID_PRIVATE_KEY);
 if(publicKey.length!==65||privateKey.length!==32)throw new Error('vapid_keys_invalid');
 const x=toB64(publicKey.slice(1,33)),y=toB64(publicKey.slice(33,65)),d=toB64(privateKey);
 const key=await crypto.subtle.importKey('jwk',{kty:'EC',crv:'P-256',x,y,d,ext:true,key_ops:['sign']},{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const header=b64urlJson({typ:'JWT',alg:'ES256'});
 const payload=b64urlJson({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+43200,sub:env.VAPID_SUBJECT||'mailto:admin@ta-te.netpage.workers.dev'});
 const unsigned=header+'.'+payload;
 const signature=new Uint8Array(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(unsigned)));
 return unsigned+'.'+toB64(signature);
}
export async function encryptPayload(subscription,payload){
 const uaPublic=fromB64(subscription.p256dh),auth=fromB64(subscription.auth);
 if(uaPublic.length!==65||auth.length!==16)throw new Error('subscription_keys_invalid');
 const receiver=await crypto.subtle.importKey('raw',uaPublic,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const ephemeral=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const asPublic=new Uint8Array(await crypto.subtle.exportKey('raw',ephemeral.publicKey));
 const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:receiver},ephemeral.privateKey,256));
 const prkKey=await hkdfExtract(auth,shared);
 const info=concat(encoder.encode('WebPush: info'),new Uint8Array([0]),uaPublic,asPublic);
 const ikm=await hkdfExpand(prkKey,info,32);
 const salt=crypto.getRandomValues(new Uint8Array(16));
 const prk=await hkdfExtract(salt,ikm);
 const cek=await hkdfExpand(prk,concat(encoder.encode('Content-Encoding: aes128gcm'),new Uint8Array([0])),16);
 const nonce=await hkdfExpand(prk,concat(encoder.encode('Content-Encoding: nonce'),new Uint8Array([0])),12);
 const plain=concat(encoder.encode(JSON.stringify(payload)),new Uint8Array([2]));
 const aes=await crypto.subtle.importKey('raw',cek,{name:'AES-GCM'},false,['encrypt']);
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,tagLength:128},aes,plain));
 const rs=new Uint8Array([0,0,16,0]);
 return concat(salt,rs,new Uint8Array([asPublic.length]),asPublic,encrypted);
}
async function sendOne(env,row,payload){
 if(!endpointIsAllowed(row.endpoint))throw new Error('push_endpoint_not_allowed');
 const body=await encryptPayload(row,payload);
 const jwt=await vapidToken(row.endpoint,env);
 const response=await fetch(row.endpoint,{method:'POST',redirect:'manual',headers:{
  'Authorization':'vapid t='+jwt+', k='+env.VAPID_PUBLIC_KEY,
  'Content-Encoding':'aes128gcm','Content-Type':'application/octet-stream','TTL':'86400','Urgency':'normal'
 },body});
 if(response.status===404||response.status===410){await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint_hash=?').bind(row.endpoint_hash).run();return 'expired';}
 if(!response.ok)throw new Error('push_service_'+response.status);
 return 'sent';
}
export async function sendPushToPlayers(env,playerIds,payload){
 if(!env.VAPID_PUBLIC_KEY||!env.VAPID_PRIVATE_KEY||!env.VAPID_SUBJECT)return {sent:0,failed:0,configured:false};
 const ids=[...new Set((Array.isArray(playerIds)?playerIds:[playerIds]).filter(Boolean))];
 if(!ids.length)return {sent:0,failed:0,configured:true};
 const placeholders=ids.map(()=>'?').join(',');
 const rows=await env.DB.prepare('SELECT endpoint_hash,endpoint,p256dh,auth FROM push_subscriptions WHERE player_id IN ('+placeholders+')').bind(...ids).all();
 let sent=0,failed=0;const errors=[];
 await Promise.all((rows.results||[]).map(async row=>{try{const status=await sendOne(env,row,payload);if(status==='sent')sent++;}catch(error){failed++;if(errors.length<3)errors.push(error instanceof Error?error.message:'push_send_failed');}}));
 return {sent,failed,errors,configured:true};
}
export async function handlePushApi(request,env){
 const path=new URL(request.url).pathname;
 if(!path.startsWith('/api/push/'))return null;
 if(path==='/api/push/public-key'&&request.method==='GET')return json({publicKey:env.VAPID_PUBLIC_KEY||null,configured:Boolean(env.VAPID_PUBLIC_KEY&&env.VAPID_PRIVATE_KEY&&env.VAPID_SUBJECT)});
 if(!originAllowed(request))return json({error:'origin_not_allowed'},403);
 const player=await currentPlayer(request,env);if(!player)return json({error:'not_signed_in'},401);
 if(path==='/api/push/status'&&request.method==='GET'){
  const row=await env.DB.prepare('SELECT COUNT(*) AS count FROM push_subscriptions WHERE player_id=?').bind(player.id).first();
  return json({configured:Boolean(env.VAPID_PUBLIC_KEY&&env.VAPID_PRIVATE_KEY&&env.VAPID_SUBJECT),subscriptions:Number(row?.count||0)});
 }
 if(path==='/api/push/subscribe'&&request.method==='POST'){
  let data;try{data=await readBody(request);}catch{return json({error:'invalid_request'},400);}
  const endpoint=String(data?.endpoint||'');const p256dh=String(data?.keys?.p256dh||'');const auth=String(data?.keys?.auth||'');
  let validKeys=false;try{validKeys=fromB64(p256dh).length===65&&fromB64(auth).length===16;}catch{}
  if(endpoint.length>4096||!endpointIsAllowed(endpoint)||!validKeys)return json({error:'subscription_invalid'},400);
  const endpointHash=[...await digest(endpoint)].map(b=>b.toString(16).padStart(2,'0')).join('');
  const saved=await env.DB.prepare("INSERT INTO push_subscriptions (endpoint_hash,player_id,endpoint,p256dh,auth,user_agent) SELECT ?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM push_subscriptions WHERE endpoint_hash=? AND player_id=?) OR (SELECT COUNT(*) FROM push_subscriptions WHERE player_id=?) < 10 ON CONFLICT(endpoint_hash) DO UPDATE SET player_id=excluded.player_id,endpoint=excluded.endpoint,p256dh=excluded.p256dh,auth=excluded.auth,user_agent=excluded.user_agent,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')")
   .bind(endpointHash,player.id,endpoint,p256dh,auth,String(request.headers.get('User-Agent')||'').slice(0,200),endpointHash,player.id,player.id).run();
  if(!saved.meta?.changes)return json({error:'subscription_limit_reached'},429);
  return json({ok:true});
 }
 if(path==='/api/push/unsubscribe'&&request.method==='POST'){
  let data;try{data=await readBody(request);}catch{return json({error:'invalid_request'},400);}
  const endpoint=String(data?.endpoint||'');if(!endpointIsAllowed(endpoint))return json({error:'subscription_invalid'},400);
  const endpointHash=[...await digest(endpoint)].map(b=>b.toString(16).padStart(2,'0')).join('');
  await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint_hash=? AND player_id=?').bind(endpointHash,player.id).run();
  return json({ok:true});
 }
 if(path==='/api/push/test'&&request.method==='POST'){
  const existing=await env.DB.prepare('SELECT COUNT(*) AS count FROM push_subscriptions WHERE player_id=?').bind(player.id).first();
  if(!Number(existing?.count||0))return json({error:'push_subscription_missing'},409);
  const result=await sendPushToPlayers(env,[player.id],{title:'Ta-Te notification test',body:'Push notifications are connected to this device.',url:'/education.html',tag:'ta-te-test'});
  if(!result.configured)return json({error:'push_not_configured'},503);
  if(!result.sent)return json({error:'push_delivery_failed',reason:result.errors?.[0]||'no_delivery_confirmed',failed:result.failed},502);
  return json({ok:true,sent:result.sent});
 }
 return json({error:'not_found'},404);
}
