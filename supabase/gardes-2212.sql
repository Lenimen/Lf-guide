-- 22/12/2026. Trois réglages déjà appliqués en base (migrations du 22/12), gardés ici pour l'historique.

-- 1. Questionnaire de prépa : refusé sans accord sur les données de santé (migration prepa_questionnaire_accord_sante_2212).
do $do$
declare d text := pg_get_functiondef('public.prepa_questionnaire(jsonb,text)'::regprocedure);
        a text := 'if em is null or rep is null then return; end if;';
begin
  if position('accord santé' in d) = 0 then
    if position(a in d) = 0 then raise exception 'ligne introuvable'; end if;
    execute replace(d, a, a || E'\n  if not consentement_sante(em) then raise exception ''accord santé manquant'' using errcode=''42501''; end if;');
  end if;
end $do$;

-- 2. Notifications : le type « auto » est accepté (migration notifs_type_auto_2212).
alter table public.notifs drop constraint if exists notifs_type_check,
  add constraint notifs_type_check check (type = any (array['etape','leni','formation','eleve','rappel','auto']));

-- 3. Programmes : un élève ne lit jamais un brouillon, c'est-à-dire une version pas encore publiée, plus récente que la version active.
--    Les anciennes versions restent lisibles (migrations programmes_brouillons_caches_2212 et 2212b).
create or replace function public.lf_version_publiee(p_email text, p_type text, p_version int) returns boolean
language sql stable security definer set search_path to 'public' as $f$
  select p_version <= (select max(version) from programmes where email=p_email and type=p_type and actif)
  and lower(p_email)=lower(auth.jwt()->>'email') $f$;
revoke all on function public.lf_version_publiee(text,text,int) from public, anon;
grant execute on function public.lf_version_publiee(text,text,int) to authenticated;
drop policy if exists programmes_sans_brouillon on public.programmes;
create policy programmes_sans_brouillon on public.programmes as restrictive for select to authenticated
  using (actif is not false or (select mon_role())='coach' or coalesce(lf_version_publiee(email,type,version::int),false));
