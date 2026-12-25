// Raccourci Apple Santé (Leni 03/12) : le Raccourci iPhone de l'élève envoie pas, sommeil, poids, fréquence cardiaque au repos, VFC et calories actives du jour avec son code personnel.
// Pas de JWT : l'authentification se fait par l'empreinte SHA-256 du code (table sante_jetons). Le code en clair n'est jamais stocké.
// 18/12 (Leni : 297 pas enregistrés pour un jeudi à 9 641) : les pas d'un jour ne font que monter, un envoi plus petit ne remplace jamais un total plus grand.
// 25/12 : une nuit sous 3 h ou au-dessus de 12 h est gardée à part (sommeil_doute), à confirmer dans l'app ; elle ne remplace jamais une valeur déjà là.
import { createClient } from 'jsr:@supabase/supabase-js@2';

// Clé du service : la nouvelle clé secrète Supabase si elle existe, sinon l'ancienne (les anciennes clés s'arrêtent un jour).
function cleService(): string {
  try {
    const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
    if (k) return k;
  } catch { /* format inattendu : ancienne clé */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
const num = (v: unknown) => { if (v === null || v === undefined || v === '') return null; const x = parseFloat(String(v).replace(',', '.').replace(/[^0-9.\-]/g, '')); return isFinite(x) ? x : null; };
// Le sommeil arrive en heures, minutes ou secondes selon le raccourci : on ramène tout en heures.
const heures = (x: number | null) => x === null ? null : x > 1440 ? x / 3600 : x > 24 ? x / 60 : x;

async function sha256(t: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
}

function aujBxl() {
  const f = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Brussels', year: 'numeric', month: '2-digit', day: '2-digit' });
  return f.format(new Date());
}
function heureBxl() {
  return new Intl.DateTimeFormat('fr-BE', { timeZone: 'Europe/Brussels', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).replace('.', ':');
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return J({ ok: false, erreur: 'POST seulement' }, 405);
  let b: Record<string, unknown> = {};
  try { b = await req.json(); } catch { return J({ ok: false, erreur: 'JSON invalide' }, 400); }
  const jeton = String(b.jeton || b.code || '').trim();
  if (jeton.length < 16) return J({ ok: false, erreur: 'Code manquant' }, 401);
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, cleService());
  const h = await sha256(jeton);
  const { data: jt } = await sb.from('sante_jetons').select('email').eq('jeton_hash', h).maybeSingle();
  if (!jt) return J({ ok: false, erreur: 'Code inconnu : refais « Connecter Apple Santé » dans l\'app' }, 401);
  const email = jt.email as string;
  let jour = String(b.jour || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(jour)) jour = aujBxl();
  const pas = num(b.pas), som = heures(num(b.sommeil_h ?? b.sommeil)), poids = num(b.poids);
  const fc = num(b.fc_repos), vfc = num(b.vfc_ms ?? b.vfc), kact = num(b.kcal_actives ?? b.calories_actives);
  const fait: string[] = [], err: string[] = [], garde: string[] = [];
  const sj: Record<string, unknown> = {};
  if (pas !== null && pas >= 0 && pas <= 150000) sj.pas = Math.round(pas);
  if (som !== null && som > 0 && som <= 24) {
    const v = Math.round(som * 10) / 10;
    if (v >= 3 && v <= 12) { sj.sommeil_h = v; sj.sommeil_doute = null; }
    else if (v > 0) sj.sommeil_doute = v;
  }
  if (fc !== null && fc >= 25 && fc <= 220) sj.fc_repos = Math.round(fc);
  if (vfc !== null && vfc > 0 && vfc <= 400) sj.vfc_ms = Math.round(vfc * 10) / 10;
  if (kact !== null && kact > 0 && kact <= 10000) sj.kcal_actives = Math.round(kact);
  if (sj.pas !== undefined || sj.kcal_actives !== undefined || sj.sommeil_doute) {
    const { data: ex } = await sb.from('suivi_jour').select('pas,kcal_actives,sommeil_h').eq('email', email).eq('jour', jour).maybeSingle();
    if (ex && ex.pas !== null && sj.pas !== undefined && (ex.pas as number) > (sj.pas as number)) { delete sj.pas; garde.push('pas'); }
    if (ex && ex.kcal_actives !== null && sj.kcal_actives !== undefined && (ex.kcal_actives as number) > (sj.kcal_actives as number)) { delete sj.kcal_actives; garde.push('kcal_actives'); }
    if (ex && ex.sommeil_h !== null && sj.sommeil_doute) { delete sj.sommeil_doute; garde.push('sommeil_h'); }
  }
  if (Object.keys(sj).length) {
    const { error } = await sb.from('suivi_jour').upsert({ email, jour, ...sj }, { onConflict: 'email,jour' });
    if (error) err.push('journée : ' + error.message); else fait.push(...Object.keys(sj));
  }
  if (poids !== null && poids >= 25 && poids <= 350) {
    const { data: m } = await sb.from('mesures').select('id').eq('email', email).eq('jour', jour).not('poids', 'is', null).order('id', { ascending: false }).limit(1);
    const r = m && m.length
      ? await sb.from('mesures').update({ poids: Math.round(poids * 10) / 10 }).eq('id', m[0].id)
      : await sb.from('mesures').insert({ email, jour, poids: Math.round(poids * 10) / 10, heure: heureBxl() });
    if (r.error) err.push('poids : ' + r.error.message); else fait.push('poids');
  }
  await sb.from('sante_jetons').update({ dernier_envoi: new Date().toISOString() }).eq('email', email);
  if (err.length && !fait.length) return J({ ok: false, erreur: err.join(' ; ') }, 400);
  return J({ ok: true, jour, enregistre: fait, garde: garde.length ? garde : undefined, erreurs: err.length ? err : undefined });
});
