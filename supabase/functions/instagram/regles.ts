// Règles sans réseau ni base : lecture des événements de Meta, choix du déclencheur, signature.
export type Declencheur = { id: number; mots: string[]; message: string; suite: string | null; reponses_publiques: string[]; priorite: number; une_fois_jours: number };
export type Evenement =
  | { type: "commentaire"; id: string; igId: string; pseudo?: string; mediaId?: string; texte: string }
  | { type: "message"; id: string; igId: string; pseudo?: string; echo: boolean; texte: string; pieces: Piece[] | null; le: string };

const simple = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

// le mot entier doit être là (« test » ne part pas sur « testament ») ; la liste arrive déjà triée par priorité
export function choisir<T extends { mots: string[] }>(texte: string, liste: T[]): T | undefined {
  const t = " " + simple(texte || "") + " ";
  return liste.find((d) => d.mots.some((m) => simple(m) && t.includes(" " + simple(m) + " ")));
}

// deno-lint-ignore no-explicit-any
export function evenements(charge: any): Evenement[] {
  const out: Evenement[] = [];
  if (charge?.object !== "instagram") return out;
  for (const entree of charge.entry || []) {
    const compte = String(entree.id);
    // deux formes chez Meta : entry.messaging[] ou entry.changes[] avec field « messages »
    const messages = [...(entree.messaging || []), ...(entree.changes || []).filter((c: { field: string }) => c.field === "messages").map((c: { value: unknown }) => c.value)];
    for (const m of messages) {
      const msg = m?.message;
      if (!msg?.mid || msg.is_deleted) continue;
      const echo = !!msg.is_echo || String(m.sender?.id) === compte;
      const autre = String(echo ? m.recipient?.id : m.sender?.id);
      const ts = Number(m.timestamp) || Date.now();
      out.push({ type: "message", id: msg.mid, igId: autre, echo, texte: msg.text || "", pieces: pieces(msg), le: new Date(ts < 1e12 ? ts * 1000 : ts).toISOString() });
    }
    for (const c of entree.changes || []) {
      const v = c.value;
      if (c.field !== "comments" || !v?.id || !v.from?.id || String(v.from.id) === compte) continue;
      out.push({ type: "commentaire", id: String(v.id), igId: String(v.from.id), pseudo: v.from.username, mediaId: v.media?.id, texte: v.text || "" });
    }
  }
  return out;
}

export async function signatureValide(corps: string, entete: string | null, cles: string[]): Promise<boolean> {
  const recu = /^sha256=([0-9a-f]{64})$/.exec(entete || "")?.[1];
  if (!recu) return false;
  for (const cle of cles) {
    const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(cle), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const s = [...new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(corps)))].map((b) => b.toString(16).padStart(2, "0")).join("");
    let d = 0;
    for (let i = 0; i < 64; i++) d |= s.charCodeAt(i) ^ recu.charCodeAt(i);
    if (d === 0) return true;
  }
  return false;
}

export type Piece = { type: string; payload: { url?: string; titre?: string; mime?: string; chemin?: string } };
// Un seul format pour le webhook et le relevé des conversations : toutes les pièces d'un message, dans l'ordre.
// deno-lint-ignore no-explicit-any
export function pieces(m: any): Piece[] | null {
  const out: Piece[] = [];
  // deno-lint-ignore no-explicit-any
  for (const a of (Array.isArray(m.attachments) ? m.attachments : m.attachments?.data || []) as any[]) {
    const mime: string | undefined = a.mime_type;
    if (a.payload) out.push({ type: a.type || "file", payload: { url: a.payload.url, titre: a.payload.title } });
    else if (a.image_data) out.push({ type: "image", payload: { url: a.image_data.url, mime } });
    else if (a.video_data) out.push({ type: mime?.startsWith("audio/") ? "audio" : "video", payload: { url: a.video_data.url, mime } });
    else if (a.generic_template) out.push({ type: "bouton", payload: { titre: a.generic_template.title, url: a.generic_template.cta?.find((c: { url?: string }) => c.url)?.url } });
    else if (a.file_url) out.push({ type: mime?.split("/")[0] === "audio" ? "audio" : mime?.split("/")[0] === "video" ? "video" : mime?.split("/")[0] === "image" ? "image" : "file", payload: { url: a.file_url, mime, titre: a.name } });
  }
  for (const x of m.shares?.data || []) if (x.link) out.push({ type: "partage", payload: { url: x.link, titre: x.name } });
  const story = m.story?.reply_to || m.story?.mention || m.reply_to?.story;
  if (story) out.push({ type: "story", payload: { url: story.link || story.url } });
  if (m.is_unsupported && !out.length) out.push({ type: "illisible", payload: {} });
  return out.length ? out : null;
}
