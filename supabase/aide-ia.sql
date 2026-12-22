-- Analyse d'un bilan par l'IA (fonction aide-ia), gardée à côté du retour de Leni avec son avis sur chaque constat.
-- La table bilans_coach n'est lisible que par le coach : l'élève ne voit jamais cette analyse.
-- À lancer seulement au moment d'activer l'analyse ; avant, l'app fonctionne sans cette colonne.
alter table public.bilans_coach add column if not exists analyse_ia jsonb;
