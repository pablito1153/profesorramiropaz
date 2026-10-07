-- Respuestas frecuentes del profe: frases cortas que cada admin arma para
-- insertar en los cuadros de respuesta (notificaciones y Comentarios). Son
-- propias de cada admin: la RLS no deja ver ni tocar las de otro. Aditiva.
--
-- `orden` no es único a propósito (igual que la posición de los fijados):
-- reordenar reescribe varias filas y un índice único chocaría a mitad de camino.

create table public.respuestas_frecuentes (
  id         uuid primary key default gen_random_uuid(),
  admin_id   uuid not null references public.admins(id) on delete cascade,
  texto      text not null check (char_length(btrim(texto)) between 1 and 300),
  orden      integer not null default 0 check (orden >= 0),
  created_at timestamptz not null default now()
);

create index respuestas_frecuentes_admin_idx on public.respuestas_frecuentes (admin_id, orden);

alter table public.respuestas_frecuentes enable row level security;

create policy "admin gestiona sus propias respuestas frecuentes"
  on public.respuestas_frecuentes
  for all
  to authenticated
  using ((select auth.uid()) = admin_id)
  with check ((select auth.uid()) = admin_id);
