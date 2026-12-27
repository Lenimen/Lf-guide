-- v412 (Leni 13/12) : l'alerte « n'a pas envoyé son bilan » (athlètes en prépa) suit les deux jours, mercredi et dimanche, à 12 semaines de la compète et moins.
create or replace function public.lf_prepa_serree(r jsonb, j date) returns boolean
language plpgsql immutable set search_path to 'public' as $$
begin
  return coalesce(r->>'statut' = 'prepa' and left(r->'objectif'->>'date', 10)::date between j and j + 84, false);
exception when others then
  return false;  -- date illisible : un seul bilan par semaine, comme avant
end $$;
revoke all on function public.lf_prepa_serree(jsonb, date) from public, anon, authenticated;

do $do$
declare d text := pg_get_functiondef('public.lf_bilan_manquant(boolean)'::regprocedure);
        a text := $a$      and coalesce(case when e.reglages->>'jour_bilan' ~ '^[0-6]$' then (e.reglages->>'jour_bilan')::int end, r.jour_bilan::int) = extract(dow from j)::int
      and not exists(select 1 from bilans b where b.email=e.email and b.cree_le > now() - interval '3 days')$a$;
        b text := $b$      and case when lf_prepa_serree(e.reglages, j) then extract(dow from j)::int in (0,3)
        else coalesce(case when e.reglages->>'jour_bilan' ~ '^[0-6]$' then (e.reglages->>'jour_bilan')::int end, r.jour_bilan::int) = extract(dow from j)::int end
      and not exists(select 1 from bilans b where b.email=e.email and b.cree_le > now() - case when lf_prepa_serree(e.reglages, j) then interval '2 days' else interval '3 days' end)$b$;
begin
  if position('lf_prepa_serree' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception 'condition introuvable'; end if;
  execute replace(d, a, b);
end $do$;

-- v529 (27/12) : un bilan demandé en plus (semaine_du qui n'est pas un lundi) ne remplace pas le bilan prévu dans l'alerte de 21 h.
do $do$ declare d text; begin
  select pg_get_functiondef('public.lf_bilan_manquant(boolean)'::regprocedure) into d;
  if position('isodow from b.semaine_du' in d)=0 then
    execute replace(d,'where b.email=e.email and b.cree_le','where b.email=e.email and extract(isodow from b.semaine_du)=1 and b.cree_le');
  end if;
end $do$;
