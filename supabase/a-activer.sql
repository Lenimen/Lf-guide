-- v563 (Leni 31/12) : ce que chaque élève doit encore activer (notifications, Santé, écran d'accueil, accord).
-- Réservé au coach. Ne rend aucune donnée de santé : seulement « activé ou pas » et des dates techniques.
create or replace function public.lf_a_activer()
returns table(email text, ouverte boolean, appareil text, notifs boolean, accord boolean, sante_code boolean, sante_recu timestamptz)
language sql stable security definer set search_path to 'public' as $f$
  select e.email,
    u.last_sign_in_at is not null,
    (select case when s.user_agent ~* 'iphone|ipad' then 'ios' when s.user_agent ~* 'android' then 'android' end
       from auth.sessions s where s.user_id=u.id and s.user_agent ~* 'iphone|ipad|android'
       order by coalesce(s.refreshed_at, s.created_at at time zone 'utc') desc nulls last limit 1),
    coalesce(jsonb_typeof(to_jsonb(r.push))='object', false) or coalesce(to_jsonb(r.push_ios) not in ('null'::jsonb,'[]'::jsonb,'{}'::jsonb,'""'::jsonb), false),
    consentement_sante(e.email),
    j.email is not null,
    j.dernier_envoi
  from eleves e
  left join auth.users u on lower(u.email)=e.email
  left join reglages r on r.email=e.email
  left join sante_jetons j on j.email=e.email
  where mon_role()='coach' and e.actif and not coalesce(e.test,false) and e.email not in (select c.email from coachs c)
$f$;
revoke all on function public.lf_a_activer() from public, anon;
grant execute on function public.lf_a_activer() to authenticated;
