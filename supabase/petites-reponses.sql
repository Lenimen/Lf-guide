-- v523 (Leni 27/12/2026) : réponses au petit questionnaire d'entrée. L'élève ne lit et n'écrit que ses lignes, une fois son accord donné ; le coach voit tout.
create table if not exists public.petites_reponses(
  email text not null references public.eleves(email) on update cascade on delete cascade,
  question text not null check (question ~ '^[a-z_]{2,30}$'),
  reponse text not null check (length(reponse) between 1 and 120),
  quand timestamptz not null default now(),
  primary key (email, question));
alter table public.petites_reponses enable row level security;
revoke all on public.petites_reponses from anon, authenticated;
grant select, insert, update, delete on public.petites_reponses to authenticated;
create policy pr_coach on public.petites_reponses for all to authenticated
  using ((select mon_role()) = 'coach') with check ((select mon_role()) = 'coach');
create policy pr_eleve_lit on public.petites_reponses for select to authenticated
  using (email = lower((select auth.jwt()) ->> 'email') and (select mon_role()) = 'eleve');
create policy pr_eleve_ajoute on public.petites_reponses for insert to authenticated
  with check (email = lower((select auth.jwt()) ->> 'email') and (select est_faux_eleve()));
create policy pr_eleve_change on public.petites_reponses for update to authenticated
  using (email = lower((select auth.jwt()) ->> 'email') and (select est_faux_eleve()))
  with check (email = lower((select auth.jwt()) ->> 'email') and (select est_faux_eleve()));

-- « Connu par », nationalité et pays remplissent la fiche seulement si elle est vide, jamais par-dessus ce que le coach a écrit
create or replace function public.lf_petite_reponse() returns trigger
language plpgsql security definer set search_path to 'public' as $$
begin
  if new.question = 'source' then
    update fiches_coach set source = new.reponse where lower(email) = new.email and coalesce(source, '') = '';
  elsif new.question in ('nationalite', 'residence') then
    update eleves set reglages = coalesce(reglages, '{}'::jsonb) || jsonb_build_object(new.question, new.reponse)
      where email = new.email and coalesce(reglages ->> new.question, '') = '';
  end if;
  return new;
end $$;
revoke all on function public.lf_petite_reponse() from public, anon, authenticated;
create trigger petites_reponses_fiche after insert or update on public.petites_reponses for each row execute function lf_petite_reponse();

-- origine déjà connue : la question n'est pas posée (la note du coach n'est pas recopiée, l'élève lit cette table)
insert into public.petites_reponses(email, question, reponse)
  select distinct e.email, 'source', 'connu' from public.eleves e join public.fiches_coach f on lower(f.email) = e.email where coalesce(f.source, '') <> ''
  on conflict do nothing;
