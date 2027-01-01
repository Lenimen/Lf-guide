// Bilans que l'IA du Mac a le droit de lire. Leni seul (son oui du 31/12/2026). Ajouter un élève = nouveau oui de Leni, écrit, et accord de l'élève.
export const PERMIS = ["leni@thelfmethod.com"];
type L = Record<string, any>;
export const plus = (j: string, n: number) => new Date(Date.parse(j + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
export const jourOk = (j: unknown): j is string => typeof j === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j) && !isNaN(Date.parse(j + "T12:00:00Z")) && plus(j, 0) === j;
// une demande de photos n'est pas un bilan de semaine
export const vrai = (b: L) => !/^\s*Bilan demandé/i.test(b.ressenti || "");
// Jamais envoyé au Mac : libido, digestion, cycle, photos. Une question retirée emporte aussi les lignes de sa réponse.
const TITRE = /libido|digesti|digestive|selles|transit|cycle|r[eè]gles|menstru|contracept|grossesse|allaite|rapport .{0,6}alimentation|photo/i;
const MOT = /libido|digesti|digestive|selles|menstru|contracept|enceinte|érection|erection/i;
export function propre(t: unknown) {
  let coupe = false; const out: string[] = [];
  for (const l of String(t || "").split("\n")) {
    const m = /^\s*(.{2,90}?)\s:\s/.exec(l + " ");
    if (m) coupe = TITRE.test(m[1]);
    if (!coupe && !MOT.test(l)) out.push(l);
  }
  return out.join("\n").trim();
}
const num = (v: unknown) => v === null || v === undefined || v === "" || isNaN(+(v as any)) ? null : +(v as any);
export function phase(o: L | null | undefined, jour: string) {
  if (!o || !jourOk(o.debut)) return null;
  let d = o.debut as string;
  for (const p of o.phases || []) { const f = plus(d, 7 * (+p.len || 0)); if (d <= jour && jour < f) return p.nom || null; d = f; }
  return null;
}
// Format lu par outils/ia-locale/bilan/lecture.py : quinze semaines jusqu'au dimanche du bilan (un exercice se compare à sa dernière séance dans la même salle), sept pour les bilans.
export function donnees(semaine: string, eleve: L, seances: L[], suivi: L[], mesures: L[], bilans: L[]) {
  const o = eleve.reglages?.objectif, B: L = {}, dit: L = {}, coach: L = {};
  for (const b of bilans.filter(vrai)) {
    const s = String(b.semaine_du).slice(0, 10), m = /S[ée]ances faites \/ pr[ée]vues\s*:\s*(\d+)\s*\/\s*(\d+)/.exec(b.ressenti || "");
    B[s] = { seances_faites: num(b.seances) ?? num(m?.[1]), seances_obj: num(b.seances_obj) ?? num(m?.[2]), diete: num(b.diete), energie: num(b.energie), faim: num(b.faim) };
    if (propre(b.ressenti)) dit[s] = propre(b.ressenti);
    if (propre(b.reponse)) coach[s] = propre(b.reponse);
  }
  return {
    niveau: eleve.reglages?.niveau ?? null, phase: phase(o, plus(semaine, 6)), objectif: o && jourOk(o.debut) ? { debut: o.debut, phases: (o.phases || []).map((p: L) => ({ nom: p.nom, len: +p.len || 0 })) } : null, prenoms: [eleve.prenom].filter(Boolean),
    series: seances.map((r) => ({ j: r.jour, e: r.exercice, g: r.groupe, l: r.lieu || null, s: (Array.isArray(r.series) ? r.series : []).filter((s: L) => !s.w && num(s.kg) !== null && num(s.reps)! > 0).map((s: L) => [s.cote || "", String(s.kg), String(s.reps), s.rir ?? null]) })).filter((r) => r.s.length),
    jours: suivi.map((r) => ({ j: r.jour, pas: num(r.pas), sommeil: num(r.sommeil_h), kcal: num(r.kcal), prot: num(r.prot), stress: num(r.stress), energie: num(r.energie), satiete: num(r.satiete) })),
    poids: mesures.filter((r) => num(r.poids)! > 0).map((r) => [r.jour, +r.poids]),
    bilans: B, eleve_dit: dit, coach_dit: coach,
  };
}
