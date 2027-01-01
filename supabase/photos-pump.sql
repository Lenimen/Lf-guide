-- 31/12/2026 (Mes progrès) : photo pump (après la séance) ou à jeun. Vide = selon le nom du fichier (/pump-). Déjà appliqué en base.
alter table public.photos_bilan add column if not exists pump boolean;
