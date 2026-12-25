// Sauvegarde de nuit (Leni 07/12) : rend les données de suivi des élèves au script Google de Leni, qui les range dans un Sheet privé par élève.
// Lecture seule. Pas de JWT : la requête porte le secret du script, comparé à son empreinte SHA-256. Sans empreinte valable, la fonction refuse tout.
// La version en ligne porte l'empreinte dans la constante EMPREINTE (reprendre celle du journal de preparer() avant de redéployer) ; le réglage SAUVEGARDE_EMPREINTE, s'il existe, passe devant.
// Ni messages, ni photos, ni questionnaires, ni paiements : seulement ce qu'il faut pour continuer le suivi si l'app tombe.
import { createClient } from 'jsr:@supabase/supabase-js@2';

const EMPREINTE = '';

function cleService(): string {
  try {
    const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default;
    if (k) return k;
  } catch { /* format inattendu : ancienne clé */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
}

const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

async function sha256(t: string) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
}

// Colonnes rendues par table. L'ordre est celui des colonnes du Sheet.
const TABLES: Record<string, { cols: string; tri: string }> = {
  mesures: { cols: 'jour,poids,taille,hanches,bras,cuisse,poitrine,epaules', tri: 'jour' },
  suivi_jour: { cols: 'jour,pas,cardio_min,sommeil_h,eau_l,kcal,prot,gluc,lip,energie,stress,satiete,note', tri: 'jour' },
  seances_log: { cols: 'jour,seance,exercice,groupe,series,reglage,note,lieu', tri: 'jour' },
  journal_alim: { cols: 'jour,repas,nom,qte,kcal,p,g,l', tri: 'jour' },
  bilans: { cols: 'semaine_du,poids,seances,seances_obj,sommeil,energie,faim,digestion,diete,ressenti,synthese,reponse', tri: 'semaine_du' },
  programmes: { cols: 'type,nom,version,debut,contenu', tri: 'version' },
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return J({ erreur: 'méthode' }, 405);
  const attendu = (Deno.env.get('SAUVEGARDE_EMPREINTE') || EMPREINTE).trim().toLowerCase();
  const recu = req.headers.get('x-sauvegarde-secret') || '';
  if (!/^[0-9a-f]{64}$/.test(attendu) || recu.length < 32 || (await sha256(recu)) !== attendu) return J({ erreur: 'refusé' }, 401);

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, cleService(), { auth: { persistSession: false } });
  let corps: { email?: string } = {};
  try { corps = await req.json(); } catch { /* sans corps : la liste */ }

  const el = await sb.from('eleves').select('email,prenom,date_debut,duree_sem').eq('actif', true).not('test', 'is', true).order('email');
  if (el.error) return J({ erreur: 'lecture élèves' }, 500);
  if (!corps.email) return J({ eleves: el.data });

  const eleve = el.data.find((e) => e.email === corps.email);
  if (!eleve) return J({ erreur: 'élève inconnu ou inactif' }, 404);

  const donnees: Record<string, unknown[]> = {};
  for (const [t, d] of Object.entries(TABLES)) {
    const L: unknown[] = [];
    // PostgREST rend 1 000 lignes au plus : on lit par pages, avec un second tri stable.
    for (let de = 0; ; de += 1000) {
      let q = sb.from(t).select(d.cols).eq('email', eleve.email).order(d.tri, { ascending: true });
      if (t !== 'suivi_jour') q = q.order('id', { ascending: true });
      if (t === 'programmes') q = q.eq('actif', true);
      const r = await q.range(de, de + 999);
      // Une table illisible arrête tout : mieux vaut garder la copie d'hier qu'écrire un Sheet à moitié vide.
      if (r.error) return J({ erreur: 'lecture ' + t }, 500);
      L.push(...r.data);
      if (r.data.length < 1000) break;
    }
    donnees[t] = L;
  }
  // Réglages machine partagés : la note de l'exercice va dans la colonne « Réglage » du programme actif. Même clé que l'app (rg96K).
  const cle = (n: unknown) => String(n || '').replace(/[—–]/g, '-').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 160);
  const rx = await sb.from('reglages_exo').select('exo,texte').eq('email', eleve.email).limit(1000);
  if (rx.error) return J({ erreur: 'lecture reglages_exo' }, 500);
  const notes = new Map(rx.data.map((r) => [r.exo, r.texte]));
  type Exo = { n?: string; reg?: string; anc?: string };
  for (const p of donnees.programmes as { type?: string; contenu?: { jours?: { exos?: Exo[] }[] } }[]) {
    if (p.type !== 'entrainement' || !Array.isArray(p.contenu?.jours)) continue;
    for (const j of p.contenu.jours) for (const e of Array.isArray(j?.exos) ? j.exos : []) {
      // un exercice renommé garde la note de son ancien nom
      const k = [e?.n, ...String(e?.anc || '').split(';')].map(cle).find((x) => x && notes.has(x));
      if (k) e.reg = notes.get(k);
    }
  }
  return J({ eleve, donnees });
});
