/* Contrôle hors ligne de la mise en tableaux de la sauvegarde de nuit (outils/sauvegarde-sheet.gs). Lancer : node outils/verif-sauvegarde.js */
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const m = { exports: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'sauvegarde-sheet.gs'), 'utf8'), { module: m, JSON, Object, String });
const T = m.exports.tableaux({
  mesures: [{ jour: '2026-12-20', poids: 80, bras: null }, { jour: '2026-12-20', poids: null, bras: 38 }, { jour: '2026-12-21', poids: 80.2 }],
  suivi_jour: [{ jour: '2026-12-21', pas: 9000, note: '=IMPORTXML("x")' }],
  seances_log: [{ jour: '2026-12-20', seance: 'Push', exercice: 'Presse', groupe: 'Pecs', series: [{ kg: 20, reps: 10, w: true }, { kg: 40, reps: 8, rir: 0, c: 'lourd' }, { kg: null, reps: 12, cote: 'G' }], reglage: null, note: '-2 reps', lieu: 'Jemeppe' }],
  journal_alim: [{ jour: '2026-12-20', repas: 'Repas 1', nom: 'Riz', qte: 100, kcal: 350, p: 8, g: 77, l: 1 }],
  bilans: [{ semaine_du: '2026-12-14', poids: 80, reponse: 'Top' }],
  programmes: [
    { type: 'entrainement', version: 1, contenu: { jours: [{ nom: 'Vieux', exos: [{ n: 'Vieil exercice' }] }] } },
    { type: 'entrainement', version: 2, contenu: { jours: [{ nom: 'Legs', exos: [{ n: 'Hack squat', m: 'Quadriceps', s: '2', r: '6-8', ex: 'pausée', note: 'stop si douleur' }] }] } },
    { type: 'plan', version: 1, contenu: { repas: [{ titre: 'Petit-déj', items: [{ alt: 'Glucides', choix: [{ nom: 'Riz', qte: 100, k: 350 }, { nom: 'Pâtes', qte: 90, k: 360 }] }] }], off: [] } }
  ]
});
const eg = (a, b) => assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), b);
for (const [k, L] of Object.entries(T)) assert(L.every(l => l.length === L[0].length), 'lignes inégales : ' + k);
eg(T.suivi.map(l => l[0]), ['Jour', '2026-12-20', '2026-12-21']);
eg([T.suivi[1][1], T.suivi[1][15], T.suivi[2][2]], [80, 38, 9000]);
eg(T.suivi[2][19], "'=IMPORTXML(\"x\")");
eg(T.seances[1][4], 'éch. 20 kg × 10 | 40 kg × 8 RIR 0 (lourd) | G PDC × 12');
eg(T.seances[1][6], "'-2 reps");
eg(T.programme.length, 2); eg(T.programme[1][9], 'pausée · stop si douleur');
eg(T.diete.map(l => l[2]), ['Aliment', 'Riz', 'ou Pâtes']); eg(T.diete[1][1], 'Petit-déj');
eg(T.bilans[1][11], 'Top');
eg(m.exports.tableaux({ mesures: [], suivi_jour: [], seances_log: [], journal_alim: [], bilans: [], programmes: [] }).suivi.length, 1);
console.log('✓ sauvegarde : tableaux corrects');
