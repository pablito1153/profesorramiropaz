-- Notificaciones del panel admin: la campana del profe. Genérica (un `tipo` y
-- sus `datos`), aunque por ahora el único tipo es 'entrenamiento_completado'.
-- Ver docs/superpowers/specs/2026-10-05-notificaciones-admin-design.md.
--
-- Aditiva: la tabla es nueva y lo único que toca de lo existente es un trigger
-- AFTER DELETE en `sesiones` que borra la notificación de la sesión borrada.

create table public.notificaciones (
  id          uuid primary key default gen_random_uuid(),
  -- Destinatario: el dueño del alumno (`alumnos.owner_admin_id`) al momento de
  -- crearla. Si después cambia el responsable, la notificación se queda con
  -- quien la recibió.
  admin_id    uuid not null references public.admins(id) on delete cascade,
  -- Nullable para tipos futuros que no sean de un alumno.
  alumno_id   uuid references public.alumnos(id) on delete cascade,
  -- Sumar un tipo nuevo: agregarlo acá y en REGISTRO_NOTIFICACIONES (lib/notificaciones.ts).
  tipo        text not null check (tipo in ('entrenamiento_completado')),
  -- Texto ya armado al crearla (con el nombre del alumno de ese momento).
  titulo      text not null check (char_length(titulo) between 1 and 300),
  -- Preview corta (la recorta la app a 140 caracteres).
  cuerpo      text check (cuerpo is null or char_length(cuerpo) between 1 and 300),
  -- Lo mínimo para mostrar el renglón y navegar al recurso; nada de copiar
  -- lo que ya se puede leer de la sesión.
  datos       jsonb not null default '{}'::jsonb check (jsonb_typeof(datos) = 'object'),
  -- null = no leída.
  leida_at    timestamptz,
  created_at  timestamptz not null default now()
);

-- La campana lista las últimas de un admin y cuenta sus no leídas.
create index notificaciones_admin_fecha_idx on public.notificaciones (admin_id, created_at desc);
create index notificaciones_admin_no_leidas_idx on public.notificaciones (admin_id) where leida_at is null;
create index notificaciones_alumno_idx on public.notificaciones (alumno_id);
-- Para el trigger de limpieza: buscar la notificación de una sesión.
create index notificaciones_sesion_idx on public.notificaciones ((datos->>'sesionId'))
  where tipo = 'entrenamiento_completado';

alter table public.notificaciones enable row level security;

-- Cada admin ve y marca solo las suyas. Estas policies son también las que usa
-- Realtime para decidir qué INSERT le llegan a cada navegador.
create policy "admin lee sus notificaciones"
  on public.notificaciones for select to authenticated
  using (admin_id = (select auth.uid()));

create policy "admin marca sus notificaciones"
  on public.notificaciones for update to authenticated
  using (admin_id = (select auth.uid()))
  with check (admin_id = (select auth.uid()));

-- Nadie inserta ni borra con su sesión: las crea el servidor con la clave de
-- servicio (un alumno no puede fabricarlas). Con su sesión, el admin solo
-- puede tocar `leida_at`.
revoke all on table public.notificaciones from anon, authenticated;
grant select on table public.notificaciones to authenticated;
grant update (leida_at) on table public.notificaciones to authenticated;

-- Si se borra la sesión (el profe reabre el día, se borra el día o el alumno,
-- o guardarSesionAction deshace un guardado a medias), su notificación deja de
-- tener sentido. Es `security definer` porque ese último borrado lo hace el
-- alumno con su propia sesión, que no tiene permisos sobre `notificaciones`:
-- sin esto, su rollback fallaría.
create function public.notificaciones_limpiar_sesion_borrada()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.notificaciones
  where tipo = 'entrenamiento_completado'
    and datos->>'sesionId' = old.id::text;
  return old;
end;
$$;

-- Nadie la llama a mano; el trigger la ejecuta igual.
revoke all on function public.notificaciones_limpiar_sesion_borrada() from public, anon, authenticated;

create trigger sesiones_limpiar_notificaciones
  after delete on public.sesiones
  for each row execute function public.notificaciones_limpiar_sesion_borrada();

-- La campana se entera de las nuevas sin recargar.
alter publication supabase_realtime add table public.notificaciones;
