// Messages et commentaires Instagram de @leni_fit_ par l'API officielle de Meta, connexion unifiée (remplace Setsmart).
// GET /retour : fin de la connexion (échange du code contre le jeton). GET : vérification du webhook par Meta.
// POST signé : messages envoyés par Meta. POST ?tache=commentaires : relève les commentaires (le webhook des commentaires
// exigerait la validation de l'application par Meta). POST ?tache=envois : vide la file ig_envois (que seul
// l'administrateur de la base peut remplir). Secret : META_APP_SECRET (clé secrète de l'application).
// Rien n'est envoyé en mode « ecoute ».
import { choisir, evenements, signatureValide, type Declencheur, type Evenement } from "./regles.ts";

const GRAPH = "https://graph.facebook.com/v27.0";
const APP_ID = "1127685863575898";
const COMPTE = "leni_fit_";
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

const reglages = async () => (await base("ig_reglages?id=eq.1"))[0];
async function appel(chemin: string, jeton: string, corps?: unknown) {
  const r = await fetch(GRAPH + chemin, { method: corps === undefined ? "GET" : "POST", signal: AbortSignal.timeout(8000), headers: { Authorization: "Bearer " + jeton, "Content-Type": "application/json" }, body: corps === undefined ? undefined : JSON.stringify(corps) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || "Instagram " + r.status);
  return d;
}
async function graph(chemin: string, corps?: unknown) {
  const [j] = await base("ig_jeton?id=eq.1");
  if (!j) throw new Error("compte Instagram pas encore branché");
  return await appel(chemin, j.jeton, corps);
}
async function envoyer(igId: string, destinataire: Record<string, string>, texte: string, source: "auto" | "claude") {
  const d = await graph(`/${(await reglages()).compte_ig}/messages`, { recipient: destinataire, message: { text: texte } });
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
// Les commentaires récents des 25 dernières publications ; ceux d'avant le branchement ne sont jamais traités.
async function releverCommentaires() {
  const r = await reglages();
  if (!r.compte_ig || !r.commentaires_depuis) return 0;
  const d = await graph(`/${r.compte_ig}/media?limit=25&fields=id,comments.limit(50){id,text,timestamp,username,from}`);
  const depuis = Date.parse(r.commentaires_depuis);
  const nouveaux: Evenement[] = [];
  for (const media of d.data || []) {
    for (const c of media.comments?.data || []) {
      const pseudo = c.from?.username || c.username;
      const igId = String(c.from?.id || "");
      if (!igId || pseudo === COMPTE || igId === r.compte_ig || Date.parse(c.timestamp) < depuis) continue;
      nouveaux.push({ type: "commentaire", id: String(c.id), igId, pseudo, mediaId: String(media.id), texte: c.text || "" });
    }
  }
  for (const e of nouveaux) await suivre(e);
  await note({ dernier_releve: new Date().toISOString() });
  return nouveaux.length;
}
async function suivre(e: Evenement) {
  try { await traiter(e); }
  catch (err) { await note({ derniere_erreur: new Date().toISOString() + " " + String((err as Error).message).slice(0, 300) }); }
}
// Fin de la connexion unifiée : Leni autorise chez Meta, Meta le renvoie ici avec un code à usage unique.
async function retour(url: URL) {
  const r = await reglages();
  if (url.searchParams.get("state") !== r.verification) return rep(403, "Lien de connexion non reconnu.");
  const code = url.searchParams.get("code");
  const cle = env("META_APP_SECRET");
  if (!code) return rep(400, "Meta n'a pas donné de code : la connexion a été annulée.");
  if (!cle) return rep(500, "Il manque la clé secrète de l'application (META_APP_SECRET) dans Supabase.");
  const adresse = env("SUPABASE_URL") + "/functions/v1/instagram/retour";
  const t = await (await fetch(`${GRAPH}/oauth/access_token?client_id=${APP_ID}&client_secret=${q(cle)}&redirect_uri=${q(adresse)}&code=${q(code)}`, { signal: AbortSignal.timeout(8000) })).json();
  if (!t.access_token) return rep(502, "Meta a refusé le code : " + (t.error?.message || "raison inconnue"));
  const info = await appel(`/debug_token?input_token=${q(t.access_token)}`, `${APP_ID}|${cle}`);
  const ids = [...new Set<string>((info.data?.granular_scopes || []).filter((g: { scope: string }) => g.scope.startsWith("instagram_")).flatMap((g: { target_ids?: string[] }) => g.target_ids || []))];
  let compte = "";
  for (const id of ids) {
    try { if ((await appel(`/${q(id)}?fields=username`, t.access_token)).username === COMPTE) { compte = id; break; } }
    catch { /* élément qui n'est pas un compte Instagram */ }
  }
  if (!compte) return rep(400, `Le compte @${COMPTE} n'a pas été partagé. Recommence et coche ce compte.`);
  await base("ig_jeton?on_conflict=id", { method: "POST", body: JSON.stringify({ id: 1, jeton: t.access_token, origine: "connexion", renouvele_le: new Date().toISOString() }) }, "resolution=merge-duplicates,return=minimal");
  await note({ compte_ig: compte, commentaires_depuis: r.commentaires_depuis || new Date().toISOString(), derniere_erreur: null });
  try { await appel(`/${compte}/subscribed_apps?subscribed_fields=messages`, t.access_token, {}); }
  catch (err) {
    await note({ derniere_erreur: new Date().toISOString() + " abonnement : " + String((err as Error).message).slice(0, 250) });
    return rep(200, "Compte branché, mais l'abonnement aux messages a échoué. Claude va regarder.");
  }
  return rep(200, `C'est branché : @${COMPTE}. Tu peux fermer cette page.`);
}

Deno.serve(async (req: Request) => {
  const url = new URL(req.url);
  try {
    if (req.method === "GET") {
      if (url.pathname.endsWith("/retour")) return await retour(url);
      const r = await reglages();
      return url.searchParams.get("hub.mode") === "subscribe" && url.searchParams.get("hub.verify_token") === r.verification
        ? rep(200, url.searchParams.get("hub.challenge") || "") : rep(403, { erreur: "verification" });
    }
    if (req.method !== "POST") return rep(405, { erreur: "methode" });
    const tache = url.searchParams.get("tache");
    if (tache === "envois") { await viderEnvois(); return rep(200, { ok: true }); }
    if (tache === "commentaires") return rep(200, { nouveaux: await releverCommentaires() });
    const corps = await req.text();
    if (corps.length > 500000) return rep(413, { erreur: "trop_long" });
    const cles = [env("META_APP_SECRET")].filter(Boolean);
    if (!await signatureValide(corps, req.headers.get("x-hub-signature-256"), cles)) return rep(401, { erreur: "signature" });
    await note({ dernier_recu: new Date().toISOString() });
    for (const e of evenements(JSON.parse(corps))) await suivre(e);
    return rep(200, { ok: true });
  } catch (err) {
    console.error(String((err as Error).message));
    return rep(500, { erreur: "serveur" });
  }
});
