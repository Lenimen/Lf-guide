// Messages et commentaires Instagram de @leni_fit_ par l'API officielle de Meta, connexion unifiée (remplace Setsmart).
// GET /retour : fin de la connexion (échange du code contre le jeton). GET : vérification du webhook par Meta.
// POST signé : messages envoyés par Meta. POST ?tache=commentaires : relève les commentaires (le webhook des commentaires
// exigerait la validation de l'application par Meta). POST ?tache=reprendre : termine un branchement resté incomplet.
// POST ?tache=envois : vide la file ig_envois (que seul
// l'administrateur de la base peut remplir). Secret : META_APP_SECRET (clé secrète de l'application).
// Rien n'est envoyé en mode « ecoute ».
import { choisir, evenements, pieces, signatureValide, type Declencheur, type Evenement, type Piece } from "./regles.ts";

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
  const r = await fetch(GRAPH + chemin, { method: corps === undefined ? "GET" : "POST", signal: AbortSignal.timeout(25000), headers: { Authorization: "Bearer " + jeton, "Content-Type": "application/json" }, body: corps === undefined ? undefined : JSON.stringify(corps) });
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

// Les liens de Meta expirent : les photos, vidéos, vocaux et fichiers sont recopiés dans l'espace privé ig-medias.
async function garder(mid: string, liste: Piece[]) {
  const dossier = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(mid)))].slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  let change = false;
  for (const [i, p] of liste.entries()) {
    if (!["image", "video", "audio", "file", "story"].includes(p.type) || !/^https:\/\/[^/?#]+\.(fbcdn\.net|cdninstagram\.com|fbsbx\.com)\//.test(p.payload.url || "")) continue;
    try {
      const r = await fetch(p.payload.url!, { signal: AbortSignal.timeout(20000) });
      const mime = (r.headers.get("content-type") || p.payload.mime || "application/octet-stream").split(";")[0];
      if (!r.ok || Number(r.headers.get("content-length") || 0) > 26214400) continue;
      const chemin = `${dossier}/${i}.${(mime.split("/")[1] || "bin").replace(/[^a-z0-9]/g, "").slice(0, 5)}`;
      const envoi = await fetch(`${env("SUPABASE_URL")}/storage/v1/object/ig-medias/${chemin}`, { method: "POST", signal: AbortSignal.timeout(20000), headers: { apikey: k, Authorization: "Bearer " + k, "Content-Type": mime, "x-upsert": "true" }, body: await r.arrayBuffer() });
      if (!envoi.ok) throw new Error("stockage " + envoi.status);
      p.payload.chemin = chemin; p.payload.mime = mime; change = true;
    } catch (err) { await note({ derniere_erreur: new Date().toISOString() + " pièce jointe : " + String((err as Error).message).slice(0, 200) }); }
  }
  if (change) await base(`ig_messages?mid=eq.${q(mid)}`, { method: "PATCH", body: JSON.stringify({ pieces: liste }) }, "return=minimal");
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
  const c = await contact(e.igId, e.pseudo);
  if (!await neuf("ig_messages", "mid", { mid: e.id, ig_id: e.igId, sens: e.echo ? "envoye" : "recu", texte: e.texte, pieces: e.pieces, le: e.le })) return;
  if (e.pieces) await garder(e.id, e.pieces);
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
  const d = await graph(`/${r.compte_ig}/media?limit=25&fields=id,comments_count`);
  const depuis = Date.parse(r.commentaires_depuis);
  const vus: Record<string, number> = r.compteurs || {}, compteurs: Record<string, number> = {};
  const nouveaux: Evenement[] = [];
  // on ne lit que les publications dont le nombre de commentaires a bougé ; demandés un par un à Meta, car la liste
  // glissée dans la réponse des publications en oublie
  // deno-lint-ignore no-explicit-any
  await Promise.all((d.data || []).map(async (media: any) => {
    compteurs[media.id] = media.comments_count;
    if (!media.comments_count || vus[media.id] === media.comments_count) return;
    const liste = await graph(`/${media.id}/comments?limit=50&fields=id,text,timestamp,username,from`);
    for (const c of liste.data || []) {
      const pseudo = c.from?.username || c.username;
      const igId = String(c.from?.id || "");
      if (!igId || pseudo === COMPTE || igId === r.compte_ig || Date.parse(c.timestamp) < depuis) continue;
      nouveaux.push({ type: "commentaire", id: String(c.id), igId, pseudo, mediaId: String(media.id), texte: c.text || "" });
    }
  }));
  for (const e of nouveaux) await suivre(e);
  await note({ dernier_releve: new Date().toISOString(), compteurs });
  return nouveaux.length;
}
// En accès standard, Meta n'envoie pas les messages de tout le monde au webhook : on relève aussi les conversations.
async function releverMessages() {
  const r = await reglages();
  if (!r.compte_ig || !r.commentaires_depuis) return 0;
  const d = await graph(`/${r.compte_ig}/conversations?platform=instagram&limit=15&fields=updated_time,messages.limit(5){id,created_time,from,to,message,attachments,shares,story,is_unsupported}`);
  const depuis = Date.parse(r.commentaires_depuis);
  const nouveaux: (Evenement & { type: "message" })[] = [];
  for (const conv of d.data || []) {
    for (const m of conv.messages?.data || []) {
      if (!m.id || Date.parse(m.created_time) < depuis) continue;
      const echo = m.from?.username === COMPTE || String(m.from?.id) === r.compte_ig;
      const autre = echo ? m.to?.data?.[0] : m.from;
      if (!autre?.id) continue;
      let lu = pieces(m);
      // Meta dit « non pris en charge » pour un groupe de photos dans la liste, mais le donne message par message
      if (m.is_unsupported && (!lu || lu[0].type === "illisible")) {
        const [deja] = await base(`ig_messages?mid=eq.${q(String(m.id))}&select=pieces`);
        const illisible = deja?.pieces?.[0]?.type === "illisible";
        if (!deja || (illisible && Date.now() - Date.parse(m.created_time) < 36e5)) {
          try { lu = pieces({ ...m, ...(await graph(`/${q(String(m.id))}?fields=attachments,shares,story`)) }); } catch { /* reste illisible */ }
          if (deja && lu && lu[0].type !== "illisible") {
            await base(`ig_messages?mid=eq.${q(String(m.id))}`, { method: "PATCH", body: JSON.stringify({ pieces: lu }) }, "return=minimal");
            await garder(String(m.id), lu);
          }
        } else lu = deja.pieces;
      }
      nouveaux.push({ type: "message", id: String(m.id), igId: String(autre.id), pseudo: autre.username, echo, texte: m.message || "", pieces: lu, le: new Date(m.created_time).toISOString() });
    }
  }
  nouveaux.sort((a, b) => a.le.localeCompare(b.le));
  for (const e of nouveaux) await suivre(e);
  return nouveaux.length;
}
// Diagnostic sans aucun contenu : ce que Meta laisse lire (des nombres et des heures).
async function etat() {
  const r = await reglages();
  const lire = async (f: () => Promise<unknown>) => { try { return await f(); } catch (err) { return { refus: String((err as Error).message).slice(0, 200) }; } };
  return {
    publications: await lire(async () => {
      const d = await graph(`/${r.compte_ig}/media?limit=25&fields=id,timestamp,comments_count,permalink`);
      // deno-lint-ignore no-explicit-any
      return await Promise.all((d.data || []).filter((m: any) => m.comments_count > 0).map(async (m: any) => {
        const c = await graph(`/${m.id}/comments?limit=50&fields=id,timestamp,username,from,text,replies.limit(50){timestamp,username}`);
        // deno-lint-ignore no-explicit-any
        const tous = (c.data || []).flatMap((x: any) => [x, ...(x.replies?.data || [])]);
        // deno-lint-ignore no-explicit-any
        const essai = tous.filter((x: any) => x.username === "lf__coaching").map((x: any) => x.timestamp).sort().pop();
        // présence des champs seulement, jamais leur contenu
        // deno-lint-ignore no-explicit-any
        const recents = (c.data || []).filter((x: any) => Date.parse(x.timestamp) > Date.now() - 36e5).map((x: any) => ({ le: x.timestamp, from: !!x.from?.id, pseudo: !!(x.from?.username || x.username), texte: !!x.text, essai: (x.from?.username || x.username) === "lf__coaching", moi: (x.from?.username || x.username) === COMPTE || String(x.from?.id) === r.compte_ig }));
        return { recents, lien: m.permalink, annonces: m.comments_count, directs: c.data?.length || 0, avec_reponses: tous.length, suite: !!c.paging?.next, essai };
      }));
    }),
    // deno-lint-ignore no-explicit-any
    conversations: await lire(async () => ((await graph(`/${r.compte_ig}/conversations?platform=instagram&limit=3&fields=updated_time`)).data || []).map((c: any) => c.updated_time)),
    // noms des champs des pièces jointes, sans aucune valeur
    pieces: await lire(async () => {
      const d = await graph(`/${r.compte_ig}/conversations?platform=instagram&limit=15&fields=messages.limit(15){attachments,shares,story,is_unsupported}`);
      const vu: Record<string, number> = {};
      const parcourir = (v: unknown, chemin: string) => {
        if (Array.isArray(v)) v.forEach((x) => parcourir(x, chemin + "[]"));
        else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) parcourir(x, chemin + "." + k);
        else { const cle = chemin + (chemin.endsWith(".mime_type") ? "=" + v : ""); vu[cle] = (vu[cle] || 0) + 1; }
      };
      // deno-lint-ignore no-explicit-any
      for (const c of d.data || []) for (const m of (c as any).messages?.data || []) { const { id: _i, ...reste } = m; parcourir(reste, "m"); }
      return vu;
    }),
    // forme brute des derniers messages du compte d'essai (textes et adresses masqués)
    essai: await lire(async () => {
      const d = await graph(`/${r.compte_ig}/conversations?platform=instagram&limit=5&fields=messages.limit(8){id,created_time,from,message,attachments,shares,story,is_unsupported}`);
      const masquer = (v: unknown, k = ""): unknown => Array.isArray(v) ? v.map((x) => masquer(x, k)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([c, x]) => [c, masquer(x, c)]))
        : typeof v === "string" && !["mime_type", "created_time", "type"].includes(k) ? (/^https:/.test(v) ? "adresse " + v.split("/")[2] : "texte") : v;
      // deno-lint-ignore no-explicit-any
      const m = (d.data || []).flatMap((c: any) => c.messages?.data || []).filter((x: any) => x.from?.username === "lf__coaching" && Date.parse(x.created_time) > Date.now() - 36e5);
      return await Promise.all(m.map(async (x: { id: string }) => {
        const { id, from: _f, ...liste } = x as Record<string, unknown>;
        const seul: Record<string, unknown> = {};
        for (const champ of ["attachments", "shares", "story"]) {
          try { const { id: _i, ...v } = await graph(`/${id}?fields=${champ}`); Object.assign(seul, v); }
          catch (err) { seul[champ] = "refus " + String((err as Error).message).slice(0, 120); }
        }
        return { liste: masquer(liste), seul: masquer(seul) };
      }));
    }),
    abonnement: await lire(async () => (await graph(`/${r.compte_ig}/subscribed_apps`)).data),
  };
}
async function suivre(e: Evenement) {
  try { await traiter(e); }
  catch (err) { await note({ derniere_erreur: new Date().toISOString() + " " + String((err as Error).message).slice(0, 300) }); }
}
// Réponse lue par Leni dans son navigateur. Toujours en texte et en 200 : Supabase force le HTML en texte, et propose
// en téléchargement les images SVG, ce que Chrome affiche comme « Ce site est inaccessible ».
const page = (titre: string, texte: string) => new Response(`\n   ${titre.toUpperCase()}\n\n   ${texte}\n`, { status: 200, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
// Les comptes Instagram que Meta a réellement partagés. Le détail est gardé (sans jeton) pour comprendre un échec.
async function trouverCompte(jeton: string, cle: string) {
  const trace: string[] = [];
  const essai = async (quoi: string, f: () => Promise<unknown>) => { try { return await f(); } catch (err) { trace.push(quoi + " : " + String((err as Error).message).slice(0, 80)); return null; } };
  // deno-lint-ignore no-explicit-any
  const info: any = await essai("debug_token", () => appel(`/debug_token?input_token=${q(jeton)}`, `${APP_ID}|${cle}`));
  const droits: { scope: string; target_ids?: string[] }[] = info?.data?.granular_scopes || [];
  trace.push("droits " + (droits.map((g) => g.scope + "=" + (g.target_ids || []).join("+")).join(", ") || "aucun"));
  const ids = new Set<string>(droits.filter((g) => g.scope.startsWith("instagram_")).flatMap((g) => g.target_ids || []));
  // sans liste de comptes dans les droits : demander au portefeuille choisi
  if (!ids.size) {
    // les comptes affectés à l'utilisateur système qui porte le jeton
    // deno-lint-ignore no-explicit-any
    const affectes: any = await essai("assigned_instagram_accounts", () => appel("/me/assigned_instagram_accounts?fields=id,username", jeton));
    for (const x of affectes?.data || []) ids.add(String(x.id));
    trace.push("affectés " + (affectes?.data?.length ?? "?"));
    // deno-lint-ignore no-explicit-any
    const moi: any = await essai("me", () => appel("/me?fields=client_business_id", jeton));
    for (const lien of moi?.client_business_id ? ["instagram_accounts", "owned_instagram_accounts"] : []) {
      // deno-lint-ignore no-explicit-any
      const d: any = await essai(lien, () => appel(`/${moi.client_business_id}/${lien}?fields=id,username`, jeton));
      for (const x of d?.data || []) ids.add(String(x.id));
    }
    if (moi?.client_business_id) trace.push("portefeuille " + moi.client_business_id);
  }
  for (const id of ids) {
    // deno-lint-ignore no-explicit-any
    const c: any = await essai(id, () => appel(`/${q(id)}?fields=username`, jeton));
    if (c?.username) trace.push(id + " = @" + c.username);
    if (c?.username === COMPTE) return { compte: id, trace: trace.join(" ; ") };
  }
  return { compte: "", trace: trace.join(" ; ") };
}
// Le jeton est gardé même si le compte n'est pas reconnu : ?tache=reprendre réessaie sans redemander Leni.
async function finir(jeton: string, cle: string): Promise<"ok" | "compte" | "abonnement"> {
  const r = await reglages();
  await base("ig_jeton?on_conflict=id", { method: "POST", body: JSON.stringify({ id: 1, jeton, origine: "connexion", renouvele_le: new Date().toISOString() }) }, "resolution=merge-duplicates,return=minimal");
  const { compte, trace } = await trouverCompte(jeton, cle);
  if (!compte) {
    await note({ derniere_erreur: new Date().toISOString() + " compte non trouvé : " + trace.slice(0, 900) });
    return "compte";
  }
  await note({ compte_ig: compte, commentaires_depuis: r.commentaires_depuis || new Date().toISOString(), derniere_erreur: null });
  try { await appel(`/${compte}/subscribed_apps?subscribed_fields=messages`, jeton, {}); }
  catch (err) {
    await note({ derniere_erreur: new Date().toISOString() + " abonnement : " + String((err as Error).message).slice(0, 250) });
    return "abonnement";
  }
  return "ok";
}
const FINS = {
  ok: ["C'est branché", `Le compte @${COMPTE} est relié. Tu peux fermer cette page.`],
  compte: ["Autorisation reçue", "Claude termine le branchement, tu n'as rien à refaire."],
  abonnement: ["Compte relié", "Il reste un réglage que Claude va faire, tu n'as rien à refaire."],
};
// Fin de la connexion unifiée : Leni autorise chez Meta, Meta le renvoie ici avec un code à usage unique.
async function retour(url: URL) {
  const r = await reglages();
  if (url.searchParams.get("state") !== r.verification) return page("Lien non reconnu", "Reprends le lien de connexion d'origine.");
  const code = url.searchParams.get("code");
  const cle = env("META_APP_SECRET");
  if (!code) return page("Connexion annulée", "Meta n'a pas donné de code. Reprends le lien de connexion.");
  if (!cle) return page("Il manque la clé", "La clé secrète META_APP_SECRET n'est pas dans Supabase.");
  const adresse = env("SUPABASE_URL") + "/functions/v1/instagram/retour";
  const t = await (await fetch(`${GRAPH}/oauth/access_token?client_id=${APP_ID}&client_secret=${q(cle)}&redirect_uri=${q(adresse)}&code=${q(code)}`, { signal: AbortSignal.timeout(8000) })).json();
  if (!t.access_token) {
    // page rechargée : le code a déjà servi, on redit ce qui s'est passé sans effacer la trace
    if (String(t.error?.message).includes("has been used")) return page(...(r.compte_ig ? FINS.ok : FINS.compte) as [string, string]);
    await note({ derniere_erreur: new Date().toISOString() + " code refusé : " + String(t.error?.message).slice(0, 250) });
    return page("Meta a refusé", "Envoie une photo de cet écran à Claude. Raison : " + (t.error?.message || "inconnue"));
  }
  return page(...FINS[await finir(t.access_token, cle)] as [string, string]);
}
async function reprendre() {
  const [j] = await base("ig_jeton?id=eq.1");
  if (!j) return { fin: "aucun jeton" };
  return { fin: await finir(j.jeton, env("META_APP_SECRET")) };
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
    if (tache === "reprendre") return rep(200, await reprendre());
    if (tache === "etat") return rep(200, await etat());
    if (tache === "commentaires") {
      // messages d'abord ; un refus sur l'un n'empêche pas l'autre
      const lire = async (f: () => Promise<number>) => { try { return await f(); } catch (err) { await note({ derniere_erreur: new Date().toISOString() + " relevé " + f.name + " : " + String((err as Error).message).slice(0, 250) }); return -1; } };
      const messages = await lire(releverMessages);
      return rep(200, { nouveaux: await lire(releverCommentaires), messages });
    }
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
