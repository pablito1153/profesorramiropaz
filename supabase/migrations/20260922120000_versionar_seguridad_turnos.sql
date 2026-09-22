begin;

-- Estas tablas existían solamente en SUPABASE_SETUP.md. Se versionan para
-- que un deploy nuevo no pueda quedar sin sesiones ni rate limiting.
create table if not exists public.turno_accesos (
  id uuid primary key default gen_random_uuid(),
  cliente_id uuid not null references public.antropometria_clientes(id) on delete cascade,
  codigo_hash text not null,
  intentos int not null default 0,
  expira_en timestamptz not null,
  verificado_en timestamptz,
  sesion_hash text,
  sesion_expira_en timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_turno_accesos_sesion on public.turno_accesos (sesion_hash);
create index if not exists idx_turno_accesos_cliente on public.turno_accesos (cliente_id);
alter table public.turno_accesos enable row level security;
revoke all on public.turno_accesos from anon, authenticated;

create table if not exists public.rate_limits (
  clave text primary key,
  contador int not null default 0 check (contador >= 0),
  ventana_inicio timestamptz not null default now()
);

create index if not exists idx_rate_limits_ventana on public.rate_limits (ventana_inicio);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.consumir_rate_limit(
  p_clave text,
  p_max int,
  p_ventana_seg int
) returns boolean
language plpgsql
set search_path = ''
as $$
declare
  v_contador int;
begin
  if length(p_clave) > 300 or p_max < 1 or p_ventana_seg < 1 then
    return false;
  end if;

  insert into public.rate_limits (clave, contador, ventana_inicio)
  values (p_clave, 1, now())
  on conflict (clave) do update
    set contador = case
          when public.rate_limits.ventana_inicio < now() - make_interval(secs => p_ventana_seg)
          then 1
          else public.rate_limits.contador + 1
        end,
        ventana_inicio = case
          when public.rate_limits.ventana_inicio < now() - make_interval(secs => p_ventana_seg)
          then now()
          else public.rate_limits.ventana_inicio
        end
  returning contador into v_contador;

  return v_contador <= p_max;
end;
$$;

revoke all on function public.consumir_rate_limit(text, int, int) from public, anon, authenticated;
grant execute on function public.consumir_rate_limit(text, int, int) to service_role;

-- Se puede invocar diariamente desde Supabase Cron. Mantiene acotadas ambas
-- tablas sin dar acceso de borrado a los roles públicos.
create or replace function public.limpiar_seguridad_turnos()
returns void
language sql
set search_path = ''
as $$
  delete from public.turno_accesos
  where expira_en < now() - interval '1 day'
    and (sesion_expira_en is null or sesion_expira_en < now() - interval '1 day');

  delete from public.rate_limits
  where ventana_inicio < now() - interval '1 day';
$$;

revoke all on function public.limpiar_seguridad_turnos() from public, anon, authenticated;
grant execute on function public.limpiar_seguridad_turnos() to service_role;

commit;
