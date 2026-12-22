/* Test tactile du glisser-déposer du journal (Leni 30/11 : « toujours pas l'option ») : appui long sur un aliment, glisser vers Repas 2, doit écrire repas = Repas 2. Usage : node outils/verif-glisser.js (sortie 1 si échec) */
const {chromium}=require('playwright');const http=require('http'),fs=require('fs'),path=require('path');let OK=false;
const ROOT=path.join(__dirname,'..');const APP=ROOT+'/app';
const V=fs.readFileSync(ROOT+'/outils/verif-ecrans.js','utf8');
const fx=V.slice(V.indexOf('function faux('),V.indexOf('\nconst ROLES'));
const srv=http.createServer((q,r)=>{let f=path.join(APP,decodeURIComponent(q.url.split('?')[0]));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);r.end();return}r.writeHead(200,{'Content-Type':f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'application/octet-stream'});r.end(d)})}).listen(8772);
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const p=await c.newPage();p.on('pageerror',e=>console.log('ERR',e.message));p.on('console',m=>{if(/^UPDATE .*Repas 2/.test(m.text()))OK=true});
await p.goto('http://localhost:8772/');await p.waitForTimeout(800);
await p.evaluate(([fx])=>{window.sb=eval('('+fx+')')({},[]);sb=window.sb;MOI.role='eleve';QE_ETAT='fini';MOI.email='x@exemple.com';MOI.eleve={prenom:'Test',date_debut:'2026-07-01',duree_sem:26,test:true};document.body.dataset.role='eleve';if(window.appliquerRole)appliquerRole();
 var f0=sb.from;sb.from=function(t){var o=f0(t);if(t==='journal_alim'){var u=o.update;o.update=function(v){console.log('UPDATE '+JSON.stringify(v));return u?u(v):o}}return o}},[fx]);
await p.evaluate(()=>{location.hash='#suivi-nutrition';route()});await p.waitForTimeout(1200);
const info=await p.evaluate(()=>{const b=document.querySelector('#ja .ja-row:not(.off) .ja-i');if(!b)return null;b.scrollIntoView({block:'center'});const r=b.getBoundingClientRect();const t=[...document.querySelectorAll('#ja .ja-r')].map(x=>[x.dataset.jarepas,x.getBoundingClientRect().top]);return {x:r.left+r.width/2,y:r.top+r.height/2,t}});
console.log(JSON.stringify(info));if(!info){await b.close();srv.close();return}
const cdp=await c.newCDPSession(p);const tp=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
await tp('touchStart',info.x,info.y);await p.waitForTimeout(650);
const tg=info.t.find(z=>z[0]==='Repas 2');const ty=tg[1]+15;
for(let i=1;i<=10;i++){await tp('touchMove',info.x,info.y+(ty-info.y)*i/10);await p.waitForTimeout(40)}
console.log('state',await p.evaluate(()=>JSON.stringify({JD:!!JD,on:JD&&JD.on,cib:JD&&JD.cib,f:!!document.querySelector('.ja-fantome')})));
await tp('touchEnd');await p.waitForTimeout(500);
/* v95 : lâcher dans une liste du plan (Leni 30/11 : passer de Glucides à Lipides) */
let OKG=false;p.on('console',m=>{if(/^UPDATE .*"grp":"Lipides"/.test(m.text()))OKG=true});
await p.evaluate(()=>{JA.plan={repas:[{nom:'Repas 2',items:[{alt:'Lipides',choix:[{id:'zz',nom:'Huile test',qte:10,k:900,p:0,g:0,l:100}]}]}]};JA.skipClic=0;jaRendu()});await p.waitForTimeout(900);
const i2=await p.evaluate(()=>{const b=document.querySelector('#ja .ja-row:not(.off) .ja-i');const g=document.querySelector('#ja .pl-g[data-grp="Lipides"]');if(!b||!g)return null;b.scrollIntoView({block:'start'});scrollBy(0,-220);/* la liste d'arrivée doit être à l'écran */const r=b.getBoundingClientRect(),rg=g.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2,gy:rg.top+rg.height/2}});
console.log('i2',JSON.stringify(i2));if(i2){await tp('touchStart',i2.x,i2.y);await p.waitForTimeout(650);for(let i=1;i<=10;i++){await tp('touchMove',i2.x,i2.y+(i2.gy-i2.y)*i/10);await p.waitForTimeout(40)}await tp('touchEnd');await p.waitForTimeout(500)}
await b.close();srv.close();console.log(OK?'✓ glisser-déposer tactile OK':'✗ glisser-déposer tactile : l\'aliment n\'a pas changé de repas');console.log(OKG?'✓ glisser vers une liste OK':'✗ glisser vers une liste (Lipides) : grp non écrit');process.exit(OK&&OKG?0:1)})();
