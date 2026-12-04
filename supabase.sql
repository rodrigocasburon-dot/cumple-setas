-- Ranking del juego de las setas. Pegar entero en Supabase > SQL Editor > Run.
-- Cualquiera con la página puede leer el ranking y apuntar marcas, pero solo con uno de los
-- cuatro nombres y una puntuación entre 1 y 999. Nadie puede borrar ni cambiar filas desde la web.

create table if not exists public.puntuaciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null check (nombre in ('Dani', 'Kerry', 'Mikel', 'Rodrigo')),
  puntos integer not null check (puntos between 1 and 999),
  creado timestamptz not null default now()
);

alter table public.puntuaciones enable row level security;

drop policy if exists "leer ranking" on public.puntuaciones;
create policy "leer ranking" on public.puntuaciones for select to anon using (true);

drop policy if exists "apuntar marca" on public.puntuaciones;
create policy "apuntar marca" on public.puntuaciones for insert to anon with check (true);

revoke all on public.puntuaciones from anon;
grant select, insert on public.puntuaciones to anon;

-- Para borrar una marca falsa: Table Editor > puntuaciones, o bien
--   delete from public.puntuaciones where nombre = 'Dani' and puntos = 999;
