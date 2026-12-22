-- v424 (Leni 22/12) : élève sans engagement (eleves.reglages.sans_engagement = true) : aucun rappel de fin de suivi.
-- À passer après relances.sql. Modifie seulement la condition « fin de suivi dans 30 jours » de lf_notifs_jour() ; refuse de tourner si elle a changé.
do $do$
declare d text := pg_get_functiondef('public.lf_notifs_jour()'::regprocedure); a text := 'and e.date_debut is not null and e.duree_sem is not null'; n text := a||' and coalesce(e.reglages->>''sans_engagement'','''')<>''true''';
begin
  if strpos(d,'sans_engagement')>0 then return; end if;
  if (length(d)-length(replace(d,a,'')))/length(a) <> 1 then raise exception 'lf_notifs_jour : condition introuvable'; end if;
  execute replace(d,a,n);
end $do$;
