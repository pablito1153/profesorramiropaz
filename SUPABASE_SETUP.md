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
-- Tabla principal de turnos
-- =========================================================
create table public.turnos_antropometria (
  id              uuid primary key default gen_random_uuid(),
  fecha           date not null,
  hora            time not null,
  estado          text not null default 'disponible'
                  check (estado in ('disponible', 'reservado', 'cancelado')),
  paciente_nombre   text,
  paciente_telefono text,
  paciente_email    text,
  created_at        timestamptz not null default now(),
  unique (fecha, hora)          -- no puede haber dos turnos en el mismo slot
);

-- Índice para las consultas del flujo público (próximos turnos disponibles)
create index idx_turnos_estado_fecha
  on public.turnos_antropometria (estado, fecha, hora);

-- =========================================================
-- Row Level Security (RLS)
-- =========================================================
alter table public.turnos_antropometria enable row level security;

-- Cualquiera puede LEER los turnos (necesario para mostrar
-- disponibilidad en /turnos y el listado en /admin)
create policy "lectura publica"
  on public.turnos_antropometria
  for select
  using (true);

-- Cualquiera puede ACTUALIZAR un turno SOLO si todavía está
-- disponible. Esto es lo que garantiza que la reserva solo
-- funcione sobre turnos libres (junto con el .eq('estado',
-- 'disponible') del frontend, la operación es atómica).
create policy "reservar solo disponibles"
  on public.turnos_antropometria
  for update
  using (estado = 'disponible')
  with check (estado = 'reservado');

-- INSERT abierto para que el MVP del admin pueda generar
-- bloques de turnos. ⚠️ Ver nota de seguridad abajo.
create policy "insert mvp admin"
  on public.turnos_antropometria
  for insert
  with check (estado = 'disponible');

-- DELETE abierto pero solo sobre turnos disponibles, para que el admin
-- pueda deshacer un día cargado por error sin poder borrar reservas.
create policy "eliminar solo disponibles"
  on public.turnos_antropometria
  for delete
  using (estado = 'disponible');

-- Permite liberar un turno reservado (el paciente cancelando el suyo
-- propio por teléfono, o el admin dando de baja una reserva avisada por
-- privado). Sin esto, un turno reservado queda trabado para siempre.
create policy "liberar reservado"
  on public.turnos_antropometria
  for update
  using (estado = 'reservado')
  with check (estado = 'disponible');

-- =========================================================
-- Un teléfono no puede tener dos turnos reservados a la vez
-- =========================================================
create unique index idx_turnos_telefono_reservado
  on public.turnos_antropometria (paciente_telefono)
  where estado = 'reservado';
```

### Si ya tenías la tabla creada (con `paciente_dni`)

No corras el bloque de arriba de nuevo. En vez de eso, migrá la tabla existente:

```sql
alter table public.turnos_antropometria
  rename column paciente_dni to paciente_telefono;

alter table public.turnos_antropometria
  add column paciente_email text;

drop index if exists idx_turnos_dni_reservado;

create unique index idx_turnos_telefono_reservado
  on public.turnos_antropometria (paciente_telefono)
  where estado = 'reservado';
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
3. Reservá uno → en Supabase, **Table Editor → turnos_antropometria**: la fila debe quedar con `estado = 'reservado'` y los datos del paciente.
4. Abrí `/admin/turnos` → el turno reservado aparece en la lista.
5. Abrí `/admin/entrenamientos`, dale de alta a un alumno de prueba (tu propio mail) y anotá la contraseña que te muestra.
6. Abrí `/login` en una ventana privada, entrá con esas credenciales → te debería mandar a `/entrenamientos` ya logueado. Sin login, entrar directo a `/entrenamientos` te manda a `/login`.
7. Andá a `/login/olvide-password`, pedí un link con el mail de ese alumno de prueba → abrí el mail (lo manda Supabase, no Resend) y confirmá que te lleva a `/entrenamientos/actualizar-password` ya logueado para elegir una contraseña nueva.

---

## ⚠️ Notas de seguridad (para después del MVP)

- **El PIN del admin es solo un candado visual**, no seguridad real: cualquiera con conocimientos técnicos puede leer los turnos reservados (nombre + teléfono + mail) con la clave anon, porque la política de SELECT es pública. Antes de lanzar en serio:
  1. Activar **Supabase Auth** y crear un usuario para Rami. (Ya está activo para alumnos — ver sección 3 — pero el panel admin en sí todavía usa el PIN visual, no una cuenta real.)
  2. Restringir el SELECT de filas reservadas y el INSERT a usuarios autenticados (`auth.role() = 'authenticated'`).
  3. Mover la lectura del listado admin a un route handler de Next.js con la clave `service_role` (nunca exponerla con `NEXT_PUBLIC_`).
- La política de UPDATE ya impide pisar un turno reservado, incluso llamando a la API directamente.
- **El alta de alumnos desde `/admin/entrenamientos` corre server-side con service_role**, así que en sí misma es segura — pero como el candado del panel admin sigue siendo el PIN visual (punto anterior), cualquiera que adivine el PIN puede dar de alta alumnos falsos. Se resuelve solo cuando se reemplace el PIN por una cuenta real de Rami.
