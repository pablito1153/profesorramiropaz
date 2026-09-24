-- Fotos de progreso del alumno (Historial): frente, perfil y espalda por
-- fecha. Una "toma" es el conjunto de fotos de un alumno en un día, así que
-- no necesita tabla propia: alcanza con (alumno_id, fecha).
--
-- Las ven el alumno y los admins; sólo el alumno sube y borra. La app lee y
-- escribe siempre desde el servidor con la service role (después de
-- verificar la sesión), igual que antropometria-resultados: la RLS de acá es
-- la defensa por si alguien consulta la tabla directo con la anon key.
create table public.progreso_fotos (
  id           uuid primary key default gen_random_uuid(),
  alumno_id    uuid not null references public.alumnos(id) on delete cascade,
  fecha        date not null,
  pose         text not null check (pose in ('frente', 'perfil', 'espalda')),
  storage_path text not null unique,
  created_at   timestamptz not null default now(),
  -- Una foto por pose por día: subir otra la reemplaza (upsert desde la app).
  unique (alumno_id, fecha, pose)
);

create index progreso_fotos_alumno_fecha_idx on public.progreso_fotos (alumno_id, fecha desc);

alter table public.progreso_fotos enable row level security;
revoke all on table public.progreso_fotos from anon;

create policy "alumno lee sus fotos de progreso"
  on public.progreso_fotos for select to authenticated
  using ((select auth.uid()) = alumno_id);

create policy "alumno sube sus fotos de progreso"
  on public.progreso_fotos for insert to authenticated
  with check ((select auth.uid()) = alumno_id);

create policy "alumno borra sus fotos de progreso"
  on public.progreso_fotos for delete to authenticated
  using ((select auth.uid()) = alumno_id);

create policy "admins leen las fotos de progreso"
  on public.progreso_fotos for select to authenticated
  using (exists (select 1 from public.admins where id = (select auth.uid())));

-- Bucket privado y sin policies en storage.objects: sólo la service role
-- (el servidor) puede leer o escribir. Las fotos se muestran con URLs
-- firmadas de 1 hora.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progreso-fotos', 'progreso-fotos', false, 2097152, array['image/webp']);
