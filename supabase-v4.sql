-- Juego de las setas, versión 4 (pegar entero en Supabase > SQL Editor > Run).
-- Cada navegador tiene una clave secreta. El nombre pertenece a la primera clave que lo reclama:
--   · cambiar de nombre renombra todas tus marcas (no crea un perfil nuevo);
--   · nadie puede apuntar marcas, partidas ni mensajes con un nombre que no es suyo.
-- La clave solo se guarda en la tabla «duenos», que anon no puede leer (RLS sin políticas).
-- Las escrituras pasan a hacerse solo con funciones del servidor; anon ya no inserta directamente.

-- 1) Dueños de los nombres
create table if not exists public.duenos (
  nombre text primary key check (char_length(nombre) between 1 and 20 and nombre = btrim(nombre) and nombre !~ '[[:cntrl:]]'),
  clave uuid not null unique,
  creado timestamptz not null default now()
);
alter table public.duenos enable row level security;
revoke all on public.duenos from anon, authenticated, public;

-- 2) Sin escrituras directas: solo lectura en las tablas públicas
revoke insert, update, delete on public.puntuaciones, public.partidas, public.mensajes_lider from anon, authenticated, public;
drop policy if exists "apuntar marca" on public.puntuaciones;
drop policy if exists "apuntar partida" on public.partidas;
drop policy if exists "solo el lider escribe" on public.mensajes_lider;

-- 3) Reclamar o cambiar el nombre. Devuelve el nombre; error «ocupado» si es de otra clave.
create or replace function public.reclamar(p_clave uuid, p_nombre text) returns text
language plpgsql security definer set search_path = public as $$
declare
  n text := btrim(regexp_replace(coalesce(p_nombre, ''), '\s+', ' ', 'g'));
  viejo text;
begin
  if p_clave is null then raise exception 'sin clave'; end if;
  if char_length(n) not between 1 and 20 or n ~ '[[:cntrl:]]' then raise exception 'nombre no valido'; end if;
  if exists (select 1 from duenos where nombre = n and clave <> p_clave) then raise exception 'ocupado'; end if;
  select nombre into viejo from duenos where clave = p_clave;
  if viejo is null then
    insert into duenos (nombre, clave) values (n, p_clave);
  elsif viejo <> n then
    update duenos set nombre = n where clave = p_clave;
    update puntuaciones set nombre = n where nombre = viejo;
    update partidas set nombre = n where nombre = viejo;
    update mensajes_lider set nombre = n where nombre = viejo;
  end if;
  return n;
end $$;

-- 4) Apuntar una marca con el nombre de la clave
create or replace function public.apuntar(p_clave uuid, p_puntos integer) returns void
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select nombre into n from duenos where clave = p_clave;
  if n is null then raise exception 'sin nombre'; end if;
  insert into puntuaciones (nombre, puntos) values (n, p_puntos);
end $$;

-- 5) Registrar una partida (sin nombre si la clave aún no tiene uno)
create or replace function public.registrar_partida(p_clave uuid, p_puntos integer, p_duracion real, p_modo text,
  p_causa text, p_bonificador text, p_version text) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into partidas (nombre, puntos, duracion, modo, causa, bonificador, version)
  values ((select nombre from duenos where clave = p_clave), p_puntos, p_duracion, p_modo, p_causa, p_bonificador, p_version);
end $$;

-- 6) Mensaje del líder: solo si el nombre de la clave va primero ahora mismo
create or replace function public.mensaje_lider(p_clave uuid, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare n text;
begin
  select nombre into n from duenos where clave = p_clave;
  if n is null or n is distinct from public.lider_actual() then raise exception 'no eres el lider'; end if;
  insert into mensajes_lider (nombre, texto) values (n, btrim(regexp_replace(coalesce(p_texto, ''), '\s+', ' ', 'g')));
end $$;

revoke all on function public.reclamar(uuid, text), public.apuntar(uuid, integer),
  public.registrar_partida(uuid, integer, real, text, text, text, text), public.mensaje_lider(uuid, text) from public;
grant execute on function public.reclamar(uuid, text), public.apuntar(uuid, integer),
  public.registrar_partida(uuid, integer, real, text, text, text, text), public.mensaje_lider(uuid, text) to anon;
