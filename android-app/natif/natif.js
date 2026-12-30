/* Chargé seulement dans l'app Android, après la page. La version web ne voit jamais ce fichier. */
(function () {
  var P = window.Capacitor && window.Capacitor.Plugins, S = P && P.LfSante;
  var FONCTION = '/functions/v1/sante-raccourci';

  /* ---- Paiements : la vue n'existe pas dans l'app Android (voir natif.css) ---- */
  function sansPaiement() { if (location.hash === '#paiements') location.replace('#accueil'); }
  window.addEventListener('hashchange', sansPaiement); sansPaiement();

  /* ---- Compte de démonstration du relecteur (données inventées) : il ne reçoit pas d'e-mail, son code est fixe et n'est écrit que dans les consoles d'Apple et de Google ---- */
  var DEMO = 'demo@thelfmethod.com';
  if (window.sb && sb.auth && sb.auth.verifyOtp) {
    var envoieCode = sb.auth.signInWithOtp.bind(sb.auth), verifieCode = sb.auth.verifyOtp.bind(sb.auth);
    sb.auth.signInWithOtp = function (o) { return o.email === DEMO ? Promise.resolve({data: {}, error: null}) : envoieCode(o); };
    sb.auth.verifyOtp = function (o) { return o.email === DEMO ? sb.auth.signInWithPassword({email: DEMO, password: o.token}) : verifieCode(o); };
  }

  /* ---- Partage et fichiers : la WebView d'Android n'a ni navigator.share ni téléchargement, on passe par la feuille de partage du téléphone ---- */
  var F = P && P.Filesystem, Sh = P && P.Share;
  function base64(blob) {
    return new Promise(function (ok, non) {
      var l = new FileReader(); l.onload = function () { ok(String(l.result).split(',')[1] || ''); }; l.onerror = function () { non(l.error); }; l.readAsDataURL(blob);
    });
  }
  function partage(d) {
    var fichiers = (d && d.files) || [];
    return Promise.all(fichiers.map(function (f) {
      var nom = String(f.name || 'lf-coaching').replace(/[\\/:*?"<>|]+/g, '-');
      return base64(f).then(function (x) { return F.writeFile({path: 'partage/' + nom, data: x, directory: 'CACHE', recursive: true}); }).then(function (r) { return r.uri; });
    })).then(function (uris) {
      var q = {};
      if (d && d.title) q.title = d.title;
      if (d && d.text) q.text = d.text;
      if (d && d.url) q.url = d.url;
      if (uris.length) q.files = uris;
      return Sh.share(q);
    }).catch(function (e) {
      /* feuille refermée sans choisir : la page attend le même nom d'erreur que dans un navigateur */
      if (e && /cancel/i.test(e.message || '')) { var a = new Error('Annulé'); a.name = 'AbortError'; throw a; }
      throw e;
    });
  }
  if (F && Sh) {
    Object.defineProperty(navigator, 'share', {configurable: true, value: partage});
    Object.defineProperty(navigator, 'canShare', {configurable: true, value: function () { return true; }});
  }
  var clic = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this;
    if (!a.hasAttribute('download') || !/^(blob|data):/.test(a.href)) return clic.call(a);
    fetch(a.href).then(function (r) { return r.blob(); }).then(function (b) {
      return navigator.share({files: [new File([b], a.download || 'lf-coaching', {type: b.type || 'application/octet-stream'})]});
    }).catch(function (e) { if (!e || e.name !== 'AbortError') toast('Le partage ne s\'est pas ouvert, réessaie'); });
  };

  /* ---- Bouton retour d'Android : ferme la fenêtre ouverte, sinon page précédente, sinon l'app passe à l'arrière-plan ---- */
  var A = P && P.App;
  if (A) A.addListener('backButton', function (x) {
    var d = document.querySelectorAll('dialog[open]');
    if (d.length) { d[d.length - 1].close(); return; }
    if (x && x.canGoBack && location.hash && location.hash !== '#accueil') history.back();
    else A.minimizeApp();
  });

  /* ---- Notifications : pas encore dans l'app Android (il faudra Firebase et un envoi à part, sans toucher à push_ios) ---- */
  window.pushRendu = function () {
    var t = $('#pa-push-t'), d = $('#pa-push-d'), b = $('#pa-push-b'); if (!t) return;
    t.textContent = 'Notifications indisponibles';
    d.textContent = 'L\'app Android n\'envoie pas encore de notifications. Tu verras tout dans la cloche en haut de l\'app.';
    b.innerHTML = '';
  };

  /* ---- Santé Connect (l'équivalent Android d'Apple Santé), à la place du Raccourci ---- */
  if (!S) return;
  function quand(iso) { var d = new Date(iso); return jourCourt(iso) + ' à ' + d.toTimeString().slice(0, 5); }
  /* accord santé retiré : le téléphone arrête aussi de lire (la base refuse déjà d'enregistrer) */
  function sansAccord() { return MOI.role === 'eleve' && !!RG && RG.accepte === false; }
  function arreteSansAccord() { if (sansAccord()) S.deconnecter(); }
  /* Écran d'accord avant la fenêtre d'autorisation d'Android : texte validé par Leni le 30/12/2026, mot pour mot (exigé par Google et le RGPD).
     Changer le texte = passer ACCORD_V à la version suivante. */
  var ACCORD_V = 1;
  var ACCORD = '<h3>Connecter Santé Connect</h3>' +
    '<p class="soft" style="font-size:14px">LF Coaching va lire dans Santé Connect tes pas, ton sommeil, ton poids, ta fréquence cardiaque au repos et tes calories actives, même quand l\'app est fermée si tu l\'autorises.</p>' +
    '<p class="soft" style="font-size:14px">Ça sert à Leni pour adapter ton entraînement, ta nutrition et ta récupération. Ces données de santé sont envoyées dans la base de l\'app, chez Supabase, à Francfort. Leni les voit, aucun autre élève ne les voit. Elles sont gardées pendant ton accompagnement, puis 12 mois.</p>' +
    '<p class="soft" style="font-size:14px">C\'est facultatif. Tu peux arrêter quand tu veux ici, avec «\u00a0Déconnecter\u00a0».</p>' +
    '<div class="row"><button type="button" class="btn small" data-natif-sante="go">J\'accepte et je connecte</button><button type="button" class="btn ghost small" data-natif-sante="non">Non merci</button></div>' +
    '<p class="soft" style="font-size:12px"><a href="https://app.thelfmethod.com/confidentialite.html" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">Politique de confidentialité</a></p>';
  /* preuve de l'accord ou de son retrait : une nouvelle ligne à chaque fois, la dernière fait foi */
  function ecritAccord(oui) {
    return sb.from('consentements').insert({email: MOI.email, objet: 'sante_connect', version: ACCORD_V, accepte: oui, agent: (navigator.userAgent || '').slice(0, 200)})
      .then(function (r) { if (!r || r.error) throw (r && r.error) || new Error('accord non enregistré'); });
  }
  function dessine() {
    var b = $('#pa-sante'), r = $('#pa-r-sante'); if (!b) return;
    var titre = $('#pa-d-sante > summary b'); if (titre) titre.textContent = 'Santé Connect';
    var ok = MOI.role === 'eleve' && suiviOk(); b.hidden = !ok; if (!ok) return arreteSansAccord();
    S.etat().then(function (e) {
      if (!e.disponible) {
        r.textContent = 'Indisponible';
        b.innerHTML = e.aInstaller
          ? '<p class="soft" style="font-size:14px">Installe ou mets à jour « Santé Connect » (gratuit, de Google), puis reviens ici.</p><div class="row"><button type="button" class="btn small" data-natif-sante="installer">Ouvrir le Play Store</button></div>'
          : '<p class="soft" style="font-size:14px">Santé Connect n\'existe pas sur cet appareil.</p>';
        return;
      }
      r.textContent = !e.connecte ? 'Pas connecté' : e.dernier ? 'Dernier envoi : ' + jourCourt(e.dernier) : 'Connecté';
      b.innerHTML = e.connecte
        ? '<h3>Pas, sommeil, poids, cœur et calories tout seuls</h3><p class="soft" style="font-size:14px">' +
          (e.dernier ? 'Dernier envoi : ' + quand(e.dernier) + '. ' : '') + 'L\'app lit Santé Connect et met ta journée à jour, ici et sur le web. S\'il manque une donnée : Réglages du téléphone, « Santé Connect », Autorisations des applis, LF Coaching.</p>' +
          '<div class="row"><button type="button" class="btn small" data-natif-sante="sync">Mettre à jour maintenant</button><button type="button" class="btn ghost small" data-natif-sante="stop">Déconnecter</button></div>'
        : ACCORD;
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
    /* le serveur ne garde que l'empreinte ; le code lui-même va chiffré dans le téléphone */
    return S.connecter({url: SUPA.url + FONCTION, jeton: code}).then(function () { return empreinte(code); }).then(function (h) {
      return sb.from('sante_jetons').upsert({email: MOI.email, jeton_hash: h, cree_le: new Date().toISOString(), dernier_envoi: null}, {onConflict: 'email'});
    }).then(function (r) {
      if (r && r.error) return S.deconnecter().then(function () { throw r.error; });
      return S.synchroniser();
    });
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-natif-sante]'); if (!t) return;
    var q = t.getAttribute('data-natif-sante');
    if (q === 'non') { iuFerme(); $('#pa-d-sante').open = false; return; } /* la rubrique s'ouvre en fenêtre : on la referme */
    t.disabled = true;
    (q === 'installer' ? S.installer()
      : q === 'go' ? ecritAccord(true).then(connecte) /* sans la ligne d'accord, la fenêtre d'Android ne s'ouvre pas */.then(function () { toast('Santé Connect connecté'); })
      : q === 'stop' ? S.deconnecter().then(function () { return empreinte(nouveauCode()); }).then(function (h) { return sb.from('sante_jetons').update({jeton_hash: h}).eq('email', MOI.email); /* l'ancien code ne vaut plus rien, côté serveur aussi */ }).then(function () { return ecritAccord(false); }).then(function () { toast('Santé Connect déconnecté'); })
      : S.synchroniser().then(function () { toast('Journée mise à jour'); })
    ).catch(function () { toast('Erreur, réessaie'); }).then(dessine);
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) return;
    if (sansAccord()) { S.deconnecter(); return; }
    S.etat().then(function (e) { if (e.connecte) return S.synchroniser().then(dessine); }).catch(function () {});
  });
  /* à la déconnexion du compte, le téléphone arrête d'envoyer : le téléphone peut changer de main */
  if (sb && sb.auth) sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT') S.deconnecter(); });
})();
