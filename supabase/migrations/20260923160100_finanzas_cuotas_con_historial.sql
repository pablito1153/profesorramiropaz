begin;

-- Finanzas deja de depender del período actual del alumno. Cada fila de
-- finanzas_mensualidades pasa a ser la cuota de UN período, con vida propia:
-- sobrevive al archivo del período, a que se borre el alumno y a que otro
-- admin toque el período. Ver docs/superpowers/specs/2026-09-23-finanzas-cuotas-design.md.
--
-- Fase 1 (esta migración): compatible con el código de Finanzas que sigue en
-- producción en `main`, que guarda con upsert sobre la clave vieja
-- (admin_id, alumno_id, periodo_inicio). Por eso esa clave se conserva y el
-- trigger que cierra la cuota vigente anterior ignora filas de la misma fecha.
-- La fase 2 (borrar la clave vieja y endurecer ese trigger) se aplica recién
-- cuando el código nuevo llegue a producción.

-- 1. Dueño del alumno. Las finanzas son del responsable del alumno, no del
--    admin que ejecuta la acción.
alter table public.alumnos
  add column if not exists owner_admin_id uuid references public.admins(id) on delete set null;

create index if not exists alumnos_owner_admin_id_idx on public.alumnos (owner_admin_id);

-- 2. Columnas nuevas de la cuota.
alter table public.finanzas_mensualidades
  add column if not exists fecha_pago date,
  add column if not exists alumno_nombre text,
  add column if not exists vigente boolean not null default true;

update public.finanzas_mensualidades m
set alumno_nombre = a.nombre
from public.alumnos a
where a.id = m.alumno_id and m.alumno_nombre is null;

-- Vigente = la cuota del período que el alumno tiene hoy. Si por la clave
-- vieja (que incluía admin_id) hubiera dos filas vigentes del mismo alumno,
-- queda vigente la última tocada.
update public.finanzas_mensualidades m
set vigente = exists (
  select 1 from public.alumnos a
  where a.id = m.alumno_id and a.periodo_inicio = m.periodo_inicio
);

update public.finanzas_mensualidades
set vigente = false
where id in (
  select id from (
    select id, row_number() over (partition by alumno_id order by updated_at desc) as orden
    from public.finanzas_mensualidades
    where vigente
  ) s
  where s.orden > 1
);

-- Cuotas ya pagadas antes de existir fecha_pago: la mejor aproximación es el
-- día en que se tocaron por última vez.
update public.finanzas_mensualidades
set fecha_pago = (updated_at at time zone 'America/Argentina/Buenos_Aires')::date
where estado_pago = 'pagado' and fecha_pago is null;

alter table public.finanzas_mensualidades alter column alumno_nombre set not null;

-- 3. Borrar un alumno no borra su historial financiero.
alter table public.finanzas_mensualidades
  drop constraint finanzas_mensualidades_alumno_id_fkey,
  alter column alumno_id drop not null,
  add constraint finanzas_mensualidades_alumno_id_fkey
    foreign key (alumno_id) references public.alumnos(id) on delete set null;

-- 4. Estado, monto y fecha de pago siempre coherentes.
alter table public.finanzas_mensualidades
  add constraint finanzas_mensualidades_monto_no_negativo
    check (monto is null or monto >= 0),
  add constraint finanzas_mensualidades_pagada_con_monto
    check (estado_pago <> 'pagado' or coalesce(monto, 0) > 0),
  add constraint finanzas_mensualidades_fecha_pago_segun_estado
    check ((estado_pago = 'pagado') = (fecha_pago is not null));

alter table public.finanzas_ingresos_extra
  add constraint finanzas_ingresos_extra_monto_positivo check (monto > 0),
  add constraint finanzas_ingresos_extra_cantidad_segun_concepto
    check ((concepto = 'antropometria') = (cantidad is not null) and (cantidad is null or cantidad > 0));

-- 5. Una sola cuota vigente por alumno.
create unique index if not exists finanzas_mensualidades_una_vigente_por_alumno
  on public.finanzas_mensualidades (alumno_id)
  where vigente and alumno_id is not null;

-- 6. Índices para filtrar por rango de fechas desde la base.
create index if not exists finanzas_mensualidades_admin_periodo_idx
  on public.finanzas_mensualidades (admin_id, periodo_inicio);
create index if not exists finanzas_mensualidades_admin_fecha_pago_idx
  on public.finanzas_mensualidades (admin_id, fecha_pago)
  where estado_pago = 'pagado';
create index if not exists finanzas_mensualidades_alumno_idx
  on public.finanzas_mensualidades (alumno_id);
create index if not exists finanzas_ingresos_extra_admin_fecha_idx
  on public.finanzas_ingresos_extra (admin_id, fecha);

-- 7. Reglas que valen venga de donde venga la escritura (código nuevo, código
--    viejo en producción o SQL a mano):
--    - al crear una cuota, queda a nombre del dueño del alumno (si tiene) y
--      con una copia de su nombre;
--    - pagada sin fecha → fecha de hoy en Argentina; pendiente → sin fecha;
--    - sin alumno (se borró) → deja de ser vigente.
create or replace function public.finanzas_mensualidad_completar()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_owner uuid;
  v_nombre text;
begin
  if tg_op = 'INSERT' and new.alumno_id is not null then
    select a.owner_admin_id, a.nombre into v_owner, v_nombre
    from public.alumnos a
    where a.id = new.alumno_id;
    if v_owner is not null then
      new.admin_id := v_owner;
    end if;
    new.alumno_nombre := coalesce(nullif(new.alumno_nombre, ''), v_nombre);
  end if;

  if new.estado_pago = 'pagado' and new.fecha_pago is null then
    new.fecha_pago := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  elsif new.estado_pago = 'pendiente' then
    new.fecha_pago := null;
  end if;

  if new.alumno_id is null then
    new.vigente := false;
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists finanzas_mensualidades_a_completar on public.finanzas_mensualidades;
create trigger finanzas_mensualidades_a_completar
  before insert or update on public.finanzas_mensualidades
  for each row execute function public.finanzas_mensualidad_completar();

-- Una cuota vigente nueva cierra la anterior del mismo alumno (el período
-- anterior se archivó). Fase 1: se ignoran filas de la misma fecha porque el
-- upsert del código viejo dispara este trigger aun cuando termina
-- actualizando la fila existente.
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
      and periodo_inicio <> new.periodo_inicio;
  end if;
  return new;
end;
$$;

drop trigger if exists finanzas_mensualidades_b_cerrar_vigente_anterior on public.finanzas_mensualidades;
create trigger finanzas_mensualidades_b_cerrar_vigente_anterior
  before insert on public.finanzas_mensualidades
  for each row execute function public.finanzas_mensualidad_cerrar_vigente_anterior();

revoke execute on function public.finanzas_mensualidad_completar() from public, anon, authenticated;
revoke execute on function public.finanzas_mensualidad_cerrar_vigente_anterior() from public, anon, authenticated;

commit;
