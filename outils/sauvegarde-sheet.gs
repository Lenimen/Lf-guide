/* Sauvegarde de nuit des élèves (Leni 07/12) : un Google Sheet privé par élève, rempli depuis l'app LF.
   Tourne dans le compte Google de Leni (script.google.com), chaque nuit entre 3 h et 4 h.
   Le secret est tiré au sort par le script et reste dans ses propriétés : Supabase ne connaît que son empreinte.
   Première fois : 1) lancer preparer() et copier l'empreinte affichée dans le réglage SAUVEGARDE_EMPREINTE de Supabase ; 2) lancer installer(). Ensuite tout est automatique. */

var ADRESSE = 'https://cjxedjshafmjgrkhdaqp.supabase.co/functions/v1/sauvegarde';
var ONGLETS = [
  ['✦ SUIVI', 'suivi'], ['✦ TRAINING', 'seances'], ['PROGRAMME', 'programme'], ['DIET', 'diete'], ['JOURNAL ALIMENTAIRE', 'journal'], ['BILANS', 'bilans']
];

function preparer() {
  var P = PropertiesService.getScriptProperties(), k = P.getProperty('SECRET');
  if (!k) { k = [1, 2, 3].map(function () { return Utilities.getUuid(); }).join(''); P.setProperty('SECRET', k); }
  console.log('Empreinte : ' + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, k).map(function (o) { return ('0' + (o & 255).toString(16)).slice(-2); }).join(''));
}

function installer() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'sauvegarder') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sauvegarder').timeBased().everyDays(1).atHour(3).inTimezone('Europe/Brussels').create();
  sauvegarder();
}

function appel(corps) {
  var P = PropertiesService.getScriptProperties();
  var r = UrlFetchApp.fetch(ADRESSE, { method: 'post', contentType: 'application/json', payload: JSON.stringify(corps || {}), headers: { 'x-sauvegarde-secret': P.getProperty('SECRET') }, muteHttpExceptions: true });
  if (r.getResponseCode() !== 200) throw new Error('Réponse ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}

/* Un élève en panne n'arrête pas les autres ; Google prévient Leni par mail si le script finit en erreur. */
function sauvegarder() {
  var pannes = [], liste = appel().eleves;
  liste.forEach(function (e) {
    try { var d = appel({ email: e.email }); ecrire(d.eleve, tableaux(d.donnees)); } catch (x) { pannes.push(e.prenom + ' : ' + x.message); }
  });
  if (pannes.length) throw new Error(pannes.length + ' élève(s) pas sauvegardé(s). ' + pannes.join(' / '));
}

function dossier() {
  var P = PropertiesService.getScriptProperties(), id = P.getProperty('DOSSIER');
  if (id) return DriveApp.getFolderById(id);
  var d = DriveApp.createFolder('LF Coaching · Sauvegarde des suivis (privé)');
  P.setProperty('DOSSIER', d.getId());
  return d;
}

function classeur(e) {
  var P = PropertiesService.getScriptProperties(), k = 'S_' + e.email, id = P.getProperty(k);
  if (id) return SpreadsheetApp.openById(id);
  var s = SpreadsheetApp.create('Sauvegarde · ' + e.prenom);
  DriveApp.getFileById(s.getId()).moveTo(dossier());
  s.setSpreadsheetTimeZone('Europe/Brussels');
  P.setProperty(k, s.getId());
  return s;
}

function ecrire(e, T) {
  var s = classeur(e);
  ONGLETS.forEach(function (o, i) {
    var L = T[o[1]], f = s.getSheetByName(o[0]) || s.insertSheet(o[0], i);
    /* copie d'abord, efface le surplus ensuite : une coupure ne laisse jamais un onglet vide */
    var n = L.length, c = L[0].length;
    if (f.getMaxRows() < n) f.insertRowsAfter(f.getMaxRows(), n - f.getMaxRows());
    if (f.getMaxColumns() < c) f.insertColumnsAfter(f.getMaxColumns(), c - f.getMaxColumns());
    f.getRange(1, 1, n, c).setValues(L);
    if (f.getLastRow() > n) f.getRange(n + 1, 1, f.getLastRow() - n, f.getMaxColumns()).clearContent();
    if (f.getFrozenRows() !== 1) {
      f.setFrozenRows(1);
      f.getRange(1, 1, 1, c).setBackground('#192E33').setFontColor('#EBE3D0').setFontWeight('bold');
    }
  });
  var v = s.getSheets().filter(function (f) { return !ONGLETS.some(function (o) { return o[0] === f.getName(); }) && f.getLastRow() === 0; });
  v.forEach(function (f) { s.deleteSheet(f); });
}

/* Mise en tableaux, sans appel à Google : testée hors ligne par outils/verif-sauvegarde.js */
function texte(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return v;
  if (typeof v === 'object') v = JSON.stringify(v);
  v = String(v).slice(0, 49000);
  return /^[=+\-@]/.test(v) ? "'" + v : v; /* jamais de formule venue d'un texte d'élève */
}
function lignes(entete, L) { return [entete].concat(L.map(function (l) { return l.map(texte); })); }
function serieTexte(series) {
  return (series || []).map(function (q) {
    return (q.w ? 'éch. ' : '') + (q.cote ? q.cote + ' ' : '') + (q.kg === null || q.kg === undefined || q.kg === '' ? 'PDC' : q.kg + ' kg') + ' × ' + (q.reps === null || q.reps === undefined || q.reps === '' ? '–' : q.reps) + (q.rir === null || q.rir === undefined || q.rir === '' ? '' : ' RIR ' + q.rir) + (q.c ? ' (' + q.c + ')' : '');
  }).join(' | ');
}
function tableaux(d) {
  var J = {}, jour = function (j) { return J[j] || (J[j] = { m: {}, s: {} }); };
  d.mesures.forEach(function (x) { var a = jour(x.jour).m; Object.keys(x).forEach(function (k) { if (x[k] !== null && x[k] !== undefined) a[k] = x[k]; }); });
  d.suivi_jour.forEach(function (x) { jour(x.jour).s = x; });
  var pr = d.programmes.filter(function (p) { return p.type === 'entrainement'; }).pop(), pl = d.programmes.filter(function (p) { return p.type === 'plan'; }).pop(), P = [], D = [];
  if (pr) (pr.contenu.jours || []).forEach(function (j) { (j.exos || []).forEach(function (e) { P.push([j.nom, e.n, e.m, e.s, e.r, e.rep, e.int, e.reg, e.pieds, [e.ex, e.note].filter(Boolean).join(' · ')]); }); });
  if (pl) [['Jour ON', pl.contenu.repas], ['Jour OFF', pl.contenu.off]].forEach(function (z) {
    (z[1] || []).forEach(function (r, i) { (r.items || []).forEach(function (it) { (it.choix || [it]).forEach(function (a, n) { D.push([z[0], r.nom || r.titre || 'Repas ' + (i + 1), (n ? 'ou ' : '') + a.nom, a.qte, a.k, a.p, a.g, a.l]); }); }); });
  });
  return {
    suivi: lignes(['Jour', 'Poids', 'Pas', 'Cardio (min)', 'Sommeil (h)', 'Eau (l)', 'Kcal', 'Protéines', 'Glucides', 'Lipides', 'Énergie', 'Stress', 'Satiété', 'Taille', 'Hanches', 'Bras', 'Cuisse', 'Poitrine', 'Épaules', 'Note'],
      Object.keys(J).sort().map(function (k) { var m = J[k].m, s = J[k].s; return [k, m.poids, s.pas, s.cardio_min, s.sommeil_h, s.eau_l, s.kcal, s.prot, s.gluc, s.lip, s.energie, s.stress, s.satiete, m.taille, m.hanches, m.bras, m.cuisse, m.poitrine, m.epaules, s.note]; })),
    seances: lignes(['Jour', 'Séance', 'Exercice', 'Muscle', 'Séries', 'Réglage', 'Commentaire', 'Lieu'], d.seances_log.map(function (x) { return [x.jour, x.seance, x.exercice, x.groupe, serieTexte(x.series), x.reglage, x.note, x.lieu]; })),
    programme: lignes(['Séance', 'Exercice', 'Muscle', 'Séries', 'Répétitions', 'Repos', 'Intensité', 'Réglage', 'Pieds', 'Pour toi'], P),
    diete: lignes(['Type de jour', 'Repas', 'Aliment', 'Quantité', 'Kcal pour 100 g', 'Protéines', 'Glucides', 'Lipides'], D),
    journal: lignes(['Jour', 'Repas', 'Aliment', 'Quantité', 'Kcal', 'Protéines', 'Glucides', 'Lipides'], d.journal_alim.map(function (x) { return [x.jour, x.repas, x.nom, x.qte, x.kcal, x.p, x.g, x.l]; })),
    bilans: lignes(['Semaine du', 'Poids', 'Séances', 'Prévues', 'Sommeil', 'Énergie', 'Faim', 'Digestion', 'Diète', 'Ressenti', 'Résumé', 'Réponse de Leni'], d.bilans.map(function (x) { return [x.semaine_du, x.poids, x.seances, x.seances_obj, x.sommeil, x.energie, x.faim, x.digestion, x.diete, x.ressenti, x.synthese, x.reponse]; }))
  };
}
if (typeof module !== 'undefined') module.exports = { tableaux: tableaux, texte: texte };
