# Configuración de Supabase — Turnero de Antropometrías

Guía paso a paso para dejar la base de datos funcionando.

---

## 1. Crear el proyecto

1. Entrá a [supabase.com](https://supabase.com) e iniciá sesión (o creá una cuenta gratis).
2. Click en **New Project**.
3. Elegí un nombre (ej: `turnero-rami`), una contraseña de base de datos (guardala) y la región **South America (São Paulo)** para menor latencia desde Argentina.
4. Esperá ~2 minutos a que el proyecto se aprovisione.

## 2. Crear la tabla y las políticas de seguridad

En el panel de Supabase, andá a **SQL Editor → New query**, pegá TODO este bloque y ejecutalo (botón **Run**):

```sql
-- =========================================================
-- Identidad del cliente (nombre, mail, celular de WhatsApp, DNI),
-- persistente entre turnos y separada de "alumnos" (clientes de
-- entrenamiento) — ver lib/turnos.ts.
-- =========================================================
create table public.antropometria_clientes (
  id         uuid primary key default gen_random_uuid(),
  nombre     text not null,
  email      text not null,
  telefono   text not null,
  dni        text,
  created_at timestamptz not null default now()
);

-- Único por DNI, pero permite múltiples NULL.
create unique index antropometria_clientes_dni_idx on public.antropometria_clientes (dni);

alter table public.antropometria_clientes enable row level security;
-- Sin policies: cerrado por defecto, solo accesible con service_role
-- (reservar, buscar y liberar corren server-side, ver más abajo).

-- =========================================================
-- Tabla principal de turnos
-- =========================================================
create table public.turnos_antropometria (
  id         uuid primary key default gen_random_uuid(),
  fecha      date not null,
  hora       time not null,
  estado     text not null default 'disponible'
             check (estado in ('disponible', 'reservado', 'cancelado')),
  cliente_id uuid references public.antropometria_clientes(id),
  created_at timestamptz not null default now(),
  unique (fecha, hora)          -- no puede haber dos turnos en el mismo slot
);

-- Índice para las consultas del flujo público (próximos turnos disponibles)
create index idx_turnos_estado_fecha
  on public.turnos_antropometria (estado, fecha, hora);

-- =========================================================
-- Row Level Security (RLS)
-- =========================================================
alter table public.turnos_antropometria enable row level security;

-- Cualquiera puede LEER solo los turnos DISPONIBLES (necesario para
-- mostrar disponibilidad en /turnos sin login). Esas filas nunca tienen
-- cliente asociado (cliente_id es null hasta que se reservan), así que
-- esta lectura pública no expone PII. Los turnos reservados NO son
-- legibles por esta policy: verlos (admin, o "mi turno" por DNI) pasa
-- por server actions con la clave service_role (ver
-- app/turnos/actions.ts y app/admin/turnos/actions.ts), que ignora RLS
-- y valida en el propio código quién puede pedir qué.
create policy "lectura publica solo disponibles"
  on public.turnos_antropometria
  for select
  using (estado = 'disponible');

-- No hay policies de INSERT/UPDATE/DELETE para anon/authenticated:
-- reservar, liberar, reprogramar y las operaciones del panel admin
-- (generar bloques, borrar día) corren enteramente server-side con
-- service_role.

-- =========================================================
-- Un cliente no puede tener dos turnos reservados A FUTURO a la vez.
--
-- Esto NO puede ser un índice único parcial: los turnos que ya pasaron se
-- quedan en estado 'reservado' para siempre, así que un índice sobre
-- (cliente_id) where estado = 'reservado' también los cuenta, y le impide a
-- la persona sacar un turno nuevo alegando que "ya tiene uno". La condición
-- de fecha no se puede meter en el predicado del índice porque `now()` no es
-- IMMUTABLE, así que la regla va en un trigger.
-- =========================================================
create or replace function public.validar_un_turno_futuro_por_cliente()
returns trigger
language plpgsql
as $$
begin
  if new.estado = 'reservado' and new.cliente_id is not null then
    -- Serializa las escrituras de un mismo cliente dentro de la transacción.
    -- Sin esto, dos reservas simultáneas del mismo DNI no se ven entre sí
    -- (READ COMMITTED no muestra filas todavía sin commitear) y las dos pasan
    -- la validación de abajo, dejando a esa persona con dos turnos. El índice
    -- único que este trigger reemplaza daba esa garantía de arriba; acá hay
    -- que pedirla explícitamente. El lock se libera solo al terminar la
    -- transacción, y es reentrante: reprogramar_turno, que hace dos UPDATE
    -- del mismo cliente, lo toma una sola vez.
    perform pg_advisory_xact_lock(hashtext(new.cliente_id::text));

    if exists (
      select 1
      from public.turnos_antropometria t
      where t.cliente_id = new.cliente_id
        and t.estado = 'reservado'
        and t.id <> new.id
        -- (fecha + hora) del turno contra el ahora argentino: un turno de hoy
        -- más temprano ya pasó y no debe bloquear nada.
        and (t.fecha + t.hora) > (now() at time zone 'America/Argentina/Buenos_Aires')
    ) then
      -- 23505 (unique_violation) a propósito: es el código que la app ya
      -- traduce a "ese DNI ya tiene un turno" (ver lib/turnos.ts).
      raise exception 'Ese cliente ya tiene un turno reservado a futuro'
        using errcode = '23505';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_un_turno_futuro_por_cliente on public.turnos_antropometria;
create trigger trg_un_turno_futuro_por_cliente
  before insert or update on public.turnos_antropometria
  for each row
  execute function public.validar_un_turno_futuro_por_cliente();

-- =========================================================
-- Reprogramar (liberar el viejo + reservar el nuevo) en una sola
-- transacción, así el cliente nunca se queda sin ningún turno si el
-- nuevo horario se ocupó justo antes.
-- =========================================================
create function public.reprogramar_turno(
  p_turno_actual_id uuid,
  p_nuevo_turno_id uuid,
  p_cliente_id uuid
) returns text
language plpgsql
as $$
begin
  update public.turnos_antropometria
  set estado = 'disponible', cliente_id = null
  where id = p_turno_actual_id and estado = 'reservado' and cliente_id = p_cliente_id;

  if not found then
    return 'NO_ENCONTRADO';
  end if;

  update public.turnos_antropometria
  set estado = 'reservado', cliente_id = p_cliente_id
  where id = p_nuevo_turno_id and estado = 'disponible';

  if not found then
    raise exception 'OCUPADO';
  end if;

  return 'OK';
end;
$$;

-- =========================================================
-- Verificación por código para gestionar un turno.
--
-- Antes alcanzaba con saber un DNI: la búsqueda devolvía nombre, mail y
-- teléfono, y cancelar/reprogramar aceptaban el cliente_id como parámetro.
-- Es decir, el espacio de DNIs (chico y enumerable) era la única barrera
-- entre cualquiera y los datos personales de todos los pacientes.
--
-- Ahora: DNI -> código de 6 dígitos al mail YA registrado -> cookie de
-- sesión. Ver lib/turno-sesion.ts.
-- =========================================================
create table if not exists public.turno_accesos (
  id               uuid primary key default gen_random_uuid(),
  cliente_id       uuid not null references public.antropometria_clientes(id) on delete cascade,
  codigo_hash      text not null,          -- sha256 del código; el código en claro sólo viaja por mail
  intentos         int  not null default 0,
  expira_en        timestamptz not null,
  verificado_en    timestamptz,            -- se completa al acertar el código
  sesion_hash      text,                   -- sha256 del token de sesión, emitido al verificar
  sesion_expira_en timestamptz,
  created_at       timestamptz not null default now()
);

create index if not exists idx_turno_accesos_sesion on public.turno_accesos (sesion_hash);
create index if not exists idx_turno_accesos_cliente on public.turno_accesos (cliente_id);

alter table public.turno_accesos enable row level security;
-- Sin policies: cerrado por defecto, sólo accesible con service_role.

-- =========================================================
-- Rate limiting. Los Server Actions públicos (reservar, pedir código,
-- verificar) y los logins corren sin nadie delante que los atienda, así que
-- el tope de intentos se lleva acá. Ver lib/rate-limit.ts.
-- =========================================================
create table if not exists public.rate_limits (
  clave          text primary key,
  contador       int not null default 0,
  ventana_inicio timestamptz not null default now()
);

alter table public.rate_limits enable row level security;
-- Sin policies: sólo service_role.

-- Consume una unidad del cupo y devuelve si la operación puede seguir.
-- Todo en un solo INSERT ... ON CONFLICT para que dos requests simultáneos
-- no puedan leer el mismo contador y pisarse.
create or replace function public.consumir_rate_limit(p_clave text, p_max int, p_ventana_seg int)
returns boolean
language plpgsql
as $$
declare
  v_contador int;
begin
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
```

> **Si ya tenías la base andando de antes**, pegá y ejecutá sólo los dos
> últimos bloques (`turno_accesos`, `rate_limits` y `consumir_rate_limit`):
> el resto ya existe. Hay que correrlos **antes** de deployar el código
> nuevo, o el turnero deja de funcionar.

### Limpieza (opcional)

`turno_accesos` y `rate_limits` acumulan filas vencidas. No molestan (son
chicas y las consultas van por índice), pero si querés mantenerlas prolijas,
programá esto en **Database → Cron** una vez por día:

```sql
delete from public.turno_accesos
  where expira_en < now() - interval '1 day'
    and (sesion_expira_en is null or sesion_expira_en < now() - interval '1 day');

delete from public.rate_limits where ventana_inicio < now() - interval '1 day';
```

## 3. Activar el login de alumnos

Esto habilita las cuentas de alumnos (Supabase Auth) que protegen `/entrenamientos`.

1. En **SQL Editor → New query**, pegá y ejecutá:

```sql
-- =========================================================
-- Perfil de alumno, uno a uno con auth.users
-- =========================================================
create table public.alumnos (
  id         uuid primary key references auth.users (id) on delete cascade,
  nombre     text not null,
  email      text not null,
  created_at timestamptz not null default now()
);

alter table public.alumnos enable row level security;

-- Cada alumno solo puede leer su propia fila. Las cuentas se crean
-- desde /admin/entrenamientos con la clave service_role, que ignora
-- RLS, así que no hace falta una política de INSERT para alumnos.
create policy "alumno lee su propio perfil"
  on public.alumnos
  for select
  using (auth.uid() = id);
```

2. En **Authentication → Providers → Email**, desactivá "Confirm email" (las cuentas las da de alta Rami desde el admin con `email_confirm: true`, no hay flujo de confirmación por mail).
3. En **Project Settings → API**, copiá la clave **service_role** (⚠️ distinta de la anon/public) y agregala a `.env.local` como `SUPABASE_SERVICE_ROLE_KEY` — nunca con el prefijo `NEXT_PUBLIC_`, esa clave no puede llegar al navegador.
4. Reiniciá `npm run dev`. Ahora `/admin/entrenamientos` puede dar de alta alumnos, y `/entrenamientos` pide login.
5. En **Authentication → URL Configuration → Redirect URLs**, agregá
   `http://localhost:3000/**` (para probar en local) y tu dominio de
   producción (ej. `https://proframipaz.vercel.app/**`). Sin esto,
   Supabase ignora el `redirectTo` que le pasamos al pedir la
   recuperación de contraseña y el link del mail no lleva a donde tiene
   que llevar.

   > No hace falta tocar el template de mail ("Reset Password") — editar
   > templates requiere configurar SMTP propio en Supabase, que no es
   > necesario acá. Se usa el link que Supabase manda por defecto tal
   > cual; `app/entrenamientos/actualizar-password/RecuperarSesion.tsx`
   > se encarga de levantar la sesión del lado del cliente a partir de
   > ese link. Este mail lo manda el propio servidor de Supabase (no
   > Resend / `lib/resend.ts`), con un límite bajo de envíos en el plan
   > gratuito — de sobra para un plantel chico de alumnos.

## 4. (Opcional) Cargar turnos de prueba

Para probar el flujo sin pasar por el admin, ejecutá esto en el SQL Editor:

```sql
insert into public.turnos_antropometria (fecha, hora)
select d::date, t
from generate_series(current_date + 1, current_date + 6, interval '1 day') d
cross join (values (time '14:00'), (time '14:30'), (time '15:00'),
                   (time '15:30'), (time '16:00'), (time '16:30')) as horas(t)
where extract(isodow from d) < 6   -- solo lunes a viernes
on conflict (fecha, hora) do nothing;
```

## 5. Conectar la app

1. En Supabase: **Project Settings → API**.
2. Copiá **Project URL** y la clave **anon / public**.
3. En la raíz del proyecto, creá el archivo `.env.local` (podés copiar `.env.local.example`):

```
NEXT_PUBLIC_SUPABASE_URL=https://TU-PROYECTO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...tu-clave-anon...
```

4. Reiniciá el servidor de desarrollo (`npm run dev`).

> Sin `.env.local`, la app corre en **modo demo** con datos de prueba en memoria (sirve para ver el diseño, no persiste nada). El login de alumnos también queda deshabilitado en ese modo.

## 6. Verificar

1. `npm run dev` → abrí `http://localhost:3000/turnos`.
2. Deberían aparecer los días con turnos disponibles.
3. Reservá uno → en Supabase, **Table Editor → turnos_antropometria**: la fila debe quedar con `estado = 'reservado'` y un `cliente_id`; el nombre/mail/teléfono/DNI quedan en **antropometria_clientes**.
4. Abrí `/admin/turnos` → el turno reservado aparece en la lista.
5. Abrí `/admin/entrenamientos`, dale de alta a un alumno de prueba (tu propio mail) y anotá la contraseña que te muestra.
6. Abrí `/login` en una ventana privada, entrá con esas credenciales → te debería mandar a `/entrenamientos` ya logueado. Sin login, entrar directo a `/entrenamientos` te manda a `/login`.
7. Andá a `/login/olvide-password`, pedí un link con el mail de ese alumno de prueba → abrí el mail (lo manda Supabase, no Resend) y confirmá que te lleva a `/entrenamientos/actualizar-password` ya logueado para elegir una contraseña nueva.

---

## Notas de seguridad

- El panel admin usa cuentas reales de Supabase Auth (tabla `admins`), no un PIN visual. `proxy.ts` protege `/admin/:path*` a nivel de ruta (sesión + fila en `admins`), y cada server action de `app/admin/**` vuelve a chequear `getAdminActual()` por su cuenta (las Server Actions son endpoints propios, invocables sin pasar por la página).
- `turnos_antropometria` solo permite SELECT público de filas `disponible` (sin PII, nunca tienen cliente asociado). Reservar, buscar por DNI, liberar/reprogramar y todo lo del panel admin corren server-side con `service_role` — la clave `anon` no puede escribir nada en esta tabla ni leer `antropometria_clientes` (RLS cerrada, sin policies).
- Buscar/cancelar/reprogramar "mi turno" por DNI (sin login) sigue siendo el único candado de esa parte del flujo: quien tenga el DNI correcto puede gestionar esa reserva. Es una decisión de producto (sin cuentas para clientes), no un descuido — pero tenerlo en cuenta si en algún momento se agrega rate limiting.
