-- v566 (31/12/2026) : le Mac dit quand il a regardé s'il y a un nouveau bilan de Leni, pour que l'app n'annonce une analyse que si elle va arriver.
-- Retour arrière : alter table public.ia_mac_etat drop column bilans_vu_le;
alter table public.ia_mac_etat add column if not exists bilans_vu_le timestamptz;
