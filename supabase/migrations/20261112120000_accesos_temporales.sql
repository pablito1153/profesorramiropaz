-- Clave temporal de cada alumno, para que el profe pueda volver a mandarle
-- el acceso (por mail o WhatsApp) si se lo pide. Vive sólo mientras sea la
-- clave real de la cuenta: en cuanto el alumno elige la suya (Perfil, o el
-- link de "olvidé mi contraseña") el trigger de abajo borra la fila, y ya no
-- hay nada que reenviar. Aditiva: el código anterior no conoce la tabla.

create table public.accesos_temporales (
  alumno_id uuid primary key references public.alumnos (id) on delete cascade,
  password text not null,
  creado_en timestamptz not null default now()
);

-- Sin policies: sólo la service role (el admin, desde el servidor) la lee y
-- la escribe. Ni el alumno ni el navegador del profe la tocan directo.
alter table public.accesos_temporales enable row level security;
revoke all on public.accesos_temporales from anon, authenticated;

-- Cualquier cambio de clave en Auth invalida la temporal, venga de donde
-- venga (updateUser del alumno, recuperación por mail, el dashboard).
create function public.borrar_acceso_temporal_al_cambiar_clave()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.accesos_temporales where alumno_id = new.id;
  return new;
end;
$$;

revoke all on function public.borrar_acceso_temporal_al_cambiar_clave() from public, anon, authenticated;

create trigger borrar_acceso_temporal_al_cambiar_clave
  after update of encrypted_password on auth.users
  for each row
  when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.borrar_acceso_temporal_al_cambiar_clave();
