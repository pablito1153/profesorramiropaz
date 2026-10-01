-- Fase 2 de Finanzas (ver docs/superpowers/specs/2026-09-23-finanzas-cuotas-design.md
-- y 2026-10-01-finanzas-gastos-design.md).
--
-- El código viejo guardaba cuotas con un upsert sobre (admin_id, alumno_id,
-- periodo_inicio). Ese código ya no está en producción, así que la clave se puede
-- borrar. Con ella, recrear un período con la misma fecha que uno archivado deja
-- de dar error: crea la cuota nueva y archiva la vigente.

alter table public.finanzas_mensualidades
  drop constraint if exists finanzas_mensualidades_admin_id_alumno_id_periodo_inicio_key;

-- Una cuota vigente nueva cierra la anterior del mismo alumno. Antes se ignoraban
-- las filas de la misma fecha (por el upsert viejo); ahora se ignora sólo la fila
-- que se está insertando.
create or replace function public.finanzas_mensualidad_cerrar_vigente_anterior()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.vigente and new.alumno_id is not null then
    update public.finanzas_mensualidades
    set vigente = false
    where alumno_id = new.alumno_id
      and vigente
      and id <> new.id;
  end if;
  return new;
end;
$$;

revoke execute on function public.finanzas_mensualidad_cerrar_vigente_anterior() from public, anon, authenticated;
