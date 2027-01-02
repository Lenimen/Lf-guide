/* Messages Instagram, côté coach (Leni 01/01/2027) : « à toi » / « à Claude » / « classés », résumé et fiche au-dessus du fil,
   note, consigne pour Claude et réponse. Données : supabase/dm-app.sql. Rien n'est lu ni envoyé hors de l'espace coach. */
(function(){
var D={choisi:false,l:null,releve:null,err:false,onglet:'leni',id:null,fil:{},txt:{},t:0,envoi:false,marq:false};
var ONG={leni:'À toi',claude:'À Claude',fini:'Classés'},MARQUES=['Chaud','À rappeler','Appel prévu','À relancer'],EPINGLE='Épinglé',MARQUE='Marqué';
function a_(c,m){return (c.marques||[]).indexOf(m)>=0}
function marquee(c){return (c.marques||[]).some(function(m){return m!==EPINGLE})}
/* épinglées en haut, le reste garde l'ordre du plus récent */
function liste(){return (D.l||[]).filter(function(c){return c.qui===D.onglet&&(!D.marq||marquee(c))}).sort(function(a,b){return (a_(b,EPINGLE)?1:0)-(a_(a,EPINGLE)?1:0)})}
function bascule(c,m){var l=(c.marques||[]).slice(),i=l.indexOf(m);if(i<0)l.push(m);else l.splice(i,1);return l}
function acts(c){var i=' data-dm-i="'+esc(c.ig_id)+'"';return '<div class="dm-la"><button type="button" data-dm-qui="'+(c.qui==='leni'?'claude':'leni')+'"'+i+'>'+(c.qui==='leni'?'Passer à Claude':'Passer à toi')+'</button><button type="button" data-dm-m="'+EPINGLE+'"'+i+' aria-pressed="'+a_(c,EPINGLE)+'">'+(a_(c,EPINGLE)?'Désépingler':'Épingler')+'</button><button type="button" data-dm-m="'+MARQUE+'"'+i+' aria-pressed="'+a_(c,MARQUE)+'">'+(a_(c,MARQUE)?'★ Marquée':'☆ Marquer')+'</button></div>'}
var FICHE=[['objectif','Objectif'],['blocage','Blocage'],['paie','Qui paie'],['etape','Étape']];
var css='body[data-cosec=dm] #v-coach>[data-cs]:not([data-cs~=dm]){display:none!important}body:not([data-cosec=dm]) #co-dm,body:not([data-cosec=dm]) #v-coach>.dm-titre{display:none!important}'
+'#co-dm{display:flex;flex-direction:column;gap:12px;min-width:0}.dm-on{display:flex;gap:6px}.dm-on button,.dm-m button{flex:1;min-height:44px;border:1px solid var(--filet);border-radius:999px;background:none;color:var(--doux);font:inherit;font-size:14px;font-weight:600;cursor:pointer;padding:6px 12px}'
+'.dm-on button[aria-pressed=true],.dm-m button[aria-pressed=true]{background:var(--creme);border-color:var(--creme);color:var(--petrole)}'
+'.dm-l{display:flex;flex-direction:column;border:1px solid var(--filet);border-radius:16px;overflow:hidden}.dm-r{display:block;width:100%;text-align:left;background:none;border:0;color:var(--creme);font:inherit;padding:12px 14px 8px;cursor:pointer;min-width:0}'
+'.dm-lg{border-bottom:1px solid var(--filet)}.dm-lg:last-child{border-bottom:0}.dm-lg.on{background:var(--champ)}.dm-la{display:flex;flex-wrap:wrap;gap:6px;padding:0 14px 10px}.dm-la button,.dm-fm{min-height:36px;border:1px solid var(--filet);border-radius:999px;background:none;color:var(--creme);font:inherit;font-size:12.5px;font-weight:600;cursor:pointer;padding:4px 11px}.dm-la button[aria-pressed=true],.dm-fm[aria-pressed=true]{background:var(--creme);border-color:var(--creme);color:var(--petrole)}.dm-tl{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:8px}'
+'.dm-r span{display:flex;justify-content:space-between;gap:10px}.dm-r b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dm-r small{color:var(--doux);font-size:12.5px;white-space:nowrap}.dm-r p{margin:3px 0 0;font-size:13.5px;color:var(--doux);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.dm-r em{display:inline-block;margin:6px 6px 0 0;font-style:normal;font-size:11.5px;font-weight:600;border:1px solid var(--filet);border-radius:999px;padding:2px 8px}'
+'.dm-f{display:flex;flex-direction:column;gap:12px;min-width:0}.dm-h{display:flex;align-items:center;gap:10px}.dm-h b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:18px}.dm-h button,.dm-h a{flex:none;min-height:44px;display:inline-flex;align-items:center;justify-content:center;border:1px solid var(--filet);border-radius:999px;padding:0 14px;background:none;color:var(--creme);font:inherit;font-size:13.5px;font-weight:600;text-decoration:none;cursor:pointer}'
+'.dm-b{border:1px solid var(--filet);border-radius:16px;padding:12px 14px}.dm-b h3{margin:0 0 6px;font-size:13px;color:var(--doux);font-weight:600}.dm-b p{margin:0;font-size:14.5px;white-space:pre-wrap;overflow-wrap:anywhere}.dm-b dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:4px 12px;margin:8px 0 0;font-size:14px}.dm-b dt{color:var(--doux)}.dm-b dd{margin:0;overflow-wrap:anywhere}'
+'.dm-msgs{display:flex;flex-direction:column;gap:8px;max-height:52vh;overflow:auto;padding:2px}.dm-msg{flex:none;max-width:82%;border-radius:16px;padding:9px 13px;background:var(--champ);border:1px solid var(--filet);font-size:14.5px;white-space:pre-wrap;overflow-wrap:anywhere;align-self:flex-start}.dm-msg.moi{align-self:flex-end;background:var(--creme);color:var(--petrole);border-color:var(--creme)}.dm-msg img,.dm-msg video{display:block;max-width:100%;max-height:260px;border-radius:10px;margin:4px 0}.dm-msg audio{display:block;width:230px;max-width:100%;margin:4px 0}.dm-pj{display:block;color:inherit}.dm-msg small{display:block;font-size:11px;opacity:.72;margin-top:3px}'
+'.dm-f textarea{width:100%;box-sizing:border-box;min-height:76px;resize:vertical;border:1px solid var(--filet);border-radius:12px;background:var(--champ);color:var(--creme);font:inherit;font-size:16px;padding:10px 12px;margin:0 0 8px}.dm-act{display:flex;flex-wrap:wrap;gap:8px}.dm-act .btn{min-height:44px;padding:8px 18px;margin:0;font-size:14px}.dm-m{display:flex;flex-wrap:wrap;gap:6px}.dm-m button{flex:0 1 auto;min-height:40px;font-size:13px}.dm-s{font-size:12.5px;color:var(--doux);margin:0}'
+'@media(min-width:1200px){#co-dm.ouvert{display:grid;grid-template-columns:340px minmax(0,1fr);align-items:start;gap:18px}#co-dm.ouvert>.dm-tete{grid-column:1/-1}.dm-h [data-dm-retour]{display:none}}@media(max-width:1199px){#co-dm.ouvert>.dm-g{display:none}}';
var st=document.createElement('style');st.textContent=css;document.head.appendChild(st);

function coach(){return typeof MOI!=='undefined'&&MOI.role==='coach'&&typeof sb!=='undefined'&&sb&&sb.rpc}
function ici(){return location.hash==='#coach-dm'||!!window.LF_TOUT_COACH}
function quand(t){if(!t)return '';var d=new Date(t),h=d.toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit'}).replace(':',' h ');return d.toDateString()===new Date().toDateString()?h:d.toLocaleDateString('fr-BE',{day:'2-digit',month:'2-digit'})+' '+h}
function x(){return (D.l||[]).filter(function(c){return c.ig_id===D.id})[0]}
/* un appel qui échoue tout de suite ne doit rien casser ailleurs */
function appel(n,a){return new Promise(function(ok){ok(sb.rpc(n,a))})}
function charge(){if(!coach())return;D.t=Date.now();appel('lf_dm_liste').then(function(r){if(!r||r.error||!r.data||!Array.isArray(r.data.liste)){D.err=true;rendu();return}D.err=false;D.l=r.data.liste;D.releve=r.data.releve;if(!D.choisi){D.choisi=true;if(!D.l.some(function(c){return c.qui==='leni'}))D.onglet='claude'}rendu();pastille();if(D.id)fil()},function(){D.err=true;rendu()})}
function fil(){var id=D.id;if(!id||!coach())return;appel('lf_dm_fil',{p_ig:id}).then(function(r){if(!r||r.error||!r.data)return;var av=JSON.stringify(D.fil[id]);D.fil[id]=r.data;if(id===D.id&&av!==JSON.stringify(r.data))rendu()},function(){})}
function attend(){return (D.l||[]).filter(function(c){return c.qui==='leni'&&c.sens==='recu'}).length}
function pastille(){var el=document.querySelector('.tabs a[data-tab="coach-dm"] .ti');if(!el)return;var n=attend(),b=el.querySelector('.tab-a');if(!n){if(b)b.remove();return}if(!b){b=document.createElement('b');b.className='tab-a';el.appendChild(b)}b.textContent=n>9?'9+':n}

function ligne(c){var tags=(c.marques||[]).filter(function(m){return m!==MARQUE&&m!==EPINGLE});if(a_(c,EPINGLE))tags.unshift(EPINGLE);if(c.consigne&&!c.consigne_faite_le)tags.unshift('Consigne en attente');if(c.sens==='recu'&&c.qui!=='fini')tags.unshift('Attend une réponse');
  return '<div class="dm-lg'+(c.ig_id===D.id?' on':'')+'"><button type="button" class="dm-r" data-dm="'+esc(c.ig_id)+'"><span><b>'+esc(c.pseudo?'@'+c.pseudo:c.nom||'Sans pseudo')+'</b><small>'+quand(c.le)+'</small></span><p>'+(c.sens==='envoye'?'Toi : ':'')+esc(c.dernier||'Pièce jointe')+'</p>'+(c.qui==='leni'&&c.raison?'<p>'+esc(c.raison)+'</p>':'')+tags.map(function(t){return '<em>'+esc(t)+'</em>'}).join('')+'</button>'+acts(c)+'</div>'}
function zone(cle,c,ph,lib){var k=c.ig_id+':'+cle,v=D.txt[k]!==undefined?D.txt[k]:(cle==='note'?c.note:'')||'';return '<textarea data-dm-z="'+cle+'" aria-label="'+lib+'" placeholder="'+ph+'" maxlength="'+(cle==='rep'?1000:2000)+'">'+esc(v)+'</textarea>'}
/* toutes les pièces d'un message (groupe de photos, vidéo, vocal) : [{type,payload:{url,chemin,titre}}]. La copie privée (chemin) passe par une adresse signée, le lien Meta (url) expire. */
var SIG={},NOMS={image:'Photo',video:'Vidéo',audio:'Vocal',file:'Fichier',partage:'Publication partagée',story:'Story',bouton:'Bouton',illisible:'Vocal ou Reel, à lire dans Instagram',vocal:'Vocal (transcrit)',reel:'Reel partagé'};
function signe(ch){var s=SIG[ch];if(s&&Date.now()-s.t<3e6)return s.u;SIG[ch]={t:Date.now(),u:''};
  Promise.resolve(sb.storage.from('ig-medias').createSignedUrl(ch,3600)).then(function(r){var u=r&&r.data&&r.data.signedUrl;if(!u){delete SIG[ch];return}SIG[ch].u=u;rendu()},function(){delete SIG[ch]});return ''}
function pieces(l){if(!Array.isArray(l))return '';return l.map(function(p){var o=p&&p.payload||{},t=p&&p.type,nom=NOMS[t]||'Pièce jointe',u=o.chemin?signe(o.chemin):o.url;
  if(t==='vocal'||t==='reel')return '<span class="dm-pj">'+nom+'</span>';
  if(t==='illisible'&&SIG.pseudo)return '<a class="dm-pj" href="https://ig.me/m/'+encodeURIComponent(SIG.pseudo)+'" target="_blank" rel="noopener">'+nom+' ↗</a>';
  if(t==='bouton')return o.titre?'<span class="dm-pj">['+esc(o.titre)+']</span>':'';
  if(!u||!/^https:\/\//.test(u))return '<span class="dm-pj">'+nom+(o.chemin?' : chargement…':t==='illisible'?'':' : ouvre Instagram pour la voir')+'</span>';u=esc(u);
  var mime=o.mime||'',img=t==='image'||t==='story'&&/^image/.test(mime),vid=t==='video'||/^video/.test(mime)&&t!=='audio';
  return img?'<a href="'+u+'" target="_blank" rel="noopener"><img src="'+u+'" alt="'+nom+'" loading="lazy" referrerpolicy="no-referrer"></a>':vid?'<video src="'+u+'" controls playsinline preload="metadata"></video>':t==='audio'?'<audio src="'+u+'" controls preload="none"></audio>':'<a class="dm-pj" href="'+u+'" target="_blank" rel="noopener">'+nom+(o.titre?' : '+esc(o.titre):'')+' ↗</a>'}).join('')}
function detail(c){SIG.pseudo=c.pseudo;var f=D.fil[c.ig_id]||{messages:[],envois:[]},fi=c.fiche||{},ouverte=c.recu_le&&Date.now()-new Date(c.recu_le)<864e5;
  var dl=FICHE.filter(function(k){return fi[k[0]]}).map(function(k){return '<dt>'+k[1]+'</dt><dd>'+esc(fi[k[0]])+'</dd>'}).join('');
  var h='<div class="dm-h"><button type="button" data-dm-retour aria-label="Retour à la liste">←</button><b>'+esc(c.pseudo?'@'+c.pseudo:c.nom||'Sans pseudo')+'</b>'+(c.pseudo?'<a href="https://ig.me/m/'+encodeURIComponent(c.pseudo)+'" target="_blank" rel="noopener">Instagram ↗</a>':'')+'</div>';
  h+='<div class="dm-m" role="group" aria-label="Qui s\'en occupe">'+Object.keys(ONG).map(function(k){return '<button type="button" data-dm-qui="'+k+'" aria-pressed="'+(c.qui===k)+'">'+(k==='leni'?'À toi':k==='claude'?'À Claude':'Classer')+'</button>'}).join('')+'</div>';
  h+='<div class="dm-m">'+[[EPINGLE,'Épingler','Épinglée'],[MARQUE,'☆ Marquer','★ Marquée']].map(function(m){return '<button type="button" data-dm-m="'+m[0]+'" aria-pressed="'+a_(c,m[0])+'">'+(a_(c,m[0])?m[2]:m[1])+'</button>'}).join('')+'</div>';
  if(c.qui==='leni'&&c.raison)h+='<div class="dm-b"><h3>Pourquoi c\'est à toi</h3><p>'+esc(c.raison)+'</p></div>';
  h+='<div class="dm-b"><h3>En bref</h3><p>'+esc(c.resume||'Claude n\'a pas encore résumé cette discussion.')+'</p>'+(dl?'<dl>'+dl+'</dl>':'')+'</div>';
  h+='<div class="dm-msgs" data-dm-msgs>'+f.messages.map(function(m){var moi=m.sens==='envoye',par=!moi?'':m.source==='app'?'toi, depuis l\'app · ':m.source==='claude'?'Claude · ':m.source==='auto'?'automatique · ':'';
      return '<div class="dm-msg'+(moi?' moi':'')+'">'+pieces(m.pieces)+(m.texte?esc(m.texte):'')+(!m.texte&&!(m.pieces&&m.pieces.length)?'Photo, vocal ou story : ouvre Instagram pour le voir':'')+'<small>'+par+quand(m.le)+'</small></div>'}).join('')+
    f.envois.map(function(e){return '<div class="dm-msg moi">'+esc(e.texte)+'<small>'+(e.statut==='echec'?'Pas parti : '+esc(e.erreur||'refusé par Instagram'):'Envoi en cours…')+'</small></div>'}).join('')+'</div>';
  h+='<div class="dm-b"><h3>Ta réponse</h3>'+(ouverte?(c.brouillon?'<p class="dm-s" style="margin-bottom:8px">Proposition de Claude : '+esc(c.brouillon)+'</p>':'')+zone('rep',c,'Écris ta réponse','Ta réponse')+'<div class="dm-act"><button type="button" class="btn small" data-dm-envoi>Envoyer</button>'+(c.brouillon?'<button type="button" class="btn small ghost" data-dm-br>Reprendre la proposition</button>':'')+'</div>':'<p>Plus de 24 h depuis son dernier message : Instagram ne laisse plus écrire d\'ici. Passe par le bouton « Instagram ».</p>'+(c.brouillon?'<p class="dm-s" style="margin-top:8px">Proposition de Claude : '+esc(c.brouillon)+'</p>':''))+'</div>';
  h+='<div class="dm-b"><h3>Consigne pour Claude</h3>'+(c.consigne?'<p class="dm-s" style="margin-bottom:8px">'+(c.consigne_faite_le?'Faite le '+quand(c.consigne_faite_le):'En attente depuis '+quand(c.consigne_le))+' : '+esc(c.consigne)+'</p>':'')+zone('consigne',c,'Dis à Claude quoi faire ou quoi répondre','Consigne pour Claude')+'<div class="dm-act"><button type="button" class="btn small" data-dm-confier>Confier à Claude</button></div></div>';
  h+='<div class="dm-b"><h3>Ta note (toi seul)</h3>'+zone('note',c,'Ce que tu veux garder en tête','Ta note')+'</div>';
  h+='<div class="dm-m" role="group" aria-label="Marquer">'+MARQUES.map(function(m){return '<button type="button" data-dm-m="'+m+'" aria-pressed="'+((c.marques||[]).indexOf(m)>=0)+'">'+m+'</button>'}).join('')+'</div>';
  return h}
function rendu(){var box=document.getElementById('co-dm');if(!box)return;if(!coach()||!ici()){box.hidden=true;return}box.hidden=false;
  var a=document.activeElement,k=a&&box.contains(a)&&a.getAttribute('data-dm-z'),sel=k?[a.selectionStart,a.selectionEnd]:null;
  /* on ne reconstruit jamais pendant une saisie : le clavier de l'iPhone se fermerait */
  if(k&&box.dataset.id===String(D.id))return;
  var c=x();box.dataset.id=D.id;box.classList.toggle('ouvert',!!c);
  var n=function(o){return (D.l||[]).filter(function(z){return z.qui===o}).length},L=liste();
  var vieux=D.releve&&Date.now()-new Date(D.releve)>10*6e4;
  var old=box.querySelector('[data-dm-msgs]'),bas=!old||old.scrollHeight-old.scrollTop-old.clientHeight<40,y=old?old.scrollTop:0;
  box.innerHTML='<div class="dm-tete"><div class="dm-on" role="group" aria-label="Qui répond">'+Object.keys(ONG).map(function(o){return '<button type="button" data-dm-o="'+o+'" aria-pressed="'+(D.onglet===o)+'">'+ONG[o]+(D.l?' · '+n(o):'')+'</button>'}).join('')+'</div>'+
    '<div class="dm-tl"><p class="dm-s">'+(D.err?'Messages pas chargés. <button type="button" class="btn small ghost" data-dm-re>Réessayer</button>':D.releve?(vieux?'Relevé arrêté : dernier passage ':'Relevé ')+quand(D.releve):'')+'</p><button type="button" class="dm-fm" data-dm-fm aria-pressed="'+D.marq+'">★ Marquées</button></div></div>'+
    '<div class="dm-g">'+(D.l===null?(D.err?'':'<p class="soft">Chargement…</p>'):L.length?'<div class="dm-l">'+L.map(ligne).join('')+'</div>':'<p class="soft">'+(D.marq?'Aucune discussion marquée ici.':D.onglet==='leni'?'Rien qui attende toi.':D.onglet==='claude'?'Rien chez Claude.':'Rien de classé.')+'</p>')+'</div>'+
    (c?'<div class="dm-f">'+detail(c)+'</div>':'');
  var m=box.querySelector('[data-dm-msgs]');if(m)m.scrollTop=bas?m.scrollHeight:y;
  if(k){var z=box.querySelector('[data-dm-z="'+k+'"]');if(z){z.focus({preventScroll:true});z.setSelectionRange(sel[0],sel[1])}}}
function noter(id,p,msg,calme){var c=(D.l||[]).filter(function(z){return z.ig_id===id})[0];
  appel('lf_dm_noter',{p_ig:id,p:p}).then(function(r){if(r&&r.error){toast('Pas enregistré, réessaie');return}if(c){for(var k in p)c[k]=p[k];if('consigne' in p){c.consigne_le=new Date().toISOString();c.consigne_faite_le=null}}if(msg)toast(msg);if(!calme){rendu();pastille()}/* la note se garde sans redessiner : sinon le bouton touché juste après disparaît avant le clic */},function(){toast('Pas enregistré, réessaie')})}
document.addEventListener('input',function(e){var z=e.target.closest&&e.target.closest('#co-dm [data-dm-z]');if(z&&D.id)D.txt[D.id+':'+z.getAttribute('data-dm-z')]=z.value});
document.addEventListener('change',function(e){var z=e.target.closest&&e.target.closest('#co-dm [data-dm-z="note"]');if(!z||!D.id||!coach())return;var id=D.id,k=id+':note';noter(id,{note:z.value.trim()},'Note gardée',true)});
document.addEventListener('click',function(e){var t=e.target.closest&&e.target.closest('#co-dm button');if(!t||!coach())return;var a=function(n){return t.getAttribute(n)},c=x();
  if(document.activeElement&&document.activeElement.blur)document.activeElement.blur();
  if(t.hasAttribute('data-dm-o')){D.onglet=a('data-dm-o');D.id=null;rendu();return}
  if(t.hasAttribute('data-dm')){D.id=a('data-dm');rendu();fil();if(innerWidth<1200)scrollTo(0,0);return}
  if(t.hasAttribute('data-dm-retour')){D.id=null;rendu();return}
  if(t.hasAttribute('data-dm-re')){charge();return}
  if(t.hasAttribute('data-dm-fm')){D.marq=!D.marq;D.id=null;rendu();return}
  /* boutons d'une ligne de la liste : ils visent leur discussion, pas celle qui est ouverte */
  if(t.hasAttribute('data-dm-i'))c=(D.l||[]).filter(function(z){return z.ig_id===a('data-dm-i')})[0];
  if(!c)return;var id=c.ig_id;
  if(t.hasAttribute('data-dm-br')){D.txt[id+':rep']=c.brouillon||'';rendu();return}
  if(t.hasAttribute('data-dm-m')){noter(id,{marques:bascule(c,a('data-dm-m'))});return}
  if(t.hasAttribute('data-dm-qui')){noter(id,{qui:a('data-dm-qui')},{leni:'C\'est à toi',claude:'Passée à Claude',fini:'Classé'}[a('data-dm-qui')]);return}
  if(t.hasAttribute('data-dm-confier')){var v=(D.txt[id+':consigne']||'').trim();if(!v){toast('Écris d\'abord ta consigne');return}delete D.txt[id+':consigne'];noter(id,{consigne:v,qui:'claude'},'Confié à Claude');return}
  if(t.hasAttribute('data-dm-envoi')){var r=(D.txt[id+':rep']||'').trim();if(!r){toast('Écris d\'abord ta réponse');return}if(D.envoi)return;D.envoi=true;t.disabled=true;
    var ko=function(z){D.envoi=false;t.disabled=false;toast(z&&/24 h|déjà/.test(z.message||'')?z.message:'Pas envoyé, réessaie')};
    appel('lf_dm_envoyer',{p_ig:id,p_texte:r}).then(function(z){if(z&&z.error){ko(z.error);return}D.envoi=false;delete D.txt[id+':rep'];c.brouillon=null;toast('Envoi lancé');rendu();fil();setTimeout(fil,4000);setTimeout(charge,9000)},ko)}});
function ouvre(){if(location.hash==='#coach-dm'){D.id=null;charge();rendu()}}
window.addEventListener('hashchange',ouvre);
/* premier passage : la session arrive après la page ; ensuite relevé toutes les 30 s à l'écran, 5 min ailleurs (pastille) */
setInterval(function(){if(document.hidden||!coach())return;var d=Date.now()-D.t;if(location.hash==='#coach-dm'){if(D.l===null&&d>3000||d>3e4)charge();else if(document.getElementById('co-dm').hidden)rendu()}else if(d>3e5)charge()},1500);
window.dmCharge=charge;window.DM=D;
})();
