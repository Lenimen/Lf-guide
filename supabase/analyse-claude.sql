-- v467 : case « Analyse de Claude » du bilan, table du coach seul (bilans_coach)
alter table public.bilans_coach
  add column if not exists analyse_claude text,
  add column if not exists analyse_claude_etat text,
  add column if not exists analyse_claude_le timestamptz;
alter table public.bilans_coach add constraint bilans_coach_ac_etat check (analyse_claude_etat is null or analyse_claude_etat in ('masquee','supprimee'));
