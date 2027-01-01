/* Porte « bilans » du Mac : la vraie fonction, avec une fausse base. Personnes inventées sauf l'adresse permise.
   Usage : node --experimental-strip-types outils/verif-ia-bilan.mjs. FIN 0 = bon. */
import crypto from 'node:crypto';
let sert;const KO=[],ok=(c,m)=>c||KO.push(m),cle='A'.repeat(43),LENI='leni@thelfmethod.com';
globalThis.Deno={env:{get:k=>k==='SUPABASE_URL'?'http://base':'cle'},serve:f=>{sert=f}};
const lun=(()=>{const d=new Date();d.setUTCDate(d.getUTCDate()-((d.getUTCDay()+6)%7)-7);return d.toISOString().slice(0,10)})(),pl=(j,n)=>new Date(Date.parse(j+'T12:00:00Z')+n*864e5).toISOString().slice(0,10);
const B={ia_mac_etat:[{id:1,acces_empreinte:crypto.createHash('sha256').update(cle).digest('hex')}],
 eleves:[{email:LENI,prenom:'Leni',reglages:{niveau:'avance',secret:'NEPASVOIR',objectif:{debut:pl(lun,-14),phases:[{nom:'Surplus',len:1,obj:'SECRET'},{nom:'Maintien',len:9}]}}},{email:'z@exemple.com',prenom:'Zéphyrin',reglages:{}}],bilans:[],seances_log:[],suivi_jour:[],mesures:[]};
for(const e of [LENI,'z@exemple.com']){const z=e!==LENI?'INTERDIT ':'';
 B.bilans.push({email:e,semaine_du:lun,seances:null,seances_obj:null,diete:90,faim:3,reponse:z+'Couche-toi plus tôt.',ressenti:z+'Séances faites / prévues : 4 / 5\nDigestion (1-5) : 2\nLibido : 1\nUne gêne pendant ton cycle : oui\nsuite du SECRET\nCe qui a été dur : le sommeil\nmais ma digestion SECRET aussi'},{email:e,semaine_du:pl(lun,2),ressenti:z+'Bilan demandé : photos'});
 for(const n of [-99,-98,6,7])B.seances_log.push({email:e,jour:pl(lun,n),exercice:z+'Presse',groupe:'Quadriceps',lieu:'A',series:[{w:1,kg:20,reps:10},{kg:100,reps:8,cote:'G',rir:0}]});
 B.suivi_jour.push({email:e,jour:lun,pas:9000,sommeil_h:7,satiete:4,digestion:1,note:'SECRET',kcal:null});B.mesures.push({email:e,jour:lun,poids:80,selles:'SECRET'},{email:e,jour:pl(lun,1),poids:null})}
const vus=[];globalThis.fetch=async(u,o={})=>{const U=new URL(u),t=U.pathname.split('/').pop();vus.push([t,U.search,o.method||'GET']);if(o.method==='PATCH'){Object.assign(B[t][0],JSON.parse(o.body));return Response.json(B[t])}
 let l=B[t].slice();const cols=(U.searchParams.get('select')||'').split(',');for(const [k,v] of U.searchParams){if(['select','order','limit','offset'].includes(k))continue;const [op,...r]=v.split('.'),x=r.join('.');l=l.filter(q=>op==='eq'?String(q[k])===x:op==='gte'?q[k]>=x:op==='lte'?q[k]<=x:true)}
 const of=+U.searchParams.get('offset')||0;l=l.slice(of,of+1000);return Response.json(l.map(q=>Object.fromEntries(cols.map(c=>[c,q[c]??null]))))};
await import('../supabase/functions/ia-mac/index.ts');
const ap=async(c,k=cle)=>{const r=await sert(new Request('http://f',{method:'POST',headers:{'x-lf-mac':k},body:JSON.stringify(c)}));return [r.status,await r.json()]};
let [s,r]=await ap({action:'bilans'});ok(s===200&&JSON.stringify(r.bilans)===JSON.stringify([{eleve:LENI,semaine:lun}]),'liste : '+JSON.stringify(r));ok(B.ia_mac_etat[0].bilans_vu_le,'passage non noté');
ok((await ap({action:'bilans'},'B'.repeat(43)))[0]===401&&(await ap({action:'bilan',eleve:LENI,semaine:lun},'B'.repeat(43)))[0]===401,'mauvaise clé acceptée');
[s,r]=await ap({action:'bilan',eleve:LENI,semaine:lun});const T=JSON.stringify(r),D=r.donnees||{};
ok(s===200&&!/INTERDIT|SECRET|NEPASVOIR|ibido|igestion|cycle|selles/.test(T),'donnée interdite : '+T);
ok(D.series?.length===2&&D.series[0].j===pl(lun,-98)&&JSON.stringify(D.series[0].s)==='[["G","100","8",0]]','séries');ok(D.phase==='Maintien'&&D.niveau==='avance','phase');ok(JSON.stringify(D.objectif)===JSON.stringify({debut:pl(lun,-14),phases:[{nom:'Surplus',len:1},{nom:'Maintien',len:9}]}),'objectif');
ok(D.jours?.[0].pas===9000&&D.jours[0].kcal===null&&D.jours[0].satiete===4&&JSON.stringify(D.poids)===JSON.stringify([[lun,80]]),'jours ou poids');ok(D.bilans?.[lun]?.seances_faites===4&&D.bilans[lun].seances_obj===5&&D.bilans[lun].diete===90&&D.bilans[lun].faim===3&&!D.bilans[pl(lun,2)],'bilan');
ok(/le sommeil/.test(D.eleve_dit?.[lun])&&/plus tôt/.test(D.coach_dit?.[lun]),'mots perdus');B.bilans[0].reponse=null;ok(JSON.stringify((await ap({action:'bilan',eleve:LENI,semaine:lun}))[1].donnees.coach_dit)==='{}','retour absent pas vide');
for(let i=0;i<1500;i++)B.seances_log.push({email:LENI,jour:lun,exercice:'E'+i,groupe:'g',lieu:null,series:[{kg:1,reps:1}]});ok((await ap({action:'bilan',eleve:LENI,semaine:lun}))[1].donnees.series.length===1502,'coupé à 1 000 lignes');
const n=vus.length;for(const e of ['z@exemple.com','LENI@thelfmethod.com',LENI+' ',LENI+'&email=eq.z@exemple.com','*','',null,undefined,[LENI],{a:1}]){const x=await ap({action:'bilan',eleve:e,semaine:lun});ok(x[0]===403,'pas refusé : '+JSON.stringify(e)+' '+x[0])}
ok(vus.slice(n).every(v=>v[0]==='ia_mac_etat'),'une adresse refusée a touché une table');
for(const w of ['2026-13-01','2026-02-31','x',null,lun+'&email=eq.z@exemple.com'])ok((await ap({action:'bilan',eleve:LENI,semaine:w}))[0]===400,'semaine acceptée : '+w);
ok((await ap({action:'bilan',eleve:LENI,semaine:pl(lun,2)}))[0]===404,'demande de photos lue comme un bilan');
ok(vus.filter(v=>v[2]==='GET'&&v[0]!=='ia_mac_etat').every(v=>v[1].includes('email=eq.'+encodeURIComponent(LENI))),'requête sans adresse fixe');
console.log('FIN',KO.length,KO);process.exit(KO.length?1:0);
