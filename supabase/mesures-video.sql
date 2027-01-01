-- 01/01/2027 : mesures des vidéos d'exécution faites sur le Mac de Leni. La base ne garde qu'une boîte chiffrée
-- (même clé que ia_mac : sur le Mac et sur les appareils de Leni, jamais ici). Lecture : le coach seul.
create table if not exists public.mesures_video (
  execution_id bigint primary key references public.executions(id) on delete cascade,
  email text not null,
  boite text not null check (length(boite) between 40 and 60000 and boite ~ '^[A-Za-z0-9+/]+=*$'),
  cree_le timestamptz not null default now()
);
create index if not exists mesures_video_email on public.mesures_video (email);
alter table public.mesures_video enable row level security;
revoke all on public.mesures_video from anon, authenticated;
grant select, delete on public.mesures_video to authenticated;
grant all on public.mesures_video to service_role;
drop policy if exists mesures_video_lit on public.mesures_video;
drop policy if exists mesures_video_efface on public.mesures_video;
create policy mesures_video_lit on public.mesures_video for select to authenticated using ((select public.mon_role()) = 'coach');
create policy mesures_video_efface on public.mesures_video for delete to authenticated using ((select public.mon_role()) = 'coach');
-- un « non » à la mesure ou à la santé efface tout de suite les chiffres de cette personne
create or replace function public.lf_mesures_retire() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.mesures_video where lower(email) = lower(new.email);
  return new;
end $$;
revoke all on function public.lf_mesures_retire() from public, anon, authenticated;
drop trigger if exists lf_mesures_retire on public.consentements;
create trigger lf_mesures_retire after insert on public.consentements for each row
  when (new.accepte = false and new.objet in ('execution_mac', 'sante')) execute function public.lf_mesures_retire();
