// Faux Supabase : app + PostgREST réel + stockage et connexion simulés. Modes : ok, refus, coupe, lent, zero ; lko = lectures en panne dont l'adresse correspond
const W=process.env.LF_ENR||'/tmp/lf-enr';
const http=require('http'),fs=require('fs'),path=require('path'),{Client}=require(W+'/node_modules/pg'),jwt=require(W+'/node_modules/jsonwebtoken'),{spawn}=require('child_process');
const PORT=+process.env.PORT||8790,PR=PORT+1000,SEC='x'.repeat(40),APP=process.env.APP||path.join(__dirname,'..','..','app');
let etat={mode:'ok',log:[]};
const MIME={'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json','.css':'text/css','.woff2':'font/woff2'};
const jeton=em=>jwt.sign({role:'authenticated',email:em,sub:'00000000-0000-4000-8000-'+Buffer.from(em).toString('hex').slice(0,12).padEnd(12,'0'),exp:Math.floor(Date.now()/1000)+864e2},SEC);
const session=em=>({access_token:jeton(em),token_type:'bearer',expires_in:86400,expires_at:Math.floor(Date.now()/1000)+86000,refresh_token:'r',user:{id:'00000000-0000-4000-8000-000000000001',aud:'authenticated',role:'authenticated',email:em,app_metadata:{},user_metadata:{}}});
const db=new Client({host:W+'/sock',port:+process.env.PGPORT||5599,user:'postgres',database:process.env.BASE||'postgres'});
const FICH={};
async function enTant(tok,f){let c={role:'anon'};try{c=jwt.verify(tok,SEC)}catch(e){}await db.query('begin');try{await db.query("select set_config('request.jwt.claims',$1,true)",[JSON.stringify(c)]);await db.query('set local role '+(c.role==='authenticated'?'authenticated':'anon'));const r=await f();await db.query('commit');return r}catch(e){await db.query('rollback');throw e}}
let file=Promise.resolve();const verrou=f=>file=file.then(f,f);
function lit(q){return new Promise(r=>{const b=[];q.on('data',x=>b.push(x));q.on('end',()=>r(Buffer.concat(b)))})}
const J=(r,s,o,h)=>{r.writeHead(s,Object.assign({'content-type':'application/json'},h||{}));r.end(JSON.stringify(o))};
const srv=http.createServer(async(q,r)=>{try{
  const u=new URL(q.url,'http://x'),p=decodeURIComponent(u.pathname);
  if(p==='/__etat'){const b=JSON.parse((await lit(q)).toString()||'{}');Object.assign(etat,b);return J(r,200,{log:etat.log})}
  if(p==='/__session')return J(r,200,session(u.searchParams.get('em')));
  const api=/^\/(rest|storage|functions|auth)\/v1/.test(p);
  if(api){const corps=await lit(q),tok=(q.headers.authorization||'').replace('Bearer ','');
    const lect=/^(GET|HEAD)$/.test(q.method)||/\/object\/(sign|list)/.test(p)||/rpc\/(mon_role|lf_publics|lf_vu|messages_lus|lf_erreur)$/.test(p)||/\/rest\/v1\/stats$/.test(p),ecrit=!lect&&!p.startsWith('/auth');
    const e={m:q.method,p:p+u.search,site:q.headers['x-site']||'',corps:/json/.test(q.headers['content-type']||'')?corps.toString().slice(0,4000):'['+corps.length+' o]',t:Date.now(),ecrit};
    if(ecrit||/rpc/.test(p))etat.log.push(e);const fin=(s,x)=>{e.s=s;if(s>=400)e.err=String(x||'').slice(0,300)};
    if(ecrit&&etat.mode==='coupe'||etat.mode==='tout-coupe'||(etat.mode==='lecture-coupe'&&lect&&!/mon_role/.test(p))){fin(0);q.socket.destroy();return}
    if(lect&&etat.lko&&new RegExp(etat.lko).test(decodeURIComponent(p+u.search))){fin(500,'lecture en panne');return J(r,500,{code:'XX000',message:'lecture en panne'})}
    if(ecrit&&etat.mode==='refus'){fin(403,'simulé');return J(r,403,{code:'42501',message:'refus simulé'})}
    if(ecrit&&etat.mode==='lent')await new Promise(x=>setTimeout(x,900));
    if(p.startsWith('/auth/v1')){if(/user/.test(p)){try{const c=jwt.verify(tok,SEC);return J(r,200,session(c.email).user)}catch(x){return J(r,401,{})}}return J(r,200,{})}
    if(p.startsWith('/functions/v1')){fin(200);return J(r,200,{ok:true,actif:false})}
    if(p.startsWith('/rest/v1')){const h=Object.assign({},q.headers);delete h.host;delete h['x-site'];delete h['accept-encoding'];if(!tok||tok.startsWith('sb_'))delete h.authorization;
      const pr=http.request({host:'127.0.0.1',port:PR,path:q.url.replace('/rest/v1',''),method:q.method,headers:h},x=>{const b=[];x.on('data',d=>b.push(d));x.on('end',()=>{const B=Buffer.concat(b);fin(x.statusCode,B);r.writeHead(x.statusCode,x.headers);r.end(B)})});pr.on('error',x=>{fin(502,x);J(r,502,{message:String(x)})});pr.end(corps);return}
    if(p.startsWith('/storage/v1')){let m;
      if(m=p.match(/^\/storage\/v1\/object\/sign\/([^/]+)\/(.+)$/)){if(q.method==='GET'){r.writeHead(200,{'content-type':'image/png'});return r.end(FICH[m[1]+'/'+m[2]]||PX)}return J(r,200,{signedURL:'/object/sign/'+m[1]+'/'+m[2]+'?token=x'})}
      if(m=p.match(/^\/storage\/v1\/object\/sign\/([^/]+)$/))return J(r,200,JSON.parse(corps).paths.map(c=>({path:c,signedURL:'/object/sign/'+m[1]+'/'+c+'?token=x',error:null})));
      if(m=p.match(/^\/storage\/v1\/object\/list\/(.+)$/))return J(r,200,[]);
      if(q.method==='DELETE'&&(m=p.match(/^\/storage\/v1\/object\/([^/]+)$/))){const L=JSON.parse(corps).prefixes;return verrou(()=>enTant(tok,()=>db.query('delete from storage.objects where bucket_id=$1 and name=any($2) returning name',[m[1],L]))).then(x=>{fin(200);J(r,200,x.rows)},x=>{fin(400,x);J(r,400,{message:String(x.message)})})}
      if(m=p.match(/^\/storage\/v1\/object\/([^/]+)\/(.+)$/)){const up=q.headers['x-upsert']==='true';return verrou(()=>enTant(tok,()=>db.query('insert into storage.objects(bucket_id,name) values($1,$2)'+(up?' on conflict(bucket_id,name) do update set updated_at=now()':''),[m[1],m[2]]))).then(()=>{FICH[m[1]+'/'+m[2]]=corps;fin(200);J(r,200,{Key:m[1]+'/'+m[2],Id:'1'})},x=>{fin(400,x);J(r,400,{statusCode:x.code==='23505'?'409':'403',error:x.code==='23505'?'Duplicate':'Unauthorized',message:x.code==='23505'?'The resource already exists':String(x.message)})})}
      fin(501,'non simulé');return J(r,501,{message:'non simulé'})}
  }
  let f=p.startsWith('/guides/')?path.join(APP,'..',p.slice(8)):path.join(APP,p);if(f.endsWith('/'))f+='index.html';
  if(p==='/__supa.js')f=W+'/package/dist/umd/supabase.js';
  fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}
    if(f===path.join(APP,'index.html'))d=String(d).replace(/url: 'https:\/\/cjxedjshafmjgrkhdaqp\.supabase\.co'/,"url: location.origin").replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/@supabase\/supabase-js@[\d.]+\/dist\/umd\/supabase\.min\.js/,'/__supa.js').replace(/sb=window\.supabase\.createClient\(/,'sb=window.__suivi(window.supabase.createClient)(');
    r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(d)})
 }catch(e){console.error(e);try{J(r,500,{message:String(e)})}catch(z){}}});
const PX=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==','base64');
module.exports={PORT,db,etat,session,FICH,async demarre(){await db.connect();
  fs.writeFileSync(W+'/sock/pr'+PORT+'.conf',`db-uri="postgres://authenticator@/${process.env.BASE||'postgres'}?host=${W}/sock&port=${+process.env.PGPORT||5599}"\ndb-schemas="public"\ndb-anon-role="anon"\njwt-secret="${SEC}"\nserver-port=${PR}\ndb-max-rows=1000\nlog-level="crit"\n`);
  const x=spawn(W+'/postgrest',[W+'/sock/pr'+PORT+'.conf'],{stdio:['ignore','ignore','ignore']});process.on('exit',()=>x.kill());
  const C=JSON.parse(fs.readFileSync(W+'/contenus.json'));for(const c of C)await db.query('insert into contenus(cle,mime,donnees,base64) values($1,$2,$3,$4) on conflict do nothing',[c.cle,c.mime,c.donnees,c.base64]);
  await new Promise(r=>srv.listen(PORT,r));for(let i=0;i<50;i++){const ok=await new Promise(z=>http.get('http://127.0.0.1:'+PR+'/',y=>z(y.statusCode<500)).on('error',()=>z(false)));if(ok)break;await new Promise(z=>setTimeout(z,200))}},arrete(){srv.close();srv.closeAllConnections();db.end()}};
