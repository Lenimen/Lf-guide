// Notifications push de l'app LF Coaching.
// Depuis le 28/11 (Leni) : plus de limite à une par jour à heure fixe. Chaque notification part tout de suite, s'il y a une vraie raison.
// - mode "notif" (déclencheur de la table notifs) : envoie cette notification tout de suite, selon les réglages de la personne
//   (fréquence "jour" = dès qu'il y a une raison ; "semaine" = résumé hebdo par le cron ; "app" = jamais sur le téléphone ; type coupé = rien).
// - mode "message" (déclencheur de la table messages) : notification immédiate au destinataire.
//   Depuis le 19/12 (Leni) : titre = qui écrit, texte = le message en entier (« Message vocal » / « Photo » sinon).
//   Sans corps.texte (anciens appels), titre seulement.
// - mode "cron" (pg_cron quotidien) : filet de sécurité (ce qui n'est pas parti) + résumé hebdomadaire pour la fréquence "semaine".
// - mode "test" (page Paramètres, jeton de l'utilisateur connecté) : notification test.
// Deux adresses par personne : reglages.push (app web) et reglages.push_ios (app iPhone, voir apple.ts). Chaque envoi part vers celles qui existent.
// Les clés VAPID sont dans le coffre Supabase (vault), lues par la fonction lf_secrets() réservée au service.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";
import { envoyerApple } from "./apple.ts";
import webpush from "npm:web-push@3.6.7";

// Clé du service : la nouvelle clé secrète Supabase si elle existe, sinon l'ancienne (les anciennes clés s'arrêtent un jour).
function cleService(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    if (k) return k;
  } catch { /* format inattendu : ancienne clé */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}

const sb = createClient(Deno.env.get("SUPABASE_URL")!, cleService());
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-lf-cle", "Content-Type": "application/json" };
const rep = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: CORS });

async function envoyerWeb(email: string, sub: unknown, charge: Record<string, unknown>) {
  try {
    await webpush.sendNotification(sub as webpush.PushSubscription, JSON.stringify(charge), { TTL: 86400 });
    return true;
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode;
    if (code === 404 || code === 410) await sb.from("reglages").update({ push: null }).eq("email", email); // abonnement expiré
    console.log("push refusé", email.replace(/(.).*@/, "$1…@"), code);
    return false;
  }
}

type Adresses = { push?: unknown; push_ios?: { jeton?: string } | null };
// chargeIos : ce que voit l'iPhone si c'est différent (Apple lit ces notifications, celles du web sont chiffrées de bout en bout).
async function envoyer(email: string, r: Adresses, charge: Record<string, unknown>, chargeIos = charge) {
  const jeton = r.push_ios?.jeton;
  const [web, ios] = await Promise.all([
    r.push ? envoyerWeb(email, r.push, charge) : false,
    jeton ? envoyerApple(jeton, chargeIos as { titre: string; texte: string; lien: string }) : null,
  ]);
  // iPhone désinscrit : on oublie son adresse, sauf s'il vient d'en donner une nouvelle
  if (ios === "partie") await sb.from("reglages").update({ push_ios: null }).eq("email", email).eq("push_ios->>jeton", jeton!);
  return web || ios === "ok";
}
const joignable = (r: Adresses | null): r is Adresses => !!(r?.push || r?.push_ios?.jeton);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return rep({});
  const s = (await sb.rpc("lf_secrets")).data as Record<string, string> | null;
  if (!s?.lf_vapid_prive) return rep({ erreur: "clés absentes" }, 500);
  webpush.setVapidDetails(s.lf_vapid_sujet, s.lf_vapid_public, s.lf_vapid_prive);
  const corps = await req.json().catch(() => ({}));

  if (corps.mode === "test") {
    const jeton = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
    const u = (await sb.auth.getUser(jeton)).data.user;
    if (!u?.email) return rep({ erreur: "non connecté" }, 401);
    const r = (await sb.from("reglages").select("push,push_ios").eq("email", u.email.toLowerCase()).maybeSingle()).data;
    if (r && corps.ios) r.push = null; // demandé depuis l'app iPhone : le test ne part que là
    if (!joignable(r)) return rep({ ok: false, raison: "pas d'abonnement" });
    const ok = await envoyer(u.email.toLowerCase(), r, { titre: "LF Coaching", texte: "C'est bon, les notifications marchent sur ce téléphone.", lien: "#notifs" });
    return rep({ ok });
  }

  if (req.headers.get("x-lf-cle") !== s.lf_cron_cle) return rep({ erreur: "refusé" }, 403);

  // Contrôle de la clé Apple : une adresse inventée. Si Apple répond qu'elle n'existe pas, c'est que la clé est bonne.
  if (corps.mode === "cle-apple") return rep({ ok: await envoyerApple("0".repeat(64), { titre: "LF Coaching", texte: "Essai", lien: "#notifs" }) === "partie" });

  if (corps.mode === "message") {
    const email = String(corps.email || "").toLowerCase();
    const r = (await sb.from("reglages").select("push,push_ios,types,frequence").eq("email", email).maybeSingle()).data;
    if (!joignable(r) || r.frequence === "app" || (r.types || {}).leni === false) return rep({ ok: false, raison: "coupé" });
    const lien = String(corps.lien || "#messages");
    // Taille d'une charge push limitée (~4 Ko) : texte coupé à 1500 caractères.
    let texte = corps.texte == null ? "" : String(corps.texte).trim();
    if (texte.length > 1500) texte = texte.slice(0, 1497) + "…";
    const charge = texte
      ? { titre: String(corps.titre || "LF Coaching"), texte, lien }
      : { titre: "LF Coaching", texte: String(corps.titre || "Nouveau message"), lien };
    const ok = await envoyer(email, r, charge, texte ? { ...charge, texte: "Nouveau message, ouvre l'app pour le lire" } : charge);
    return rep({ ok });
  }

  if (corps.mode === "notif") {
    const n = (await sb.from("notifs").select("id,email,type,titre,lien,push_le,lue_le").eq("id", corps.id).maybeSingle()).data;
    if (!n || n.push_le || n.lue_le) return rep({ ok: false, raison: "rien à envoyer" });
    const r = (await sb.from("reglages").select("push,push_ios,types,frequence").eq("email", n.email).maybeSingle()).data;
    if (!joignable(r) || (r.frequence && r.frequence !== "jour") || (r.types || {})[n.type] === false) return rep({ ok: false, raison: "coupé ou résumé hebdo" });
    const ok = await envoyer(n.email, r, { titre: "LF Coaching", texte: n.titre, lien: n.lien || "#notifs" });
    if (ok) await sb.from("notifs").update({ push_le: new Date().toISOString() }).eq("id", n.id);
    return rep({ ok });
  }

  // cron : filet de sécurité + résumé hebdomadaire
  const depuis = new Date(Date.now() - 7 * 864e5).toISOString();
  const [{ data: notifs }, { data: regs }] = await Promise.all([
    sb.from("notifs").select("id,email,type,titre,lien,push_le,lue_le,cree_le").gte("cree_le", depuis),
    sb.from("reglages").select("email,types,frequence,push,push_ios").or("push.not.is.null,push_ios.not.is.null"),
  ]);
  let envoyes = 0;
  for (const r of regs || []) {
    if (r.frequence === "app") continue;
    const siens = (notifs || []).filter((n) => n.email === r.email);
    if (r.frequence === "semaine") {
      const dernier = Math.max(0, ...siens.filter((n) => n.push_le).map((n) => Date.parse(n.push_le)));
      if (Date.now() - dernier < 6.5 * 24 * 36e5) continue;
    }
    const a = siens.filter((n) => !n.push_le && !n.lue_le && (r.types || {})[n.type] !== false);
    if (!a.length) continue;
    const texte = a.length === 1 ? a[0].titre : a.length + " nouveautés : " + a.slice(0, 3).map((n) => n.titre).join(" · ") + (a.length > 3 ? "…" : "");
    const ok = await envoyer(r.email, r, { titre: "LF Coaching", texte, lien: a.length === 1 && a[0].lien ? a[0].lien : "#notifs" });
    if (ok) { envoyes++; await sb.from("notifs").update({ push_le: new Date().toISOString() }).in("id", a.map((n) => n.id)); }
  }
  return rep({ ok: true, envoyes });
});
