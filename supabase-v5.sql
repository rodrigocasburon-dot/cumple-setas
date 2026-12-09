-- Juego de las setas, versión 5 (pegar entero en Supabase > SQL Editor > Run).
-- Ranking libre tras el torneo: desde el lunes 7/12 22:00 (Madrid) el líder es el mejor de las marcas
-- apuntadas desde entonces, y solo él puede dejar el mensaje. La clasificación del torneo queda intacta.
create or replace function public.lider_actual() returns text
language sql stable as $$
  select nombre from public.puntuaciones
  where case when now() < timestamptz '2026-12-05 23:00:00+00'
             then creado < timestamptz '2026-12-05 23:00:00+00'
             when now() < timestamptz '2026-12-07 21:00:00+00'
             then creado >= timestamptz '2026-12-05 23:00:00+00' and creado < timestamptz '2026-12-07 21:00:00+00'
             else creado >= timestamptz '2026-12-07 21:00:00+00' end
  order by puntos desc, creado asc
  limit 1
$$;
