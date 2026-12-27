/* Chargé seulement dans l'app iPhone, après la page. La version web ne voit jamais ce fichier. */
(function () {
  var P = window.Capacitor && window.Capacitor.Plugins, S = P && P.LfSante;
  var FONCTION = '/functions/v1/sante-raccourci';

  /* ---- Marges de l'écran : l'iPhone donne les vraies (EcranViewController), la page les utilise si env() les oublie (voir prepare-www.mjs) ---- */
  window.lfMarges = function (haut, droite, bas, gauche) {
    var s = document.documentElement.style;
    s.setProperty('--sa-top', haut + 'px'); s.setProperty('--sa-right', droite + 'px'); s.setProperty('--sa-bottom', bas + 'px'); s.setProperty('--sa-left', gauche + 'px');
  };
  function demandeMarges() { try { window.webkit.messageHandlers.marges.postMessage(0); } catch (e) {} }
  demandeMarges(); window.addEventListener('resize', demandeMarges); document.addEventListener('visibilitychange', demandeMarges);

  /* ---- Paiements : la vue n'existe pas dans l'app iPhone (voir natif.css) ---- */
  function sansPaiement() { if (location.hash === '#paiements') location.replace('#accueil'); }
  window.addEventListener('hashchange', sansPaiement); sansPaiement();

  /* ---- Fichiers : une page embarquée ne sait pas télécharger, on ouvre la feuille de partage (Enregistrer dans Fichiers, Photos…) ---- */
  var clic = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this;
    if (!a.hasAttribute('download') || !/^(blob|data):/.test(a.href)) return clic.call(a);
    fetch(a.href).then(function (r) { return r.blob(); }).then(function (b) {
      return navigator.share({files: [new File([b], a.download || 'lf-coaching', {type: b.type || 'application/octet-stream'})]});
    }).catch(function (e) { if (!e || e.name !== 'AbortError') toast('Le partage ne s\'est pas ouvert, réessaie'); });
  };

  /* ---- Apple Santé, à la place du Raccourci ---- */
  if (!S) return;
  function quand(iso) { var d = new Date(iso); return jourCourt(iso) + ' à ' + d.toTimeString().slice(0, 5); }
  /* accord santé retiré : l'iPhone arrête aussi de lire (la base refuse déjà d'enregistrer) */
  function sansAccord() { return MOI.role === 'eleve' && !!RG && RG.accepte === false; }
  function arreteSansAccord() { if (sansAccord()) S.deconnecter(); }
  function dessine() {
    var b = $('#pa-sante'), r = $('#pa-r-sante'); if (!b) return;
    var ok = MOI.role === 'eleve' && suiviOk(); b.hidden = !ok; if (!ok) return arreteSansAccord();
    S.etat().then(function (e) {
      if (!e.disponible) { r.textContent = 'Indisponible'; b.innerHTML = '<p class="soft" style="font-size:14px">Apple Santé n\'existe pas sur cet appareil.</p>'; return; }
      r.textContent = !e.connecte ? 'Pas connecté' : e.dernier ? 'Dernier envoi : ' + jourCourt(e.dernier) : 'Connecté';
      b.innerHTML = '<h3>Pas, sommeil, poids, cœur et calories tout seuls</h3><p class="soft" style="font-size:14px">' +
        (e.connecte
          ? (e.dernier ? 'Dernier envoi : ' + quand(e.dernier) + '. ' : '') + 'L\'app lit Apple Santé toute seule et met ta journée à jour, ici et sur le web. S\'il manque une donnée : Réglages › Santé › Accès aux données et appareils › LF Coaching.'
          : 'L\'app va lire dans Apple Santé tes pas, ton sommeil, ton poids, ta fréquence cardiaque au repos, ta variabilité cardiaque et tes calories actives. Elle les lit plusieurs fois par jour, même fermée, et envoie seulement la valeur du jour à Leni. Elle n\'écrit rien dans Apple Santé. C\'est facultatif.') +
        '</p><div class="row">' + (e.connecte
          ? '<button type="button" class="btn small" data-natif-sante="sync">Mettre à jour maintenant</button><button type="button" class="btn ghost small" data-natif-sante="stop">Déconnecter</button>'
          : '<button type="button" class="btn small" data-natif-sante="go">Continuer</button>') + '</div>' +
        (e.connecte ? '' : '<p class="soft" style="font-size:12px">Tu utilisais le raccourci « LF Santé » ? Supprime son automatisation après la connexion, elle ne sert plus.</p>');
    });
  }
  window.paSante = dessine;

  function nouveauCode() {
    var a = new Uint8Array(24); crypto.getRandomValues(a);
    return btoa(String.fromCharCode.apply(null, a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function empreinte(t) {
    return crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)).then(function (h) {
      return Array.from(new Uint8Array(h)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join('');
    });
  }
  function connecte() {
    var code = nouveauCode();
    /* le serveur ne garde que l'empreinte ; le code lui-même va dans le trousseau de l'iPhone */
    return S.connecter({url: SUPA.url + FONCTION, jeton: code}).then(function () { return empreinte(code); }).then(function (h) {
      return sb.from('sante_jetons').upsert({email: MOI.email, jeton_hash: h, cree_le: new Date().toISOString(), dernier_envoi: null}, {onConflict: 'email'});
    }).then(function (r) {
      if (r && r.error) return S.deconnecter().then(function () { throw r.error; });
      return S.synchroniser();
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-natif-sante]'); if (!t) return;
    var q = t.getAttribute('data-natif-sante'); t.disabled = true;
    (q === 'go' ? connecte().then(function () { toast('Apple Santé connecté'); })
      : q === 'stop' ? S.deconnecter().then(function () { return empreinte(nouveauCode()); }).then(function (h) { return sb.from('sante_jetons').update({jeton_hash: h}).eq('email', MOI.email); /* l'ancien code ne vaut plus rien, côté serveur aussi */ }).then(function () { toast('Apple Santé déconnecté'); })
      : S.synchroniser().then(function () { toast('Journée mise à jour'); })
    ).catch(function () { toast('Erreur, réessaie'); }).then(dessine);
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (sansAccord()) { S.deconnecter(); return; }
    S.etat().then(function (e) { if (e.connecte) return S.synchroniser().then(dessine); }).catch(function () {});
  });
  /* à la déconnexion du compte, l'iPhone arrête d'envoyer : le téléphone peut changer de main */
  if (sb && sb.auth) sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT') S.deconnecter(); });
})();
