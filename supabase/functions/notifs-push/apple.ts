// Notifications de l'app iPhone, remises directement à Apple (APNs).
// Secrets de la fonction : APNS_KEY_P8 (contenu du fichier .p8, collé comme il vient) et APNS_KEY_ID (10 caractères). Sans eux, rien ne part et le web continue.
const EQUIPE = "2476L4QSCS", APP = "com.thelfmethod.coaching";
const HOTE = Deno.env.get("APNS_HOTE") || "https://api.push.apple.com";

const b64 = (o: Uint8Array) => btoa(String.fromCharCode(...o)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const texte = (o: unknown) => b64(new TextEncoder().encode(JSON.stringify(o)));

// Apple refuse un jeton de plus d'une heure, et un nouveau jeton à chaque envoi : on le garde 40 minutes.
let signe: { jeton: string; quand: number } | null = null;
async function autorisation(): Promise<string | null> {
  if (signe && Date.now() - signe.quand < 40 * 60e3) return signe.jeton;
  const id = (Deno.env.get("APNS_KEY_ID") || "").trim();
  const corps = (Deno.env.get("APNS_KEY_P8") || "").replace(/\\n/g, "").replace(/-+\s*(BEGIN|END)[A-Z ]*-+/g, "").replace(/[^A-Za-z0-9+/=]/g, "");
  if (!id || !corps) return null;
  const cle = await crypto.subtle.importKey("pkcs8", Uint8Array.from(atob(corps), (c) => c.charCodeAt(0)), { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const quand = Date.now();
  const debut = texte({ alg: "ES256", kid: id }) + "." + texte({ iss: EQUIPE, iat: Math.floor(quand / 1000) });
  const s = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cle, new TextEncoder().encode(debut));
  signe = { jeton: debut + "." + b64(new Uint8Array(s)), quand };
  return signe.jeton;
}

/** "ok", "partie" (l'iPhone n'est plus inscrit) ou "non". */
export async function envoyerApple(iphone: string, c: { titre: string; texte: string; lien: string }): Promise<"ok" | "partie" | "non"> {
  try {
    const jeton = await autorisation();
    if (!jeton) { console.log("iPhone : clé Apple absente"); return "non"; }
    const r = await fetch(`${HOTE}/3/device/${encodeURIComponent(iphone)}`, {
      method: "POST",
      headers: { authorization: "bearer " + jeton, "apns-topic": APP, "apns-push-type": "alert", "apns-priority": "10", "apns-expiration": String(Math.floor(Date.now() / 1000) + 86400) },
      body: JSON.stringify({ aps: { alert: { title: c.titre, body: c.texte }, sound: "default" }, lien: c.lien }),
      signal: AbortSignal.timeout(10000),
    });
    if (r.ok) { await r.body?.cancel(); return "ok"; }
    const raison = (await r.json().catch(() => ({}))).reason;
    console.log("iPhone refusé", r.status, raison);
    if (/ProviderToken/.test(raison || "")) signe = null;
    return r.status === 410 || raison === "BadDeviceToken" ? "partie" : "non";
  } catch (e) {
    console.log("iPhone : envoi impossible", (e as Error).message);
    return "non";
  }
}
