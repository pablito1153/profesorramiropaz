begin;

-- El alumno elige si su profe puede ver sus fotos de progreso: con el
-- interruptor apagado, la sección pasa a ser un registro personal.
--
-- Por defecto se comparten, que es como funcionaba hasta ahora y lo que
-- decía la pantalla ("las ven vos y tu profe").
alter table public.alumnos
  add column if not exists fotos_progreso_compartidas boolean not null default true;

-- La app lee las fotos desde el servidor con la service role y ahí aplica
-- este flag (lib/fotos-progreso-server.ts). La policy de admins es la
-- defensa por si alguien consulta la tabla directo con su sesión: ahora
-- además exige que el alumno las comparta. Como `alumnos` no tiene policy de
-- lectura para admins, en la práctica un admin nunca las lee directo; sólo
-- el servidor, que respeta el flag.
drop policy if exists "admins leen las fotos de progreso" on public.progreso_fotos;

create policy "admins leen las fotos de progreso compartidas"
  on public.progreso_fotos for select to authenticated
  using (
    exists (select 1 from public.admins where id = (select auth.uid()))
    and exists (
      select 1 from public.alumnos a
      where a.id = progreso_fotos.alumno_id and a.fotos_progreso_compartidas
    )
  );

commit;
