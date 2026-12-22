// Connexion bancaire Crelan en LECTURE SEULE via Enable Banking (agrégateur PSD2). Leni, 09/12/2026, carte « Connexion auto Enable Banking ».
// Actions (POST JSON {action}) :
//   debut  (coach connecté)        → URL de consentement Crelan (Leni valide dans son app Crelan)
//   retour (coach connecté, code)  → ouvre la session, garde la liste des comptes dans banque_connexion
//   synchro (coach connecté, ou pg_cron avec l'en-tête x-lf-cle) → importe les opérations des 90 derniers jours dans banque_operations
// Jamais de paiement : seul le service « informations sur les comptes » est utilisé.
// Secrets de la fonction, posés par Leni dans Supabase : EB_APP_ID, EB_PRIVATE_KEY (fichier .pem). La clé ne quitte jamais le coffre.
// Catégorie proposée d'après le libellé (compta/regles-classement-depenses.md) ; Pro/Privé jamais deviné : le classement final reste dans le classeur Finances.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

// Clé du service : la nouvelle clé secrète Supabase si elle existe, sinon l'ancienne (les anciennes clés s'arrêtent un jour).
function cleService(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    if (k) return k;
  } catch { /* format inattendu : ancienne clé */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}

const sb = createClient(Deno.env.get("SUPABASE_URL")!, cleService());
const API = "https://api.enablebanking.com";
const RETOUR = "https://app.thelfmethod.com/";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-lf-cle", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const rep = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });
const b64u = (b: ArrayBuffer | Uint8Array | string) => {
  const u = typeof b === "string" ? new TextEncoder().encode(b) : new Uint8Array(b as ArrayBuffer);
  let s = ""; u.forEach((c) => s += String.fromCharCode(c)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

async function jeton(): Promise<string> {
  const id = Deno.env.get("EB_APP_ID") || "", pem = Deno.env.get("EB_PRIVATE_KEY") || "";
  if (!id || !pem) throw new Error("secrets EB_APP_ID / EB_PRIVATE_KEY absents");
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const cle = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const t = Math.floor(Date.now() / 1000);
  const corps = b64u(JSON.stringify({ typ: "JWT", alg: "RS256", kid: id })) + "." + b64u(JSON.stringify({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: t, exp: t + 3600 }));
  return corps + "." + b64u(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", cle, new TextEncoder().encode(corps)));
}
async function eb(chemin: string, init: RequestInit = {}) {
  const r = await fetch(API + chemin, { ...init, headers: { Authorization: "Bearer " + await jeton(), "Content-Type": "application/json", ...(init.headers || {}) } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Enable Banking ${r.status} : ${JSON.stringify(j).slice(0, 300)}`);
  return j;
}

const REGLES: [RegExp, string][] = [
  [/atlassian|loom|adobe|capcut|canva|notion|metricool|setsmart|supabase|github|google|apple\.com\/bill|openai|anthropic|claude|docuseal|make\.com|ovh|resend|systeme\.io|fitbrothers|higgsfield|elevenlabs|dropbox|zoom/i, "Logiciels et abonnements"],
  [/stripe|paypal|klarna|sumup/i, "Frais de paiement (Stripe, PayPal, Klarna)"],
  [/acerta|inasti|caisse.*social/i, "Cotisations sociales"],
  [/sncb|nmbs|stib|tec |de lijn|ryanair|brussels airlines|uber|bolt|total ?energies|shell|esso|q8|lukoil|parking|indigo/i, "Déplacements"],
  [/meta|facebook|instagram|tiktok ads|google ads/i, "Publicité et marketing (y compris les entrées de salle pour tourner)"],
  [/basic.?fit|jims|planet fit|gold'?s gym|unitygym|iron gym|strengthouse|m factory/i, "Publicité et marketing (y compris les entrées de salle pour tourner)"],
  [/amazon|coolblue|fnac|mediamarkt|bol\.com|dji/i, "Matériel et équipement"],
  [/comptab|fiduciaire|accountable/i, "Comptable et frais administratifs"],
  [/spf finances|tva|btw/i, "TVA versée (pas une charge)"],
];
const categorie = (txt: string, montant: number) => montant > 0 ? null : (REGLES.find(([re]) => re.test(txt))?.[1] || null);

async function coachConnecte(req: Request): Promise<boolean> {
  const a = req.headers.get("authorization") || ""; if (!a.startsWith("Bearer ")) return false;
  const { data } = await sb.auth.getUser(a.slice(7)); const email = (data?.user?.email || "").toLowerCase(); if (!email) return false;
  const { data: c } = await sb.from("coachs").select("email").eq("email", email).maybeSingle(); return !!c;
}
async function cronOk(req: Request): Promise<boolean> {
  const s = (await sb.rpc("lf_secrets")).data as Record<string, string> | null;
  return !!s?.lf_cron_cle && req.headers.get("x-lf-cle") === s.lf_cron_cle;
}

async function synchro() {
  const { data: cx } = await sb.from("banque_connexion").select("*").eq("id", 1).maybeSingle();
  if (!cx?.session_id || !(cx.comptes || []).length) return { ok: false, raison: "pas de connexion bancaire" };
  const actifs = (cx.comptes as any[]).filter((c) => !c.ignore && (!c.valide_jusqu || Date.parse(c.valide_jusqu) > Date.now()));
  if (!actifs.length) { await sb.from("banque_connexion").update({ etat: "expiree", maj_le: new Date().toISOString() }).eq("id", 1); return { ok: false, raison: "accord bancaire expiré, à renouveler dans l'app" }; }
  const depuis = new Date(Date.now() - 90 * 864e5).toISOString().slice(0, 10);
  let n = 0;
  const fautes: string[] = [];
  /* v247 : un compte en erreur (Crelan renvoie parfois ASPSP_ERROR) n'arrête plus les autres ; on réessaie sur 30 jours puis on passe au suivant */
  for (const c of actifs) {
    let suite: string | undefined, fenetre = depuis, essai = 0;
    try { for (;;) {
      const q = new URLSearchParams({ date_from: fenetre }); if (suite) q.set("continuation_key", suite);
      let j: any;
      try { j = await eb(`/accounts/${c.uid}/transactions?${q}`); }
      catch (e) { if (essai++ < 1 && !suite) { fenetre = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10); continue; } throw e; }
      const lignes = (j.transactions || []).map((t: any) => {
        const m = Number(t.transaction_amount?.amount || 0) * (t.credit_debit_indicator === "DBIT" ? -1 : 1);
        const contre = (m < 0 ? t.creditor?.name : t.debtor?.name) || "";
        const lib = [contre, ...(t.remittance_information || [])].filter(Boolean).join(" · ").slice(0, 500);
        const jour = t.booking_date || t.value_date || t.transaction_date;
        const id = t.entry_reference || t.transaction_id || [c.uid, jour, m, lib].join("|");
        return { id: String(id).slice(0, 300), compte: c.iban || c.uid, jour, montant: m, devise: t.transaction_amount?.currency || "EUR", libelle: lib, contrepartie: contre || null, categorie_proposee: categorie(lib, m), statut: t.status || null, brut: t };
      }).filter((l: any) => l.jour);
      if (lignes.length) { const { error } = await sb.from("banque_operations").upsert(lignes, { onConflict: "id" }); if (error) throw new Error(error.message); n += lignes.length; }
      suite = j.continuation_key || undefined;
      if (!suite) break;
    } } catch (e) { fautes.push(`${c.iban || c.uid} : ${String((e as Error).message || e).slice(0, 300)}`); }
  }
  await sb.from("banque_connexion").update({ derniere_synchro: new Date().toISOString(), erreur: fautes.length ? fautes.join(" | ") : null, etat: "active", maj_le: new Date().toISOString() }).eq("id", 1);
  return { ok: !fautes.length || n > 0, operations: n, fautes };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let b: any = {}; try { b = await req.json(); } catch (_) { /* vide */ }
  const coach = await coachConnecte(req);
  try {
    if (b.action === "debut") {
      if (!coach) return rep({ erreur: "refusé" }, 403);
      const l = await eb("/aspsps?country=BE"); const crelan = (l.aspsps || []).find((a: any) => /crelan/i.test(a.name));
      if (!crelan) return rep({ ok: false, raison: "Crelan introuvable chez Enable Banking" });
      const valide = new Date(Date.now() + Math.min(crelan.maximum_consent_validity || 15552000, 15552000) * 1000).toISOString();
      const etat = crypto.randomUUID();
      await sb.from("banque_connexion").upsert({ id: 1, etat: "attente:" + etat + (b.pro ? ":pro" : ""), maj_le: new Date().toISOString() });
      const j = await eb("/auth", { method: "POST", body: JSON.stringify({ access: { valid_until: valide }, aspsp: { name: crelan.name, country: "BE" }, state: etat, redirect_url: RETOUR, psu_type: b.pro ? "business" : "personal" }) });
      return rep({ ok: true, url: j.url });
    }
    if (b.action === "retour") {
      if (!coach) return rep({ erreur: "refusé" }, 403);
      const { data: cx } = await sb.from("banque_connexion").select("etat").eq("id", 1).maybeSingle();
      if (!b.code || !b.state || !(cx?.etat === "attente:" + b.state || cx?.etat === "attente:" + b.state + ":pro")) return rep({ ok: false, raison: "retour inattendu" }, 400);
      const j = await eb("/sessions", { method: "POST", body: JSON.stringify({ code: b.code }) });
      // perso (myCrelan) et pro (myCrelan Pro) = deux accords : on garde les comptes des deux, l'échéance retenue est la plus proche
      const v = j.access?.valid_until || null;
      const neufs = (j.accounts || []).map((a: any) => ({ uid: a.uid, iban: a.account_id?.iban || null, nom: a.name || a.product || null, session_id: j.session_id, valide_jusqu: v, pro: cx.etat.endsWith(":pro") }));
      const { data: av } = await sb.from("banque_connexion").select("comptes").eq("id", 1).maybeSingle();
      const anciens = (av?.comptes || []) as any[];
      neufs.forEach((n: any) => { if (anciens.some((c) => c.ignore && c.iban && c.iban === n.iban)) n.ignore = true; });
      const comptes = [...anciens.filter((c) => !neufs.some((n: any) => n.uid === c.uid || (n.iban && n.iban === c.iban))), ...neufs];
      const fin = comptes.map((c: any) => c.valide_jusqu).filter(Boolean).sort()[0] || v;
      await sb.from("banque_connexion").upsert({ id: 1, session_id: j.session_id, comptes, valide_jusqu: fin, etat: "active", erreur: null, maj_le: new Date().toISOString() });
      return rep({ ok: true, comptes: neufs.length, synchro: await synchro() });
    }
    if (b.action === "synchro") {
      if (!coach && !(await cronOk(req))) return rep({ erreur: "refusé" }, 403);
      return rep(await synchro());
    }
    return rep({ erreur: "action inconnue" }, 400);
  } catch (e) {
    const m = String((e as Error).message || e).slice(0, 500);
    await sb.from("banque_connexion").upsert({ id: 1, erreur: m, maj_le: new Date().toISOString() });
    return rep({ ok: false, raison: m }, 500);
  }
});
