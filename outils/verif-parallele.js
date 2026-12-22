/* Même contrôle que verif-ecrans.js, découpé en morceaux indépendants lancés en même temps (22/12/2026).
   Tous les tests de verif-ecrans.js sont joués, rien n'est sauté : chaque largeur d'écran et chaque bloc devient un morceau, avec son propre port et son navigateur.
   Usage : node outils/verif-parallele.js [dossier-captures] [dossier-fiches]   (OUVRIERS=3 par défaut). SEUL='ligne 325|largeur 390' ne rejoue que ces morceaux (après une correction). Même sortie : lignes ✓ / ✗ puis « FIN n » ; un morceau qui plante compte comme une erreur. */
const fs=require('fs'),path=require('path'),{spawn}=require('child_process');
const src=fs.readFileSync(path.join(__dirname,'verif-ecrans.js'),'utf8').split('\n'),cap=process.argv[2]||'captures',fi=process.argv[3]||'';
const h=src.findIndex(l=>/^let pb=0/.test(l)),f=src.findIndex(l=>/^log\("webhooks Make/.test(l));if(h<0||f<0){console.log('✗ découpage impossible');console.log('FIN 1');process.exit(1)}
const deb=[];for(let i=h+1;i<f;i++)if(/^(\{|for\()/.test(src[i]))deb.push(i);
const J=[];deb.forEach((d,k)=>{const code=(k?'':src.slice(h+1,d).join('\n')+'\n')+src.slice(d,deb[k+1]||f).join('\n'),m=src[d].match(/^for\(const w of \[([^\]]+)\]\.filter\(w=>!process\.env\.LARG/);
  if(m)m[1].split(',').forEach(w=>J.push({n:'largeur '+w.replace(/'/g,''),code,env:{LARG:w.replace(/'/g,'').trim()},poids:9}));else J.push({n:'ligne '+(d+1),code,env:{},poids:/newPage|newContext/.test(code)?code.length/2e4:0})});
/* les contrôles de texte, instantanés, tiennent dans un seul morceau */
const st=J.filter(j=>!j.poids),W=J.filter(j=>j.poids).sort((a,b)=>b.poids-a.poids);if(process.env.SEUL){const re=new RegExp(process.env.SEUL);W.splice(0,W.length,...W.filter(j=>re.test(j.n)))}if(st.length)W.push({n:'contrôles de texte',code:st.map(j=>j.code).join('\n'),env:{}});
/* un morceau qui filme et convertit une vidéo passe en dernier, seul : la machine chargée fausse l'enregistrement */
W.forEach(j=>j.seul=/new MediaRecorder/.test(j.code));W.sort((a,b)=>a.seul-b.seul);
const tete=src.slice(0,h+1).join('\n'),fin=src.slice(f).join('\n'),port0=+process.env.PORT0||8810;let pb=0,k=0,en=0;const tmp=[];
const net=()=>tmp.forEach(t=>{try{fs.unlinkSync(t)}catch(e){}});process.on('exit',net);['SIGINT','SIGTERM'].forEach(s=>process.on(s,()=>process.exit(1)));
function suite(){while(en<(+process.env.OUVRIERS||3)&&k<W.length&&(!W[k].seul||!en)){const j=W[k],t=path.join(__dirname,'.verif-'+process.pid+'-'+k+'.js'),t0=Date.now();fs.writeFileSync(t,tete+'\n'+j.code+'\n'+fin);tmp.push(t);en++;
    const c=spawn('node',[t,cap,fi],{env:Object.assign({},process.env,j.env,{PORT:String(port0+k)})});k++;let o='';c.stdout.on('data',d=>o+=d);c.stderr.on('data',d=>o+=d);
    c.on('close',()=>{en--;const m=o.match(/^FIN (\d+)/m),L=o.split('\n').filter(l=>l&&!/^FIN |^webhooks Make/.test(l));if(L.length)console.log(L.join('\n'));if(m)pb+=+m[1];else{pb++;console.log('✗ morceau arrêté avant la fin : '+j.n)}
      console.log('· '+j.n+' : '+Math.round((Date.now()-t0)/1000)+' s');if(k>=W.length&&!en){console.log('FIN '+pb);process.exit(pb?1:0)}suite()})}}
suite();
