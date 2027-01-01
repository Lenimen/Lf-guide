// Porte du Mac de Leni pour mesurer des vidéos d'exécution. Le Mac vient chercher ; il dépose une boîte chiffrée que cette fonction ne lit pas.
// Même clé d'accès que ia-mac (en-tête x-lf-mac, le serveur n'en garde que l'empreinte).
// Leni seul pour l'essai. Ouvrir aux élèves = vérifier à chaque passage ET avant chaque dépôt : majeur, dernier accord santé = oui,
// dernier execution_mac v1 = oui ; ne donner au Mac ni nom ni e-mail (conditions du fil RGPD).
const PERMIS = ["leni@thelfmethod.com"];
const rep = (s: number, o: unknown) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const sha = async (t: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const egal = (a: string, b: string) => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i % (b.length || 1)); return d === 0; };
const env = (n: string) => Deno.env.get(n)!;
const appel = async (chemin: string, o: RequestInit = {}, prefer = "return=representation") => {
  const k = env("SUPABASE_SERVICE_ROLE_KEY");
  const r = await fetch(env("SUPABASE_URL") + chemin, { ...o, signal: AbortSignal.timeout(8000), headers: { "Content-Type": "application/json", apikey: k, Authorization: "Bearer " + k, Prefer: prefer } });
  if (!r.ok) throw new Error("base");
  return await r.json();
};
// les vidéos de posing ne sont pas des séries ; le chemin doit être dans le dossier de la personne
const aMesurer = (x: { email: string; exercice?: string; video_url?: string }) =>
  PERMIS.includes(x.email) && !/^posing/i.test(x.exercice || "") && typeof x.video_url === "string" &&
  /^[^/?#]+\/execution\/[\w.-]+\.(mp4|mov|webm)$/i.test(x.video_url) && x.video_url.split("/")[0] === x.email;
Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return rep(405, { erreur: "methode" });
  const cle = req.headers.get("x-lf-mac") || "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(cle)) return rep(401, { erreur: "cle" });
  try {
    const [e] = await appel("/rest/v1/ia_mac_etat?id=eq.1&select=acces_empreinte");
    if (!e?.acces_empreinte) return rep(503, { erreur: "pas_relie" });
    if (!egal(await sha(cle), e.acces_empreinte)) return rep(401, { erreur: "cle" });
    let c: Record<string, unknown>;
    try { const t = await req.text(); if (t.length > 70000) return rep(413, { erreur: "trop_long" }); c = JSON.parse(t); if (!c || typeof c !== "object" || Array.isArray(c)) throw 1; } catch { return rep(400, { erreur: "json" }); }
    if (c.action === "videos") {
      const l: unknown[] = [], depuis = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10);
      for (const p of PERMIS) {
        const q = `email=eq.${encodeURIComponent(p)}`;
        const deja = new Set((await appel(`/rest/v1/mesures_video?${q}&select=execution_id`)).map((m: { execution_id: number }) => m.execution_id));
        for (const x of await appel(`/rest/v1/executions?${q}&cree_le=gte.${depuis}&select=id,email,exercice,video_url&order=cree_le.desc&limit=30`)) {
          if (deja.has(x.id) || !aMesurer(x)) continue;
          const s = await appel(`/storage/v1/object/sign/bilan-photos/${x.video_url.split("/").map(encodeURIComponent).join("/")}`, { method: "POST", body: JSON.stringify({ expiresIn: 900 }) });
          l.push({ id: x.id, exercice: x.exercice, url: env("SUPABASE_URL") + "/storage/v1" + s.signedURL });
        }
      }
      return rep(200, { ok: true, videos: l });
    }
    if (c.action === "mesure") {
      const { id, boite } = c as { id: number; boite: string };
      if (!Number.isSafeInteger(id) || id < 1) return rep(400, { erreur: "champ", champ: "id" });
      if (typeof boite !== "string" || boite.length < 40 || boite.length > 60000 || !/^[A-Za-z0-9+/]+=*$/.test(boite)) return rep(400, { erreur: "champ", champ: "boite" });
      const [x] = await appel(`/rest/v1/executions?id=eq.${id}&select=email,exercice,video_url`);
      if (!x || !aMesurer(x)) return rep(403, { erreur: "personne" });
      await appel("/rest/v1/mesures_video?on_conflict=execution_id", { method: "POST", body: JSON.stringify({ execution_id: id, email: x.email, boite }) }, "return=representation,resolution=merge-duplicates");
      return rep(200, { ok: true });
    }
    return rep(400, { erreur: "champ", champ: "action" });
  } catch { return rep(502, { erreur: "base" }); }
});
