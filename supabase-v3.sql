-- Juego de las setas, versión 3 (pegar entero en Supabase > SQL Editor > Run).
-- Corrige lo único que falló en la comprobación de la v2: en «puntuaciones» anon seguía pudiendo
-- enviar la fecha («creado»), pese al grant por columnas. Un disparador la fija siempre en el
-- servidor, así que da igual qué permisos tenga la tabla. Lo mismo para el id.
create or replace function public.fecha_servidor() returns trigger
language plpgsql as $$
begin
  new.creado := now();
  new.id := gen_random_uuid();
  return new;
end $$;

drop trigger if exists fecha_servidor on public.puntuaciones;
create trigger fecha_servidor before insert on public.puntuaciones
  for each row execute function public.fecha_servidor();

drop trigger if exists fecha_servidor on public.partidas;
create trigger fecha_servidor before insert on public.partidas
  for each row execute function public.fecha_servidor();

drop trigger if exists fecha_servidor on public.mensajes_lider;
create trigger fecha_servidor before insert on public.mensajes_lider
  for each row execute function public.fecha_servidor();
