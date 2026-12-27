// Lecture d'une étiquette nutritionnelle par photo (Leni 30/11 : quand le code-barres ne donne rien, comme Fitbrothers).
// L'élève connecté envoie une photo (base64), Claude lit le tableau ou le texte, renvoie les valeurs POUR 100 g.
// Clé : secret ANTHROPIC_API_KEY (Supabase › Edge Functions › Secrets), jamais dans le dépôt. Plafond : 40 photos par personne et par jour.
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
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Content-Type": "application/json" };
const rep = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: CORS });
const CLES = "kcal, p (protéines g), g (glucides g), l (lipides g), ags (acides gras saturés g), su (sucres g), fib (fibres totales g), fsol (fibres solubles g), fins (fibres insolubles g), sel (sel g), mono, poly, o3, o6, o9 (g), chol (mg), vA (µg), vD (µg), vE (mg), vK (µg), vC (mg), b1, b2, b3, b6 (mg), b9 (µg), b12 (µg), ca, fe, mg, zn, k, ph (mg), se (µg), io (µg)";
const CONSIGNE = `Tu lis la photo d'une étiquette alimentaire (tableau nutritionnel ou texte, souvent en français, néerlandais ou anglais).
Réponds UNIQUEMENT par un objet JSON, sans texte autour : {"nom": "...", "marque": "...", "portion": nombre de grammes d'une portion ou null, "v": {...}, "sur": "100g" ou "portion", "sur_g": grammes de la colonne lue}
Dans "v", mets seulement les valeurs lisibles sur l'étiquette, avec ces clés et ces unités : ${CLES}.
Lis de préférence la colonne pour 100 g (ou 100 ml). Si seule la colonne par portion existe, lis-la et mets "sur":"portion" et "sur_g" = la portion en g.
Énergie : prends les kcal, pas les kJ. « dont saturés » = ags, « dont sucres » = su. Convertis les vitamines et minéraux dans l'unité demandée.
Si la photo n'est pas une étiquette lisible, réponds {"erreur": "illisible"}. N'invente aucune valeur.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return rep({});
  const cle = Deno.env.get("ANTHROPIC_API_KEY");
  if (!cle) return rep({ erreur: "cle_absente" }, 503);
  const jeton = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const u = (await sb.auth.getUser(jeton)).data.user;
  if (!u?.email) return rep({ erreur: "non connecté" }, 401);
  const email = u.email.toLowerCase();
  // Audit 01/12 : réservé aux élèves actifs et aux coachs (une personne connectée sans être élève ne consomme pas l'IA)
  const [{ data: el }, { data: co }, { data: ac }] = await Promise.all([
    sb.from("eleves").select("email").eq("email", email).eq("actif", true).maybeSingle(),
    sb.from("coachs").select("email").eq("email", email).maybeSingle(),
    sb.from("consentements").select("accepte,version").eq("email", email).eq("objet", "ia_repas").order("cree_le", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!el && !co) return rep({ erreur: "réservé aux élèves" }, 403);
  // v523 : la photo ne part qu'avec l'accord qui parle aussi des étiquettes (version 3)
  if (!ac?.accepte || (ac.version || 1) < 3) return rep({ erreur: "accord" }, 403);
  const depuis = new Date(Date.now() - 864e5).toISOString();
  const { count } = await sb.from("ia_log").select("id", { count: "exact", head: true }).eq("email", email).eq("quoi", "etiquette").gte("cree_le", depuis);
  if ((count || 0) >= 40) return rep({ erreur: "plafond" }, 429);
  const corps = await req.json().catch(() => ({}));
  const img = String(corps.image || "").replace(/^data:image\/\w+;base64,/, "");
  const type = /^image\/(jpeg|png|webp)$/.test(corps.type) ? corps.type : "image/jpeg";
  if (img.length < 1000 || img.length > 7_000_000) return rep({ erreur: "image" }, 400);
  await sb.from("ia_log").insert({ email, quoi: "etiquette" });
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": cle, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 800, messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: type, data: img } }, { type: "text", text: CONSIGNE } ] }] }),
  });
  if (!r.ok) { console.log("anthropic", r.status, (await r.text()).slice(0, 300)); return rep({ erreur: "ia" }, 502); }
  const d = await r.json();
  const txt = (d.content || []).map((c: { text?: string }) => c.text || "").join("");
  const m = txt.match(/\{[\s\S]*\}/);
  if (!m) return rep({ erreur: "illisible" });
  try {
    const o = JSON.parse(m[0]);
    if (o.erreur) return rep({ erreur: "illisible" });
    const v = o.v || {}, f = o.sur === "portion" && +o.sur_g > 0 ? 100 / +o.sur_g : 1, out: Record<string, number> = {};
    for (const k of Object.keys(v)) { const x = +v[k]; if (isFinite(x) && x >= 0) out[k] = Math.round(x * f * 1000) / 1000; }
    if (!(out.kcal >= 0) && out.p == null) return rep({ erreur: "illisible" });
    return rep({ ok: true, nom: String(o.nom || "").slice(0, 80), marque: String(o.marque || "").slice(0, 60), portion: +o.portion || null, v: out });
  } catch { return rep({ erreur: "illisible" }); }
});
