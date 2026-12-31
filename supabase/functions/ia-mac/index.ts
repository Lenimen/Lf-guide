// v550 : porte du Mac de Leni vers ses échanges avec l'IA (table ia_mac). Le Mac vient chercher, rien n'est ouvert vers lui.
// Tout ce qui passe ici est déjà chiffré : cette fonction ne peut rien lire. Elle ne donne accès à aucune autre table.
// Clé d'accès : en-tête x-lf-mac. Le serveur n'en garde que l'empreinte, enregistrée par l'app quand Leni colle son code.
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
    return rep(400, { erreur: "champ", champ: "action" });
  } catch { return rep(502, { erreur: "base" }); }
});
