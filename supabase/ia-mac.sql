-- v553 (31/12/2026) : échanges entre Leni (app, côté coach) et l'IA de son Mac.
-- La base ne garde que des boîtes chiffrées (AES-256-GCM). La clé est sur le Mac et sur les appareils de Leni, jamais ici.
create table if not exists public.ia_mac (
  id uuid primary key,
  de text not null check (de in ('leni','mac')),
  genre text not null check (genre in ('message','note','analyse')),
  boite text not null check (length(boite) between 40 and 60000 and boite ~ '^[A-Za-z0-9+/]+=*$'),
  repond uuid references public.ia_mac(id) on delete set null,
  cree_le timestamptz not null default now(),
  traite_le timestamptz,
  lu_le timestamptz,
  check (de = 'mac' or genre = 'message')
);
create index if not exists ia_mac_ordre on public.ia_mac (cree_le);
create index if not exists ia_mac_repond on public.ia_mac (repond);
create table if not exists public.ia_mac_etat (
  id int primary key default 1 check (id = 1),
  acces_empreinte text check (acces_empreinte ~ '^[0-9a-f]{64}$'),
  etat text not null default 'libre' check (etat in ('libre','occupe')),
  vu_le timestamptz
);
insert into public.ia_mac_etat (id) values (1) on conflict do nothing;
alter table public.ia_mac enable row level security;
alter table public.ia_mac_etat enable row level security;
revoke all on public.ia_mac, public.ia_mac_etat from anon, authenticated;
grant select, delete on public.ia_mac to authenticated;
grant insert (id, de, genre, boite), update (lu_le) on public.ia_mac to authenticated;
grant select, update (acces_empreinte) on public.ia_mac_etat to authenticated;
grant all on public.ia_mac, public.ia_mac_etat to service_role;
drop policy if exists ia_mac_lit on public.ia_mac;
drop policy if exists ia_mac_ecrit on public.ia_mac;
drop policy if exists ia_mac_lu on public.ia_mac;
drop policy if exists ia_mac_efface on public.ia_mac;
drop policy if exists ia_mac_etat_lit on public.ia_mac_etat;
drop policy if exists ia_mac_etat_ecrit on public.ia_mac_etat;
create policy ia_mac_lit on public.ia_mac for select to authenticated using ((select public.mon_role()) = 'coach');
create policy ia_mac_ecrit on public.ia_mac for insert to authenticated with check ((select public.mon_role()) = 'coach' and de = 'leni');
create policy ia_mac_lu on public.ia_mac for update to authenticated using ((select public.mon_role()) = 'coach') with check ((select public.mon_role()) = 'coach');
create policy ia_mac_efface on public.ia_mac for delete to authenticated using ((select public.mon_role()) = 'coach');
create policy ia_mac_etat_lit on public.ia_mac_etat for select to authenticated using ((select public.mon_role()) = 'coach');
create policy ia_mac_etat_ecrit on public.ia_mac_etat for update to authenticated using ((select public.mon_role()) = 'coach') with check ((select public.mon_role()) = 'coach');
