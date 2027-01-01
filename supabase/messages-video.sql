-- Vidéo courte dans la discussion (Leni 31/12) : la notification dit « Vidéo » et non « Message vocal » (le chemin est rangé dans messages.audio, dossier <email>/video/).
do $$
declare d text := pg_get_functiondef('public.lf_message_push'::regproc);
  a text := 'case when new.audio is not null then ''Message vocal''';
begin
  if position('/video/' in d) > 0 then return; end if;
  if position(a in d) = 0 then raise exception 'lf_message_push a changé, à relire'; end if;
  execute replace(d, a, 'case when new.audio like ''%/video/%'' then ''Vidéo'' when new.audio is not null then ''Message vocal''');
end $$;
