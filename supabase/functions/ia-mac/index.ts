// v553 : porte du Mac de Leni vers ses échanges avec l'IA (table ia_mac). Le Mac vient chercher, rien n'est ouvert vers lui.
// Tout ce qui passe ici est déjà chiffré : cette fonction ne peut rien lire. Seule exception, v566 : les bilans de semaine
// des personnes de PERMIS (bilan.ts), Leni seul, en lecture, pour que son Mac prépare l'analyse. Toute autre adresse est refusée avant de toucher la base.
// Action « effacer » : seulement des lectures déposées par le Mac. Action « moi » : les données de Leni pour sa conversation, et ses dernières lectures (boîtes chiffrées). Aucun élève, jamais.
// Actions « eleves » et « eleve » (oui de Leni du 01/01/2027, Gaëtan et Alex) : pour une question de Leni sur un élève ouvert, mêmes conditions que « bilan », revérifiées à chaque lecture.
// Clé d'accès : en-tête x-lf-mac. Le serveur n'en garde que l'empreinte, enregistrée par l'app quand Leni colle son code.
import { donnees, jourOk, ouvert, PERMIS, permises, plan, plus, propre, vrai } from "./bilan.ts";
const rep = (s: number, o: unknown) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const egal = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const base = async (chemin: string, o: RequestInit = {}, prefer = "return=representation") => {
  const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/" + chemin, { ...o, signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json", apikey: k, Authorization: "Bearer " + k, Prefer: prefer } });
  if (!r.ok) throw new Error("base");
  return await r.json();
};
// le serveur coupe à 1 000 lignes sans le dire : on lit par pages
const tout = async (chemin: string) => { const L: unknown[] = []; for (let n = 0; n < 20; n++) { const p = await base(`${chemin}&limit=1000&offset=${n * 1000}`); L.push(...p); if (p.length < 1000) return L; } throw new Error("trop"); };
const ajd = () => new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Brussels", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const qui = (e: string) => `email=eq.${encodeURIComponent(e)}`;
// Leni, ou un élève de l'essai dont les conditions sont vraies à l'instant même
const permis = async (e: unknown) => {
  if (typeof e !== "string") return false;
  if (PERMIS.includes(e)) return true;
  const [p, n, a] = await Promise.all([base(`eleves?${qui(e)}&select=actif,reglages`), base(`profil_nutri?${qui(e)}&select=naissance`), base(`consentements?${qui(e)}&objet=in.(sante,assistant_mac)&select=objet,version,accepte,cree_le&order=cree_le.desc&limit=50`)]);
  return ouvert(ajd(), p[0], n[0]?.naissance, a);
};
const essais = (): Promise<Record<string, string>[]> => base("eleves?reglages->>essai_ia=eq.true&actif=is.true&select=email,prenom");
const numero = async (e: string) => { const [f] = await base(`fiches_coach?${qui(e)}&select=telephone&limit=1`), n = String(f?.telephone || "").replace(/\D/g, ""); return n.length > 8 ? n : ""; };
const lundi = (j: string) => plus(j, -((new Date(j + "T12:00:00Z").getUTCDay() + 6) % 7));
const lectures = (n: number) => base(`ia_mac?de=eq.mac&genre=eq.analyse&select=id,de,genre,boite,cree_le&order=cree_le.desc&limit=${n}`);
// quinze semaines jusqu'à la fin de la semaine s
const lit = async (e: string, s: string) => {
  const q = qui(e), j = `${q}&jour=gte.${plus(s, -98)}&jour=lte.${plus(s, 6)}&order=jour`;
  const [el, se, su, me, bi, pr] = await Promise.all([base(`eleves?${q}&select=prenom,reglages`), tout(`seances_log?${j},id&select=jour,exercice,groupe,lieu,series`), base(`suivi_jour?${j}&select=jour,pas,sommeil_h,kcal,prot,stress,energie,satiete`), base(`mesures?${j}&select=jour,poids`), base(`bilans?${q}&semaine_du=gte.${plus(s, -42)}&semaine_du=lte.${s}&select=semaine_du,seances,seances_obj,diete,energie,faim,ressenti,reponse&order=semaine_du`), base(`programmes?${q}&actif=is.true&select=type,nom,contenu`)]);
  return { el, bi, pr, d: el.length ? donnees(s, el[0], se as Record<string, unknown>[], su, me, bi, pr, PERMIS.includes(e) ? propre : permises) : null };
};
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return rep(405, { erreur: "methode" });
  const cle = req.headers.get("x-lf-mac") || "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(cle)) return rep(401, { erreur: "cle" });
  try {
    const [e] = await base("ia_mac_etat?id=eq.1&select=acces_empreinte");
    if (!e?.acces_empreinte) return rep(503, { erreur: "pas_relie" });
    if (!egal(await sha(cle), e.acces_empreinte)) return rep(401, { erreur: "cle" });
    let c: Record<string, unknown>;
    try { const t = await req.text(); if (t.length > 70000) return rep(413, { erreur: "trop_long" }); c = JSON.parse(t); if (!c || typeof c !== "object" || Array.isArray(c)) throw 1; } catch { return rep(400, { erreur: "json" }); }
    const vu = (etat?: unknown) => base("ia_mac_etat?id=eq.1", { method: "PATCH", body: JSON.stringify({ vu_le: new Date().toISOString(), ...(etat ? { etat } : {}) }) });
    if (c.action === "vivant") {
      if (c.etat !== "libre" && c.etat !== "occupe") return rep(400, { erreur: "champ", champ: "etat" });
      await vu(c.etat); return rep(200, { ok: true });
    }
    if (c.action === "tirer") {
      await vu();
      return rep(200, { ok: true, messages: await base("ia_mac?de=eq.leni&traite_le=is.null&select=id,de,genre,boite,cree_le&order=cree_le&limit=20") });
    }
    if (c.action === "bilans") {
      const l: Record<string, unknown>[] = [], ok: string[] = [], depuis = plus(new Date().toISOString().slice(0, 10), -56);
      const essai = (await essais()).map((x) => x.email);
      for (const e of [...PERMIS, ...essai]) if (await permis(e)) ok.push(e);
      for (const e of ok) for (const b of await base(`bilans?${qui(e)}&semaine_du=gte.${depuis}&select=semaine_du,ressenti&order=semaine_du`)) if (vrai(b)) l.push({ eleve: e, semaine: String(b.semaine_du).slice(0, 10) });
      await base("ia_mac_etat?id=eq.1", { method: "PATCH", body: JSON.stringify({ vu_le: new Date().toISOString(), bilans_vu_le: new Date().toISOString() }) });
      // pour la lecture de WhatsApp sur le Mac : le numéro des seuls élèves ouverts, en chiffres
      const tel: Record<string, string> = {};
      for (const e of ok.filter((x) => !PERMIS.includes(x))) { const n = await numero(e); if (n) tel[e] = n; }
      return rep(200, { ok: true, bilans: l, permis: ok, tel });
    }
    if (c.action === "bilan") {
      if (!(await permis(c.eleve))) return rep(403, { erreur: "personne" });
      if (!jourOk(c.semaine)) return rep(400, { erreur: "champ", champ: "semaine" });
      const s = c.semaine, r = await lit(c.eleve as string, s);
      if (!r.d || !r.bi.some((b: Record<string, string>) => String(b.semaine_du).slice(0, 10) === s && vrai(b))) return rep(404, { erreur: "bilan" });
      await vu(); return rep(200, { ok: true, donnees: r.d });
    }
    if (c.action === "moi") {
      const e = PERMIS[0], j = ajd(), s = lundi(j);
      const [r, mp, an] = await Promise.all([lit(e, s), base(`ma_prepa?${qui(e)}&select=competitions,phases`), lectures(6)]);
      if (!r.d) return rep(404, { erreur: "personne" });
      await vu(); return rep(200, { ok: true, eleve: e, jour: j, donnees: r.d, plan: plan(r.pr, mp[0]), analyses: an });
    }
    if (c.action === "eleves") {   // qui Leni peut nommer : prénoms des seuls élèves ouverts, aucune donnée
      const l = [], un = (x: unknown) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().split(/\s/)[0];
      const tous = await base("eleves?actif=is.true&test=not.is.true&select=email,prenom");   // reste ici : sert seulement à dire « deux élèves ont ce prénom »
      for (const x of await essais()) if (!PERMIS.includes(x.email) && await permis(x.email)) {
        const [f] = await base(`fiches_coach?${qui(x.email)}&select=nom_complet&limit=1`), nom = String(f?.nom_complet || "").trim().split(/\s+/).slice(1).join(" ");
        l.push({ eleve: x.email, prenom: x.prenom, initiale: nom.slice(0, 1).toUpperCase(), homonyme: tous.some((y: Record<string, string>) => y.email !== x.email && un(y.prenom) === un(x.prenom)) });
      }
      return rep(200, { ok: true, eleves: l });
    }
    if (c.action === "eleve") {
      if (!(await permis(c.eleve)) || PERMIS.includes(c.eleve as string)) return rep(403, { erreur: "personne" });
      const e = c.eleve as string, j = ajd(), [r, an, tel] = await Promise.all([lit(e, lundi(j)), lectures(20), numero(e)]);
      if (!r.d) return rep(404, { erreur: "personne" });
      await vu(); return rep(200, { ok: true, eleve: e, jour: j, donnees: r.d, plan: { ...plan(r.pr), complements: [] }, analyses: an, tel });
    }
    if (c.action === "deposer") {
      const { id, genre, boite, repond } = c as Record<string, string>;
      if (typeof id !== "string" || !UUID.test(id)) return rep(400, { erreur: "champ", champ: "id" });
      if (!["message", "note", "analyse"].includes(genre)) return rep(400, { erreur: "champ", champ: "genre" });
      if (typeof boite !== "string" || boite.length < 40 || boite.length > 60000 || !/^[A-Za-z0-9+/]+=*$/.test(boite)) return rep(400, { erreur: "champ", champ: "boite" });
      if (repond != null && (typeof repond !== "string" || !UUID.test(repond))) return rep(400, { erreur: "champ", champ: "repond" });
      // même id renvoyé après une coupure : pas de doublon
      const l = await base("ia_mac?on_conflict=id", { method: "POST", body: JSON.stringify({ id, de: "mac", genre, boite, repond: repond ?? null }) }, "return=representation,resolution=ignore-duplicates");
      if (repond) await base("ia_mac?de=eq.leni&id=eq." + repond, { method: "PATCH", body: JSON.stringify({ traite_le: new Date().toISOString() }) });
      await vu(); return rep(l.length ? 201 : 200, { ok: true, cree: l.length > 0 });
    }
    // élève qui préfère sans, accord retiré, suivi fini : le Mac reconnaît ses lectures (boîtes chiffrées) et les fait effacer
    if (c.action === "effacer") {
      if (!Array.isArray(c.ids) || !c.ids.length || c.ids.length > 100 || !c.ids.every((x) => typeof x === "string" && UUID.test(x))) return rep(400, { erreur: "champ", champ: "ids" });
      const l = await base(`ia_mac?de=eq.mac&genre=eq.analyse&id=in.(${c.ids.join(",")})`, { method: "DELETE" });
      await vu(); return rep(200, { ok: true, effaces: l.length });
    }
    return rep(400, { erreur: "champ", champ: "action" });
  } catch { return rep(502, { erreur: "base" }); }
});
