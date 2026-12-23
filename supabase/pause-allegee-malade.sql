-- v469 (Leni 22/12) : l'élève pose sa pause lui-même, dans son quota de 4 semaines par période de 6 mois (v470) ; symptômes facultatifs dans le bilan.
alter table public.bilans add column if not exists malade jsonb;
alter table public.bilans drop constraint if exists bilans_malade_forme;
alter table public.bilans add constraint bilans_malade_forme check (malade is null or (jsonb_typeof(malade)='object' and length(malade::text)<200));

create or replace function public.lf_pause_pose(p_du date, p_sem int, p_mot text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare em text := lower(auth.jwt()->>'email'); e eleves%rowtype; l jsonb; u int; j date := (now() at time zone 'Europe/Brussels')::date; se boolean; g jsonb; d int; np int;
begin
  if em is null then raise exception 'non connecté' using errcode='42501'; end if;
  select * into e from eleves where email=em and actif for update;
  if not found then raise exception 'suivi absent' using errcode='42501'; end if;
  se := coalesce(e.reglages->'sans_engagement'='true'::jsonb,false);
  l := case when jsonb_typeof(e.reglages->'pauses')='array' then e.reglages->'pauses' else '[]'::jsonb end;
  if p_du is null or p_sem is null or p_sem<1 or p_sem>4 then raise exception 'durée' using errcode='22023'; end if;
  if p_du<j or e.date_debut is null or e.date_debut>p_du or (not se and p_du>=e.date_debut+7*coalesce(e.duree_sem,26)) then raise exception 'date' using errcode='22023'; end if;
  -- 4 semaines par période de 6 mois (182 jours) depuis le début ; les semaines ajoutées par une pause n'ouvrent pas une nouvelle période
  select coalesce(sum((p->>'sem')::int),0) into u from jsonb_array_elements(l) p where p->>'sem' ~ '^\d{1,2}$';
  np := case when se then 99 else greatest(1,ceil((coalesce(e.duree_sem,26)-u)/26.0)::int) end;
  select coalesce(sum((p->>'sem')::int),0) into u from jsonb_array_elements(l) p where p->>'sem' ~ '^\d{1,2}$' and p->>'du' ~ '^\d{4}-\d\d-\d\d$'
    and greatest(0,least(np-1,((p->>'du')::date-e.date_debut)/182)) = greatest(0,least(np-1,(p_du-e.date_debut)/182));
  if u+p_sem>4 then raise exception 'quota' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(l) p where p->>'du' ~ '^\d{4}-\d\d-\d\d$' and p->>'sem' ~ '^\d{1,2}$'
    and (p->>'du')::date < p_du+7*p_sem and p_du < (p->>'du')::date+7*(p->>'sem')::int) then raise exception 'chevauche' using errcode='22023'; end if;
  select jsonb_agg(p order by p->>'du') into l from jsonb_array_elements(l||jsonb_build_object('du',p_du::text,'sem',p_sem)) p;
  g := coalesce(e.reglages,'{}'::jsonb)||jsonb_build_object('pauses',l);
  if jsonb_typeof(g->'_brouillon')='object' then g := jsonb_set(g,'{_brouillon,pauses}',l); end if;
  d := case when se then e.duree_sem else least(104,coalesce(e.duree_sem,26)+p_sem) end;
  update eleves set reglages=g,duree_sem=d where email=em;
  insert into demandes_appel(email,motif,reponses) values(em,'pause',jsonb_build_object('du',p_du::text,'semaines',p_sem,'mot',left(coalesce(btrim(p_mot),''),200),'posee',1));
  return jsonb_build_object('pauses',l,'duree_sem',d);
end $f$;

-- Annuler : seulement une pause qui n'a pas encore commencé (ou qui commence aujourd'hui).
create or replace function public.lf_pause_annule(p_du date) returns jsonb
language plpgsql security definer set search_path to 'public' as $f$
declare em text := lower(auth.jwt()->>'email'); e eleves%rowtype; l jsonb; s int; g jsonb; d int; n int;
begin
  if em is null then raise exception 'non connecté' using errcode='42501'; end if;
  select * into e from eleves where email=em and actif for update;
  if not found then raise exception 'suivi absent' using errcode='42501'; end if;
  if p_du is null or p_du<(now() at time zone 'Europe/Brussels')::date then raise exception 'date' using errcode='22023'; end if;
  l := case when jsonb_typeof(e.reglages->'pauses')='array' then e.reglages->'pauses' else '[]'::jsonb end;
  select (p->>'sem')::int into s from jsonb_array_elements(l) p where p->>'du'=p_du::text limit 1;
  if s is null then raise exception 'absente' using errcode='22023'; end if;
  select coalesce(jsonb_agg(p order by p->>'du'),'[]'::jsonb) into l from jsonb_array_elements(l) p where p->>'du'<>p_du::text;
  g := e.reglages||jsonb_build_object('pauses',l);
  if jsonb_typeof(g->'_brouillon')='object' then g := jsonb_set(g,'{_brouillon,pauses}',l); end if;
  d := case when coalesce(e.reglages->'sans_engagement'='true'::jsonb,false) then e.duree_sem else greatest(4,coalesce(e.duree_sem,26)-s) end;
  update eleves set reglages=g,duree_sem=d where email=em;
  -- pas encore vue par le coach : l'information disparaît ; déjà vue : il est prévenu de l'annulation
  update demandes_appel set traite_le=now() where email=em and motif='pause' and traite_le is null and reponses->>'du'=p_du::text;
  get diagnostics n = row_count;
  if n=0 then insert into demandes_appel(email,motif,reponses) values(em,'pause',jsonb_build_object('du',p_du::text,'semaines',s,'annulee',1)); end if;
  return jsonb_build_object('pauses',l,'duree_sem',d);
end $f$;
revoke all on function public.lf_pause_pose(date,int,text), public.lf_pause_annule(date) from public, anon;
grant execute on function public.lf_pause_pose(date,int,text), public.lf_pause_annule(date) to authenticated;
