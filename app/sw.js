/* Hors ligne : garde l'app et les fiches en cache. Changer VERSION à chaque mise en ligne. */
var VERSION='lf-app-v110';
var FICHIERS=['./','index.html','manifest.webmanifest','fonts/outfit-400.woff2','fonts/outfit-600.woff2','fonts/outfit-700.woff2','fonts/outfit-800.woff2','icons/logo-creme.png','icons/icon-192.png'];
self.addEventListener('install',function(e){e.waitUntil(caches.open(VERSION).then(function(c){return c.addAll(FICHIERS)}).then(function(){return self.skipWaiting()}))});
self.addEventListener('activate',function(e){e.waitUntil(caches.keys().then(function(k){return Promise.all(k.filter(function(n){return n!==VERSION}).map(function(n){return caches.delete(n)}))}).then(function(){return self.clients.claim()}))});
self.addEventListener('fetch',function(e){
  var u=new URL(e.request.url);
  /* Bibliothèque Supabase : adresse versionnée, donc gardée en cache (évite un aller-retour au CDN à chaque ouverture) */
  if(e.request.method==='GET'&&u.host==='cdn.jsdelivr.net'&&/@supabase\/supabase-js@[\d.]+\//.test(u.pathname)){e.respondWith(caches.match(e.request).then(function(r){return r||fetch(e.request).then(function(n){if(n&&(n.ok||n.type==='opaque')){var c=n.clone();caches.open(VERSION).then(function(x){x.put(e.request,c)})}return n})}));return}
  if(e.request.method!=='GET'||u.origin!==location.origin)return;
  /* Réseau d'abord (toujours la dernière version), cache si pas de réseau.
     GitHub Pages envoie « max-age=600 » : sans cache:'no-cache', le navigateur resservait la page d'il y a 10 min
     après une mise en ligne. Avec no-cache, il revalide (réponse 304 légère si rien n'a changé). */
  var page=e.request.mode==='navigate'||/\.(html|js|json|webmanifest)$/.test(u.pathname)||u.pathname.slice(-1)==='/';
  /* Ouverture plus rapide (Leni 29/11) : si le réseau tarde plus de 1,5 s, on sert la copie en cache tout de suite ; la réponse du réseau met quand même le cache à jour pour la prochaine fois. */
  var reseau=(page?fetch(u.href,{cache:'no-cache',credentials:'same-origin'}):fetch(e.request)).then(function(r){if(r&&r.ok){var c=r.clone();caches.open(VERSION).then(function(x){x.put(e.request,c)})}return r});
  var cache=function(){return caches.match(e.request,{ignoreSearch:true}).then(function(r){return r||caches.match('index.html')})};
  if(!page){e.respondWith(reseau.catch(cache));return}
  e.waitUntil(reseau.catch(function(){}));
  e.respondWith(new Promise(function(ok){var fini=false,lent=setTimeout(function(){cache().then(function(r){if(!fini&&r){fini=true;ok(r)}})},1500);
    reseau.then(function(r){if(!fini){fini=true;clearTimeout(lent);ok(r)}},function(){clearTimeout(lent);cache().then(function(r){if(!fini){fini=true;ok(r||Response.error())}})})}));
});
/* Notifications push (envoyées au plus une fois par jour par la fonction notifs-push) */
self.addEventListener('push',function(e){
  var d={};try{d=e.data?e.data.json():{}}catch(x){d={texte:e.data&&e.data.text()}}
  e.waitUntil(self.registration.showNotification(d.titre||'LF Coaching',{body:d.texte||'',icon:'icons/icon-192.png',badge:'icons/icon-192.png',tag:'lf',data:{lien:d.lien||'#notifs'}}));
});
self.addEventListener('notificationclick',function(e){
  e.notification.close();var lien=(e.notification.data&&e.notification.data.lien)||'#notifs';
  e.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(function(l){
    if(l.length){l[0].postMessage({lien:lien});return l[0].focus()}
    return self.clients.openWindow('./'+lien);
  }));
});
