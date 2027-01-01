/* Contrôle des enregistrements (Leni 22/12/2026) : l'app réelle, sur une copie locale de la base, avec un élève et un coach fictifs. Rien ne part vers la vraie base.
   Chaque scénario (outils/enregistrements/scenarios.js) est rejoué trois fois :
   - réseau coupé, puis base qui refuse : l'app doit le dire, et ne jamais finir par « Enregistré » ;
   - en vrai, avec un double clic : la valeur est en base, une seule fois, elle se relit après rechargement et s'affiche de l'autre côté.
   Usage : node outils/verif-enregistrements.js            (quelques minutes, 4 parties en parallèle ; dernière ligne « FIN 0 » = tout est bon)
           SEUL="pas|bilan" node outils/verif-enregistrements.js     (seulement les scénarios dont le nom correspond)
           DEPUIS=50 : seulement les scénarios à partir du 51e
   Puis deux appareils ouverts en même temps (outils/enregistrements/deux-appareils.js) : le second n'efface pas le premier.
   À chaque nouveau champ ou bouton qui garde une donnée : ajouter une ligne dans scenarios.js.
   La structure de la base vient du dossier partagé (outils/app-lf/enregistrements), jamais du dépôt : après une migration, ajouter le même SQL à la fin de suite.sql dans ce dossier. */
const KIT=process.env.LF_KIT||'/mnt/project-files/outils/app-lf/enregistrements/',W=process.env.LF_ENR||'/tmp/lf-enr';
function lance(){
  const fs=require('fs'),cp=require('child_process'),path=require('path'),PB=process.env.PGBIN||'/usr/lib/postgresql/16/bin',PP='5599';
  if(!fs.existsSync(KIT+'schema.sql')||!fs.existsSync(PB+'/initdb')){console.log('Copie de la base ou PostgreSQL 16 absents ('+KIT+', '+PB+') : contrôle impossible ici.\nFIN 1');process.exit(1)}
  const sh=(c,o)=>cp.execSync(c,Object.assign({stdio:['ignore','pipe','pipe'],shell:'/bin/bash'},o||{})).toString();
  fs.mkdirSync(W+'/sock',{recursive:true});if(!fs.existsSync(W+'/postgrest'))sh('tar xzf '+KIT+'binaire.tar.gz -C '+W);
  fs.copyFileSync(KIT+'contenus.json',W+'/contenus.json');const PG=fs.mkdtempSync(W+'/pg-'),su=c=>process.getuid()===0?"su postgres -c '"+c+"'":c;
  if(process.getuid()===0)sh('chown postgres '+PG+' '+W+'/sock');
  sh(su(PB+'/initdb -D '+PG+' -A trust -U postgres'));sh(su(PB+'/pg_ctl -D '+PG+' -w -o "-p '+PP+' -k '+W+'/sock -c fsync=off" -l '+PG+'/journal start')+' >/dev/null 2>&1');
  const fin=n=>{try{sh(su(PB+'/pg_ctl -D '+PG+' -m immediate stop'))}catch(e){}try{fs.rmSync(PG,{recursive:true,force:true})}catch(e){}console.log('FIN '+n);process.exit(n?1:0)};
  const enf=[];['SIGTERM','SIGINT'].forEach(g=>process.on(g,()=>{enf.forEach(c=>c.kill());console.log('arrêté avant la fin');fin(1)}));
  try{const q='psql -h '+W+'/sock -p '+PP+' -U postgres -q ',ici=path.join(__dirname,'enregistrements/');
    const suite=fs.existsSync(KIT+'suite.sql')?fs.readFileSync(KIT+'suite.sql','utf8'):'';
    fs.writeFileSync(W+'/tout.sql',fs.readFileSync(ici+'base.sql')+'\nset check_function_bodies=off;\n'+fs.readFileSync(KIT+'schema.sql','utf8').replace(/,MAINTAIN|MAINTAIN,/g,'')+'\n'+suite+'\ngrant usage on all sequences in schema public to anon,authenticated,service_role;\n'+fs.readFileSync(ici+'graine.sql'));
    const e=cp.spawnSync('bash',['-c',q+'-f '+W+'/tout.sql']).stderr.toString().split('\n').filter(l=>/ERROR/.test(l));if(e.length)console.log('base locale :',e.length,'erreurs,',e[0]);
    for(let i=0;i<NB;i++)sh(q+'-c "create database t'+i+' template postgres"');
    const nb=Math.max(1,Math.min(NB,require('./enregistrements/scenarios').slice(+process.env.DEPUIS||0).filter(x=>!SEUL||SEUL.test(x.n)).length)),R=[];let reste=nb;for(let i=0;i<nb;i++){const c=cp.spawn(process.execPath,[__filename],{env:Object.assign({},process.env,{LF_PART:i,LF_PARTS:nb,BASE:'t'+i,PORT:String(8850+i),PGPORT:PP})});enf.push(c);R[i]='';c.stdout.on('data',d=>R[i]+=d);c.stderr.on('data',d=>R[i]+=d);
      const t=setTimeout(()=>{R[i]+='\npart '+i+' trop longue, arrêtée';c.kill()},900000);c.on('exit',(k,s)=>{clearTimeout(t);if(--reste)return;const T=R.join('\n');console.log(T.trim());const x=(T.match(/^✗/gm)||[]).length,o=(T.match(/^✓/gm)||[]).length,parts=(T.match(/^part \d+ : \d+ ok/gm)||[]).length;console.log(o+' enregistrements bons, '+x+' à revoir');fin(x+(nb-parts))})}
  }catch(e){console.log(String(e.stderr||e.message).slice(0,600));fin(1)}
}
const NB=6,SEUL=process.env.SEUL&&new RegExp(process.env.SEUL,'i'),K=process.env.LF_PART===undefined?-1:+process.env.LF_PART;
if(K<0){lance();return}
const S=require('./enregistrements/serveur'),SC=require('./enregistrements/scenarios');let chromium;try{chromium=require('playwright').chromium}catch(e){chromium=require(require('child_process').execSync('npm root -g').toString().trim()+'/playwright').chromium}
const AIDE=()=>{window.V=(i,v)=>{if(!i)throw new Error('champ absent');i.focus&&i.focus();i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}));i.dispatchEvent(new Event('change',{bubbles:true}))};window.F=(s,v)=>{const i=document.querySelector(s);if(!i)throw new Error('champ absent '+s);V(i,v)};
 window.C=s=>{const b=document.querySelector(s);if(!b)throw new Error('bouton absent '+s);b.click()};window.O=s=>{const e=document.querySelector(s);let d=e;while(d&&(d=d.parentElement))if(d.tagName==='DETAILS')d.open=true};
 window.LU=(v,t)=>{const b=document.body;return (t?b.textContent:b.innerText).includes(v)||[...document.querySelectorAll('input,textarea,select')].some(i=>i.value===v||i.value.includes(v))}};
const DIT=/erreur|réessa|réseau|pas (été )?(enregistr|envoy|publi|ajout)|non enregistr|pas pu|gardé|refus|connexion/i;
(async()=>{await S.demarre();const b=await chromium.launch();const P={};let ok=0,ko=[];
 const ouvre=async em=>{if(!P[em]){const c=await b.newContext({viewport:{width:em.startsWith('leni')?1280:390,height:900},serviceWorkers:'block'});P[em]=await require('./enregistrements/page')(c,S,em)}else{await P[em].goto('about:blank');await P[em].goto('http://localhost:'+S.PORT+'/');await P[em].waitForTimeout(1300);await P[em].evaluate(()=>{const t=window.toast;window.toast=function(m){window.__toasts.push(String(m));return t.apply(this,arguments)}})}await P[em].evaluate(AIDE);return P[em]};
 const va=async(p,v)=>{await p.evaluate(v=>{if(v.startsWith('js:'))(0,eval)(v.slice(3));else location.hash='#'+v},v);await p.waitForTimeout(v.startsWith('js:')?1100:900)};
 const prep=async(p,s)=>{if(s.prep)await p.evaluate(j=>(0,eval)('(async()=>{const w=t=>new Promise(r=>setTimeout(r,t));'+j+'})()'),s.prep);await p.waitForTimeout(150)};
 const un=async q=>{const r=await S.db.query(q);return r.rows[0]?String(Object.values(r.rows[0])[0]):null};
 const J=SC.slice(+process.env.DEPUIS||0).filter(s=>!SEUL||SEUL.test(s.n)).filter((s,i)=>i%+process.env.LF_PARTS===K);
 for(const s of J){/* appareils neufs à chaque scénario : fiche rouverte, séance en cours et autres restes du précédent faussaient le suivant */for(const k in P){await P[k].context().close();delete P[k]}S.etat.log.length=0;const E=[];const bon=x=>x!=null&&(s.re?s.re.test(x):x===s.v);try{
  if(s.avant)await S.db.query(s.avant);
  for(const m of s.seulOk?[]:['coupe','refus']){if(m==='coupe'&&s.sansCoupe||m==='refus'&&s.repare/* la coupure s'est déjà réparée seule */)continue;const p=await ouvre(s.em);await va(p,s.vue);await prep(p,s);const av=await un(s.sql);await p.evaluate(()=>{window.__toasts=[]});const t0=await p.evaluate(()=>document.body.innerText);S.etat.mode=m;
   await p.evaluate(j=>(0,eval)('(()=>{'+j+'})()'),s.js);await p.waitForTimeout(1750);const t=await p.evaluate(()=>({t:window.__toasts,x:document.body.innerText}));S.etat.mode='ok';
   const rx=new RegExp(DIT.source,'gi'),dit=t.t.some(x=>DIT.test(x))||(t.x.match(rx)||[]).length>(t0.match(rx)||[]).length;if(!dit)E.push(m+' : rien n\'est dit ('+t.t.join(' | ')+')');const der=t.t[t.t.length-1];if(dit&&der&&!DIT.test(der)&&/enregistr|envoy|ajout|publi|✓/i.test(der))E.push(m+' : finit par « '+der+' »');
   const ap=await un(s.sql);if(bon(ap)&&ap!==av)E.push(m+' : écrit quand même ?')}
  S.etat.lko=s.lko||'';let p=await ouvre(s.em);await va(p,s.vue);await prep(p,s);S.etat.lko='';if(s.pendant)await S.db.query(s.pendant);if(s.mode)S.etat.mode=s.mode;
  await p.evaluate(([j,d])=>{const f=()=>(0,eval)('(()=>{'+j+'})()');f();if(d)try{f()}catch(e){}},[s.js,!!s.un]);await p.waitForTimeout(1900);S.etat.mode='ok';
  const x=await un(s.sql);if(!bon(x))E.push('base : '+JSON.stringify(String(x).slice(0,160))+' ; '+(await p.evaluate(()=>window.__toasts.join(' | '))));
  if(s.un){const n=await un(s.un);if(n!==(s.nb||'1'))E.push('double clic : '+n+' lignes')}
  if(!s.dernier&&!s.sansReste){p=await ouvre(s.em);await va(p,s.vue);if(s.prepRelit)await prep(p,typeof s.prepRelit==='string'?{prep:s.prepRelit}:s);await p.waitForTimeout(300);if(s.relit||s.lu||s.v){const r=await p.evaluate(([a,l])=>a?!!(0,eval)(a):LU(l,1),[s.relit,s.lu||s.v]).catch(e=>String(e).slice(0,120));if(r!==true)E.push('pas réaffiché après rechargement '+(r||''))}}
  if(s.autre){const q=await ouvre(s.autre.em);await va(q,s.autre.vue);if(s.autre.prep)await prep(q,s.autre);await q.waitForTimeout(400);const r=await q.evaluate(([a,l,t])=>a?!!(0,eval)(a):LU(l,t),[s.autre.relit,s.autre.lu,s.autre.tout]);if(r!==true)E.push('pas visible de l\'autre côté ('+s.autre.em.split('@')[0]+')')}
 }catch(e){S.etat.lko='';E.push('scénario : '+String(e.message).split('\n')[0].slice(0,160))}S.etat.mode='ok';
 for(const q in P){const er=P[q]._err.splice(0).filter(x=>!/40\d|Failed|réglages non relus|42501|missions prépa/.test(x));if(er.length)E.push('JS '+er[0].slice(0,140))}
 if(E.length){const er=S.etat.log.filter(x=>x.s>=400&&!/simulé/.test(x.err||'')).map(x=>x.m+' '+x.p.slice(0,60)+' '+x.s+' '+(x.err||'').slice(0,160));if(er.length)E.push('serveur : '+[...new Set(er)].slice(-3).join(' || '));ko.push(s.n);console.log('✗',s.n,'\n   '+E.join('\n   '))}else{ok++;console.log('✓',s.n)}}
 if(K===0&&(SEUL?SEUL.test('deux appareils'):!process.env.DEPUIS)){S.etat.mode='ok';S.etat.lko='';await require('./enregistrements/deux-appareils')(S,b,AIDE,(n,e)=>{if(e){ko.push(n);console.log('✗',n,'\n   '+e)}else{ok++;console.log('✓',n)}})}
 console.log('part',K,':',ok,'ok,',ko.length,'à revoir');if(process.env.LF_SITES)require('fs').appendFileSync(process.env.LF_SITES,S.etat.log.map(x=>JSON.stringify({s:x.site,p:x.p.split('?')[0],m:x.m,c:x.s})).join('\n')+'\n');await b.close();S.arrete();process.exit(ko.length?1:0)})();
