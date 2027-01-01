/* Hors ligne : garde l'app et les fiches en cache. Changer VERSION à chaque mise en ligne. */
<<<<<<< HEAD
var VERSION='lf-app-v607';
=======
var VERSION='lf-app-v607';
>>>>>>> 7bccc81 (Messages Instagram dans l'espace coach (à toi / à Claude, résumé, fiche, consigne, réponse))
/* Bibliothèques à adresse versionnée : cache à part, gardé d'une version de l'app à l'autre (sinon la première ouverture hors ligne après une mise à jour n'a plus Supabase) */
var LIBS='lf-libs';
/* La page est demandée une seule fois puis gardée sous ses deux adresses (avant : deux téléchargements de 650 Ko à la première visite) */
var FICHIERS=['manifest.webmanifest','dm.js','fonts/outfit-400.woff2','fonts/outfit-600.woff2','fonts/outfit-700.woff2','fonts/outfit-800.woff2','icons/logo-creme.png','icons/icon-192.png'];
function page(c){return fetch('./',{cache:'no-cache'}).then(function(r){if(!r.ok)throw new Error('page '+r.status);return Promise.all([c.put('./',r.clone()),c.put('index.html',r)])})}
self.addEventListener('install',function(e){e.waitUntil(caches.open(VERSION).then(function(c){return Promise.all([page(c),c.addAll(FICHIERS)])}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(n){return n!==VERSION&&n!==LIBS}).map(function(n){return caches.delete(n)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){
  var u=new URL(e.request.url);
  /* Bibliothèque Supabase : adresse versionnée, donc gardée en cache (évite un aller-retour au CDN à chaque ouverture) */
  if(e.request.method==='GET'&&u.host==='cdn.jsdelivr.net'&&/@supabase\/supabase-js@[\d.]+\//.test(u.pathname)){
    var lib=caches.open(LIBS).then(function(x){return x.match(e.request).then(function(r){if(r)return {r:r};
      return fetch(e.request).then(function(n){return {r:n,ecrit:n&&(n.ok||n.type==='opaque')?x.put(e.request,n.clone()):null}})})});
    e.waitUntil(lib.then(function(l){return l.ecrit}).catch(function(){}));e.respondWith(lib.then(function(l){return l.r}));return}
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  /* Réseau d'abord (toujours la dernière version), cache si pas de réseau.
     GitHub Pages envoie « max-age=600 » : sans cache:'no-cache', le navigateur resservait la page d'il y a 10 min
     après une mise en ligne. Avec no-cache, il revalide (réponse 304 légère si rien n'a changé). */
  var page=e.request.mode==='navigate'||/\.(html|js|json|webmanifest)$/.test(u.pathname)||u.pathname.slice(-1)==='/';
  /* Ouverture plus rapide (Leni 29/11) : si le réseau tarde plus de 1,5 s, on sert la copie en cache tout de suite ; la réponse du réseau met quand même le cache à jour pour la prochaine fois. */
  var ecrit=null;
  var reseau=(page?fetch(u.href,{cache:'no-cache',credentials:'same-origin'}):fetch(e.request)).then(function(r){if(r&&r.ok){var c=r.clone();ecrit=caches.open(VERSION).then(function(x){return x.put(e.request,c)})}return r});
  e.waitUntil(reseau.then(function(){return ecrit}).catch(function(){}));
  /* Copie du fichier demandé ; l'accueil ne remplace qu'une PAGE absente, jamais un script ou un fichier de données */
  var copie=function(){return caches.match(e.request,{ignoreSearch:true})};
  var cache=function(){return copie().then(function(r){return r||(e.request.mode==='navigate'?caches.match('index.html'):undefined)})};
  /* Panne du serveur (5xx) : comme une panne de réseau, la copie d'abord ; sans copie, la réponse du serveur */
  var sur=reseau.then(function(r){return r&&r.status>=500?copie().then(function(c){return c||r}):r});
  if(!page){e.respondWith(sur.catch(function(){return cache().then(function(r){return r||Response.error()})}));return}
  e.respondWith(new Promise(function(ok){var fini=false,lent=setTimeout(function(){cache().then(function(r){if(!fini&&r){fini=true;ok(r)}})},1500);
    sur.then(function(r){if(!fini){fini=true;clearTimeout(lent);ok(r)}},function(){clearTimeout(lent);cache().then(function(r){if(!fini){fini=true;ok(r||Response.error())}})})}));
});
/* Notifications push (envoyées par la fonction notifs-push) */
self.addEventListener('push',function(e){
  var d={};try{d=e.data?e.data.json():{}}catch(x){d={texte:e.data&&e.data.text()}}
  if(/^#(msg|messages)/.test(d.lien||'')&&self.navigator.setAppBadge)self.navigator.setAppBadge().catch(function(){});
  e.waitUntil(self.registration.showNotification(d.titre||'LF Coaching',{body:d.texte||'',icon:'icons/icon-192.png',badge:'icons/icon-192.png',tag:'lf',data:{lien:d.lien||'#notifs'}}));
});
self.addEventListener('notificationclick',function(e){
  e.notification.close();var lien=(e.notification.data&&e.notification.data.lien)||'#notifs';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(l){
    /* Seulement une fenêtre de l'app, pas un guide ou la Formation ouverts à côté */
    var base=self.registration.scope;l=l.filter(function(w){var p=w.url.split(/[?#]/)[0];return p===base||p===base+'index.html'});
    if(l.length){l[0].postMessage({lien:lien});return l[0].focus()}
    return self.clients.openWindow('./'+lien);
  }));
});
