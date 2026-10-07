-- El peso sugerido vale para el ejercicio del CATÁLOGO, en cualquier día o
-- semana (no solo para el rutina_ejercicio del día donde se escribió). Se guarda
-- el ejercicio_id al escribir el mensaje, así sobrevive al `on delete set null`
-- de rutina_ejercicio_id. Aditiva.
alter table public.conversacion_mensajes add column ejercicio_id_ancla uuid;

create index conversacion_mensajes_ejercicio_ancla_idx
  on public.conversacion_mensajes (alumno_id, ejercicio_id_ancla)
  where ejercicio_id_ancla is not null and peso_sugerido is not null;

-- Lo completa un trigger y no enviar_mensaje_conversacion: así cubre cualquier
-- camino que inserte un mensaje anclado (envío normal y mensajes de sesión) sin
-- reescribir esas funciones. Solo en el INSERT; el valor no se recalcula después.
create function public.conversacion_mensajes_completar_ejercicio_ancla()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.rutina_ejercicio_id is not null and new.ejercicio_id_ancla is null then
    select re.ejercicio_id into new.ejercicio_id_ancla
    from public.rutina_ejercicios re
    where re.id = new.rutina_ejercicio_id;
  end if;
  return new;
end;
$$;

revoke all on function public.conversacion_mensajes_completar_ejercicio_ancla() from public, anon, authenticated;

create trigger conversacion_mensajes_completar_ejercicio_ancla
  before insert on public.conversacion_mensajes
  for each row execute function public.conversacion_mensajes_completar_ejercicio_ancla();

-- Los mensajes anclados que ya existen.
update public.conversacion_mensajes m
set ejercicio_id_ancla = re.ejercicio_id
from public.rutina_ejercicios re
where m.rutina_ejercicio_id = re.id and m.ejercicio_id_ancla is null;
