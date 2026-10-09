-- Valores exactos que tiene que dejar la migración sobre escenario-migracion.sql.
-- Lo corre supabase/tests/ensayo.mjs después de la primera corrida de la migración.
do $$
declare
  c public.conversaciones;
  m public.conversacion_mensajes;
  n integer;
begin
  -- Q: una sola conversación, la más vieja, con los 4 mensajes.
  select count(*) into n from public.conversaciones where alumno_id = '9b000000-0000-4000-8000-000000000001';
  if n <> 1 then raise exception 'FALLO escenario 1: Q tiene % conversaciones', n; end if;
  select * into c from public.conversaciones where alumno_id = '9b000000-0000-4000-8000-000000000001';
  if c.id <> 'a3000000-0000-4000-8000-000000000001' then raise exception 'FALLO escenario 2: no quedo la mas vieja'; end if;
  if c.dia_id is not null then raise exception 'FALLO escenario 3: dia_id no quedo en null'; end if;
  select count(*) into n from public.conversacion_mensajes where conversacion_id = c.id;
  if n <> 4 then raise exception 'FALLO escenario 4: la conversacion de Q tiene % mensajes', n; end if;

  -- Cabecera: los últimos son los máximos.
  if c.ultimo_mensaje_at <> '2026-01-06 10:00+00' or c.ultimo_del_alumno_at <> '2026-01-05 10:05+00'
     or c.ultimo_del_profe_at <> '2026-01-06 10:00+00' then
    raise exception 'FALLO escenario 5: ultimos % % %', c.ultimo_mensaje_at, c.ultimo_del_alumno_at, c.ultimo_del_profe_at;
  end if;
  -- Lectura conservadora: justo antes del primer mensaje sin leer de cada lado.
  if c.leida_alumno_at <> timestamptz '2026-01-06 10:00+00' - interval '1 microsecond' then
    raise exception 'FALLO escenario 6: leida_alumno_at %', c.leida_alumno_at;
  end if;
  if c.leida_profe_at <> timestamptz '2026-01-05 10:05+00' - interval '1 microsecond' then
    raise exception 'FALLO escenario 7: leida_profe_at %', c.leida_profe_at;
  end if;

  -- Notificaciones: las dos apuntan a la que queda y solo la más reciente sigue pendiente.
  select count(*) into n from public.notificaciones
  where alumno_id = '9b000000-0000-4000-8000-000000000001' and datos->>'conversacionId' = c.id::text;
  if n <> 2 then raise exception 'FALLO escenario 8: notificaciones re-apuntadas %', n; end if;
  if (select leida_at from public.notificaciones where id = 'a5000000-0000-4000-8000-000000000001') is null then
    raise exception 'FALLO escenario 9: la notificacion vieja sigue pendiente';
  end if;
  if (select leida_at from public.notificaciones where id = 'a5000000-0000-4000-8000-000000000002') is not null then
    raise exception 'FALLO escenario 10: la notificacion mas reciente no quedo pendiente';
  end if;

  -- R: la copia pasa a ser el renglón del comentario, con la fecha de su fila.
  select * into m from public.conversacion_mensajes where id = 'a4000000-0000-4000-8000-000000000005';
  if m.origen <> 'comentario_ejercicio' or m.sesion_ejercicio_id <> 'a2000000-0000-4000-8000-000000000001'
     or m.texto is not null or m.created_at <> '2026-02-01 10:00:01+00' or m.importado then
    raise exception 'FALLO escenario 11: copia mal convertida %', m;
  end if;
  -- El mismo texto una hora después queda como mensaje.
  select * into m from public.conversacion_mensajes where id = 'a4000000-0000-4000-8000-000000000006';
  if m.origen <> 'mensaje' or m.texto <> 'Me costó' or m.sesion_ejercicio_id is not null then
    raise exception 'FALLO escenario 12: un mensaje que no era copia cambio %', m;
  end if;
  -- El comentario sin copia entra importado; ninguno queda duplicado.
  select * into m from public.conversacion_mensajes where sesion_ejercicio_id = 'a2000000-0000-4000-8000-000000000002';
  if not found or not m.importado or m.created_at <> '2026-02-01 10:00:02+00' then
    raise exception 'FALLO escenario 13: comentario sin copia %', m;
  end if;
  select count(*) into n from public.conversacion_mensajes where alumno_id = '9b000000-0000-4000-8000-000000000002';
  if n <> 3 then raise exception 'FALLO escenario 14: R tiene % renglones (esperaba 3)', n; end if;
  -- R no tenía nada sin leer: lo importado no cambia su lectura.
  if (select leida_profe_at from public.conversaciones where alumno_id = '9b000000-0000-4000-8000-000000000002')
     <> '2026-02-01 12:00+00' then
    raise exception 'FALLO escenario 15: cambio la lectura del profe de R';
  end if;
end $$;

select 'ESCENARIO OK' as escenario;
