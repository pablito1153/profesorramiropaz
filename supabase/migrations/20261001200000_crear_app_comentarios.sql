-- Mensajes de los alumnos al profe: sugerencias de mejora de la app y avisos
-- de que algo no funciona. El alumno solo puede insertar; el profe (admin) los
-- lee y cambia el estado. Aditiva: no toca ninguna tabla existente.

create table public.app_comentarios (
  id          uuid primary key default gen_random_uuid(),
  alumno_id   uuid not null references public.alumnos(id) on delete cascade,
  tipo        text not null check (tipo in ('sugerencia', 'bug')),
  -- Mismo tope que LARGO_MAXIMO_MENSAJE en lib/mensajes-alumnos.ts. Sin
  -- espacios en los costados, como los deja la validación de la app.
  mensaje     text not null check (char_length(mensaje) between 1 and 1000 and mensaje = btrim(mensaje)),
  estado      text not null default 'nuevo'
              check (estado in ('nuevo', 'leido', 'aprobado', 'resuelto', 'descartado')),
  -- Contexto que arma la app sola, para que el profe no tenga que preguntar.
  version_app text check (version_app is null or char_length(version_app) <= 20),
  pantalla    text check (pantalla is null or char_length(pantalla) <= 200),
  dispositivo text check (dispositivo is null or char_length(dispositivo) <= 300),
  created_at  timestamptz not null default now(),
  -- Una sugerencia se aprueba y un bug se resuelve; no al revés.
  constraint app_comentarios_estado_segun_tipo_chk check (
    (estado <> 'aprobado' or tipo = 'sugerencia')
    and (estado <> 'resuelto' or tipo = 'bug')
  )
);

-- La bandeja filtra por estado y ordena por fecha; el límite de ritmo y la FK
-- buscan por alumno y fecha.
create index app_comentarios_estado_idx on public.app_comentarios (estado, created_at desc);
create index app_comentarios_alumno_idx on public.app_comentarios (alumno_id, created_at desc);

alter table public.app_comentarios enable row level security;

-- Límite de ritmo: un mensaje cada 15 segundos por alumno (mismo número que
-- SEGUNDOS_ENTRE_MENSAJES en lib/mensajes-alumnos.ts). Vive en la base y no solo
-- en la acción del servidor porque el alumno tiene permiso de INSERT y podría
-- insertar directo con su sesión. Es `security definer` porque el alumno no
-- tiene policy de SELECT: con sus propios permisos no vería sus mensajes
-- anteriores y el límite nunca saltaría. El lock por alumno hace que dos envíos
-- simultáneos se turnen en vez de pasar los dos.
create function public.app_comentarios_limitar_ritmo()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.alumno_id::text, 0));

  if exists (
    select 1 from public.app_comentarios
    where alumno_id = new.alumno_id
      and created_at > now() - interval '15 seconds'
  ) then
    raise exception 'ritmo_limitado' using errcode = 'P0001';
  end if;

  return new;
end
$$;

-- Nadie la llama a mano; el trigger la ejecuta igual.
revoke all on function public.app_comentarios_limitar_ritmo() from public, anon, authenticated;

create trigger app_comentarios_limitar_ritmo
  before insert on public.app_comentarios
  for each row execute function public.app_comentarios_limitar_ritmo();

-- El alumno solo inserta lo suyo y estando activo (auth.uid() decide quién es
-- el dueño, nunca lo que mande el cliente). No tiene select, update ni delete.
create policy "alumno envia sus mensajes"
  on public.app_comentarios for insert to authenticated
  with check (
    (select auth.uid()) = alumno_id
    and exists (
      select 1 from public.alumnos a
      where a.id = (select auth.uid()) and a.activo
    )
  );

create policy "admins gestionan los mensajes"
  on public.app_comentarios for all to authenticated
  using (exists (select 1 from public.admins where id = (select auth.uid())))
  with check (exists (select 1 from public.admins where id = (select auth.uid())));
