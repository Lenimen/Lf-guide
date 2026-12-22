/* Rangement du code : prouve que deux versions de app/index.html se comportent pareil sur la page de l'élève (côté coach).
   Même scénario, mêmes données fictives, horloge figée, dans les deux versions ; à chaque étape on compare le HTML complet de la page, l'état (CPP, classes du body, place du bilan
   et de la discussion) et l'ordre des appels aux fonctions d'affichage.
   Usage : node outils/compare-page-eleve.js <ancien index.html> [nouveau index.html, app/index.html par défaut]. PORT=8790 par défaut. Finit par « FIN n » (n = étapes différentes). */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');
const APP=path.join(__dirname,'..','app'),A=process.argv[2],B=process.argv[3]||path.join(APP,'index.html'),PORT=+process.env.PORT||8790;
if(!A){console.log('Il manque l\'ancien index.html');process.exit(2)}
const src=fs.readFileSync(path.join(__dirname,'verif-ecrans.js'),'utf8'),i=src.indexOf('\nfunction faux('),faux=src.slice(i+1,src.indexOf('\n}',i)+2);
const contenus={};fs.readdirSync(path.join(__dirname,'fixtures')).filter(f=>f.endsWith('.json')).forEach(f=>contenus[f]=fs.readFileSync(path.join(__dirname,'fixtures',f),'utf8'));
const ELEVES=[{email:'a@exemple.com',prenom:'Maximilien',date_debut:null,duree_sem:26,actif:true},{email:'b@exemple.com',prenom:'Noah',nom:'Test',date_debut:'2026-06-29',duree_sem:26,actif:true},{email:'c@exemple.com',prenom:'Zoé',date_debut:'2026-12-01',duree_sem:12,actif:true,bascule:true,formations:[2,3]}];
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=u==='/A/'?A:u==='/B/'?B:path.join(APP,u.replace(/^\/[AB]\//,'/'));fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}
  r.writeHead(200,{'Content-Type':{'.html':'text/html','.js':'text/javascript','.json':'application/json'}[path.extname(f)]||'application/octet-stream'});r.end(d)})}).listen(PORT);
const SUIVIES=['tdbRendu','pbPanel','cppMgRend','cppMgRend0','cppPb','suivi267Pose','bi7Pose','bi7Rentre','nu7Pose','jr7Pose','cp9Plie','en12Maj','en13Rendu','pubGlobal','svPose','btSuit','su358Range','bv365Maj','bi370Vide','no382Pose','vf393','bsPose','bsTete','tl397Refait','bl398Pose','pc408Pose','cdaPose','v258Pose','cppSlots','cppFiche','th365Pose','b370Fixe','exa416','cplRendu','cplCols','pgTaille','iuNav','coachAffiche','athSync'];
const J=JSON.stringify,ONG=['bilan','tableau','donnees','entr','nutri','obj','msg','videos','fiche'];
const ET=[];/* [nom, code joué dans la page] */
for(const em of ['b','a','c']){ET.push(['ouvre '+em+' sans onglet',`cppOuvre('${em}@exemple.com')`]);
  for(const o of ONG){ET.push([em+' : onglet '+o,`cppOnglet('${o}')`]);ET.push([em+' : clic menu '+o,`{const b=document.querySelector('.cpp [data-cpp-o="${o}"]');b&&b.click()}`])}
  ET.push([em+' : clic Physique et posing',`{const b=document.querySelector('.cpp [data-v365="ph"]');b&&b.click()}`],[em+' : clic Bilan et suivi',`{const b=document.querySelector('.cpp [data-v365="bi"]');b&&b.click()}`],[em+' : ferme','cppFerme()']);
  for(const o of ONG)ET.push(['ouvre '+em+' sur '+o,`cppOuvre('${em}@exemple.com','${o}')`]);
  ET.push([em+' : ferme par Échap',`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`])}
ET.push(['élève inconnu, rien d\'ouvert',`cppOuvre('z@exemple.com','bilan')`],['ouvre b',`cppOuvre('b@exemple.com','nutri')`],['élève inconnu, b ouvert',`cppOuvre('z@exemple.com','bilan')`],
  ['ouvre un ancien bilan',`cppOuvre('b@exemple.com','fiche');{const t=document.querySelector('.cpp [data-cpp-bi]');t&&t.click()}`],['retour',`cppOuvre('b@exemple.com','nutri')`],
  ['plan pas enregistré',`document.querySelector('.cpp [data-cplsale]').hidden=false;cppFerme()`],['plan : garder',`document.querySelector('[data-cpl6="garde"]').click()`],
  ['plan pas enregistré, 2',`cppOuvre('b@exemple.com','nutri');document.querySelector('.cpp [data-cplsale]').hidden=false;cppFerme()`],['plan : enregistrer',`document.querySelector('[data-cpl6="save"]').click()`],
  ['plan pas enregistré, 3',`cppOuvre('b@exemple.com','nutri');document.querySelector('.cpp [data-cplsale]').hidden=false;cppFerme()`],['plan : ignorer',`document.querySelector('[data-cpl6="ign"]').click()`],
  ['élève rempli',`{const x=CO.l.filter(y=>y.email==='b@exemple.com')[0];x.bascule=true;x.categories=['Classic Physique'];x.reglages=Object.assign({},x.reglages||{},{avance:{sel:1},historique_phases:[{nom:'Sèche',du:'2026-03-02',au:'2026-05-31',kcal:2100}],
    objectif:{titre:'Scène "2027" & co',type:OBJ_T[1],date:'2027-11-01',focus:'Bras, Dos, tour de cou',maj:'2026-12-01T10:00:00Z',timeline:'ancienne\\nligne',phases:[{nom:'Recomposition',len:3,type:'fixe'},{nom:'Déficit',len:12,type:'est'},{nom:'Prise de masse',type:'ouv'}],reperes:[{nom:'Bilan',sem:4}]}});
    x._bi=(x._bi||[]).map(b=>Object.assign({},b,{traite_le:'2026-12-10T10:00:00Z'}));x._ex=[1,2,3].map(i=>({id:900+i,exercice:i>1?'Squat hack':'Tirage <vertical>',video_url:'b/execution/'+i+'.mp4',cree_le:'2026-12-0'+i+'T10:00:00Z',corrige_le:i===3?'2026-12-14T10:00:00Z':null,correction:i===3?'Coudes bas':null}));
    x._pg=(x._pg||[]).concat([{id:77,email:x.email,type:'entrainement',nom:'Ancien',version:1,cree_le:'2026-10-01',contenu:{jours:[]}}]);cppOuvre(x.email,'fiche')}`],
  ...ONG.map(o=>['élève rempli : '+o,`cppOnglet('${o}')`]),['élève rempli : fiche redessinée avec un bloc ouvert',`document.querySelectorAll('.cpp [data-cpp-p=fiche] details').forEach((d,k)=>d.open=k%2===0);cppFiche()`],
  ['élève rempli : fiche pendant une saisie',`cppOnglet('fiche');{const i=document.querySelector('.cpp [data-cpp-p=fiche] input[type=date]');if(i){const d=i.closest('details');if(d)d.open=true;i.focus()}}cppFiche();document.activeElement&&document.activeElement.blur()`],
  ['objectif vide',`{const x=CO.l.filter(y=>y.email==='b@exemple.com')[0];x.reglages=Object.assign({},x.reglages,{objectif:{timeline:'a\\nb'}});x._pg=[];x._ex=[];x._bi=[];cppOuvre(x.email,'obj')}`],['sans programme',`cppOnglet('entr')`],
  ['fiche de Leni',`{const x=CO.l.filter(y=>y.email==='b@exemple.com')[0];x.moi=true;x.actif=false;cppOuvre(x.email,'fiche')}`],['fiche de Leni : fin',`{const x=CO.l.filter(y=>y.email==='b@exemple.com')[0];x.moi=false;x.actif=true;cppFerme()}`],
  ['athlète avec vidéos',`{const x=CO.l.filter(y=>y.email==='b@exemple.com')[0];x.statut='athlete';x.bascule=true;x._push=true;cppOuvre('b@exemple.com','videos')}`],['athlète : fiche',`cppOnglet('fiche')`],['athlète : bilan',`cppOnglet('bilan')`],['athlète : ferme','cppFerme()']);
async function joue(b,V,W){const p=await b.newPage({viewport:{width:W,height:900},locale:'fr-FR',timezoneId:'Europe/Brussels',serviceWorkers:'block'});const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource/.test(m.text()))errs.push('console : '+m.text().split('\n')[0])});
  await p.route(u=>u.port!==String(PORT),r=>r.abort());
  await p.addInitScript(()=>{let s=7;Math.random=()=>(s=(s*16807)%2147483647)/2147483647});await p.clock.install({time:new Date('2026-12-16T10:00:00+01:00')});
  await p.goto('http://localhost:'+PORT+'/'+V+'/');await p.clock.pauseAt(new Date('2026-12-16T10:05:00+01:00'));
  await p.evaluate(([contenus,eleves,fx])=>{window.LF_TOUT_COACH=0;window.sb=eval('('+fx+')')(contenus,eleves);sb=window.sb;MOI.role='coach';QE_ETAT='fini';MOI.email='x@exemple.com';document.body.dataset.role='coach';appliquerRole()},[contenus,ELEVES,faux]);
  await p.evaluate(()=>{location.hash='#coach-eleves';route()});for(let k=0;k<4;k++)await p.clock.runFor(1000);
  await p.evaluate(L=>{window.TR=[];L.forEach(n=>{const f=window[n];if(typeof f!=='function'){TR.push('ABSENTE '+n);return}window[n]=function(){TR.push(n+'('+[].map.call(arguments,a=>a&&a.nodeType?'nœud':typeof a==='object'&&a?(a.id||a.email||'objet'):String(a)).join(',')+')');return f.apply(this,arguments)}})},SUIVIES);
  const R=[];for(const [nom,code] of ET){const e0=errs.length;let jette='';try{await p.evaluate(code)}catch(e){jette=e.message.split('\n')[0]}for(let k=0;k<3;k++)await p.clock.runFor(400);
    R.push([nom,await p.evaluate(()=>{const n=CPP.node,q=s=>{const e=document.querySelector(s),r=[];for(let x=e&&e.parentNode;x&&x!==document;x=x.parentNode)r.push(x.id||x.className||x.tagName);return r.join(' < ')};const t=TR;TR=[];
      return {html:n?n.outerHTML:'(fermée)',etat:JSON.stringify([CPP.em,CPP.ong,document.body.className,q('#co-bilan'),q('#co-msg'),!!document.querySelector('#bi-pb'),[...document.querySelectorAll('.cons-m')].map(x=>x.outerHTML),location.hash]),ordre:t.join('\n')}}),jette+errs.slice(e0).join(' | ')])}
  await p.close();return R}
(async()=>{const b=await chromium.launch();let pb=0,n=0;
  await Promise.all([1440,390].map(async W=>{const [a,c]=await Promise.all([joue(b,'A',W),joue(b,'B',W)]);
    a.forEach((x,k)=>{const y=c[k],d=['html','etat','ordre'].filter(z=>x[1][z]!==y[1][z]);if(x[2]!==y[2])d.push('erreurs');n++;if(!d.length)return;pb++;
      console.log('✗ '+W+' « '+x[0]+' » diffère : '+d.join(', '));const z=d[0],u=z==='erreurs'?x[2]:x[1][z],v=z==='erreurs'?y[2]:y[1][z];let i=0;while(i<u.length&&u[i]===v[i])i++;if(pb<=6)console.log('   avant : …'+J(u.slice(Math.max(0,i-80),i+160))+'\n   après : …'+J(v.slice(Math.max(0,i-80),i+160)))});
    const vide=a.filter(x=>x[1].html==='(fermée)').length,er=[...new Set(a.map(x=>x[2]).filter(Boolean))];console.log('· '+W+' : '+a.length+' étapes, page affichée dans '+(a.length-vide)+', '+a.reduce((s,x)=>s+x[1].ordre.split('\n').filter(Boolean).length,0)+' appels suivis'+(er.length?', erreurs déjà présentes avant : '+er.slice(0,4).join(' ; '):''))}));
  if(!pb)console.log('✓ page de l\'élève identique dans les deux versions ('+n+' étapes)');await b.close();srv.close();console.log('FIN '+pb);process.exit(pb?1:0)})();
