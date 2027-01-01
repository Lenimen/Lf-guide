-- Messages Instagram de @leni_fit_ par l'API officielle (remplace Setsmart). Aucune de ces tables n'est ouverte à l'app :
-- RLS sans règle + droits retirés, seuls la fonction serveur (clé de service) et l'administrateur de la base y accèdent.
-- Les textes envoyés, les comptes exclus et les messages ne sont jamais dans ce dépôt public.
create table if not exists public.ig_reglages (
  id int primary key default 1 check (id=1),
  -- ecoute : on enregistre sans rien répondre ; essai : seuls les déclencheurs marqués « essai » répondent ; actif : tous
  mode text not null default 'ecoute' check (mode in ('ecoute','essai','actif')),
  verification text not null default replace(gen_random_uuid()::text,'-',''),
  dernier_recu timestamptz,
  compte_ig text,
  derniere_erreur text,
  commentaires_depuis timestamptz,   -- date du branchement : les commentaires d'avant ne sont jamais traités
  dernier_releve timestamptz
);
alter table public.ig_reglages add column if not exists commentaires_depuis timestamptz;
alter table public.ig_reglages add column if not exists dernier_releve timestamptz;
alter table public.ig_reglages add column if not exists compteurs jsonb not null default '{}';  -- commentaires par publication au dernier relevé
insert into public.ig_reglages(id) values (1) on conflict (id) do nothing;
create table if not exists public.ig_jeton (
  id int primary key default 1 check (id=1),
  jeton text not null, origine text not null, renouvele_le timestamptz not null default now(), expire_le timestamptz
);
create table if not exists public.ig_declencheurs (
  id bigint generated always as identity primary key,
  canal text not null check (canal in ('commentaire','dm')),
  nom text not null,
  mots text[] not null,
  reponses_publiques text[] not null default '{}',
  message text not null,
  suite text,                          -- dm : envoyé une seule fois quand la personne répond
  priorite int not null default 5,     -- dm : le plus petit gagne
  une_fois_jours int not null default 0,
  actif boolean not null default true,
  essai boolean not null default false,
  unique (canal, nom)
);
create table if not exists public.ig_contacts (
  ig_id text primary key, pseudo text, nom text,
  dernier_recu_le timestamptz, sans_auto boolean not null default false,
  declencheur_id bigint references public.ig_declencheurs(id) on delete set null,
  suite_envoyee boolean not null default false,
  cree_le timestamptz not null default now()
);
create table if not exists public.ig_exclus (pseudo text primary key);
create table if not exists public.ig_messages (
  mid text primary key,
  ig_id text not null,
  sens text not null check (sens in ('recu','envoye')),
  source text not null default 'instagram',   -- instagram (écrit par la personne ou Leni), auto, claude
  texte text, pieces jsonb,
  le timestamptz not null default now()
);
create index if not exists ig_messages_contact on public.ig_messages (ig_id, le);
create table if not exists public.ig_commentaires (
  id text primary key, ig_id text not null, pseudo text, media_id text, texte text,
  declencheur_id bigint references public.ig_declencheurs(id) on delete set null,
  reponse_publique_le timestamptz, message_le timestamptz, erreur text,
  le timestamptz not null default now()
);
create table if not exists public.ig_envois (
  id bigint generated always as identity primary key,
  ig_id text not null, texte text not null check (length(texte) between 1 and 1000),
  statut text not null default 'attente' check (statut in ('attente','en_cours','envoye','echec')),
  erreur text, cree_le timestamptz not null default now(), envoye_le timestamptz
);
do $$ declare t text; begin
  foreach t in array array['ig_reglages','ig_jeton','ig_declencheurs','ig_contacts','ig_exclus','ig_messages','ig_commentaires','ig_envois'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;

-- Envoyer un message : select lf_ig_envoyer('pseudo','texte'); puis relire ig_envois (statut, erreur).
create or replace function public.lf_ig_envoyer(p_pseudo text, p_texte text) returns bigint
language plpgsql security definer set search_path = public as $f$
declare v_ig text; v_id bigint;
begin
  select ig_id into v_ig from ig_contacts where lower(pseudo)=lower(ltrim(p_pseudo,'@'));
  if v_ig is null then raise exception 'pseudo inconnu : %', p_pseudo; end if;
  insert into ig_envois(ig_id,texte) values (v_ig,p_texte) returning id into v_id;
  perform net.http_post(url := 'https://cjxedjshafmjgrkhdaqp.supabase.co/functions/v1/instagram?tache=envois', body := '{}'::jsonb);
  return v_id;
end $f$;
revoke all on function public.lf_ig_envoyer(text,text) from public, anon, authenticated;

-- Vocal ou Reel que Meta ne donne pas : ranger ce qu'Instagram affiche (transcription d'un vocal, description d'un Reel).
-- Trouver le message : select mid, le from ig_messages join ig_contacts using(ig_id) where pseudo='x' and pieces->0->>'type'='illisible' order by le;
create or replace function public.lf_ig_transcrire(p_mid text, p_texte text, p_type text default 'vocal') returns void
language plpgsql security definer set search_path = public as $f$
begin
  if p_type not in ('vocal','reel') or btrim(coalesce(p_texte,'')) = '' then raise exception 'type vocal ou reel, texte non vide'; end if;
  update ig_messages set texte = btrim(p_texte), pieces = jsonb_build_array(jsonb_build_object('type',p_type,'payload','{}'::jsonb))
   where mid = p_mid and pieces->0->>'type' in ('illisible','vocal','reel');
  if not found then raise exception 'aucun message sans contenu avec ce mid'; end if;
end $f$;
revoke all on function public.lf_ig_transcrire(text,text,text) from public, anon, authenticated;

-- Photos, vidéos et vocaux reçus : espace privé (aucune règle d'accès ici, la fonction serveur seule y écrit).
insert into storage.buckets(id,name,public,file_size_limit) values ('ig-medias','ig-medias',false,26214400) on conflict (id) do nothing;

-- Chaque minute : relever les commentaires, une fois le compte branché (aucun appel avant).
do $$ begin
  if exists (select 1 from cron.job where jobname='lf-instagram-jeton') then perform cron.unschedule('lf-instagram-jeton'); end if;
end $$;
select cron.schedule('lf-instagram-commentaires','* * * * *',
  $c$select net.http_post(url := 'https://cjxedjshafmjgrkhdaqp.supabase.co/functions/v1/instagram?tache=commentaires', body := '{}'::jsonb) from public.ig_reglages where compte_ig is not null$c$);
