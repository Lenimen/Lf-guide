// Résumé du retour vidéo de Leni (demande du 18/12, voie choisie le 22/12) : la voix du coach est transcrite par OpenAI, puis le texte est résumé par Claude.
// Le résumé revient dans la case écrite du bilan, que Leni corrige avant « Envoyer le retour » ; les missions sont seulement PROPOSÉES, jamais créées ici.
// GARDE-FOUS : réservé au coach ; ne fait rien tant que le secret RESUME_RETOUR_ACTIF n'est pas « oui » (accord version 5 des élèves + compte OpenAI) ;
// ni le son, ni le texte, ni le résumé ne sont enregistrés ou écrits dans les journaux ; seule l'audio est envoyée (jamais l'image, le nom de famille ni l'e-mail de l'élève).
// Clés : secrets OPENAI_API_KEY et ANTHROPIC_API_KEY.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

function cleService(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default;
    if (k) return k;
  } catch { /* format inattendu : ancienne clé */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}

const sb = createClient(Deno.env.get("SUPABASE_URL")!, cleService());
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info, x-sonde, x-eleve, x-prenom", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const rep = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: CORS });
const MAX_OCTETS = 24 * 1024 * 1024; // OpenAI accepte 25 Mo par fichier
const PLAFOND_JOUR = 30;
const VERSION_ACCORD_MIN = 5; // accord santé version 5 = celui qui cite OpenAI et Anthropic pour les retours vidéo

const consigne = (prenom: string) => `Tu résumes le retour vidéo qu'un coach de musculation (Leni) vient d'enregistrer pour son élève${prenom ? ` ${prenom.slice(0, 40)}` : ""}. Tu as la transcription brute.
Écris le résumé À LA PLACE de Leni, en le tutoyant : « tu », phrases courtes, naturel, sans emojis, sans titre, sans formule de salutation. Le résumé fait 1 200 caractères au plus. Garde les consignes précises (exercices, charges, séries, rythme, repas), rien d'inventé, aucun chiffre qui ne soit pas dans la transcription.
Réponds UNIQUEMENT par un objet JSON, sans texte autour :
{"resume": "le texte du résumé", "missions": ["une action concrète que Leni demande à l'élève, à la forme impérative"], "a_verifier": ["passage douteux ou chiffre à relire avant l'envoi"]}
missions : seulement ce que Leni demande clairement de faire (ex. « Filme ton tirage vertical la semaine prochaine »), 6 au plus, liste vide sinon. a_verifier : noms d'exercices, chiffres ou passages santé mal entendus, liste vide sinon.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return rep({});
  // Sonde : l'app demande seulement « actif ou non » pour montrer ou cacher le bouton. Ne lit rien, n'envoie rien.
  if (req.headers.get("x-sonde")) return rep({ actif: Deno.env.get("RESUME_RETOUR_ACTIF") === "oui" });
  if (Deno.env.get("RESUME_RETOUR_ACTIF") !== "oui") return rep({ erreur: "desactive" }, 503);
  const cleO = Deno.env.get("OPENAI_API_KEY"), cleA = Deno.env.get("ANTHROPIC_API_KEY");
  if (!cleO || !cleA) return rep({ erreur: "cle_absente" }, 503);
  const jeton = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  const u = (await sb.auth.getUser(jeton)).data.user;
  if (!u?.email) return rep({ erreur: "non connecté" }, 401);
  const email = u.email.toLowerCase();
  const { data: co } = await sb.from("coachs").select("email").eq("email", email).maybeSingle();
  if (!co) return rep({ erreur: "réservé au coach" }, 403);
  // L'élève doit avoir accepté l'accord santé v5 : sinon rien n'est envoyé, même si l'interrupteur est ouvert. Son e-mail ne sert qu'à cette vérification, il n'est jamais envoyé aux prestataires.
  const eleve = (req.headers.get("x-eleve") || "").toLowerCase().trim();
  if (!eleve) return rep({ erreur: "eleve" }, 400);
  const [{ data: el }, { data: ac }, { data: ia }] = await Promise.all([
    sb.from("eleves").select("email").eq("email", eleve).eq("actif", true).maybeSingle(),
    sb.from("consentements").select("accepte,version").eq("email", eleve).eq("objet", "sante").order("cree_le", { ascending: false }).limit(1).maybeSingle(),
    sb.from("consentements").select("accepte").eq("email", eleve).eq("objet", "ia_retour").order("cree_le", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!el) return rep({ erreur: "eleve" }, 404);
  // Deux accords : la santé en version 5 ET l'accord propre à cet usage de l'IA (objet « ia_retour », comme « ia_repas »).
  if (!ac?.accepte || (ac.version || 0) < VERSION_ACCORD_MIN || !ia?.accepte) return rep({ erreur: "accord" }, 403);
  const depuis = new Date(Date.now() - 864e5).toISOString();
  const { count } = await sb.from("ia_log").select("id", { count: "exact", head: true }).eq("email", email).eq("quoi", "resume_retour").gte("cree_le", depuis);
  if ((count || 0) >= PLAFOND_JOUR) return rep({ erreur: "plafond" }, 429);
  const ct = req.headers.get("content-type") || "";
  if (!/^(audio|video)\/(mp4|webm|mpeg|x-m4a|m4a|wav|ogg)/.test(ct)) return rep({ erreur: "format" }, 415);
  const son = await req.arrayBuffer();
  if (son.byteLength < 2000 || son.byteLength > MAX_OCTETS) return rep({ erreur: "taille" }, 400);
  const prenom = (req.headers.get("x-prenom") ? decodeURIComponent(req.headers.get("x-prenom")!) : "").replace(/[^\p{L}\- ]/gu, "");
  await sb.from("ia_log").insert({ email, quoi: "resume_retour" });
  const ext = /webm/.test(ct) ? "webm" : /wav/.test(ct) ? "wav" : /ogg/.test(ct) ? "ogg" : /mpeg/.test(ct) ? "mp3" : "mp4";
  const f = new FormData();
  f.append("file", new Blob([son], { type: ct.split(";")[0] }), `retour.${ext}`);
  f.append("model", "gpt-4o-mini-transcribe");
  f.append("language", "fr");
  f.append("response_format", "json");
  const t = await fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: `Bearer ${cleO}` }, body: f });
  if (!t.ok) { console.log("openai", t.status); return rep({ erreur: "transcription" }, 502); }
  const texte = String((await t.json()).text || "").trim();
  if (texte.length < 20) return rep({ erreur: "vide" });
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": cleA, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-5-5", max_tokens: 6000, system: consigne(prenom), messages: [{ role: "user", content: `Transcription :\n${texte.slice(0, 30000)}` }] }),
  });
  if (!r.ok) { console.log("anthropic", r.status); return rep({ erreur: "ia" }, 502); }
  const d = await r.json();
  if (d.stop_reason === "max_tokens") { console.log("anthropic coupé"); return rep({ erreur: "illisible" }); }
  const m = (d.content || []).map((c: { text?: string }) => c.text || "").join("").match(/\{[\s\S]*\}/);
  if (!m) return rep({ erreur: "illisible" });
  try {
    const o = JSON.parse(m[0]);
    const liste = (a: unknown, n: number, l: number) => Array.isArray(a) ? a.slice(0, n).map((x) => String(x).slice(0, l)).filter(Boolean) : [];
    const resume = String(o.resume || "").trim().slice(0, 1450);
    if (!resume) return rep({ erreur: "illisible" });
    return rep({ ok: true, resume, missions: liste(o.missions, 6, 160), a_verifier: liste(o.a_verifier, 10, 200) });
  } catch { return rep({ erreur: "illisible" }); }
});
