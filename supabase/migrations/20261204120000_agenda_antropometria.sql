-- Agenda de antropometrías (2026-12-04).
--
-- El turnero deja de ser público: los turnos los carga Rami desde
-- /admin/turnos (service role). Esta migración:
--   - cierra el acceso de anon/authenticated a las dos tablas del turnero;
--   - borra lo que sólo servía al flujo público (códigos por mail,
--     reprogramación, un solo turno futuro por cliente);
--   - hace opcional el mail del cliente;
--   - agrega la marca del recordatorio copiado y el vínculo cobro ↔ turno;
--   - agrega mover_turno_antropometria (atómica).
-- Se puede correr dos veces sin error.

begin;

-- Mail y DNI opcionales; nunca "" (hay índice único sobre dni).
alter table public.antropometria_clientes alter column email drop not null;
update public.antropometria_clientes set email = null where email is not null and btrim(email) = '';
update public.antropometria_clientes set dni = null where dni is not null and btrim(dni) = '';

alter table public.turnos_antropometria
  add column if not exists recordatorio_enviado_en timestamptz;

-- Cobro de un turno = un ingreso de antropometrías en Finanzas.
alter table public.finanzas_ingresos_extra
  add column if not exists turno_id uuid references public.turnos_antropometria(id) on delete set null;
create unique index if not exists finanzas_ingresos_extra_turno_id_key
  on public.finanzas_ingresos_extra (turno_id) where turno_id is not null;

-- Flujo público: fuera.
drop trigger if exists trg_un_turno_futuro_por_cliente on public.turnos_antropometria;
drop function if exists public.validar_un_turno_futuro_por_cliente();
drop function if exists public.reprogramar_turno(uuid, uuid, uuid);
drop policy if exists "lectura publica solo disponibles" on public.turnos_antropometria;
drop table if exists public.turno_accesos;

alter table public.turnos_antropometria enable row level security;
alter table public.antropometria_clientes enable row level security;
revoke all on public.turnos_antropometria from anon, authenticated;
revoke all on public.antropometria_clientes from anon, authenticated;

-- rate_limits la siguen usando los logins: la limpieza queda sólo para eso.
create or replace function public.limpiar_seguridad_turnos()
returns void
language sql
set search_path = ''
as $$
  delete from public.rate_limits
  where ventana_inicio < now() - interval '1 day';
$$;
revoke all on function public.limpiar_seguridad_turnos() from public, anon, authenticated;
grant execute on function public.limpiar_seguridad_turnos() to service_role;

-- Mueve un turno reservado a un horario libre, en una sola transacción:
-- el paciente nunca queda sin turno ni con dos. El cobro (si hay) viaja
-- con el turno y toma la fecha nueva. Devuelve false si el origen no está
-- reservado o el destino no está libre.
create or replace function public.mover_turno_antropometria(p_origen uuid, p_destino uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_origen public.turnos_antropometria%rowtype;
  v_destino public.turnos_antropometria%rowtype;
begin
  if p_origen = p_destino then
    return false;
  end if;

  select * into v_origen from public.turnos_antropometria where id = p_origen for update;
  select * into v_destino from public.turnos_antropometria where id = p_destino for update;

  if v_origen.id is null or v_destino.id is null
     or v_origen.estado <> 'reservado' or v_destino.estado <> 'disponible' then
    return false;
  end if;

  update public.turnos_antropometria
    set estado = 'disponible', cliente_id = null, recordatorio_enviado_en = null
    where id = p_origen;

  update public.turnos_antropometria
    set estado = 'reservado', cliente_id = v_origen.cliente_id, recordatorio_enviado_en = null
    where id = p_destino;

  update public.finanzas_ingresos_extra
    set turno_id = p_destino, fecha = v_destino.fecha
    where turno_id = p_origen;

  return true;
end;
$$;
revoke all on function public.mover_turno_antropometria(uuid, uuid) from public, anon, authenticated;
grant execute on function public.mover_turno_antropometria(uuid, uuid) to service_role;

commit;
