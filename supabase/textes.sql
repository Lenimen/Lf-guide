-- v409 : les textes des rappels automatiques se règlent dans l'app (Réglages › Textes de l'app), contenus « textes-app ».
-- Sans texte enregistré, le texte d'origine part comme avant. Mêmes clés et mêmes textes que TX409_R dans app/index.html.
create or replace function public.lf_texte(k text, origine text) returns text
language plpgsql stable security definer set search_path to 'public' as $$
declare v text;
begin
  select nullif(btrim(donnees::jsonb ->> k), '') into v from contenus where cle = 'textes-app';
  return coalesce(v, origine);
exception when others then
  return origine;  -- un contenu illisible ne bloque jamais un rappel
end $$;
revoke all on function public.lf_texte(text, text) from public, anon, authenticated;

-- Remplace les textes écrits en dur dans les trois fonctions, sans toucher au reste.
do $do$
declare d text; z record;
begin
  for z in select * from (values
    ('lf_rappel_soir', $a$'Ce soir, il te reste '||txt,'Deux minutes dans l''app et ta journée est complète.'$a$,
      $b$lf_texte('rappel.soir.titre','Ce soir, il te reste')||' '||txt,lf_texte('rappel.soir.texte','Deux minutes dans l''app et ta journée est complète.')$b$),
    ('lf_relances', $a$'Prochaine étape : '||(titres->>prochaine),'Tu en es là dans « Démarrer ». Une fois faite, coche-la.'$a$,
      $b$lf_texte('rappel.etape.titre','Prochaine étape :')||' '||lf_texte('etape.'||prochaine||'.t',titres->>prochaine),lf_texte('rappel.etape.texte','Tu en es là dans « Démarrer ». Une fois faite, coche-la.')$b$),
    ('lf_relances', $a$'Ton avis sur le coaching ('||fen.t||')','Deux minutes, une question par écran. Ça m''aide à ajuster ton suivi.'$a$,
      $b$lf_texte('rappel.avis.titre','Ton avis sur le coaching')||' ('||fen.t||')',lf_texte('rappel.avis.texte','Deux minutes, une question par écran. Ça m''aide à ajuster ton suivi.')$b$),
    ('lf_automatisations', $a$'Petit rappel : ton appel','Tu n''as pas encore réservé ton appel. Un clic et c''est calé.'$a$,
      $b$lf_texte('rappel.appel.titre','Petit rappel : ton appel'),lf_texte('rappel.appel.texte','Tu n''as pas encore réservé ton appel. Un clic et c''est calé.')$b$)
  ) t(f, a, b) loop
    d := pg_get_functiondef(('public.' || z.f)::regproc);
    if position(z.b in d) > 0 then continue; end if;
    if position(z.a in d) = 0 then
      -- lf_relances écrit le texte sur deux lignes : les blancs entre les deux morceaux ne comptent pas
      d := regexp_replace(d, ',\s*\n\s*''(Tu en es là|Deux minutes, une question)', ',''\1', 'g');
      if position(z.a in d) = 0 then raise exception 'texte introuvable dans %', z.f; end if;
    end if;
    execute replace(d, z.a, z.b);
  end loop;
end $do$;

-- Le visiteur (compte gratuit) ne lit pas « contenus » : cette fonction lui donne seulement les partenaires et le calendrier des compétitions réglés par Leni.
create or replace function public.lf_publics() returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare t jsonb := '{}'; c jsonb := '{}';
begin
  begin select coalesce(jsonb_object_agg(e.key, e.value), '{}') into t from contenus, jsonb_each(donnees::jsonb) e where cle = 'textes-app' and e.key like 'part.%'; exception when others then t := '{}'; end;
  begin select donnees::jsonb into c from contenus where cle = 'compets-app'; exception when others then c := '{}'; end;
  return jsonb_build_object('textes', coalesce(t, '{}')::text, 'compets', coalesce(c, '{}')::text);
end $$;
revoke all on function public.lf_publics() from public, anon;
grant execute on function public.lf_publics() to authenticated;
