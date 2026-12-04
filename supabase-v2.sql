-- Juego de las setas, versión 2 (pegar entero en Supabase > SQL Editor > Run).
-- Requiere que antes se ejecutase supabase.sql (tabla puntuaciones).
-- Torneo: del domingo 6/12 00:00 al lunes 7/12 22:00, hora de Madrid
--         (= 2026-12-05 23:00 UTC → 2026-12-07 21:00 UTC).

-- 1) Ranking reiniciado y con nombre libre (1–20 caracteres, sin espacios al principio ni al final,
--    sin caracteres de control). La fecha la pone siempre el servidor: anon solo puede escribir
--    nombre y puntos, así nadie puede apuntar una marca con fecha falsa.
delete from public.puntuaciones;

alter table public.puntuaciones drop constraint if exists puntuaciones_nombre_check;
alter table public.puntuaciones add constraint puntuaciones_nombre_check
  check (char_length(nombre) between 1 and 20 and nombre = btrim(nombre) and nombre !~ '[[:cntrl:]]');

revoke all on public.puntuaciones from anon;
grant select on public.puntuaciones to anon;
grant insert (nombre, puntos) on public.puntuaciones to anon;

create index if not exists puntuaciones_creado on public.puntuaciones (creado);

-- 2) Seguimiento de partidas (separado del ranking): una fila por partida terminada.
create table if not exists public.partidas (
  id uuid primary key default gen_random_uuid(),
  nombre text check (nombre is null or (char_length(nombre) between 1 and 20 and nombre = btrim(nombre) and nombre !~ '[[:cntrl:]]')),
  puntos integer not null check (puntos between 0 and 999),
  duracion real not null check (duracion between 0 and 7200),          -- segundos
  modo text not null check (modo in ('salto', 'polilla', 'escarabajo', 'teletransporte')),
  causa text not null check (causa in ('caida', 'choque', 'salida_tramo')),
  bonificador text check (bonificador in ('caracol', 'trebol')),
  version text not null check (char_length(version) between 1 and 20),
  creado timestamptz not null default now()
);
alter table public.partidas enable row level security;
drop policy if exists "leer partidas" on public.partidas;
create policy "leer partidas" on public.partidas for select to anon using (true);
drop policy if exists "apuntar partida" on public.partidas;
create policy "apuntar partida" on public.partidas for insert to anon with check (true);
revoke all on public.partidas from anon;
grant select on public.partidas to anon;
grant insert (nombre, puntos, duracion, modo, causa, bonificador, version) on public.partidas to anon;

-- 3) Mensaje del líder. Quién va primero lo decide el servidor con la misma regla que la página:
--    la mejor marca del periodo (prueba: todo lo anterior al torneo; torneo y después: solo
--    lo apuntado entre el inicio y el final) y, si hay empate, quien la hizo antes.
create or replace function public.lider_actual() returns text
language sql stable as $$
  select nombre from public.puntuaciones
  where case when now() < timestamptz '2026-12-05 23:00:00+00'
             then creado < timestamptz '2026-12-05 23:00:00+00'
             else creado >= timestamptz '2026-12-05 23:00:00+00' and creado < timestamptz '2026-12-07 21:00:00+00' end
  order by puntos desc, creado asc
  limit 1
$$;
grant execute on function public.lider_actual() to anon;

create table if not exists public.mensajes_lider (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (char_length(nombre) between 1 and 20 and nombre = btrim(nombre) and nombre !~ '[[:cntrl:]]'),
  texto text not null check (char_length(texto) between 1 and 80 and texto = btrim(texto) and texto !~ '[[:cntrl:]]'),
  creado timestamptz not null default now()
);
alter table public.mensajes_lider enable row level security;
drop policy if exists "leer mensajes" on public.mensajes_lider;
create policy "leer mensajes" on public.mensajes_lider for select to anon using (true);
drop policy if exists "solo el lider escribe" on public.mensajes_lider;
create policy "solo el lider escribe" on public.mensajes_lider for insert to anon
  with check (nombre = public.lider_actual());
revoke all on public.mensajes_lider from anon;
grant select on public.mensajes_lider to anon;
grant insert (nombre, texto) on public.mensajes_lider to anon;

-- Consultas útiles para el sábado (no hace falta ejecutarlas ahora):
--   select modo, causa, count(*), round(avg(puntos)) from public.partidas group by 1, 2 order by 3 desc;
--   select version, count(*), round(avg(puntos)), max(puntos), round(avg(duracion)) from public.partidas group by 1;
