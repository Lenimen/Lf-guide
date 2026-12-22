-- v423 (Leni 06/12 et 18/12) : factures dans « Mes paiements ». Le coach dépose un PDF par échéance payée ;
-- chaque élève n'ouvre que les siennes, à partir du 04/01/2027. À passer une seule fois.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values ('factures','factures',false,10485760,array['application/pdf']) on conflict (id) do nothing;
alter table public.paiements add column facture text
  constraint paiements_facture_check check (facture is null or (starts_with(facture, email || '/') and substr(facture, length(email) + 2) ~ '^[0-9]+-[0-9]+\.pdf$'));
create policy factures_coach on storage.objects for all to authenticated
  using (bucket_id = 'factures' and (select mon_role()) = 'coach') with check (bucket_id = 'factures' and (select mon_role()) = 'coach');
create policy factures_eleve_lit on storage.objects for select to authenticated
  using (bucket_id = 'factures' and (now() at time zone 'Europe/Brussels')::date >= date '2027-01-04'
    and exists (select 1 from public.paiements p where p.facture = storage.objects.name and p.paye_le is not null
      and p.email = lower((select auth.jwt()) ->> 'email')));
