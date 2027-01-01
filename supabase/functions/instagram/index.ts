// Messages et commentaires Instagram de @leni_fit_ par l'API officielle de Meta (remplace Setsmart).
// GET : vérification du webhook par Meta. POST signé : événements de Meta. POST ?tache=envois : vide la file ig_envois
// (que seul l'administrateur de la base peut remplir). POST ?tache=brancher : abonne le compte et renouvelle le jeton.
// Secrets : IG_APP_SECRET (clé secrète de l'application), IG_TOKEN (jeton du compte). Rien n'est envoyé en mode « ecoute ».
import { choisir, evenements, signatureValide, type Declencheur, type Evenement } from "./regles.ts";

const GRAPH = "https://graph.instagram.com/v27.0";
const env = (n: string) => Deno.env.get(n) || "";
const rep = (s: number, o: unknown) => new Response(typeof o === "string" ? o : JSON.stringify(o), { status: s, headers: { "Cache-Control": "no-store" } });
const q = encodeURIComponent;

async function base(chemin: string, o: RequestInit = {}, prefer = "return=representation") {
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(env("SUPABASE_URL") + "/rest/v1/" + chemin, { ...o, signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json", apikey: k, Authorization: "Bearer " + k, Prefer: prefer } });
  if (!r.ok) throw new Error("base " + r.status + " " + chemin.split("?")[0]);
  const t = await r.text();
  return t ? JSON.parse(t) : [];
}
// true seulement si la ligne est neuve : Meta renvoie parfois deux fois le même événement
const neuf = async (table: string, cle: string, ligne: unknown) =>
  (await base(`${table}?on_conflict=${cle}`, { method: "POST", body: JSON.stringify(ligne) }, "resolution=ignore-duplicates,return=representation")).length > 0;
const note = (o: Record<string, unknown>) => base("ig_reglages?id=eq.1", { method: "PATCH", body: JSON.stringify(o) }, "return=minimal");

const empreinte = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
async function jeton(): Promise<{ jeton: string; origine: string; renouvele_le?: string }> {
  const secret = env("IG_TOKEN");
  if (!secret) throw new Error("IG_TOKEN manquant");
  const origine = await empreinte(secret);
  const [j] = await base("ig_jeton?id=eq.1");
  // si le secret a été remplacé à la main, c'est lui qui gagne sur le jeton renouvelé
  return j && j.origine === origine ? j : { jeton: secret, origine };
}
async function graph(chemin: string, corps?: unknown) {
  const j = await jeton();
  const r = await fetch(GRAPH + chemin, { method: corps === undefined ? "GET" : "POST", signal: AbortSignal.timeout(8000), headers: { Authorization: "Bearer " + j.jeton, "Content-Type": "application/json" }, body: corps === undefined ? undefined : JSON.stringify(corps) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || "Instagram " + r.status);
  return d;
}
async function envoyer(igId: string, destinataire: Record<string, string>, texte: string, source: "auto" | "claude") {
  const d = await graph("/me/messages", { recipient: destinataire, message: { text: texte } });
  if (d.message_id) await base("ig_messages?on_conflict=mid", { method: "POST", body: JSON.stringify({ mid: d.message_id, ig_id: d.recipient_id || igId, sens: "envoye", source, texte }) }, "resolution=merge-duplicates,return=minimal");
}
async function contact(igId: string, pseudo?: string) {
  let [c] = await base(`ig_contacts?ig_id=eq.${q(igId)}`);
  if (!c) {
    let nom: string | undefined;
    if (!pseudo) try { const p = await graph(`/${q(igId)}?fields=username,name`); pseudo = p.username; nom = p.name; } catch { /* profil non donné par Meta */ }
    await neuf("ig_contacts", "ig_id", { ig_id: igId, pseudo, nom });
    [c] = await base(`ig_contacts?ig_id=eq.${q(igId)}`);
  } else if (!c.pseudo && pseudo) await base(`ig_contacts?ig_id=eq.${q(igId)}`, { method: "PATCH", body: JSON.stringify({ pseudo }) }, "return=minimal");
  const exclu = c.sans_auto || (c.pseudo && (await base(`ig_exclus?pseudo=eq.${q(c.pseudo.toLowerCase())}`)).length > 0);
  return { ...c, exclu };
}
async function declencheurs(canal: "commentaire" | "dm"): Promise<Declencheur[]> {
  const [r] = await base("ig_reglages?id=eq.1&select=mode");
  if (r.mode === "ecoute") return [];
  return await base(`ig_declencheurs?canal=eq.${canal}&actif=is.true${r.mode === "essai" ? "&essai=is.true" : ""}&order=priorite,id`);
}

async function traiter(e: Evenement) {
  if (e.type === "commentaire") {
    if (!await neuf("ig_commentaires", "id", { id: e.id, ig_id: e.igId, pseudo: e.pseudo, media_id: e.mediaId, texte: e.texte })) return;
    const c = await contact(e.igId, e.pseudo);
    const d = choisir(e.texte, await declencheurs("commentaire"));
    if (!d || c.exclu) return;
    const maj = (o: Record<string, unknown>) => base(`ig_commentaires?id=eq.${q(e.id)}`, { method: "PATCH", body: JSON.stringify(o) }, "return=minimal");
    await maj({ declencheur_id: d.id });
    if (d.une_fois_jours > 0) {
      const depuis = new Date(Date.now() - d.une_fois_jours * 864e5).toISOString();
      if ((await base(`ig_commentaires?ig_id=eq.${q(e.igId)}&declencheur_id=eq.${d.id}&message_le=gte.${q(depuis)}&select=id&limit=1`)).length) return;
    }
    try {
      await envoyer(e.igId, { comment_id: e.id }, d.message, "auto");
      await maj({ message_le: new Date().toISOString() });
      if (d.reponses_publiques.length) {
        await graph(`/${q(e.id)}/replies`, { message: d.reponses_publiques[Math.floor(Math.random() * d.reponses_publiques.length)] });
        await maj({ reponse_publique_le: new Date().toISOString() });
      }
    } catch (err) { await maj({ erreur: String((err as Error).message).slice(0, 300) }); }
    return;
  }
  // message : « echo » = envoyé depuis le compte (par Leni dans l'app, ou par nous)
  const c = await contact(e.igId);
  if (!await neuf("ig_messages", "mid", { mid: e.id, ig_id: e.igId, sens: e.echo ? "envoye" : "recu", texte: e.texte, pieces: e.pieces, le: e.le })) return;
  if (e.echo) return;
  await base(`ig_contacts?ig_id=eq.${q(e.igId)}`, { method: "PATCH", body: JSON.stringify({ dernier_recu_le: e.le }) }, "return=minimal");
  if (c.exclu) return;
  const liste = await declencheurs("dm");
  const deja = (await base(`ig_messages?ig_id=eq.${q(e.igId)}&sens=eq.envoye&select=source&limit=20`)) as { source: string }[];
  if (!deja.length) {
    const d = choisir(e.texte, liste);
    if (!d) return;
    await envoyer(e.igId, { id: e.igId }, d.message, "auto");
    await base(`ig_contacts?ig_id=eq.${q(e.igId)}`, { method: "PATCH", body: JSON.stringify({ declencheur_id: d.id }) }, "return=minimal");
    return;
  }
  // la suite (« bien reçu ») : une seule fois, et seulement si personne n'a écrit à la main entre-temps
  const d = liste.find((x) => x.id === c.declencheur_id);
  if (d?.suite && !c.suite_envoyee && deja.every((m) => m.source === "auto")) {
    const pris = await base(`ig_contacts?ig_id=eq.${q(e.igId)}&suite_envoyee=is.false`, { method: "PATCH", body: JSON.stringify({ suite_envoyee: true }) });
    if (pris.length) await envoyer(e.igId, { id: e.igId }, d.suite, "auto");
  }
}

async function viderEnvois() {
  for (const x of await base("ig_envois?statut=eq.attente&order=id&limit=20")) {
    const pris = await base(`ig_envois?id=eq.${x.id}&statut=eq.attente`, { method: "PATCH", body: JSON.stringify({ statut: "en_cours" }) });
    if (!pris.length) continue;
    let fin: Record<string, unknown>;
    try { await envoyer(x.ig_id, { id: x.ig_id }, x.texte, "claude"); fin = { statut: "envoye", envoye_le: new Date().toISOString() }; }
    catch (err) { fin = { statut: "echec", erreur: String((err as Error).message).slice(0, 300) }; }
    await base(`ig_envois?id=eq.${x.id}`, { method: "PATCH", body: JSON.stringify(fin) }, "return=minimal");
  }
}
async function brancher() {
  const moi = await graph("/me?fields=user_id,username");
  await graph("/me/subscribed_apps?subscribed_fields=comments,messages", {});
  const j = await jeton();
  let renouvele = j.jeton, expire: string | null = null;
  // Meta ne renouvelle qu'un jeton d'au moins 24 h
  try {
    const r = await fetch(`https://graph.instagram.com/refresh_access_token?grant_type=ig_refresh_token&access_token=${q(j.jeton)}`, { signal: AbortSignal.timeout(8000) });
    const d = await r.json();
    if (d.access_token) { renouvele = d.access_token; expire = new Date(Date.now() + d.expires_in * 1000).toISOString(); }
  } catch { /* on réessaiera lundi */ }
  await base("ig_jeton?on_conflict=id", { method: "POST", body: JSON.stringify({ id: 1, jeton: renouvele, origine: j.origine, renouvele_le: new Date().toISOString(), ...(expire ? { expire_le: expire } : {}) }) }, "resolution=merge-duplicates,return=minimal");
  await note({ compte_ig: String(moi.user_id || ""), derniere_erreur: null });
  return { compte: moi.username, expire };
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  try {
    if (req.method === "GET") {
      const [r] = await base("ig_reglages?id=eq.1&select=verification");
      return url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === r.verification
        ? rep(200, url.searchParams.get("hub.challenge") || "") : rep(403, { erreur: "verification" });
    }
    if (req.method !== "POST") return rep(405, { erreur: "methode" });
    const tache = url.searchParams.get("tache");
    if (tache === "envois") { await viderEnvois(); return rep(200, { ok: true }); }
    if (tache === "brancher") return rep(200, await brancher());
    const corps = await req.text();
    if (corps.length > 500000) return rep(413, { erreur: "trop_long" });
    // l'application Meta a deux clés secrètes (application et produit Instagram) : l'une ou l'autre signe
    const cles = [env("IG_APP_SECRET"), env("META_APP_SECRET")].filter(Boolean);
    if (!await signatureValide(corps, req.headers.get("x-hub-signature-256"), cles)) return rep(401, { erreur: "signature" });
    await note({ dernier_recu: new Date().toISOString() });
    for (const e of evenements(JSON.parse(corps))) {
      try { await traiter(e); }
      catch (err) { await note({ derniere_erreur: new Date().toISOString() + " " + String((err as Error).message).slice(0, 300) }); }
    }
    return rep(200, { ok: true });
  } catch (err) {
    console.error(String((err as Error).message));
    return rep(500, { erreur: "serveur" });
  }
});
