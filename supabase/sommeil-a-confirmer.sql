-- v504 : une nuit sous 3 h ou au-dessus de 12 h reste à part, à confirmer, hors moyenne.
-- Retour arrière : alter table public.suivi_jour drop column sommeil_doute;
alter table public.suivi_jour add column if not exists sommeil_doute numeric check (sommeil_doute is null or (sommeil_doute > 0 and sommeil_doute <= 24));
