-- Messages Instagram vus depuis l'espace coach (« Messages Instagram »). Lit les tables ig_* (supabase/instagram.sql,
-- jamais modifiées ici) ; ce fichier ajoute le suivi de chaque discussion et les fonctions réservées au coach.
create table if not exists public.ig_dm (
  ig_id text primary key,
  qui text not null default 'claude' check (qui in ('leni','claude','fini')),
  raison text,                       -- pourquoi c'est au coach
  resume text,
  fiche jsonb not null default '{}'::jsonb,  -- objectif, blocage, paie, etape (jamais de donnée de santé)
  brouillon text,                    -- réponse proposée par Claude
  note text,                         -- note du coach
  consigne text, consigne_le timestamptz, consigne_faite_le timestamptz,
  marques text[] not null default '{}',
  qui_le timestamptz not null default now()
);
-- choix posé par le coach : le passage de Claude ne le change plus (Leni 02/01)
alter table public.ig_dm add column if not exists verrou boolean not null default false;
-- ce qui a été écrit depuis l'écran (pour le distinguer des envois de Claude dans le fil)
create table if not exists public.ig_dm_envois (id bigint primary key, ig_id text not null, texte text not null);
do $$ declare t text; begin
  foreach t in array array['ig_dm','ig_dm_envois'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

create or replace function public.lf_dm_coach() returns void language plpgsql stable security definer set search_path = public as $f$
begin if mon_role() is distinct from 'coach' then raise exception 'réservé au coach' using errcode='42501'; end if; end $f$;

create or replace function public.lf_dm_liste() returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  perform lf_dm_coach();
  return jsonb_build_object(
    'releve', (select dernier_releve from ig_reglages where id=1),
    'liste', coalesce((select jsonb_agg(x order by x.le desc) from (
      select c.ig_id, c.pseudo, c.nom, c.dernier_recu_le recu_le, m.texte dernier, m.sens, m.le,
        case when d.qui='fini' and c.dernier_recu_le > d.qui_le then 'claude' else coalesce(d.qui,'claude') end qui,
        d.raison, d.resume, coalesce(d.fiche,'{}'::jsonb) fiche, d.brouillon, d.note, d.consigne, d.consigne_le,
        d.consigne_faite_le, coalesce(d.marques,'{}') marques
      from ig_contacts c
      join lateral (select texte, sens, le from ig_messages where ig_id=c.ig_id order by le desc limit 1) m on true
      left join ig_dm d on d.ig_id=c.ig_id
      order by m.le desc limit 300) x), '[]'::jsonb));
end $f$;

create or replace function public.lf_dm_fil(p_ig text) returns jsonb language plpgsql stable security definer set search_path = public as $f$
begin
  perform lf_dm_coach();
  return jsonb_build_object(
    'messages', coalesce((select jsonb_agg(x order by x.le) from (
      select m.mid, m.sens, m.texte, m.le, m.pieces,
        case when exists (select 1 from ig_dm_envois a where a.ig_id=m.ig_id and a.texte=m.texte) and m.source='claude' then 'app' else m.source end source
      from ig_messages m where m.ig_id=p_ig order by m.le desc limit 100) x), '[]'::jsonb),
    'envois', coalesce((select jsonb_agg(jsonb_build_object('texte',e.texte,'statut',e.statut,'erreur',e.erreur,'le',e.cree_le) order by e.id)
      from ig_envois e where e.ig_id=p_ig and e.statut<>'envoye' and e.cree_le > now()-interval '1 day'), '[]'::jsonb));
end $f$;

-- p : {qui, note, consigne, marques} ; seules les clés présentes changent
create or replace function public.lf_dm_noter(p_ig text, p jsonb) returns void language plpgsql security definer set search_path = public as $f$
begin
  perform lf_dm_coach();
  if not exists (select 1 from ig_contacts where ig_id=p_ig) then raise exception 'discussion inconnue'; end if;
  insert into ig_dm(ig_id) values (p_ig) on conflict (ig_id) do nothing;
  update ig_dm set
    qui = coalesce(p->>'qui', qui), qui_le = case when p ? 'qui' then now() else qui_le end,
    verrou = case when p ? 'qui' then p->>'qui' <> 'fini' else verrou end,
    note = case when p ? 'note' then nullif(left(p->>'note',2000),'') else note end,
    consigne = case when p ? 'consigne' then nullif(left(p->>'consigne',2000),'') else consigne end,
    consigne_le = case when p ? 'consigne' then now() else consigne_le end,
    consigne_faite_le = case when p ? 'consigne' then null else consigne_faite_le end,
    marques = case when p ? 'marques' then array(select jsonb_array_elements_text(p->'marques')) else marques end
  where ig_id=p_ig;
end $f$;

-- Envoi écrit par le coach : Meta n'autorise que dans les 24 h après le dernier message de la personne.
create or replace function public.lf_dm_envoyer(p_ig text, p_texte text) returns bigint language plpgsql security definer set search_path = public as $f$
declare v_recu timestamptz; v_id bigint; t text := btrim(p_texte);
begin
  perform lf_dm_coach();
  select dernier_recu_le into v_recu from ig_contacts where ig_id=p_ig;
  if v_recu is null or v_recu < now()-interval '24 hours' then raise exception 'plus de 24 h : écris depuis Instagram'; end if;
  if length(t) < 1 or length(t) > 1000 then raise exception 'message vide ou trop long'; end if;
  if exists (select 1 from ig_envois where ig_id=p_ig and texte=t and cree_le > now()-interval '2 minutes' and statut<>'echec') then raise exception 'déjà envoyé'; end if;
  insert into ig_envois(ig_id,texte) values (p_ig,t) returning id into v_id;
  insert into ig_dm_envois(id,ig_id,texte) values (v_id,p_ig,t);
  update ig_dm set brouillon=null where ig_id=p_ig;
  perform net.http_post(url := 'https://cjxedjshafmjgrkhdaqp.supabase.co/functions/v1/instagram?tache=envois', body := '{}'::jsonb);
  return v_id;
end $f$;

-- Côté Claude (administrateur de la base seul) : ranger une discussion, et lire ce que le coach a confié.
-- p : {qui, raison, resume, fiche, brouillon, consigne_faite}
create or replace function public.lf_dm_ranger(p_pseudo text, p jsonb) returns void language plpgsql security definer set search_path = public as $f$
declare v_ig text;
begin
  select ig_id into v_ig from ig_contacts where lower(pseudo)=lower(ltrim(p_pseudo,'@'));
  if v_ig is null then raise exception 'pseudo inconnu : %', p_pseudo; end if;
  insert into ig_dm(ig_id) values (v_ig) on conflict (ig_id) do nothing;
  update ig_dm set
    qui = case when verrou then qui else coalesce(p->>'qui', qui) end,
    qui_le = case when p ? 'qui' and not verrou then now() else qui_le end,
    raison = case when p ? 'raison' then p->>'raison' else raison end,
    resume = case when p ? 'resume' then p->>'resume' else resume end,
    fiche = case when p ? 'fiche' then fiche || (p->'fiche') else fiche end,
    brouillon = case when p ? 'brouillon' then p->>'brouillon' else brouillon end,
    consigne_faite_le = case when (p->>'consigne_faite')::boolean then now() else consigne_faite_le end
  where ig_id=v_ig;
end $f$;
create or replace function public.lf_dm_a_faire() returns table(pseudo text, consigne text, consigne_le timestamptz, dernier_recu_le timestamptz)
language sql stable security definer set search_path = public as $f$
  select c.pseudo, d.consigne, d.consigne_le, c.dernier_recu_le from ig_dm d join ig_contacts c using (ig_id)
  where d.consigne is not null and d.consigne_faite_le is null order by d.consigne_le $f$;

-- discussions que Claude ne touche pas : ni réponse de sa part, ni IA Setsmart
create or replace function public.lf_dm_a_moi() returns table(pseudo text, pris_le timestamptz, choisi_par_le_coach boolean)
language sql stable security definer set search_path = public as $f$
  select c.pseudo, d.qui_le, d.verrou from ig_dm d join ig_contacts c using (ig_id) where d.qui='leni' order by d.qui_le desc $f$;

revoke all on function public.lf_dm_a_moi(), public.lf_dm_coach(), public.lf_dm_liste(), public.lf_dm_fil(text), public.lf_dm_noter(text,jsonb), public.lf_dm_envoyer(text,text), public.lf_dm_ranger(text,jsonb), public.lf_dm_a_faire() from public, anon, authenticated;
grant execute on function public.lf_dm_liste(), public.lf_dm_fil(text), public.lf_dm_noter(text,jsonb), public.lf_dm_envoyer(text,text) to authenticated;

-- Photos, vidéos et vocaux recopiés par la fonction instagram dans le bucket privé ig-medias : lecture coach seule.
drop policy if exists ig_medias_coach_lecture on storage.objects;
create policy ig_medias_coach_lecture on storage.objects for select to authenticated using (bucket_id='ig-medias' and public.mon_role()='coach');
