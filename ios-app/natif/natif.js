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

  /* ---- Compte de démonstration du relecteur d'Apple (données inventées) : il ne reçoit pas d'e-mail, son code est fixe et n'est écrit que dans App Store Connect ---- */
  var DEMO = 'demo@thelfmethod.com';
  if (window.sb && sb.auth && sb.auth.verifyOtp) {
    var envoieCode = sb.auth.signInWithOtp.bind(sb.auth), verifieCode = sb.auth.verifyOtp.bind(sb.auth);
    sb.auth.signInWithOtp = function (o) { return o.email === DEMO ? Promise.resolve({data: {}, error: null}) : envoieCode(o); };
    sb.auth.verifyOtp = function (o) { return o.email === DEMO ? sb.auth.signInWithPassword({email: DEMO, password: o.token}) : verifieCode(o); };
  }

  /* ---- Fichiers : une page embarquée ne sait pas télécharger, on ouvre la feuille de partage (Enregistrer dans Fichiers, Photos…) ---- */
  var clic = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    var a = this;
    if (!a.hasAttribute('download') || !/^(blob|data):/.test(a.href)) return clic.call(a);
    fetch(a.href).then(function (r) { return r.blob(); }).then(function (b) {
      return navigator.share({files: [new File([b], a.download || 'lf-coaching', {type: b.type || 'application/octet-stream'})]});
    }).catch(function (e) { if (!e || e.name !== 'AbortError') toast('Le partage ne s\'est pas ouvert, réessaie'); });
  };

  /* ---- Notifications : Apple les remet à l'app, sans le navigateur. Mêmes réglages que le web, adresse à part (reglages.push_ios) ---- */
  var N = P && P.PushNotifications;
  if (N) (function () {
    var JETON = null, attente = null;
    function enregistre(jeton) {
      return sb.from('reglages').upsert({email: MOI.email, push_ios: jeton ? {jeton: jeton, depuis: new Date().toISOString()} : null, maj_le: new Date().toISOString()})
        .then(function (r) { if (r && r.error) throw r.error; JETON = jeton; });
    }
    /* Apple répond par un événement, pas à l'appel */
    function adresse() {
      return new Promise(function (ok, non) {
        attente = {ok: ok, non: non}; setTimeout(function () { non(new Error('Apple ne répond pas')); }, 15000);
        N.register().catch(non);
      });
    }
    N.addListener('registration', function (x) { if (attente) attente.ok(x.value); attente = null; });
    N.addListener('registrationError', function (x) { if (attente) attente.non(new Error(x.error)); attente = null; });
    N.addListener('pushNotificationActionPerformed', function (x) {
      var l = x && x.notification && x.notification.data && x.notification.data.lien;
      if (/^#/.test(l || '')) location.hash = l;
    });
    function actives() {
      return Promise.all([N.checkPermissions(), sb.from('reglages').select('push_ios').eq('email', MOI.email).maybeSingle()]).then(function (r) {
        if (r[1].error) throw r[1].error;
        JETON = r[1].data && r[1].data.push_ios && r[1].data.push_ios.jeton || null;
        return r[0].receive === 'denied' ? 'refus' : r[0].receive === 'granted' && JETON ? 'oui' : 'non';
      });
    }
    /* v563 : la fenêtre « à activer » de la page demande l'état et lance l'activation d'ici */
    window.lfNotifEtat = actives;
    window.lfNotifActive = function () { return N.requestPermissions().then(function (r) { if (r.receive === 'granted') return adresse().then(enregistre).then(function () { toast('Notifications activées'); stat('clic', 'push-on'); }); }).catch(function () { toast('Erreur, réessaie'); }); };
    window.pushRendu = function () {
      var d = $('#pa-push-d'), b = $('#pa-push-b'), t = $('#pa-push-t'); if (!sb || !MOI.email) return;
      return actives().then(function (e) {
        t.textContent = e === 'refus' ? 'Notifications bloquées' : e === 'oui' ? 'Notifications activées' : 'Activer les notifications';
        d.textContent = e === 'refus' ? 'Tu les as refusées. Pour les réactiver : Réglages de l\'iPhone, Notifications, LF Coaching.'
          : e === 'oui' ? 'Cet iPhone te prévient dès que Leni t\'écrit ou qu\'une étape t\'attend, selon tes choix ci-dessous.'
          : 'Pour savoir tout de suite quand Leni t\'écrit ou qu\'une étape t\'attend. Seulement quand il y a une vraie raison.';
        b.innerHTML = e === 'refus' ? '' : e === 'oui'
          ? '<button class="btn ghost small" type="button" data-natif-push="test">M\'envoyer un test</button><button class="btn ghost small" type="button" data-natif-push="stop">Désactiver</button>'
          : '<button class="btn small" type="button" data-natif-push="go">Activer sur cet iPhone</button>';
        if (e === 'oui') nt368Coche();
      }).catch(function () { t.textContent = 'Notifications'; d.textContent = 'Réglage pas chargé, réessaie avec du réseau.'; b.innerHTML = ''; });
    };
    document.addEventListener('click', function (e) {
      var t = e.target.closest && e.target.closest('[data-natif-push]'); if (!t) return;
      var q = t.getAttribute('data-natif-push'); t.disabled = true;
      (q === 'go' ? N.requestPermissions().then(function (r) { if (r.receive === 'granted') return adresse().then(enregistre).then(function () { toast('Notifications activées'); stat('clic', 'push-on'); }); })
        : q === 'stop' ? enregistre(null).then(function () { return N.unregister(); }).then(function () { toast('Notifications désactivées'); })
        : sb.functions.invoke('notifs-push', {body: {mode: 'test', ios: true}}).then(function (r) { toast(r.data && r.data.ok ? 'Envoyée : regarde ton iPhone' : 'Pas reçue : désactive puis réactive'); })
      ).catch(function () { toast('Erreur, réessaie'); }).then(window.pushRendu);
    });
    /* Apple peut changer l'adresse d'un iPhone (mise à jour, nouvel appareil) : on la relit au retour dans l'app et on n'écrit que si elle a changé */
    function aJour() {
      if (document.hidden || !sb || !MOI.email) return;
      actives().then(function (e) { if (e === 'oui') { var avant = JETON; return adresse().then(function (j) { if (j !== avant) return enregistre(j); }); } }).catch(function () {});
    }
    document.addEventListener('visibilitychange', aJour); setTimeout(aJour, 8000);
    /* compte déconnecté : cet iPhone ne reçoit plus rien de lui (Apple refuse alors l'ancienne adresse, le serveur l'efface) */
    if (sb && sb.auth) sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_OUT') N.unregister(); });
  })();

  /* ---- Apple Santé, à la place du Raccourci ---- */
  if (!S) return;
  function quand(iso) { var d = new Date(iso); return jourCourt(iso) + ' à ' + d.toTimeString().slice(0, 5); }
  /* accord santé retiré : l'iPhone arrête aussi de lire (la base refuse déjà d'enregistrer) */
  function sansAccord() { return MOI.role === 'eleve' && !!RG && RG.accepte === false; }
  function arreteSansAccord() { if (sansAccord()) S.deconnecter(); }
  window.lfSanteEtat = function () { return S.etat(); };
  window.lfSanteConnecte = function () { return connecte().then(function () { toast('Apple Santé connecté'); }).catch(function () { location.hash = '#parametres'; toast('Connexion impossible, réessaie ici'); }); };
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
