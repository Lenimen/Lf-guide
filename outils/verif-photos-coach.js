/* v240 (Leni 09/12, tour F) : contrôle des photos de bilan côté coach (comparaison 1 / 4 / 8 semaines, flou du visage, recadrage automatique,
   réordonner), tout dans le navigateur. Appelé par verif-ecrans.js ; se lance aussi seul : node outils/verif-photos-coach.js [dossier-captures]
   Sans réseau vers un service extérieur : la détection (MediaPipe) est bloquée ici, le contrôle vérifie aussi le repli à la main. */
const {chromium}=require('playwright');const http=require('http');const fs=require('fs');const path=require('path');
const APP=path.join(__dirname,'..','app');

/* Tout ce qui suit s'exécute dans la page : fausse base (contrainte d'unicité comme la vraie), images dessinées, aucune écriture dans le stockage */
const DANS_LA_PAGE=async()=>{const q=[],ok=(c,m)=>{if(!c)q.push(m)};
  const S=['2026-12-07','2026-11-30','2026-11-09','2026-10-12','2026-09-01'];
  const img=(sem,pose)=>{const c=document.createElement('canvas');c.width=600;c.height=800;const g=c.getContext('2d');g.fillStyle='hsl('+(S.indexOf(sem)*50+20)+',30%,35%)';g.fillRect(0,0,600,800);
    for(let y=0;y<800;y+=8)for(let x=0;x<600;x+=8){if((x/8+y/8)%2===0){g.fillStyle='rgba(255,255,255,.07)';g.fillRect(x,y,8,8)}}
    g.fillStyle='#d8c9a8';g.fillRect(230,190,140,420);g.fillRect(250,610,40,150);g.fillRect(310,610,40,150);
    for(let y=60;y<180;y+=6)for(let x=240;x<360;x+=6){g.fillStyle=((x+y)/6)%2?'#000':'#fff';g.fillRect(x,y,6,6)}
    g.fillStyle='#fff';g.font='40px sans-serif';g.fillText(pose,20,50);return c.toDataURL('image/png')};
  const T=[];let id=1;const add=(sem,pose)=>T.push({id:id++,email:'b@exemple.com',semaine_du:sem,pose:pose,chemin:'b/'+sem+'/'+pose+'.png',flou:null,cree_le:sem+'T10:00:00Z'});
  S.forEach(s=>{add(s,'face');if(s!=='2026-10-12')add(s,'dos')});
  const calls=[],URLS={};T.forEach(r=>URLS[r.chemin]=img(r.semaine_du,r.pose));
  const upd=(v,idv)=>({then:(a,b)=>{const r=T.filter(x=>x.id===idv)[0];let res={error:null};if('pose' in v&&T.some(x=>x.id!==idv&&x.email===r.email&&x.semaine_du===r.semaine_du&&x.pose===v.pose))res={error:{message:'duplicate key'}};else{Object.assign(r,v)}calls.push(['update',idv,JSON.stringify(v),res.error?'ERREUR':'ok']);return Promise.resolve(res).then(a,b)}});
  const stor=n=>()=>{calls.push(['storage.'+n]);return Promise.resolve({data:null,error:null})};
  window.sb={from:t=>({select:()=>{const o={eq:()=>o,order:()=>o,then:(a,b)=>Promise.resolve({data:T.map(x=>Object.assign({},x))}).then(a,b)};return o},update:v=>({eq:(k,idv)=>upd(v,idv)})}),
    storage:{from:()=>({createSignedUrls:ch=>Promise.resolve({data:ch.map(c=>({signedUrl:URLS[c]}))}),upload:stor('upload'),remove:stor('remove'),update:stor('update'),move:stor('move'),copy:stor('copy')})},functions:{invoke:()=>Promise.resolve({data:{ok:true}})},auth:{signOut:()=>Promise.resolve(),onAuthStateChange:()=>{}}};
  sb=window.sb;
  /* 1. colonnes 1 / 4 / 8 semaines */
  const L=T.map(x=>Object.assign({},x));let C=phxColonnes(L,'face',{'1':1,'4':1,'8':1,debut:1}).map(c=>c.k+':'+(c.x?c.x.semaine_du:'-')).join(' ');
  ok(C==='now:2026-12-07 1:2026-11-30 4:2026-11-09 8:2026-10-12 debut:2026-09-01','colonnes 1/4/8/départ fausses : '+C);
  C=phxColonnes(L,'dos',{'1':1,'8':1}).map(c=>c.k+':'+(c.x?c.x.semaine_du:'-')).join(' ');ok(C==='now:2026-12-07 1:2026-11-30 8:2026-10-12'.replace('8:2026-10-12','8:2026-09-01')||C==='now:2026-12-07 1:2026-11-30 8:2026-09-01','« 8 semaines » sans photo exacte : prend la plus récente avant la date, '+C);
  C=phxColonnes([L[0]],'face',{'1':1,'4':1,'8':1,debut:1});ok(C.length===5&&C.slice(1).every(c=>c.x===null),'pose avec une seule photo : les comparaisons doivent être « pas de photo »');
  ok(phxColonnes(L,'inconnue',{'1':1}).length===0,'pose sans photo : aucune ligne');
  /* 2. recadrage automatique : 3:4, tout le corps dedans, même échelle d'une photo à l'autre */
  const lm=(top,bot,cx,W)=>{const A=[];for(let i=0;i<33;i++)A.push({x:cx,y:top+(bot-top)*.5,visibility:.99});const set=(i,x,y)=>A[i]={x:x,y:y,visibility:.99};
    [0,1,2,3,4,5,6,7,8,9,10].forEach(i=>set(i,cx+(i===7?-.02:i===8?.02:0),top+.01));set(11,cx-.09,top+(bot-top)*.17);set(12,cx+.09,top+(bot-top)*.17);set(23,cx-.06,top+(bot-top)*.5);set(24,cx+.06,top+(bot-top)*.5);[27,28,29,30,31,32].forEach(i=>set(i,cx+(i%2?.04:-.04),bot));return A};
  const W=3000,H=4000,ca=phxCadre(lm(.12,.90,.5),W,H),cb=phxCadre(lm(.30,.80,.45),W,H);
  const asp=c=>c.w/100*W/(c.h/100*H);
  ok(ca&&cb,'recadrage : pas de cadre calculé');
  if(ca&&cb){[ca,cb].forEach((c,i)=>{ok(Math.abs(asp(c)-.75)<.02,'recadrage '+i+' : pas en 3:4 ('+asp(c).toFixed(3)+')');ok(c.x>=0&&c.y>=0&&c.x+c.w<=100.1&&c.y+c.h<=100.1,'recadrage '+i+' : sort de la photo')});
    ok(ca.y<=12&&ca.y+ca.h>=90,'recadrage : la tête ou les pieds sont coupés ('+JSON.stringify(ca)+')');ok(cb.y<=30&&cb.y+cb.h>=80,'recadrage serré : tête ou pieds coupés ('+JSON.stringify(cb)+')');
    const f1=.78/(ca.h/100),f2=.50/(cb.h/100);ok(Math.abs(f1-f2)/f1<.12,'recadrage : la taille du corps dans le cadre diffère trop d\'une photo à l\'autre ('+f1.toFixed(2)+' / '+f2.toFixed(2)+')')}
  ok(phxCadre([],W,H)===null&&phxCadre(null,W,H)===null,'recadrage : liste vide doit donner null');
  const v=phxVisage(lm(.12,.9,.5),W,H);ok(v&&v.x>45&&v.x<55&&v.y>8&&v.y<16&&v.w>=9,'zone du visage hors de la tête '+JSON.stringify(v));
  /* 3. dessin : le flou lisse la zone, le reste est intact, le cadre remplit 3:4 */
  const im=await new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=URLS[T[0].chemin]});const cv=document.createElement('canvas');
  const vari=(c,x,y,w,h)=>{const d=c.getContext('2d').getImageData(x,y,w,h).data;let m=0,n=d.length/4,s=0;for(let i=0;i<d.length;i+=4)m+=d[i];m/=n;for(let i=0;i<d.length;i+=4)s+=(d[i]-m)**2;return s/n};
  phxDessine(cv,im,{cw:300});const v0=vari(cv,100,40,100,60),px0=cv.getContext('2d').getImageData(10,300,1,1).data.join(',');
  phxDessine(cv,im,{cw:300,flou:{x:50,y:15,w:25}});const v1=vari(cv,100,40,100,60),px1=cv.getContext('2d').getImageData(10,300,1,1).data.join(',');
  ok(v0>1500,'image d\'essai sans détail ('+v0+')');ok(v1<v0*.25,'le flou ne lisse pas le visage ('+Math.round(v0)+' -> '+Math.round(v1)+')');ok(px0===px1,'le flou touche en dehors de la zone');ok(cv.width===300&&cv.height===400,'canevas pas en 3:4');
  phxDessine(cv,im,{cw:300,cadre:{x:20,y:10,w:60,h:80}});const e=cv.getContext('2d').getImageData(2,2,1,1).data;ok(e[3]===255,'cadre : le coin n\'est pas rempli');
  /* 4. l'écran */
  const host=document.createElement('div');host.id='phx-essai';host.style.cssText='padding:0 16px;max-width:100%';host.innerHTML=coPhotos({email:'b@exemple.com'});document.body.appendChild(host);const d=host.querySelector('details[data-cph]');d.open=true;
  await new Promise(r=>setTimeout(r,1500));
  ok(d._ph&&d._ph.length===T.length,'photos non chargées');ok(d.querySelectorAll('.phx-p').length===2,'une ligne par pose attendue ('+d.querySelectorAll('.phx-p').length+')');
  const rf=d.querySelector('[data-phxpose=face]');ok(rf&&rf.querySelectorAll('.phx-t').length===4,'ligne Face : 4 colonnes attendues (dernière + 1, 4, 8 sem.)');
  d.scrollIntoView();await new Promise(r=>setTimeout(r,1200));
  const cs=[...d.querySelectorAll('canvas.phx-c')];ok(cs.length>=6,'canvas absents');const peint=cs.filter(c=>c.width>0&&c.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data[3]>0).length;ok(peint===cs.length,'canvas non dessinés ('+peint+'/'+cs.length+')');
  ok(document.documentElement.scrollWidth<=innerWidth+1,'la page déborde en largeur ('+document.documentElement.scrollWidth+' > '+innerWidth+')');
  const dr=d.getBoundingClientRect();[...d.querySelectorAll('.phx-t')].forEach(t=>{const r=t.getBoundingClientRect();if(r.right>dr.right+2||r.left<dr.left-2)q.push('une photo sort du bloc ('+Math.round(r.right)+' > '+Math.round(dr.right)+')')});
  /* 4b. flou + recadrage cochés, détection indisponible : repli à la main, rien n'est écrit sauf le déplacement du rond */
  const nb=calls.length;d.querySelector('[data-phxf]').click();d.querySelector('[data-phxc]').click();await new Promise(r=>setTimeout(r,2500));
  ok(!d.querySelector('[data-phxtf]').hidden,'curseur de taille du flou absent');
  const zone=cs[0]._g;ok(zone&&zone.r>2,'flou : pas de rond par défaut quand la détection est indisponible');ok(d.querySelector('.phx-ko'),'détection indisponible : pas de repère « à la main »');
  d.querySelector('[data-phxw]').value=160;d.querySelector('[data-phxw]').dispatchEvent(new Event('input',{bubbles:true}));await new Promise(r=>setTimeout(r,400));ok(cs[0]._g&&cs[0]._g.r>zone.r*1.4,'curseur de taille : le flou ne grandit pas');
  /* glisser le rond à la souris : le flou suit et seule la colonne flou est écrite */
  const c0=cs[0],R=c0.getBoundingClientRect(),g0=c0._g,gx=R.left+g0.px/c0.width*R.width,gy=R.top+g0.py/c0.height*R.height;phxDebut(c0,gx,gy);ok(PHX.drag,'flou : on n\'attrape pas le rond');phxBouge(gx+20,gy+40);phxFin();await new Promise(r=>setTimeout(r,300));
  ok(calls.slice(nb).some(c=>c[0]==='update'&&/"flou"/.test(c[2])),'flou déplacé non enregistré');
  /* 5. réordonner : rien n'est écrit avant le geste, échange sans violer l'unicité, déplacement vers une case vide */
  d.querySelector('[data-phxf]').click();d.querySelector('[data-phxc]').click();await new Promise(r=>setTimeout(r,500));
  const n2=calls.length;const mv=rf.querySelector('[data-phxmv]');mv.click();const pan=rf.querySelector('.phx-mp');ok(pan&&!pan.hidden,'panneau « changer de case » absent');
  const sel=pan.querySelector('[data-phxto]');sel.value='dos';sel.dispatchEvent(new Event('change',{bubbles:true}));ok(/Échanger/.test(pan.querySelector('[data-phxok]').textContent),'case occupée : le bouton doit proposer d\'échanger');ok(/déjà une photo/.test(sel.options[sel.selectedIndex].text),'case occupée non signalée');
  ok(calls.length===n2,'écriture avant le geste explicite du coach');
  const id0=+rf.querySelector('[data-phxid]').getAttribute('data-phxid'),idDos=T.filter(x=>x.semaine_du==='2026-12-07'&&x.pose==='dos')[0].id;
  pan.querySelector('[data-phxok]').click();await new Promise(r=>setTimeout(r,600));
  ok(T.filter(x=>x.id===id0)[0].pose==='dos'&&T.filter(x=>x.id===idDos)[0].pose==='face','échange : les deux photos n\'ont pas changé de case');ok(calls.slice(n2).every(c=>c[3]==='ok'),'échange : erreur de base '+JSON.stringify(calls.slice(n2)));
  ok(T.filter(x=>x.semaine_du==='2026-12-07').every(x=>/^(face|dos)$/.test(x.pose)),'échange : pose provisoire restée en base');
  const rf2=d.querySelector('[data-phxpose=face]'),id1=+rf2.querySelector('[data-phxid]').getAttribute('data-phxid');rf2.querySelector('[data-phxmv]').click();const p2=rf2.querySelector('.phx-mp'),s2=p2.querySelector('[data-phxto]');s2.value='bb-fdb';s2.dispatchEvent(new Event('change',{bubbles:true}));
  ok(/Déplacer/.test(p2.querySelector('[data-phxok]').textContent),'case vide : le bouton doit proposer de déplacer');const n3=calls.length;p2.querySelector('[data-phxok]').click();await new Promise(r=>setTimeout(r,500));
  ok(T.filter(x=>x.id===id1)[0].pose==='bb-fdb'&&calls.length===n3+1,'déplacement vers une case vide : une seule mise à jour attendue');ok(d.querySelector('[data-phxcat=ls][aria-selected=true]'),'v481 : après un déplacement, on reste dans la catégorie ouverte');d.querySelector('[data-phxcat=imp]').click();ok(d.querySelector('[data-phxpose=bb-fdb]'),'la ligne de la nouvelle case n\'apparaît pas');
  /* 6. enregistrer la comparaison : un PNG créé sur l'appareil */
  window.__dl=null;const oc=HTMLAnchorElement.prototype.click;HTMLAnchorElement.prototype.click=function(){if(this.download)window.__dl={n:this.download,u:this.href};else oc.call(this)};
  /* Leni 31/12 : une pose reconnue est rangée dans Bodybuilding (ou Classic), jamais « Autres poses » ; on revient sur Lifestyle */
  ok(d.querySelector('[data-phxcat=imp][aria-selected=true]')&&!d.querySelector('[data-phxcat=autre]'),'la pose déplacée doit être dans « Poses imposées »');const tl=d.querySelector('[data-phxcat=ls]');if(tl)tl.click();await new Promise(r=>setTimeout(r,300));
  const pr=d.querySelector('[data-phxpose=dos]');pr.querySelector('[data-phxcmp]').click();await new Promise(r=>setTimeout(r,2500));HTMLAnchorElement.prototype.click=oc;
  ok(window.__dl&&/^comparaison-dos-.*\.png$/.test(window.__dl.n),'« Enregistrer la comparaison » ne crée pas de fichier');
  if(window.__dl){const b=await fetch(window.__dl.u).then(r=>r.blob());const bi=await createImageBitmap(b);ok(bi.width===480*pr.querySelectorAll('canvas.phx-c').length&&bi.height===684,'comparaison : taille attendue '+bi.width+'x'+bi.height)}
  /* 7. jamais d'écriture sur les fichiers d'origine */
  const st=calls.filter(c=>/^storage\./.test(c[0]));ok(!st.length,'écriture dans le stockage des photos : '+JSON.stringify(st));
  ok(!calls.some(c=>c[0]==='update'&&/"chemin"/.test(c[2])),'le chemin du fichier a été modifié');
  return q};

module.exports={async run(b,base,OUT,log){let pb=0;
  for(const W of [390,1280]){const p=await b.newPage({viewport:{width:W,height:900}});const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.addInitScript(()=>{window.LF_TOUT_COACH=1});await p.route(/make\.com|integromat/i,r=>r.fulfill({status:200,contentType:'application/json',body:'{}'}));
    /* détection : bloquée (aucun service extérieur dans le contrôle) ; toute autre requête externe est signalée */
    const ext=[];await p.route(/cdn\.jsdelivr\.net\/npm\/@mediapipe|storage\.googleapis\.com/,r=>r.abort());p.on('request',r=>{const u=r.url();if(!/^(http:\/\/localhost|data:|blob:)/.test(u)&&!/@mediapipe|storage\.googleapis|supabase|jsdelivr|googleapis|gstatic|make\.com|raw\.githubusercontent/.test(u))ext.push(u)});
    await p.goto(base);await p.waitForTimeout(800);
    let o=[];try{o=await p.evaluate(DANS_LA_PAGE)}catch(e){o=['exception : '+e.message]}
    await p.screenshot({path:path.join(OUT,'photos-coach-'+W+'.png')});
    await p.evaluate(()=>{const h=document.getElementById('phx-essai');if(h)h.scrollIntoView()});await p.waitForTimeout(200);await p.screenshot({path:path.join(OUT,'photos-coach-'+W+'-bloc.png')});
    if(ext.length)o.push('requête vers un service extérieur : '+ext.slice(0,2).join(' '));if(errs.length)o.push('erreurs JS : '+errs.join(' | '));
    if(o.length){pb++;log('✗ photos côté coach '+W+' : '+o.join(' ; '))}else log('✓ photos côté coach '+W+' : 1/4/8 semaines côte à côte, flou, recadrage, réordonner, enregistrer, aucune écriture sur les fichiers d\'origine');
    await p.close()}
  return pb}};
if(require.main===module){(async()=>{const MIME={'.html':'text/html','.js':'text/javascript','.png':'image/png','.jpg':'image/jpeg','.webmanifest':'application/manifest+json','.woff2':'font/woff2'};
  const srv=http.createServer((q,r)=>{let f=path.join(APP,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(8769);
  const OUT=process.argv[2]||'/tmp/capF';fs.mkdirSync(OUT,{recursive:true});const b=await chromium.launch();const pb=await module.exports.run(b,'http://localhost:8769/',OUT,console.log);await b.close();srv.close();console.log('FIN '+pb);process.exit(pb?1:0)})()}
