# Conversación única por alumno — plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pasar de "una conversación por día que vence a los 15 días" a una conversación permanente por alumno, con los comentarios de los entrenamientos integrados sin duplicar su texto, bandeja por alumno para el profe y un modal para el alumno.

**Architecture:** Se conservan `conversaciones` (ahora `unique(alumno_id)`) y `conversacion_mensajes` (con `origen`, punteros a la fuente del comentario, archivado y citas). Los comentarios entran por triggers blindados en `sesiones`/`sesion_ejercicios`/`sesion_bloques` y una reconciliación idempotente; la lectura pasa por RPC `security definer` que resuelven el texto. El frontend comparte un componente `Chat` entre el modal del alumno y la bandeja del profe, con un solo canal de Realtime por alumno.

**Tech Stack:** Next.js (App Router, versión del repo — leer `node_modules/next/dist/docs/` antes de tocar páginas), React 19, TypeScript, Tailwind, Supabase (Postgres, RLS, Realtime, Storage), Vitest, Playwright (solo verificación manual).

**Spec:** `docs/superpowers/specs/2026-10-09-conversacion-unica-por-alumno-design.md`

## Global Constraints

- En la interfaz se dice "Conversación con el profe"; nunca "chat". "app", no "web".
- Sin librerías nuevas.
- Límite de mensaje: 1000 caracteres (`LARGO_MAXIMO_MENSAJE`); comentario archivado: hasta 2000.
- Ritmo del alumno: 1 mensaje directo cada 15 s (`SEGUNDOS_ENTRE_MENSAJES`); los comentarios no cuentan.
- Videos: 3 vigentes por alumno; el archivo vive 15 días (`DIAS_DE_VIDEO = 15`), después "Video no disponible".
- Página del historial: 40 mensajes (`MENSAJES_POR_PAGINA`); bandeja: 30 (`CONVERSACIONES_POR_PAGINA`).
- Zona horaria de fechas visibles: `America/Argentina/Buenos_Aires`.
- Alumno activo puede mandar mensajes directos sin período vigente; anclar a un día/ejercicio/bloque exige un día de su período vigente.
- Solo el responsable actual (`alumnos.owner_admin_id`) lee y escribe del lado del profe; los demás admins ven "La conversación es entre {alumno} y su responsable".
- **No aplicar la migración en producción** sin mostrar los resultados de la prueba en seco y recibir autorización. La base de `.env.local` ES producción: toda prueba SQL va en `begin … rollback`.
- Versión de la app: `2.27` (`lib/version.ts`).
- Cada commit termina con:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_01UUZJGmpMRTAKWKQhu2eFTK
  ```

## Review Focus

1. **Guardar un entrenamiento cuando la sincronización con la conversación falla** → la sesión se guarda igual y el comentario aparece después (reconciliación). Test SQL en la Task 2 (falla forzada con un CHECK `not valid`).
2. **Doble toque en "Enviar" o reintento por red cortada** → un solo mensaje. Test SQL de `p_id` repetido (Task 2) y test de `unirMensajes` sin duplicar el optimista (Task 3).
3. **Pestaña vieja (PWA) que manda con la firma vieja durante la transición** → un mensaje en la conversación única; un servidor viejo que llama `crear_mensajes_de_sesion` no copia nada. Tests SQL de envoltorios (Task 2).
4. **Reabrir un día y que el alumno lo vuelva a completar con otro comentario** → el viejo queda archivado (plegado), el nuevo se ve normal, la respuesta que citaba al viejo sigue mostrando la cita. Test SQL (Task 2) y test de `etiquetaOrigen`/archivado (Task 3).
5. **Cuenta que es alumno y admin a la vez ("zzzpablo vozzi")** → `p_como` decide el lado; un alumno común no puede declararse profe. Test SQL (Task 2).

---

## Mapa de archivos

| Archivo | Qué hace |
|---|---|
| `supabase/migrations/20261009120000_conversacion_unica_por_alumno.sql` (nuevo) | Esquema, unificación, backfill, funciones, triggers, RLS, Realtime, verificaciones |
| `supabase/tests/conversacion_unica.sql` (nuevo) | Pruebas SQL; se corren después de la migración dentro de `begin … rollback` |
| `lib/conversaciones.ts` | Tipos y mapeos (mensaje de la vista, conversación, bandeja), errores |
| `lib/conversacion-vista.ts` (nuevo) | Lógica pura del chat: unir páginas, separadores, etiquetas, visto, sin leer |
| `lib/conversaciones-datos.ts` | Llamadas a las RPC, lectura de cabecera, Realtime, videos |
| `lib/conversaciones-server.ts` | Reconciliación diaria (clave de servicio) |
| `lib/avisos-profe.ts` | Texto del aviso y anclas sin leer |
| `lib/sin-responder.ts` | "Sin responder" por alumno |
| `lib/notificaciones.ts`, `lib/notificaciones-server.ts` | `mensaje_alumno` sin día obligatorio; contexto por alumno |
| `components/conversacion/useConversacion.ts` (nuevo) | Estado del chat: páginas, envío optimista, Realtime, leída |
| `components/conversacion/BurbujaMensaje.tsx` (nuevo) | Una burbuja |
| `components/conversacion/Compositor.tsx` (nuevo) | Caja de texto, cita, ancla, video, frases |
| `components/conversacion/Chat.tsx` (nuevo) | Lista + compositor (los dos lados) |
| `components/conversacion/ProveedorConversacionAlumno.tsx` (nuevo, reemplaza `ProveedorConversacionesAlumno.tsx`) | Canal único, "sin leer", abrir el modal |
| `components/conversacion/ModalConversacion.tsx` (nuevo) | Modal del alumno |
| `components/conversacion/MensajesDelDia.tsx` | Mensajes de un día para los renglones por ejercicio |
| `components/conversacion/AvisoDelProfe.tsx`, `RespuestaPorEjercicio.tsx` | Adaptados |
| `components/conversacion/ConversacionDelDia.tsx` | **Se borra** |
| `components/inicio/AvisosDelProfe.tsx`, `app/page.tsx` | Una tarjeta |
| `app/entrenamientos/layout.tsx`, `app/nutricion/layout.tsx` | Montan el proveedor |
| `app/entrenamientos/NavEntrenamientos.tsx` | Botón de sobre (dock) e ítem (barra lateral) |
| `app/entrenamientos/EntrenamientoDashboard.tsx` | Sin hilo del día ni puntitos por día |
| `app/entrenamientos/actions.ts` | Sin `crearMensajesDeSesion` |
| `app/api/cron/vencimiento-cuota/route.ts` | Llama a la reconciliación |
| `app/admin/conversaciones/page.tsx`, `BandejaConversaciones.tsx` (nuevos) | Bandeja del profe |
| `components/admin/NavegacionAdmin.tsx` | Ítem "Conversaciones" |
| `app/admin/entrenamientos/alumnos/[id]/ControlDia.tsx` | Link a la conversación |
| `components/admin/RespuestaInline.tsx`, `RenglonNotificacion.tsx`, `app/admin/comentarios/*` | Envío por alumno, "Sin responder" por alumno |
| `lib/version.ts` | 2.27 |

---

### Task 1: Migración

**Files:**
- Create: `supabase/migrations/20261009120000_conversacion_unica_por_alumno.sql`

**Interfaces:**
- Produces (SQL, usadas por las tasks 2, 4 y siguientes):
  - tipo `public.conversacion_mensaje_vista` (columnas: `id, alumno_id, autor, autor_admin_id, origen, texto, archivado, importado, created_at, dia_id, numero_semana, numero_dia, nombre_dia, rutina_ejercicio_id, rutina_bloque_id, ejercicio_id_ancla, nombre_ancla, peso_sugerido, video_path, video_vencido, responde_a_id, responde_a_autor, responde_a_texto`)
  - `conversacion_enviar(p_id uuid, p_alumno_id uuid, p_como text, p_texto text, p_dia_id uuid = null, p_rutina_ejercicio_id uuid = null, p_rutina_bloque_id uuid = null, p_peso_sugerido numeric = null, p_video_path text = null, p_responde_a_id uuid = null) returns setof conversacion_mensaje_vista`
  - `conversacion_listar(p_alumno_id uuid, p_como text, p_antes_at timestamptz = null, p_antes_id uuid = null, p_limite int = 40, p_dia_id uuid = null, p_ids uuid[] = null) returns setof conversacion_mensaje_vista` (orden ascendente)
  - `conversacion_marcar_leida(p_alumno_id uuid, p_como text) returns void`
  - `conversaciones_bandeja(p_limite int = 30, p_antes_at timestamptz = null, p_antes_alumno_id uuid = null) returns table(alumno_id, nombre, ultimo_mensaje_at, sin_leer int, leida_alumno_at, ultimo conversacion_mensaje_vista)`
  - `conversacion_reconciliar_comentarios(p_importado boolean = false) returns integer` (solo `service_role`)
  - Errores (texto de la excepción): `no_autorizado`, `no_es_responsable`, `texto_invalido`, `alumno_inactivo`, `fuera_de_periodo`, `ancla_invalida`, `peso_invalido`, `video_invalido`, `respuesta_invalida`, `id_invalido`, `ritmo_limitado`, `cuota_videos`

- [ ] **Step 1: Escribir la migración**

Crear el archivo con este contenido exacto:

```sql
-- Conversación única y permanente por alumno. Spec:
-- docs/superpowers/specs/2026-10-09-conversacion-unica-por-alumno-design.md
--
-- Reemplaza "una conversación por día que vence a los 15 días" por una sola
-- conversación por alumno, sin vencimiento. Los comentarios de los
-- entrenamientos entran como renglones "puntero": sin texto propio, el texto
-- sigue viviendo en sesiones / sesion_ejercicios / sesion_bloques.
--
-- Compatible con el código anterior (PWA abiertas y el servidor viejo hasta el
-- deploy): enviar_mensaje_conversacion y marcar_conversacion_leida quedan como
-- envoltorios, crear_mensajes_de_sesion no hace nada, y conversaciones.dia_id
-- sigue existiendo (en null). Una migración de limpieza posterior los borra.
--
-- Se puede correr dos veces sin cambiar nada (if not exists, on conflict,
-- bloques do). Al final verifica los conteos y aborta si algo no cierra.

-- ---------------------------------------------------------------------------
-- 1. Columnas nuevas de conversacion_mensajes
-- ---------------------------------------------------------------------------

alter table public.conversacion_mensajes
  add column if not exists origen text not null default 'mensaje',
  -- Fuente del comentario. Si la fuente se borra (reabrir/eliminar día), el
  -- trigger de borrado congela el texto acá antes (archivado_at) y la FK pasa a null.
  add column if not exists sesion_id uuid references public.sesiones(id) on delete set null,
  add column if not exists sesion_ejercicio_id uuid references public.sesion_ejercicios(id) on delete set null,
  add column if not exists sesion_bloque_id uuid references public.sesion_bloques(id) on delete set null,
  add column if not exists archivado_at timestamptz,
  -- Vino del backfill de esta migración: se muestra sin hora y nace leído.
  add column if not exists importado boolean not null default false,
  add column if not exists responde_a_id uuid references public.conversacion_mensajes(id) on delete set null;

-- Sin día: un mensaje directo no tiene. Borrar un día ya no borra la conversación.
alter table public.conversacion_mensajes alter column dia_id drop not null;
alter table public.conversacion_mensajes alter column texto drop not null;
alter table public.conversacion_mensajes drop constraint if exists conversacion_mensajes_dia_id_fkey;
alter table public.conversacion_mensajes
  add constraint conversacion_mensajes_dia_id_fkey
  foreign key (dia_id) references public.entrenamiento_dias(id) on delete set null;

-- El CHECK del texto pasa a depender del origen.
alter table public.conversacion_mensajes drop constraint if exists conversacion_mensajes_texto_check;
alter table public.conversacion_mensajes drop constraint if exists conversacion_mensajes_origen_check;
alter table public.conversacion_mensajes
  add constraint conversacion_mensajes_origen_check check (
    origen in ('mensaje', 'comentario_general', 'comentario_ejercicio', 'comentario_bloque')
    and case
      when origen = 'mensaje' then
        sesion_id is null and sesion_ejercicio_id is null and sesion_bloque_id is null
        and archivado_at is null
        and texto is not null and char_length(texto) <= 1000 and texto = btrim(texto)
        and (char_length(texto) >= 1 or peso_sugerido is not null or video_path is not null)
      else
        autor = 'alumno' and peso_sugerido is null and video_path is null
        and (origen = 'comentario_general' or sesion_id is null)
        and (origen = 'comentario_ejercicio' or sesion_ejercicio_id is null)
        and (origen = 'comentario_bloque' or sesion_bloque_id is null)
        -- Vigente: sin texto propio (se lee de la fuente). Archivado: texto
        -- congelado. No se exige la FK: si un archivado fallara, el `set null`
        -- no puede trabar el borrado de la sesión.
        and (
          (archivado_at is null and texto is null)
          or (archivado_at is not null and texto is not null and char_length(texto) between 1 and 2000)
        )
    end
  );

-- Un comentario, un renglón: ni la migración, ni un reintento, ni un cliente
-- viejo pueden duplicarlo.
create unique index if not exists conversacion_mensajes_sesion_uidx
  on public.conversacion_mensajes (sesion_id) where sesion_id is not null;
create unique index if not exists conversacion_mensajes_sesion_ejercicio_uidx
  on public.conversacion_mensajes (sesion_ejercicio_id) where sesion_ejercicio_id is not null;
create unique index if not exists conversacion_mensajes_sesion_bloque_uidx
  on public.conversacion_mensajes (sesion_bloque_id) where sesion_bloque_id is not null;
-- Paginación por cursor (created_at, id), de lo más nuevo a lo más viejo.
create index if not exists conversacion_mensajes_pagina_idx
  on public.conversacion_mensajes (conversacion_id, created_at desc, id desc);
drop index if exists public.conversacion_mensajes_conversacion_idx;
create index if not exists conversacion_mensajes_responde_a_idx
  on public.conversacion_mensajes (responde_a_id) where responde_a_id is not null;

-- Conteo de partida para la verificación final (lo importado no cuenta: así
-- una segunda corrida compara contra lo mismo).
drop table if exists _cu_antes;
create temp table _cu_antes as
select count(*) as mensajes from public.conversacion_mensajes where not importado;

-- ---------------------------------------------------------------------------
-- 2. Una conversación por alumno
-- ---------------------------------------------------------------------------

-- Por alumno queda la más vieja.
drop table if exists _cu_union;
create temp table _cu_union as
select c.id, c.alumno_id,
       first_value(c.id) over (partition by c.alumno_id order by c.created_at, c.id) as queda
from public.conversaciones c;

-- Cabecera de la que queda. Lectura conservadora por lado: si en alguna había
-- algo del otro lado sin leer, la marca queda justo antes del primero de esos
-- mensajes (nada sin leer pasa a leído); si no, la lectura más reciente.
with totales as (
  select u.queda,
         count(*) as cuantas,
         max(c.ultimo_mensaje_at) as ultimo_mensaje_at,
         max(c.ultimo_del_alumno_at) as ultimo_del_alumno_at,
         max(c.ultimo_del_profe_at) as ultimo_del_profe_at,
         max(c.leida_alumno_at) as leida_alumno_at,
         max(c.leida_profe_at) as leida_profe_at
  from _cu_union u
  join public.conversaciones c on c.id = u.id
  group by u.queda
), sin_leer as (
  select u.queda,
         min(m.created_at) filter (
           where m.autor = 'profe' and m.created_at > coalesce(c.leida_alumno_at, '-infinity')
         ) as primero_para_alumno,
         min(m.created_at) filter (
           where m.autor = 'alumno' and m.created_at > coalesce(c.leida_profe_at, '-infinity')
         ) as primero_para_profe
  from _cu_union u
  join public.conversaciones c on c.id = u.id
  join public.conversacion_mensajes m on m.conversacion_id = c.id
  group by u.queda
)
update public.conversaciones c
set ultimo_mensaje_at = t.ultimo_mensaje_at,
    ultimo_del_alumno_at = t.ultimo_del_alumno_at,
    ultimo_del_profe_at = t.ultimo_del_profe_at,
    leida_alumno_at = coalesce(s.primero_para_alumno - interval '1 microsecond', t.leida_alumno_at),
    leida_profe_at = coalesce(s.primero_para_profe - interval '1 microsecond', t.leida_profe_at)
from totales t
left join sin_leer s on s.queda = t.queda
where c.id = t.queda and t.cuantas > 1;

update public.conversacion_mensajes m
set conversacion_id = u.queda
from _cu_union u
where m.conversacion_id = u.id and u.id <> u.queda;

-- Las notificaciones se re-apuntan ANTES de borrar las cabeceras vacías: el
-- trigger conversaciones_limpiar_notificaciones borraría las que apuntan a ellas.
update public.notificaciones n
set datos = jsonb_set(n.datos, '{conversacionId}', to_jsonb(u.queda::text))
from _cu_union u
where n.tipo = 'mensaje_alumno' and u.id <> u.queda and n.datos->>'conversacionId' = u.id::text;

-- Una sola pendiente por alumno y admin: queda la más reciente; las otras eran
-- el mismo aviso repetido por día.
update public.notificaciones n
set leida_at = now()
where n.tipo = 'mensaje_alumno' and n.leida_at is null
  and exists (
    select 1 from public.notificaciones n2
    where n2.tipo = 'mensaje_alumno' and n2.leida_at is null
      and n2.admin_id = n.admin_id and n2.alumno_id is not distinct from n.alumno_id
      and (n2.created_at, n2.id) > (n.created_at, n.id)
  );

-- Las cabeceras que quedaron vacías (sus mensajes ya se movieron).
delete from public.conversaciones c
using _cu_union u
where c.id = u.id and u.id <> u.queda
  and not exists (select 1 from public.conversacion_mensajes m where m.conversacion_id = c.id);

alter table public.conversaciones alter column dia_id drop not null;
alter table public.conversaciones drop constraint if exists conversaciones_dia_id_key;
alter table public.conversaciones drop constraint if exists conversaciones_dia_id_fkey;
alter table public.conversaciones
  add constraint conversaciones_dia_id_fkey
  foreign key (dia_id) references public.entrenamiento_dias(id) on delete set null;
-- Obsoleta: solo se conserva para que un cliente viejo no falle al pedirla.
update public.conversaciones set dia_id = null where dia_id is not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'conversaciones_alumno_id_key') then
    alter table public.conversaciones add constraint conversaciones_alumno_id_key unique (alumno_id);
  end if;
end $$;
drop index if exists public.conversaciones_alumno_idx;

-- ---------------------------------------------------------------------------
-- 3. Las copias de comentarios que hizo crear_mensajes_de_sesion pasan a punteros
-- ---------------------------------------------------------------------------

-- Una copia: mensaje del alumno anclado, mismo texto que el comentario de la
-- sesión de ese día, creado a lo sumo 10 minutos después de la sesión. Toma la
-- fecha de la fila de origen (la real del comentario). No se borra nada.
with candidatas as (
  select distinct on (se.id) m.id as mensaje_id, se.id as fuente_id, se.created_at, se.ejercicio_id
  from public.conversacion_mensajes m
  join public.sesion_ejercicios se on se.rutina_ejercicio_id = m.rutina_ejercicio_id
  join public.sesiones s on s.id = se.sesion_id and s.dia_id = m.dia_id
  where m.origen = 'mensaje' and m.autor = 'alumno'
    and m.video_path is null and m.peso_sugerido is null
    and m.texto = btrim(left(btrim(se.comentario), 1000))
    and m.created_at between s.created_at and s.created_at + interval '10 minutes'
    and not exists (select 1 from public.conversacion_mensajes x where x.sesion_ejercicio_id = se.id)
  order by se.id, m.created_at
)
update public.conversacion_mensajes m
set origen = 'comentario_ejercicio', sesion_ejercicio_id = c.fuente_id, texto = null,
    created_at = c.created_at, ejercicio_id_ancla = c.ejercicio_id
from candidatas c
where m.id = c.mensaje_id;

with candidatas as (
  select distinct on (sb.id) m.id as mensaje_id, sb.id as fuente_id, sb.created_at
  from public.conversacion_mensajes m
  join public.sesion_bloques sb on sb.rutina_bloque_id = m.rutina_bloque_id
  join public.sesiones s on s.id = sb.sesion_id and s.dia_id = m.dia_id
  where m.origen = 'mensaje' and m.autor = 'alumno'
    and m.video_path is null and m.peso_sugerido is null
    and m.texto = btrim(left(btrim(sb.comentario), 1000))
    and m.created_at between s.created_at and s.created_at + interval '10 minutes'
    and not exists (select 1 from public.conversacion_mensajes x where x.sesion_bloque_id = sb.id)
  order by sb.id, m.created_at
)
update public.conversacion_mensajes m
set origen = 'comentario_bloque', sesion_bloque_id = c.fuente_id, texto = null, created_at = c.created_at
from candidatas c
where m.id = c.mensaje_id;

-- ---------------------------------------------------------------------------
-- 4. Lectura: el mensaje como lo ve la interfaz
-- ---------------------------------------------------------------------------

do $$
begin
  if to_regtype('public.conversacion_mensaje_vista') is null then
    create type public.conversacion_mensaje_vista as (
      id uuid,
      alumno_id uuid,
      autor text,
      autor_admin_id uuid,
      origen text,
      texto text,
      archivado boolean,
      importado boolean,
      created_at timestamptz,
      dia_id uuid,
      numero_semana smallint,
      numero_dia smallint,
      nombre_dia text,
      rutina_ejercicio_id uuid,
      rutina_bloque_id uuid,
      ejercicio_id_ancla uuid,
      nombre_ancla text,
      peso_sugerido numeric,
      video_path text,
      video_vencido boolean,
      responde_a_id uuid,
      responde_a_autor text,
      responde_a_texto text
    );
  end if;
end $$;

-- El texto de un renglón: el propio (mensaje o comentario archivado) o el de
-- su fuente. Interna: con un row armado a mano se podría leer cualquier comentario.
create or replace function public.conversacion_texto(m public.conversacion_mensajes)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when m.origen = 'mensaje' or m.archivado_at is not null then m.texto
    when m.origen = 'comentario_general' then
      (select nullif(btrim(s.comentario), '') from public.sesiones s where s.id = m.sesion_id)
    when m.origen = 'comentario_ejercicio' then
      (select nullif(btrim(se.comentario), '') from public.sesion_ejercicios se where se.id = m.sesion_ejercicio_id)
    when m.origen = 'comentario_bloque' then
      (select nullif(btrim(sb.comentario), '') from public.sesion_bloques sb where sb.id = m.sesion_bloque_id)
  end;
$$;

-- Unos mensajes ya armados, en orden cronológico. Interna: la llaman las
-- funciones públicas después de verificar quién mira.
create or replace function public.conversacion_vista(p_ids uuid[])
returns setof public.conversacion_mensaje_vista
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.id, m.alumno_id, m.autor, m.autor_admin_id, m.origen,
    public.conversacion_texto(m),
    m.archivado_at is not null,
    m.importado,
    m.created_at,
    m.dia_id, d.numero_semana, d.numero_dia, d.nombre,
    m.rutina_ejercicio_id, m.rutina_bloque_id, m.ejercicio_id_ancla,
    coalesce(e.nombre, sb.nombre, rb.nombre),
    m.peso_sugerido,
    -- El archivo vive 15 días (después lo borra la limpieza diaria).
    case when m.created_at > now() - interval '15 days' then m.video_path end,
    m.video_path is not null and m.created_at <= now() - interval '15 days',
    m.responde_a_id,
    r.autor,
    left(public.conversacion_texto(r), 200)
  from public.conversacion_mensajes m
  left join public.entrenamiento_dias d on d.id = m.dia_id
  left join public.ejercicios e on e.id = m.ejercicio_id_ancla
  left join public.sesion_bloques sb on sb.id = m.sesion_bloque_id
  left join public.rutina_bloques rb on rb.id = m.rutina_bloque_id
  left join public.conversacion_mensajes r on r.id = m.responde_a_id
  where m.id = any(p_ids)
  order by m.created_at, m.id;
$$;

-- Quién llama, como qué. `p_como` lo declara el que llama porque una misma
-- cuenta puede ser alumno y admin; acá se verifica que corresponda.
create or replace function public.conversacion_verificar(p_alumno_id uuid, p_como text)
returns public.alumnos
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_alumno public.alumnos;
begin
  if v_uid is null or p_alumno_id is null then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  select * into v_alumno from public.alumnos where id = p_alumno_id;
  if not found then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  if p_como = 'alumno' then
    if v_alumno.id <> v_uid then
      raise exception 'no_autorizado' using errcode = '42501';
    end if;
  elsif p_como = 'profe' then
    if v_alumno.owner_admin_id is distinct from v_uid then
      raise exception 'no_es_responsable' using errcode = '42501';
    end if;
  else
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  return v_alumno;
end;
$$;

create or replace function public.conversacion_listar(
  p_alumno_id uuid,
  p_como text,
  p_antes_at timestamptz default null,
  p_antes_id uuid default null,
  p_limite integer default 40,
  p_dia_id uuid default null,
  p_ids uuid[] default null
)
returns setof public.conversacion_mensaje_vista
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_alumno public.alumnos;
  v_conversacion uuid;
  v_limite integer := least(greatest(coalesce(p_limite, 40), 1), 100);
begin
  v_alumno := public.conversacion_verificar(p_alumno_id, p_como);
  select id into v_conversacion from public.conversaciones where alumno_id = v_alumno.id;
  if v_conversacion is null then
    return;
  end if;

  if p_ids is not null then
    -- Lo que avisó Realtime (máximo 100 por llamada).
    return query select * from public.conversacion_vista(array(
      select m.id from public.conversacion_mensajes m
      where m.conversacion_id = v_conversacion and m.id = any(p_ids[1:100])
    ));
  elsif p_dia_id is not null then
    -- Todo lo de un día, para los renglones por ejercicio (tope de seguridad).
    return query select * from public.conversacion_vista(array(
      select m.id from public.conversacion_mensajes m
      where m.conversacion_id = v_conversacion and m.dia_id = p_dia_id
      order by m.created_at desc, m.id desc
      limit 300
    ));
  else
    -- Una página: las más nuevas, o las anteriores al cursor.
    return query select * from public.conversacion_vista(array(
      select m.id from public.conversacion_mensajes m
      where m.conversacion_id = v_conversacion
        and (
          p_antes_at is null
          or (m.created_at, m.id) < (p_antes_at, coalesce(p_antes_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid))
        )
      order by m.created_at desc, m.id desc
      limit v_limite
    ));
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Escritura
-- ---------------------------------------------------------------------------

create or replace function public.conversacion_enviar(
  p_id uuid,
  p_alumno_id uuid,
  p_como text,
  p_texto text,
  p_dia_id uuid default null,
  p_rutina_ejercicio_id uuid default null,
  p_rutina_bloque_id uuid default null,
  p_peso_sugerido numeric default null,
  p_video_path text default null,
  p_responde_a_id uuid default null
)
returns setof public.conversacion_mensaje_vista
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_texto text := btrim(coalesce(p_texto, ''));
  v_alumno public.alumnos;
  v_dia public.entrenamiento_dias;
  v_conversacion uuid;
  v_previo public.conversacion_mensajes;
  v_mensaje public.conversacion_mensajes;
  v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
  v_sobre text;
  v_preview text;
  v_titulo text;
begin
  if p_id is null then
    raise exception 'id_invalido' using errcode = '22023';
  end if;
  v_alumno := public.conversacion_verificar(p_alumno_id, p_como);

  -- Reintento del mismo envío (el id lo genera el cliente): se devuelve el que ya está.
  select * into v_previo from public.conversacion_mensajes where id = p_id;
  if found then
    if v_previo.alumno_id = v_alumno.id and v_previo.autor = p_como and v_previo.origen = 'mensaje' then
      return query select * from public.conversacion_vista(array[p_id]);
      return;
    end if;
    raise exception 'id_invalido' using errcode = '22023';
  end if;

  if char_length(v_texto) > 1000
     or (char_length(v_texto) < 1 and p_peso_sugerido is null and p_video_path is null) then
    raise exception 'texto_invalido' using errcode = '22023';
  end if;
  if p_como = 'alumno' and not v_alumno.activo then
    raise exception 'alumno_inactivo' using errcode = '42501';
  end if;
  if p_rutina_ejercicio_id is not null and p_rutina_bloque_id is not null then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;
  if (p_rutina_ejercicio_id is not null or p_rutina_bloque_id is not null) and p_dia_id is null then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;

  if p_dia_id is not null then
    select * into v_dia from public.entrenamiento_dias where id = p_dia_id and alumno_id = v_alumno.id;
    if not found then
      raise exception 'ancla_invalida' using errcode = '22023';
    end if;
    -- Anclar a un día exige, del lado del alumno, un día de su período vigente
    -- (misma regla que la policy "alumno lee sus propios dias").
    if p_como = 'alumno' and (
      v_dia.periodo_archivado_id is not null
      or (v_alumno.periodo_inicio is not null and v_hoy < v_alumno.periodo_inicio)
      or (v_alumno.periodo_fin is not null and v_hoy > v_alumno.periodo_fin)
    ) then
      raise exception 'fuera_de_periodo' using errcode = '42501';
    end if;
  end if;

  if p_rutina_ejercicio_id is not null and not exists (
    select 1
    from public.rutina_ejercicios re
    join public.rutina_bloques rb on rb.id = re.bloque_id
    where re.id = p_rutina_ejercicio_id and rb.dia_id = p_dia_id
  ) then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;
  if p_rutina_bloque_id is not null and not exists (
    select 1 from public.rutina_bloques rb where rb.id = p_rutina_bloque_id and rb.dia_id = p_dia_id
  ) then
    raise exception 'ancla_invalida' using errcode = '22023';
  end if;

  -- El peso lo sugiere solo el profe, sobre un ejercicio.
  if p_peso_sugerido is not null and (
    p_como <> 'profe' or p_rutina_ejercicio_id is null or p_peso_sugerido <= 0 or p_peso_sugerido >= 10000
  ) then
    raise exception 'peso_invalido' using errcode = '22023';
  end if;
  -- El video lo manda solo el alumno, desde su carpeta, sobre un ejercicio o bloque.
  if p_video_path is not null and (
    p_como <> 'alumno'
    or p_video_path !~ ('^' || v_alumno.id::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.mp4$')
    or (p_rutina_ejercicio_id is null and p_rutina_bloque_id is null)
  ) then
    raise exception 'video_invalido' using errcode = '22023';
  end if;
  if p_responde_a_id is not null and not exists (
    select 1 from public.conversacion_mensajes where id = p_responde_a_id and alumno_id = v_alumno.id
  ) then
    raise exception 'respuesta_invalida' using errcode = '22023';
  end if;

  -- Ritmo (1 cada 15 s) y cuota de videos (3 vigentes), solo del alumno y solo
  -- mensajes directos. El lock hace que dos envíos simultáneos se turnen.
  if p_como = 'alumno' then
    perform pg_advisory_xact_lock(hashtextextended('conversacion-alumno:' || v_alumno.id::text, 0));
    if exists (
      select 1 from public.conversacion_mensajes
      where alumno_id = v_alumno.id and autor = 'alumno' and origen = 'mensaje'
        and created_at > now() - interval '15 seconds'
    ) then
      raise exception 'ritmo_limitado' using errcode = 'P0001';
    end if;
    if p_video_path is not null and (
      select count(*) from public.conversacion_mensajes
      where alumno_id = v_alumno.id and video_path is not null and created_at > now() - interval '15 days'
    ) >= 3 then
      raise exception 'cuota_videos' using errcode = 'P0001';
    end if;
  end if;

  insert into public.conversaciones (alumno_id) values (v_alumno.id)
  on conflict (alumno_id) do nothing;
  select id into v_conversacion from public.conversaciones where alumno_id = v_alumno.id;

  insert into public.conversacion_mensajes (
    id, conversacion_id, alumno_id, dia_id, autor, autor_admin_id, origen, texto,
    rutina_ejercicio_id, rutina_bloque_id, peso_sugerido, video_path, responde_a_id
  )
  values (
    p_id, v_conversacion, v_alumno.id, p_dia_id, p_como, case when p_como = 'profe' then v_uid end, 'mensaje', v_texto,
    p_rutina_ejercicio_id, p_rutina_bloque_id, p_peso_sugerido, p_video_path, p_responde_a_id
  )
  returning * into v_mensaje;

  -- Quien escribe queda con lo suyo leído.
  update public.conversaciones
  set ultimo_mensaje_at = greatest(ultimo_mensaje_at, v_mensaje.created_at),
      ultimo_del_alumno_at = case when p_como = 'alumno' then v_mensaje.created_at else ultimo_del_alumno_at end,
      ultimo_del_profe_at = case when p_como = 'profe' then v_mensaje.created_at else ultimo_del_profe_at end,
      leida_alumno_at = case when p_como = 'alumno' then greatest(leida_alumno_at, v_mensaje.created_at) else leida_alumno_at end,
      leida_profe_at = case when p_como = 'profe' then greatest(leida_profe_at, v_mensaje.created_at) else leida_profe_at end
  where id = v_conversacion;

  -- Aviso al responsable: una sola notificación pendiente por alumno, que se
  -- actualiza con el último mensaje mientras no se lea.
  if p_como = 'alumno' and v_alumno.owner_admin_id is not null then
    select coalesce(e.nombre, rb.nombre) into v_sobre
    from (select 1) x
    left join public.rutina_ejercicios re on re.id = p_rutina_ejercicio_id
    left join public.ejercicios e on e.id = re.ejercicio_id
    left join public.rutina_bloques rb on rb.id = p_rutina_bloque_id;

    v_preview := regexp_replace(v_texto, '\s+', ' ', 'g');
    if v_preview = '' then
      v_preview := 'Te mandó un video.';
    end if;
    if char_length(v_preview) > 140 then
      v_preview := rtrim(left(v_preview, 139)) || '…';
    end if;
    v_titulo := coalesce(nullif(left(btrim(v_alumno.nombre), 100), ''), 'Un alumno') || ' te escribió'
      || case when v_sobre is not null then ' sobre ' || left(v_sobre, 80) else '' end || '.';

    update public.notificaciones
    set titulo = v_titulo,
        cuerpo = v_preview,
        created_at = now(),
        datos = jsonb_build_object(
          'conversacionId', v_conversacion,
          'diaId', p_dia_id,
          'numeroSemana', v_dia.numero_semana,
          'numeroDia', v_dia.numero_dia,
          'nombreDia', v_dia.nombre
        )
    where admin_id = v_alumno.owner_admin_id
      and alumno_id = v_alumno.id
      and tipo = 'mensaje_alumno'
      and leida_at is null;
    if not found then
      insert into public.notificaciones (admin_id, alumno_id, tipo, titulo, cuerpo, datos)
      values (
        v_alumno.owner_admin_id, v_alumno.id, 'mensaje_alumno', v_titulo, v_preview,
        jsonb_build_object(
          'conversacionId', v_conversacion,
          'diaId', p_dia_id,
          'numeroSemana', v_dia.numero_semana,
          'numeroDia', v_dia.numero_dia,
          'nombreDia', v_dia.nombre
        )
      );
    end if;
  end if;

  return query select * from public.conversacion_vista(array[v_mensaje.id]);
end;
$$;

create or replace function public.conversacion_marcar_leida(p_alumno_id uuid, p_como text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alumno public.alumnos;
begin
  v_alumno := public.conversacion_verificar(p_alumno_id, p_como);
  -- Solo si hay algo nuevo: así abrir la conversación no dispara eventos de más.
  if p_como = 'alumno' then
    update public.conversaciones
    set leida_alumno_at = now()
    where alumno_id = v_alumno.id
      and ultimo_del_profe_at > coalesce(leida_alumno_at, '-infinity');
  else
    update public.conversaciones
    set leida_profe_at = now()
    where alumno_id = v_alumno.id
      and ultimo_del_alumno_at > coalesce(leida_profe_at, '-infinity');
    update public.notificaciones
    set leida_at = now()
    where admin_id = (select auth.uid())
      and alumno_id = v_alumno.id
      and tipo = 'mensaje_alumno'
      and leida_at is null;
  end if;
end;
$$;

-- Bandeja del profe: sus alumnos con conversación, por actividad, con el
-- último mensaje armado y cuántos del alumno quedan sin leer (lo importado no
-- cuenta). Una sola consulta: sin N+1.
create or replace function public.conversaciones_bandeja(
  p_limite integer default 30,
  p_antes_at timestamptz default null,
  p_antes_alumno_id uuid default null
)
returns table (
  alumno_id uuid,
  nombre text,
  ultimo_mensaje_at timestamptz,
  sin_leer integer,
  leida_alumno_at timestamptz,
  ultimo public.conversacion_mensaje_vista
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    a.id,
    a.nombre,
    c.ultimo_mensaje_at,
    (
      select count(*)::integer from public.conversacion_mensajes m
      where m.conversacion_id = c.id and m.autor = 'alumno' and not m.importado
        and m.created_at > coalesce(c.leida_profe_at, '-infinity')
    ),
    c.leida_alumno_at,
    (
      select v from public.conversacion_vista(array(
        select m.id from public.conversacion_mensajes m
        where m.conversacion_id = c.id
        order by m.created_at desc, m.id desc
        limit 1
      )) v
    )
  from public.conversaciones c
  join public.alumnos a on a.id = c.alumno_id
  where a.owner_admin_id = (select auth.uid())
    and (p_antes_at is null or (c.ultimo_mensaje_at, c.alumno_id) < (p_antes_at, p_antes_alumno_id))
  order by c.ultimo_mensaje_at desc, c.alumno_id desc
  limit least(greatest(coalesce(p_limite, 30), 1), 100);
$$;

-- ---------------------------------------------------------------------------
-- 6. Comentarios de los entrenamientos
-- ---------------------------------------------------------------------------

-- Crea el renglón de un comentario (y la conversación si falta). Devuelve la
-- conversación si lo creó, null si ya estaba. Lo usan los triggers y la reconciliación.
create or replace function public.conversacion_agregar_comentario(
  p_origen text,
  p_alumno_id uuid,
  p_dia_id uuid,
  p_created_at timestamptz,
  p_sesion_id uuid,
  p_sesion_ejercicio_id uuid,
  p_sesion_bloque_id uuid,
  p_rutina_ejercicio_id uuid,
  p_rutina_bloque_id uuid,
  p_ejercicio_id uuid,
  p_importado boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conversacion uuid;
  v_id uuid;
begin
  insert into public.conversaciones (alumno_id, ultimo_mensaje_at) values (p_alumno_id, p_created_at)
  on conflict (alumno_id) do nothing;
  select id into v_conversacion from public.conversaciones where alumno_id = p_alumno_id;

  insert into public.conversacion_mensajes (
    conversacion_id, alumno_id, dia_id, autor, origen, texto,
    sesion_id, sesion_ejercicio_id, sesion_bloque_id,
    rutina_ejercicio_id, rutina_bloque_id, ejercicio_id_ancla, created_at, importado
  )
  values (
    v_conversacion, p_alumno_id, p_dia_id, 'alumno', p_origen, null,
    p_sesion_id, p_sesion_ejercicio_id, p_sesion_bloque_id,
    p_rutina_ejercicio_id, p_rutina_bloque_id, p_ejercicio_id, p_created_at, p_importado
  )
  on conflict do nothing
  returning id into v_id;
  if v_id is null then
    return null;
  end if;

  -- Sube en la bandeja. No toca la lectura del alumno: terminar un
  -- entrenamiento no es haber leído lo que escribió el profe.
  update public.conversaciones
  set ultimo_mensaje_at = greatest(ultimo_mensaje_at, p_created_at),
      ultimo_del_alumno_at = greatest(ultimo_del_alumno_at, p_created_at)
  where id = v_conversacion;
  return v_conversacion;
end;
$$;

-- La fuente de un comentario se borra o se vacía. Si lo hace el propio alumno
-- (hoy solo pasa cuando guardarSesionAction deshace un guardado a medias), el
-- comentario nunca llegó a enviarse: el renglón se borra. Si lo hace otro
-- (clave de servicio: reabrir o eliminar el día), se archiva con el texto
-- congelado, para no perder el rastro ni las respuestas que lo citan.
create or replace function public.conversacion_retirar_comentario(p_mensaje_id uuid, p_texto text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alumno_id uuid;
begin
  select alumno_id into v_alumno_id
  from public.conversacion_mensajes
  where id = p_mensaje_id and archivado_at is null;
  if v_alumno_id is null then
    return;
  end if;
  -- Borrado del alumno entero: todo se va en cascada, no hay nada que conservar.
  if not exists (select 1 from public.alumnos where id = v_alumno_id) then
    return;
  end if;
  if (select auth.uid()) = v_alumno_id then
    delete from public.conversacion_mensajes where id = p_mensaje_id;
  elsif btrim(coalesce(p_texto, '')) <> '' then
    update public.conversacion_mensajes
    set texto = left(btrim(p_texto), 2000), archivado_at = now()
    where id = p_mensaje_id;
  end if;
end;
$$;

-- Triggers. El cuerpo va en un bloque con `exception`: si la sincronización
-- falla, el guardado del entrenamiento sigue (queda un warning en el log de
-- Postgres) y la reconciliación diaria crea lo que falte.
create or replace function public.sesiones_conversacion_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mensaje uuid;
begin
  begin
    if tg_op = 'DELETE' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    elsif tg_op = 'INSERT' then
      if btrim(coalesce(new.comentario, '')) <> '' then
        perform public.conversacion_agregar_comentario(
          'comentario_general', new.alumno_id, new.dia_id, new.created_at,
          new.id, null, null, null, null, null, false
        );
      end if;
    else
      if btrim(coalesce(new.comentario, '')) <> '' and btrim(coalesce(old.comentario, '')) = '' then
        perform public.conversacion_agregar_comentario(
          'comentario_general', new.alumno_id, new.dia_id, now(),
          new.id, null, null, null, null, null, false
        );
      elsif btrim(coalesce(new.comentario, '')) = '' and btrim(coalesce(old.comentario, '')) <> '' then
        select id into v_mensaje from public.conversacion_mensajes where sesion_id = old.id;
        if v_mensaje is not null then
          perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
        end if;
      end if;
    end if;
  exception when others then
    raise warning 'conversacion: comentario general no sincronizado (%): %', tg_op, sqlerrm;
  end;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return null;
end;
$$;

create or replace function public.sesion_ejercicios_conversacion_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mensaje uuid;
  v_sesion public.sesiones;
  v_rutina uuid;
begin
  begin
    if tg_op = 'DELETE' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_ejercicio_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    elsif btrim(coalesce(new.comentario, '')) <> ''
          and (tg_op = 'INSERT' or btrim(coalesce(old.comentario, '')) = '') then
      select * into v_sesion from public.sesiones where id = new.sesion_id;
      -- El ancla de rutina solo si el ejercicio sigue siendo de ese día.
      select re.id into v_rutina
      from public.rutina_ejercicios re
      join public.rutina_bloques rb on rb.id = re.bloque_id
      where re.id = new.rutina_ejercicio_id and rb.dia_id = v_sesion.dia_id;
      perform public.conversacion_agregar_comentario(
        'comentario_ejercicio', v_sesion.alumno_id, v_sesion.dia_id,
        case when tg_op = 'INSERT' then new.created_at else now() end,
        null, new.id, null, v_rutina, null, new.ejercicio_id, false
      );
    elsif tg_op = 'UPDATE' and btrim(coalesce(new.comentario, '')) = '' and btrim(coalesce(old.comentario, '')) <> '' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_ejercicio_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    end if;
  exception when others then
    raise warning 'conversacion: comentario de ejercicio no sincronizado (%): %', tg_op, sqlerrm;
  end;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return null;
end;
$$;

create or replace function public.sesion_bloques_conversacion_comentario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mensaje uuid;
  v_sesion public.sesiones;
  v_rutina uuid;
begin
  begin
    if tg_op = 'DELETE' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_bloque_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    elsif btrim(coalesce(new.comentario, '')) <> ''
          and (tg_op = 'INSERT' or btrim(coalesce(old.comentario, '')) = '') then
      select * into v_sesion from public.sesiones where id = new.sesion_id;
      select rb.id into v_rutina
      from public.rutina_bloques rb
      where rb.id = new.rutina_bloque_id and rb.dia_id = v_sesion.dia_id;
      perform public.conversacion_agregar_comentario(
        'comentario_bloque', v_sesion.alumno_id, v_sesion.dia_id,
        case when tg_op = 'INSERT' then new.created_at else now() end,
        null, null, new.id, null, v_rutina, null, false
      );
    elsif tg_op = 'UPDATE' and btrim(coalesce(new.comentario, '')) = '' and btrim(coalesce(old.comentario, '')) <> '' then
      select id into v_mensaje from public.conversacion_mensajes where sesion_bloque_id = old.id;
      if v_mensaje is not null then
        perform public.conversacion_retirar_comentario(v_mensaje, old.comentario);
      end if;
    end if;
  exception when others then
    raise warning 'conversacion: comentario de bloque no sincronizado (%): %', tg_op, sqlerrm;
  end;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists sesiones_conversacion_comentario_cambio on public.sesiones;
create trigger sesiones_conversacion_comentario_cambio
  after insert or update of comentario on public.sesiones
  for each row execute function public.sesiones_conversacion_comentario();
drop trigger if exists sesiones_conversacion_comentario_borrado on public.sesiones;
create trigger sesiones_conversacion_comentario_borrado
  before delete on public.sesiones
  for each row execute function public.sesiones_conversacion_comentario();

drop trigger if exists sesion_ejercicios_conversacion_comentario_cambio on public.sesion_ejercicios;
create trigger sesion_ejercicios_conversacion_comentario_cambio
  after insert or update of comentario on public.sesion_ejercicios
  for each row execute function public.sesion_ejercicios_conversacion_comentario();
drop trigger if exists sesion_ejercicios_conversacion_comentario_borrado on public.sesion_ejercicios;
create trigger sesion_ejercicios_conversacion_comentario_borrado
  before delete on public.sesion_ejercicios
  for each row execute function public.sesion_ejercicios_conversacion_comentario();

drop trigger if exists sesion_bloques_conversacion_comentario_cambio on public.sesion_bloques;
create trigger sesion_bloques_conversacion_comentario_cambio
  after insert or update of comentario on public.sesion_bloques
  for each row execute function public.sesion_bloques_conversacion_comentario();
drop trigger if exists sesion_bloques_conversacion_comentario_borrado on public.sesion_bloques;
create trigger sesion_bloques_conversacion_comentario_borrado
  before delete on public.sesion_bloques
  for each row execute function public.sesion_bloques_conversacion_comentario();

-- Crea los renglones que falten (idempotente gracias a los índices únicos).
-- La migración la corre con p_importado = true (backfill: nacen leídos para el
-- profe); el cron diario de la app, con false, por si un trigger falló.
create or replace function public.conversacion_reconciliar_comentarios(p_importado boolean default false)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_fila record;
  v_conversacion uuid;
  v_total integer := 0;
  v_tocadas uuid[] := '{}';
begin
  for v_fila in
    select 'comentario_general' as origen, s.alumno_id, s.dia_id, s.created_at,
           s.id as sesion_id, null::uuid as sesion_ejercicio_id, null::uuid as sesion_bloque_id,
           null::uuid as rutina_ejercicio_id, null::uuid as rutina_bloque_id, null::uuid as ejercicio_id
    from public.sesiones s
    where btrim(coalesce(s.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_id = s.id)
    union all
    select 'comentario_ejercicio', s.alumno_id, s.dia_id, se.created_at,
           null, se.id, null,
           (select re.id from public.rutina_ejercicios re
              join public.rutina_bloques rb on rb.id = re.bloque_id
             where re.id = se.rutina_ejercicio_id and rb.dia_id = s.dia_id),
           null, se.ejercicio_id
    from public.sesion_ejercicios se
    join public.sesiones s on s.id = se.sesion_id
    where btrim(coalesce(se.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_ejercicio_id = se.id)
    union all
    select 'comentario_bloque', s.alumno_id, s.dia_id, sb.created_at,
           null, null, sb.id,
           null,
           (select rb.id from public.rutina_bloques rb where rb.id = sb.rutina_bloque_id and rb.dia_id = s.dia_id),
           null
    from public.sesion_bloques sb
    join public.sesiones s on s.id = sb.sesion_id
    where btrim(coalesce(sb.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_bloque_id = sb.id)
    order by 4
  loop
    v_conversacion := public.conversacion_agregar_comentario(
      v_fila.origen, v_fila.alumno_id, v_fila.dia_id, v_fila.created_at,
      v_fila.sesion_id, v_fila.sesion_ejercicio_id, v_fila.sesion_bloque_id,
      v_fila.rutina_ejercicio_id, v_fila.rutina_bloque_id, v_fila.ejercicio_id, p_importado
    );
    if v_conversacion is not null then
      v_total := v_total + 1;
      v_tocadas := array_append(v_tocadas, v_conversacion);
    end if;
  end loop;

  -- Lo importado nace leído para el profe, salvo que ya hubiera algo real sin
  -- leer (en ese caso la marca no se mueve y lo real sigue sin leer).
  if p_importado and v_total > 0 then
    update public.conversaciones c
    set leida_profe_at = greatest(
      c.leida_profe_at,
      (select max(m.created_at) from public.conversacion_mensajes m
        where m.conversacion_id = c.id and m.autor = 'alumno')
    )
    where c.id = any(v_tocadas)
      and not exists (
        select 1 from public.conversacion_mensajes m
        where m.conversacion_id = c.id and m.autor = 'alumno' and not m.importado
          and m.created_at > coalesce(c.leida_profe_at, '-infinity')
      );
  end if;

  return v_total;
end;
$$;

-- Backfill: los comentarios históricos, incluidos los de períodos archivados.
select public.conversacion_reconciliar_comentarios(true);

-- ---------------------------------------------------------------------------
-- 7. Compatibilidad con el código anterior (se borra en la migración de limpieza)
-- ---------------------------------------------------------------------------

-- Misma firma y mismo retorno que la versión de 20261007135000: un cliente
-- viejo manda al día y el mensaje cae en la conversación única.
create or replace function public.enviar_mensaje_conversacion(
  p_dia_id uuid,
  p_texto text,
  p_como text,
  p_rutina_ejercicio_id uuid default null,
  p_rutina_bloque_id uuid default null,
  p_peso_sugerido numeric default null,
  p_video_path text default null
)
returns public.conversacion_mensajes
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alumno_id uuid;
  v_id uuid := gen_random_uuid();
  v_fila public.conversacion_mensajes;
begin
  select alumno_id into v_alumno_id from public.entrenamiento_dias where id = p_dia_id;
  if v_alumno_id is null then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  perform public.conversacion_enviar(
    v_id, v_alumno_id, p_como, p_texto, p_dia_id,
    p_rutina_ejercicio_id, p_rutina_bloque_id, p_peso_sugerido, p_video_path, null
  );
  select * into v_fila from public.conversacion_mensajes where id = v_id;
  return v_fila;
end;
$$;

create or replace function public.marcar_conversacion_leida(p_dia_id uuid, p_como text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alumno_id uuid;
begin
  select alumno_id into v_alumno_id from public.entrenamiento_dias where id = p_dia_id;
  if v_alumno_id is null then
    raise exception 'no_autorizado' using errcode = '42501';
  end if;
  perform public.conversacion_marcar_leida(v_alumno_id, p_como);
end;
$$;

-- Un servidor viejo (entre esta migración y el deploy) la sigue llamando al
-- guardar una sesión: los triggers ya crearon los renglones, no hay que copiar nada.
create or replace function public.crear_mensajes_de_sesion(p_sesion_id uuid)
returns integer
language sql
security definer
set search_path = ''
as $$
  select 0;
$$;

-- ---------------------------------------------------------------------------
-- 8. Videos: el archivo vive 15 días
-- ---------------------------------------------------------------------------

-- Sobran los archivos que ningún mensaje de los últimos 15 días referencia y
-- tienen más de 6 horas (margen para el que se subió y todavía no se mandó).
-- El mensaje queda; la interfaz muestra "Video no disponible".
create or replace function public.videos_conversacion_huerfanos()
returns table (nombre text)
language sql
stable
security definer
set search_path = ''
as $$
  select o.name
  from storage.objects o
  where o.bucket_id = 'conversacion-videos'
    and o.created_at < now() - interval '6 hours'
    and not exists (
      select 1 from public.conversacion_mensajes m
      where m.video_path = o.name and m.created_at > now() - interval '15 days'
    );
$$;

-- ---------------------------------------------------------------------------
-- 9. Permisos, RLS, Realtime y limpieza programada
-- ---------------------------------------------------------------------------

revoke all on function public.conversacion_texto(public.conversacion_mensajes) from public, anon, authenticated;
revoke all on function public.conversacion_vista(uuid[]) from public, anon, authenticated;
revoke all on function public.conversacion_verificar(uuid, text) from public, anon, authenticated;
revoke all on function public.conversacion_agregar_comentario(text, uuid, uuid, timestamptz, uuid, uuid, uuid, uuid, uuid, uuid, boolean) from public, anon, authenticated;
revoke all on function public.conversacion_retirar_comentario(uuid, text) from public, anon, authenticated;
revoke all on function public.sesiones_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.sesion_ejercicios_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.sesion_bloques_conversacion_comentario() from public, anon, authenticated;
revoke all on function public.conversacion_reconciliar_comentarios(boolean) from public, anon, authenticated;
grant execute on function public.conversacion_reconciliar_comentarios(boolean) to service_role;

revoke all on function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid) from public, anon;
revoke all on function public.conversacion_listar(uuid, text, timestamptz, uuid, integer, uuid, uuid[]) from public, anon;
revoke all on function public.conversacion_marcar_leida(uuid, text) from public, anon;
revoke all on function public.conversaciones_bandeja(integer, timestamptz, uuid) from public, anon;
grant execute on function public.conversacion_enviar(uuid, uuid, text, text, uuid, uuid, uuid, numeric, text, uuid) to authenticated;
grant execute on function public.conversacion_listar(uuid, text, timestamptz, uuid, integer, uuid, uuid[]) to authenticated;
grant execute on function public.conversacion_marcar_leida(uuid, text) to authenticated;
grant execute on function public.conversaciones_bandeja(integer, timestamptz, uuid) to authenticated;

-- Sin vencimiento: el alumno ve la suya y el responsable actual las de sus alumnos.
drop policy if exists "alumno ve sus conversaciones vigentes" on public.conversaciones;
drop policy if exists "responsable ve las conversaciones vigentes de sus alumnos" on public.conversaciones;
drop policy if exists "alumno ve su conversacion" on public.conversaciones;
drop policy if exists "responsable ve las conversaciones de sus alumnos" on public.conversaciones;
create policy "alumno ve su conversacion"
  on public.conversaciones for select to authenticated
  using (alumno_id = (select auth.uid()));
create policy "responsable ve las conversaciones de sus alumnos"
  on public.conversaciones for select to authenticated
  using (public.es_responsable_de(alumno_id));

-- Directo por alumno_id (más barato que pasar por la conversación, también para Realtime).
drop policy if exists "mensajes de conversaciones visibles" on public.conversacion_mensajes;
drop policy if exists "alumno y responsable ven los mensajes" on public.conversacion_mensajes;
create policy "alumno y responsable ven los mensajes"
  on public.conversacion_mensajes for select to authenticated
  using (alumno_id = (select auth.uid()) or public.es_responsable_de(alumno_id));

-- El "visto" en vivo y la bandeja escuchan los cambios de la cabecera.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversaciones'
  ) then
    alter publication supabase_realtime add table public.conversaciones;
  end if;
end $$;

-- Ya no vence nada.
do $$
begin
  if exists (select 1 from cron.job where jobname = 'limpiar-conversaciones-vencidas') then
    perform cron.unschedule('limpiar-conversaciones-vencidas');
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 10. Verificaciones: si algo no cierra, la migración entera se deshace
-- ---------------------------------------------------------------------------

do $$
declare
  v_antes bigint;
  v_despues bigint;
begin
  select mensajes into v_antes from _cu_antes;
  select count(*) into v_despues from public.conversacion_mensajes where not importado;
  if v_despues <> v_antes then
    raise exception 'migracion: mensajes antes % y despues % (no importados)', v_antes, v_despues;
  end if;

  if exists (select 1 from public.conversaciones group by alumno_id having count(*) > 1) then
    raise exception 'migracion: hay alumnos con mas de una conversacion';
  end if;

  if exists (
    select 1 from public.conversacion_mensajes m
    join public.conversaciones c on c.id = m.conversacion_id
    where c.alumno_id <> m.alumno_id
  ) then
    raise exception 'migracion: mensajes en la conversacion de otro alumno';
  end if;

  if exists (
    select 1 from public.sesiones s
    where btrim(coalesce(s.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_id = s.id)
  ) or exists (
    select 1 from public.sesion_ejercicios se
    where btrim(coalesce(se.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_ejercicio_id = se.id)
  ) or exists (
    select 1 from public.sesion_bloques sb
    where btrim(coalesce(sb.comentario, '')) <> ''
      and not exists (select 1 from public.conversacion_mensajes m where m.sesion_bloque_id = sb.id)
  ) then
    raise exception 'migracion: hay comentarios sin su renglon en la conversacion';
  end if;
end $$;

drop table if exists _cu_antes;
drop table if exists _cu_union;
```

- [ ] **Step 2: Prueba en seco de la migración sola**

Con la herramienta `mcp__supabase__execute_sql`, mandar en UNA llamada: `begin;` + el contenido completo del archivo + estas consultas + `rollback;`

```sql
select
  (select count(*) from public.conversaciones) as conversaciones,
  (select count(*) from (select alumno_id from public.conversaciones group by 1 having count(*) > 1) x) as duplicadas,
  (select count(*) from public.conversacion_mensajes where not importado) as mensajes_no_importados,
  (select count(*) from public.conversacion_mensajes where importado) as importados,
  (select count(*) from public.conversacion_mensajes where origen <> 'mensaje' and not importado) as copias_convertidas,
  (select count(*) from public.conversaciones where ultimo_del_profe_at > coalesce(leida_alumno_at, '-infinity')) as sin_leer_alumno,
  (select count(*) from public.conversaciones where ultimo_del_alumno_at > coalesce(leida_profe_at, '-infinity')) as sin_leer_profe;
```

Expected (datos del 2026-10-09; pueden haber crecido): `duplicadas = 0`, `mensajes_no_importados = 33`, `copias_convertidas = 2`, `importados = 118` (120 comentarios menos las 2 copias), `conversaciones` = alumnos con algo (≥ 13). Después del `rollback`, confirmar con un `select count(*) from public.conversaciones` que siguen siendo 18.

Si falla: leer el error, corregir el archivo y repetir. Nada queda aplicado.

- [ ] **Step 3: Segunda corrida (idempotencia), también en seco**

Una llamada: `begin;` + archivo + archivo otra vez + la misma consulta + `rollback;`. Expected: mismos números que en el Step 2 (la segunda corrida no agrega ni pierde nada).

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/20261009120000_conversacion_unica_por_alumno.sql
git commit -m "Migracion: una conversacion permanente por alumno, con los comentarios como renglones (sin aplicar)"
```
(con las dos líneas de atribución de Global Constraints)

---

### Task 2: Pruebas SQL (y la prueba en seco que se muestra antes de aplicar)

**Files:**
- Create: `supabase/tests/conversacion_unica.sql`

**Interfaces:**
- Consumes: todo lo que produce la Task 1.
- Produces: el archivo de pruebas y el resultado de la prueba en seco (`begin; migración; pruebas; rollback;`) que se le muestra al usuario antes de pedir autorización.

Notas para el que implementa:
- La base es la de producción. **Siempre** `begin … rollback` en una sola llamada a `mcp__supabase__execute_sql`.
- Los datos de prueba usan ids fijos y emails `@ejemplo.local`; nada sobrevive al `rollback`.
- Cambio de identidad: como `postgres`, `select pg_temp.ser('<uuid>')` pone los claims y pasa a `authenticated`; `reset role;` vuelve a `postgres`. `select pg_temp.ser(null)` deja sin claims (como la clave de servicio).
- Las aserciones son bloques `do` que levantan `FALLO …`. Si la llamada termina sin error, pasaron todas.

- [ ] **Step 1: Escribir el archivo de pruebas**

```sql
-- Pruebas de la conversación única por alumno. Se corren DESPUÉS de la
-- migración, en la misma transacción, y siempre terminan en rollback:
--   begin; <migración>; <este archivo>; rollback;
-- Cada bloque `do` levanta 'FALLO …' si algo no da lo esperado.
--
-- A  profe responsable de X, Y, W (y de sí mismo como alumno: cuenta doble)
-- B  otro profe, responsable de Z
-- X  alumno con período vigente   Y  alumno con período vencido
-- Z  alumno de B                  W  alumno inactivo

create or replace function pg_temp.ser(p_uid uuid) returns void language plpgsql as $$
begin
  if p_uid is null then
    perform set_config('request.jwt.claims', '', true);
    return;
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- Corre el reloj de los mensajes directos del alumno para no chocar con el ritmo de 15 s.
create or replace function pg_temp.correr_reloj(p_alumno uuid) returns void language sql as $$
  update public.conversacion_mensajes set created_at = created_at - interval '1 minute'
  where alumno_id = p_alumno and origen = 'mensaje' and autor = 'alumno';
$$;

insert into auth.users (id, email) values
  ('0a000000-0000-4000-8000-00000000000a', 'test-profe-a@ejemplo.local'),
  ('0b000000-0000-4000-8000-00000000000b', 'test-profe-b@ejemplo.local'),
  ('0c000000-0000-4000-8000-00000000000c', 'test-alumno-x@ejemplo.local'),
  ('0d000000-0000-4000-8000-00000000000d', 'test-alumno-y@ejemplo.local'),
  ('0e000000-0000-4000-8000-00000000000e', 'test-alumno-z@ejemplo.local'),
  ('0f000000-0000-4000-8000-00000000000f', 'test-alumno-w@ejemplo.local');

insert into public.admins (id, nombre, email) values
  ('0a000000-0000-4000-8000-00000000000a', 'Profe A', 'test-profe-a@ejemplo.local'),
  ('0b000000-0000-4000-8000-00000000000b', 'Profe B', 'test-profe-b@ejemplo.local');

insert into public.alumnos (id, nombre, email, activo, owner_admin_id, periodo_inicio, periodo_fin) values
  ('0a000000-0000-4000-8000-00000000000a', 'Profe A como alumno', 'test-profe-a@ejemplo.local', true,
     '0a000000-0000-4000-8000-00000000000a', null, null),
  ('0c000000-0000-4000-8000-00000000000c', 'Alumno X', 'test-alumno-x@ejemplo.local', true,
     '0a000000-0000-4000-8000-00000000000a', current_date - 30, current_date + 30),
  ('0d000000-0000-4000-8000-00000000000d', 'Alumno Y', 'test-alumno-y@ejemplo.local', true,
     '0a000000-0000-4000-8000-00000000000a', current_date - 60, current_date - 10),
  ('0e000000-0000-4000-8000-00000000000e', 'Alumno Z', 'test-alumno-z@ejemplo.local', true,
     '0b000000-0000-4000-8000-00000000000b', null, null),
  ('0f000000-0000-4000-8000-00000000000f', 'Alumno W', 'test-alumno-w@ejemplo.local', false,
     '0a000000-0000-4000-8000-00000000000a', null, null);

insert into public.ejercicios (id, nombre) values ('1a000000-0000-4000-8000-000000000001', 'Press de banca (test)');
insert into public.periodos_archivados (id, alumno_id, numero)
  values ('1b000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 1);

insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia, periodo_archivado_id) values
  ('2a000000-0000-4000-8000-000000000000', '0c000000-0000-4000-8000-00000000000c', 1, 1, '1b000000-0000-4000-8000-000000000001'),
  ('2a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 1, 1, null),
  ('2a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c', 1, 2, null),
  ('2a000000-0000-4000-8000-000000000003', '0c000000-0000-4000-8000-00000000000c', 1, 3, null),
  ('2b000000-0000-4000-8000-000000000001', '0d000000-0000-4000-8000-00000000000d', 1, 1, null);

insert into public.rutina_bloques (id, alumno_id, nombre, orden, dia_id, modalidad) values
  ('3a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 'Bloque A', 1,
     '2a000000-0000-4000-8000-000000000001', 'normal'),
  ('3a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c', 'AMRAP final', 2,
     '2a000000-0000-4000-8000-000000000001', 'amrap');
insert into public.rutina_ejercicios (id, alumno_id, ejercicio_id, series, repeticiones, orden, bloque_id) values
  ('4a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c',
     '1a000000-0000-4000-8000-000000000001', 3, '10', 1, '3a000000-0000-4000-8000-000000000001');

-- 1. Una conversación por alumno -------------------------------------------
reset role; select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v record;
begin
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 'alumno',
    'Profe, ¿podemos cambiar el entrenamiento del viernes?');
  if v.id is null or v.origen <> 'mensaje' or v.autor <> 'alumno' or v.dia_id is not null then
    raise exception 'FALLO 1a: mensaje directo mal armado %', v;
  end if;
end $$;
reset role;
do $$
begin
  begin
    insert into public.conversaciones (alumno_id) values ('0c000000-0000-4000-8000-00000000000c');
    raise exception 'FALLO 1b: se pudo crear una segunda conversacion';
  exception when unique_violation then null;
  end;
end $$;

-- 2. Reintento con el mismo id: no duplica (aunque esté dentro de los 15 s) --
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v record; n integer;
begin
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c', 'alumno',
    'Profe, ¿podemos cambiar el entrenamiento del viernes?');
  select count(*) into n from public.conversacion_mensajes where id = '8a000000-0000-4000-8000-000000000001';
  if v.id <> '8a000000-0000-4000-8000-000000000001' or n <> 1 then
    raise exception 'FALLO 2a: el reintento no fue idempotente';
  end if;
  begin
    perform public.conversacion_enviar(
      '8a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c', 'alumno', 'otro');
    raise exception 'FALLO 2b: no aplico el ritmo';
  exception when others then
    if sqlerrm <> 'ritmo_limitado' then raise; end if;
  end;
end $$;

-- 3. Respuesta del profe citando, y una sola notificación por alumno ---------
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v record; n integer;
begin
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000003', '0c000000-0000-4000-8000-00000000000c', 'profe',
    'Sí, lo pasamos al sábado', p_responde_a_id => '8a000000-0000-4000-8000-000000000001');
  if v.autor <> 'profe' or v.autor_admin_id <> '0a000000-0000-4000-8000-00000000000a'
     or v.responde_a_id <> '8a000000-0000-4000-8000-000000000001' or v.responde_a_autor <> 'alumno'
     or v.responde_a_texto not like 'Profe, ¿podemos%' then
    raise exception 'FALLO 3a: respuesta mal armada %', v;
  end if;
  select count(*) into n from public.notificaciones
  where admin_id = '0a000000-0000-4000-8000-00000000000a' and alumno_id = '0c000000-0000-4000-8000-00000000000c'
    and tipo = 'mensaje_alumno' and leida_at is null;
  if n <> 1 then raise exception 'FALLO 3b: notificaciones pendientes %', n; end if;
end $$;

-- 4. Permisos de escritura ---------------------------------------------------
reset role; select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'profe', 'me hago el profe');
    raise exception 'FALLO 4a: el alumno escribio como profe';
  exception when others then if sqlerrm <> 'no_es_responsable' then raise; end if;
  end;
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0e000000-0000-4000-8000-00000000000e', 'alumno', 'hola');
    raise exception 'FALLO 4b: el alumno escribio en la conversacion de otro';
  exception when others then if sqlerrm <> 'no_autorizado' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0b000000-0000-4000-8000-00000000000b');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'profe', 'hola');
    raise exception 'FALLO 4c: un profe que no es el responsable escribio';
  exception when others then if sqlerrm <> 'no_es_responsable' then raise; end if;
  end;
  perform public.conversacion_enviar('8b000000-0000-4000-8000-000000000001', '0e000000-0000-4000-8000-00000000000e', 'profe', 'Hola Z');
end $$;
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'profe', 'cito a otro',
      p_responde_a_id => '8b000000-0000-4000-8000-000000000001');
    raise exception 'FALLO 4d: cito un mensaje de otra conversacion';
  exception when others then if sqlerrm <> 'respuesta_invalida' then raise; end if;
  end;
end $$;
reset role;
set local role anon;
do $$
begin
  begin
    perform public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno');
    raise exception 'FALLO 4e: anon pudo llamar a conversacion_listar';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 5. RLS de lectura ----------------------------------------------------------
reset role; select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare n integer;
begin
  select count(*) into n from public.conversaciones;
  if n <> 1 then raise exception 'FALLO 5a: el alumno ve % conversaciones', n; end if;
  select count(*) into n from public.conversacion_mensajes where alumno_id <> '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 5b: el alumno ve mensajes ajenos'; end if;
end $$;
reset role; select pg_temp.ser('0b000000-0000-4000-8000-00000000000b');
do $$
declare n integer;
begin
  select count(*) into n from public.conversacion_mensajes where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 5c: otro profe ve los mensajes de X'; end if;
  begin
    perform public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'profe');
    raise exception 'FALLO 5d: otro profe listo la conversacion de X';
  exception when others then if sqlerrm <> 'no_es_responsable' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare n integer;
begin
  select count(*) into n from public.conversacion_mensajes where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n < 2 then raise exception 'FALLO 5e: el responsable no ve los mensajes de X'; end if;
  select count(*) into n from public.conversacion_mensajes where alumno_id = '0e000000-0000-4000-8000-00000000000e';
  if n <> 0 then raise exception 'FALLO 5f: A ve los mensajes de Z'; end if;
end $$;
reset role;
set local role anon;
do $$
begin
  begin
    perform 1 from public.conversaciones limit 1;
    raise exception 'FALLO 5g: anon leyo conversaciones';
  exception when insufficient_privilege then null;
  end;
end $$;

-- 6. Anclas, períodos y alumno inactivo ------------------------------------
reset role; select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v record;
begin
  select * into v from public.conversacion_enviar(
    '8a000000-0000-4000-8000-000000000004', '0c000000-0000-4000-8000-00000000000c', 'alumno',
    'Me dolió la rodilla', p_dia_id => '2a000000-0000-4000-8000-000000000001',
    p_rutina_ejercicio_id => '4a000000-0000-4000-8000-000000000001');
  if v.nombre_ancla <> 'Press de banca (test)' or v.numero_semana <> 1 or v.numero_dia <> 1 then
    raise exception 'FALLO 6a: ancla mal armada %', v;
  end if;
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'alumno', 'x',
      p_dia_id => '2a000000-0000-4000-8000-000000000000');
    raise exception 'FALLO 6b: anclo a un dia archivado';
  exception when others then if sqlerrm <> 'fuera_de_periodo' then raise; end if;
  end;
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'alumno', 'x',
      p_rutina_ejercicio_id => '4a000000-0000-4000-8000-000000000001');
    raise exception 'FALLO 6c: ancla sin dia';
  exception when others then if sqlerrm <> 'ancla_invalida' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0d000000-0000-4000-8000-00000000000d');
do $$
begin
  -- Período vencido: directo sí.
  perform public.conversacion_enviar(gen_random_uuid(), '0d000000-0000-4000-8000-00000000000d', 'alumno', '¿Renovamos?');
end $$;
reset role; select pg_temp.correr_reloj('0d000000-0000-4000-8000-00000000000d');
select pg_temp.ser('0d000000-0000-4000-8000-00000000000d');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0d000000-0000-4000-8000-00000000000d', 'alumno', 'x',
      p_dia_id => '2b000000-0000-4000-8000-000000000001');
    raise exception 'FALLO 6d: Y anclo con el periodo vencido';
  exception when others then if sqlerrm <> 'fuera_de_periodo' then raise; end if;
  end;
end $$;
reset role; select pg_temp.ser('0f000000-0000-4000-8000-00000000000f');
do $$
begin
  begin
    perform public.conversacion_enviar(gen_random_uuid(), '0f000000-0000-4000-8000-00000000000f', 'alumno', 'hola');
    raise exception 'FALLO 6e: escribio un alumno inactivo';
  exception when others then if sqlerrm <> 'alumno_inactivo' then raise; end if;
  end;
end $$;

-- 7. Comentarios al guardar un entrenamiento (como la app: con la sesión del alumno)
reset role; select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('5a000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000001', 'Hoy terminé todo sin problemas');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, rutina_ejercicio_id, comentario)
  values ('6a000000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000001',
          '1a000000-0000-4000-8000-000000000001', '4a000000-0000-4000-8000-000000000001',
          'Me costaron mucho las últimas repeticiones');
insert into public.sesion_ejercicios (id, sesion_id, ejercicio_id, rutina_ejercicio_id, comentario, orden)
  values ('6a000000-0000-4000-8000-000000000002', '5a000000-0000-4000-8000-000000000001',
          '1a000000-0000-4000-8000-000000000001', null, '   ', 2);
insert into public.sesion_bloques (id, sesion_id, rutina_bloque_id, nombre, modalidad, duracion_segundos, configuracion, firma, comentario)
  values ('7a000000-0000-4000-8000-000000000001', '5a000000-0000-4000-8000-000000000001',
          '3a000000-0000-4000-8000-000000000002', 'AMRAP final', 'amrap', 600, '{}'::jsonb, 'test', 'AMRAP durísimo');
do $$
declare n integer; v record;
begin
  select count(*) into n from public.conversacion_mensajes
  where alumno_id = '0c000000-0000-4000-8000-00000000000c' and origen <> 'mensaje';
  if n <> 3 then raise exception 'FALLO 7a: esperaba 3 comentarios, hay %', n; end if;

  for v in select * from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno')
           where origen <> 'mensaje' loop
    if v.origen = 'comentario_general' and v.texto <> 'Hoy terminé todo sin problemas' then
      raise exception 'FALLO 7b: general %', v.texto; end if;
    if v.origen = 'comentario_ejercicio' and (v.texto <> 'Me costaron mucho las últimas repeticiones'
       or v.nombre_ancla <> 'Press de banca (test)' or v.rutina_ejercicio_id <> '4a000000-0000-4000-8000-000000000001') then
      raise exception 'FALLO 7c: ejercicio %', v; end if;
    if v.origen = 'comentario_bloque' and (v.texto <> 'AMRAP durísimo' or v.nombre_ancla <> 'AMRAP final') then
      raise exception 'FALLO 7d: bloque %', v; end if;
  end loop;
end $$;
reset role;
do $$
begin
  if exists (
    select 1 from public.conversacion_mensajes m join public.sesion_ejercicios se on se.id = m.sesion_ejercicio_id
    where se.id = '6a000000-0000-4000-8000-000000000001' and m.created_at <> se.created_at
  ) then raise exception 'FALLO 7e: la fecha del comentario no es la de su fila'; end if;
  if exists (select 1 from public.conversacion_mensajes where texto is not null and origen <> 'mensaje' and archivado_at is null)
  then raise exception 'FALLO 7f: un comentario vigente tiene texto propio'; end if;
end $$;
select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
begin
  -- Recién comentó al guardar y puede escribir igual (los comentarios no cuentan para el ritmo).
  perform public.conversacion_enviar('8a000000-0000-4000-8000-000000000005', '0c000000-0000-4000-8000-00000000000c', 'alumno', 'Gracias');
end $$;

-- 8. Comentario editado y comentario largo -----------------------------------
update public.sesion_ejercicios set comentario = 'Me costaron, pero las terminé'
where id = '6a000000-0000-4000-8000-000000000001';
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('5a000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000002', repeat('a', 2000));
do $$
declare v record;
begin
  select * into v from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno')
  where origen = 'comentario_ejercicio';
  if v.texto <> 'Me costaron, pero las terminé' then raise exception 'FALLO 8a: no refleja la edicion'; end if;
  select * into v from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno',
    p_dia_id => '2a000000-0000-4000-8000-000000000002');
  if char_length(v.texto) <> 2000 then raise exception 'FALLO 8b: comentario largo %', char_length(v.texto); end if;
end $$;

-- 9. Si la sincronización falla, la sesión se guarda igual y la reconciliación lo arregla
reset role;
alter table public.conversacion_mensajes add constraint zz_falla_forzada check (false) not valid;
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('5a000000-0000-4000-8000-000000000003', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000003', 'Comentario que no llega al toque');
reset role;
do $$
begin
  if not exists (select 1 from public.sesiones where id = '5a000000-0000-4000-8000-000000000003') then
    raise exception 'FALLO 9a: la sesion no se guardo';
  end if;
  if exists (select 1 from public.conversacion_mensajes where sesion_id = '5a000000-0000-4000-8000-000000000003') then
    raise exception 'FALLO 9b: con la falla forzada no deberia haber renglon';
  end if;
end $$;
alter table public.conversacion_mensajes drop constraint zz_falla_forzada;
do $$
declare n integer;
begin
  n := public.conversacion_reconciliar_comentarios(false);
  if n <> 1 then raise exception 'FALLO 9c: la reconciliacion creo %', n; end if;
  if public.conversacion_reconciliar_comentarios(false) <> 0 then
    raise exception 'FALLO 9d: la reconciliacion no es idempotente';
  end if;
end $$;

-- 10. Deshacer un guardado a medias (como el alumno): el comentario se retira
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
delete from public.sesiones where id = '5a000000-0000-4000-8000-000000000003';
reset role;
do $$
begin
  if exists (select 1 from public.conversacion_mensajes m
             where m.alumno_id = '0c000000-0000-4000-8000-00000000000c' and m.archivado_at is not null) then
    raise exception 'FALLO 10a: el guardado deshecho dejo un archivado';
  end if;
  if (select count(*) from public.conversacion_mensajes where origen = 'comentario_general'
      and alumno_id = '0c000000-0000-4000-8000-00000000000c') <> 2 then
    raise exception 'FALLO 10b: quedo el comentario del guardado deshecho';
  end if;
end $$;

-- 11. Reabrir el día (clave de servicio): quedan archivados y las citas siguen
select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v_coment uuid;
begin
  select id into v_coment from public.conversacion_mensajes where sesion_ejercicio_id = '6a000000-0000-4000-8000-000000000001';
  perform public.conversacion_enviar('8a000000-0000-4000-8000-000000000006', '0c000000-0000-4000-8000-00000000000c', 'profe',
    'La próxima bajamos el peso', p_responde_a_id => v_coment);
end $$;
reset role; select pg_temp.ser(null);
delete from public.sesiones where id = '5a000000-0000-4000-8000-000000000001';
do $$
declare v record; n integer;
begin
  select count(*) into n from public.conversacion_mensajes
  where alumno_id = '0c000000-0000-4000-8000-00000000000c' and archivado_at is not null;
  if n <> 3 then raise exception 'FALLO 11a: esperaba 3 archivados, hay %', n; end if;
  if exists (select 1 from public.conversacion_mensajes where archivado_at is not null
             and (sesion_id is not null or sesion_ejercicio_id is not null or sesion_bloque_id is not null)) then
    raise exception 'FALLO 11b: un archivado conserva la FK';
  end if;
  select * into v from public.conversacion_vista(array['8a000000-0000-4000-8000-000000000006'::uuid]);
  if v.responde_a_texto <> 'Me costaron, pero las terminé' then
    raise exception 'FALLO 11c: la cita perdio el texto: %', v.responde_a_texto;
  end if;
end $$;
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
insert into public.sesiones (id, alumno_id, dia_id, comentario)
  values ('5a000000-0000-4000-8000-000000000004', '0c000000-0000-4000-8000-00000000000c',
          '2a000000-0000-4000-8000-000000000001', 'Ahora sí, corregido');
reset role;
do $$
declare n integer;
begin
  select count(*) into n from public.conversacion_mensajes
  where alumno_id = '0c000000-0000-4000-8000-00000000000c' and origen = 'comentario_general' and archivado_at is null;
  if n <> 2 then raise exception 'FALLO 11d: generales vigentes % (el del dia 2 y el nuevo)', n; end if;
end $$;

-- 12. Estados de lectura y bandeja -------------------------------------------
-- Dentro de una transacción now() no avanza: todo lo de arriba tiene la misma
-- hora. Se corren las marcas de lectura una hora atrás para que haya "sin leer".
update public.conversaciones
set leida_alumno_at = now() - interval '1 hour', leida_profe_at = now() - interval '1 hour'
where alumno_id = '0c000000-0000-4000-8000-00000000000c';
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare c public.conversaciones;
begin
  select * into c from public.conversaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if not (c.ultimo_del_profe_at > coalesce(c.leida_alumno_at, '-infinity')) then
    raise exception 'FALLO 12a: el alumno deberia tener algo sin leer';
  end if;
  perform public.conversacion_marcar_leida('0c000000-0000-4000-8000-00000000000c', 'alumno');
  select * into c from public.conversaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if c.leida_alumno_at < c.ultimo_del_profe_at then raise exception 'FALLO 12b: no marco leida'; end if;
end $$;
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v record; n integer := 0; vio_z boolean := false;
begin
  for v in select * from public.conversaciones_bandeja() loop
    n := n + 1;
    if v.alumno_id = '0e000000-0000-4000-8000-00000000000e' then vio_z := true; end if;
    if v.alumno_id = '0c000000-0000-4000-8000-00000000000c' and (v.sin_leer < 1 or (v.ultimo).id is null) then
      raise exception 'FALLO 12c: renglon de X %', v;
    end if;
  end loop;
  if vio_z then raise exception 'FALLO 12d: la bandeja de A muestra a Z'; end if;
  if n < 2 then raise exception 'FALLO 12e: la bandeja de A tiene % renglones', n; end if;
  perform public.conversacion_marcar_leida('0c000000-0000-4000-8000-00000000000c', 'profe');
  select b.sin_leer into n from public.conversaciones_bandeja() b where b.alumno_id = '0c000000-0000-4000-8000-00000000000c';
  if n <> 0 then raise exception 'FALLO 12f: quedaron % sin leer', n; end if;
  if exists (select 1 from public.notificaciones where alumno_id = '0c000000-0000-4000-8000-00000000000c'
             and tipo = 'mensaje_alumno' and leida_at is null) then
    raise exception 'FALLO 12g: quedo la notificacion pendiente';
  end if;
end $$;

-- 13. Orden y paginación ------------------------------------------------------
reset role;
insert into public.conversacion_mensajes (conversacion_id, alumno_id, autor, autor_admin_id, origen, texto, created_at)
select c.id, c.alumno_id, 'profe', '0a000000-0000-4000-8000-00000000000a', 'mensaje', 'Mensaje ' || g,
       now() - interval '1 day' + g * interval '1 second'
from public.conversaciones c, generate_series(1, 45) g
where c.alumno_id = '0c000000-0000-4000-8000-00000000000c';
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare
  pagina1 uuid[]; pagina2 uuid[]; total integer; primero record; anterior timestamptz := '-infinity';
  v record;
begin
  select count(*) into total from public.conversacion_mensajes where alumno_id = '0c000000-0000-4000-8000-00000000000c';
  select array_agg(id) into pagina1 from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno');
  if array_length(pagina1, 1) <> 40 then raise exception 'FALLO 13a: primera pagina %', array_length(pagina1, 1); end if;
  for v in select * from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno') loop
    if v.created_at < anterior then raise exception 'FALLO 13b: desordenado'; end if;
    anterior := v.created_at;
  end loop;
  select * into primero from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno') limit 1;
  select array_agg(id) into pagina2 from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno',
    p_antes_at => primero.created_at, p_antes_id => primero.id, p_limite => 100);
  if pagina1 && pagina2 then raise exception 'FALLO 13c: las paginas se pisan'; end if;
  if array_length(pagina1, 1) + coalesce(array_length(pagina2, 1), 0) <> total then
    raise exception 'FALLO 13d: faltan mensajes (% + % de %)', array_length(pagina1, 1), array_length(pagina2, 1), total;
  end if;
end $$;

-- 14. Renovación de período: se archivan los días y la conversación sigue ----
reset role;
insert into public.periodos_archivados (id, alumno_id, numero)
  values ('1b000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-00000000000c', 2);
update public.entrenamiento_dias set periodo_archivado_id = '1b000000-0000-4000-8000-000000000002'
where alumno_id = '0c000000-0000-4000-8000-00000000000c' and periodo_archivado_id is null;
select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare antes uuid; despues uuid; n integer;
begin
  select id into antes from public.conversaciones;
  perform public.conversacion_enviar(gen_random_uuid(), '0c000000-0000-4000-8000-00000000000c', 'alumno', 'Nuevo período');
  select id into despues from public.conversaciones;
  if antes <> despues then raise exception 'FALLO 14a: cambio la conversacion'; end if;
  select count(*) into n from public.conversacion_listar('0c000000-0000-4000-8000-00000000000c', 'alumno', p_limite => 100);
  if n < 50 then raise exception 'FALLO 14b: se perdio historial (% mensajes)', n; end if;
end $$;

-- 15. Cuenta doble (alumno y profe a la vez) ---------------------------------
reset role; select pg_temp.ser('0a000000-0000-4000-8000-00000000000a');
do $$
declare v record;
begin
  select * into v from public.conversacion_enviar(gen_random_uuid(), '0a000000-0000-4000-8000-00000000000a', 'alumno', 'Como alumno');
  if v.autor <> 'alumno' or v.autor_admin_id is not null then raise exception 'FALLO 15a: %', v; end if;
  select * into v from public.conversacion_enviar(gen_random_uuid(), '0a000000-0000-4000-8000-00000000000a', 'profe', 'Como profe');
  if v.autor <> 'profe' or v.autor_admin_id <> '0a000000-0000-4000-8000-00000000000a' then raise exception 'FALLO 15b: %', v; end if;
end $$;

-- 16. Envoltorios de compatibilidad (pestañas y servidor viejos) -------------
reset role;
insert into public.entrenamiento_dias (id, alumno_id, numero_semana, numero_dia)
  values ('2a000000-0000-4000-8000-000000000009', '0c000000-0000-4000-8000-00000000000c', 1, 1);
select pg_temp.correr_reloj('0c000000-0000-4000-8000-00000000000c');
select pg_temp.ser('0c000000-0000-4000-8000-00000000000c');
do $$
declare v public.conversacion_mensajes; n integer;
begin
  v := public.enviar_mensaje_conversacion('2a000000-0000-4000-8000-000000000009', 'Desde la app vieja', 'alumno');
  select count(*) into n from public.conversacion_mensajes where texto = 'Desde la app vieja';
  if n <> 1 or v.dia_id <> '2a000000-0000-4000-8000-000000000009' then raise exception 'FALLO 16a'; end if;
  if v.conversacion_id <> (select id from public.conversaciones) then raise exception 'FALLO 16b: otra conversacion'; end if;
  perform public.marcar_conversacion_leida('2a000000-0000-4000-8000-000000000009', 'alumno');
end $$;
reset role;
do $$
begin
  if public.crear_mensajes_de_sesion('5a000000-0000-4000-8000-000000000004') <> 0 then
    raise exception 'FALLO 16c: crear_mensajes_de_sesion todavia copia';
  end if;
  if (select count(*) from public.conversacion_mensajes where texto = 'Ahora sí, corregido') <> 0 then
    raise exception 'FALLO 16d: hay una copia con el texto del comentario';
  end if;
end $$;

-- 17. Borrar un alumno entero no rompe (cascadas + triggers) -----------------
delete from auth.users where id = '0d000000-0000-4000-8000-00000000000d';
delete from auth.users where id = '0c000000-0000-4000-8000-00000000000c';
do $$
begin
  if exists (select 1 from public.conversacion_mensajes
             where alumno_id in ('0c000000-0000-4000-8000-00000000000c', '0d000000-0000-4000-8000-00000000000d'))
     or exists (select 1 from public.conversaciones
             where alumno_id in ('0c000000-0000-4000-8000-00000000000c', '0d000000-0000-4000-8000-00000000000d')) then
    raise exception 'FALLO 17a: quedaron datos de alumnos borrados';
  end if;
end $$;

-- 18. El backfill no duplica al repetirse ------------------------------------
do $$
begin
  if public.conversacion_reconciliar_comentarios(true) <> 0 then
    raise exception 'FALLO 18a: el backfill repetido creo renglones';
  end if;
end $$;

select 'TODAS LAS PRUEBAS PASARON' as resultado;
```

- [ ] **Step 2: Prueba en seco completa**

Una sola llamada a `mcp__supabase__execute_sql`: `begin;` + migración + este archivo + `rollback;`.

Expected: el resultado es `TODAS LAS PRUEBAS PASARON`. Si aparece `FALLO …` o un error de Postgres, corregir la migración (o la prueba, si la expectativa era la equivocada: justificarlo en el commit) y repetir desde la Task 1 Step 2.

- [ ] **Step 3: Confirmar que no quedó nada**

```sql
select
  (select count(*) from public.conversaciones) as conversaciones,
  (select count(*) from public.conversacion_mensajes) as mensajes,
  (select count(*) from auth.users where email like 'test-%@ejemplo.local') as usuarios_de_prueba,
  to_regtype('public.conversacion_mensaje_vista') as tipo_nuevo;
```
Expected: los números de producción (18 y 33 al 2026-10-09), `0`, `null`.

- [ ] **Step 4: Commit**

```bash
git add supabase/tests/conversacion_unica.sql
git commit -m "Pruebas SQL de la conversacion unica (se corren en seco, con rollback)"
```

---

### Task 3: Lógica pura (tipos, mapeos, vista del chat, avisos, "Sin responder", notificaciones)

**Files:**
- Modify (reescribir): `lib/conversaciones.ts`, `lib/conversaciones.test.ts`
- Create: `lib/conversacion-vista.ts`, `lib/conversacion-vista.test.ts`, `lib/conversaciones.fixtures.ts`
- Modify: `lib/fecha.ts` (exportar `horaArgentina`)
- Modify: `lib/avisos-profe.ts`, `lib/avisos-profe.test.ts`
- Modify: `lib/sin-responder.ts`, `lib/sin-responder.test.ts`
- Modify: `lib/notificaciones.ts`, `lib/notificaciones.test.ts`

**Interfaces:**
- Consumes: las columnas de `conversacion_mensaje_vista` y `conversaciones_bandeja` (Task 1).
- Produces:
  - `lib/conversaciones.ts`: constantes `LARGO_MAXIMO_MENSAJE=1000`, `SEGUNDOS_ENTRE_MENSAJES=15`, `DIAS_DE_VIDEO=15`, `MENSAJES_POR_PAGINA=40`, `CONVERSACIONES_POR_PAGINA=30`; tipos `LadoConversacion`, `OrigenMensaje`, `MensajeConversacion`, `FilaMensajeVista`, `EventoMensaje`, `Conversacion`, `FilaConversacion`, `ItemBandeja`, `FilaBandeja`, `AnclaMensaje`, `SugerenciaPeso`; funciones `mapearMensaje`, `mapearEvento`, `mapearConversacion`, `mapearBandeja`, `tieneSinLeer`, `mensajeTieneContenido`, `pesoSugeridoVigente`, `coincideConAncla`, `ultimoDelProfeAnclado`, `mensajeDeError`.
  - `lib/conversacion-vista.ts`: `compararMensajes`, `unirMensajes`, `quitarMensaje`, `etiquetaFecha`, `armarItems` (+ tipo `ItemChat`), `primerSinLeer`, `etiquetaOrigen`, `horaDelMensaje`, `estaVisto`, `extracto`, `resumenUltimo`.
  - `lib/fecha.ts`: `horaArgentina(iso: string): string` ("HH:MM").
  - `lib/avisos-profe.ts`: `textoDelAviso(nombreProfe: string | null): string`, `anclasSinLeer(mensajes, leidaAlumnoAt): Set<string>`.
  - `lib/sin-responder.ts`: `esSinResponder(n, porAlumno)`, `conversacionesPorAlumno(lista, respondidosAca?)`.
  - `lib/notificaciones.ts`: `DatosMensajeAlumno` con `diaId: string | null`, `numeroSemana: number | null`, `numeroDia: number | null`; href `/admin/conversaciones?alumno=<id>`.

- [ ] **Step 0: Fixture compartido de los tests (`lib/conversaciones.fixtures.ts`)**

No es un `.test.ts` (vitest no lo corre solo): lo importan los tests de las tasks 3.

```ts
import type { FilaMensajeVista } from "./conversaciones";

/** Una fila de `conversacion_listar` con valores por defecto, para los tests. */
export function filaVista(cambios: Partial<FilaMensajeVista> = {}): FilaMensajeVista {
  return {
    id: "m1",
    alumno_id: "a1",
    autor: "alumno",
    autor_admin_id: null,
    origen: "mensaje",
    texto: "¿Va con barra?",
    archivado: false,
    importado: false,
    created_at: "2026-10-05T12:00:00+00:00",
    dia_id: null,
    numero_semana: null,
    numero_dia: null,
    nombre_dia: null,
    rutina_ejercicio_id: null,
    rutina_bloque_id: null,
    ejercicio_id_ancla: null,
    nombre_ancla: null,
    peso_sugerido: null,
    video_path: null,
    video_vencido: false,
    responde_a_id: null,
    responde_a_autor: null,
    responde_a_texto: null,
    ...cambios,
  };
}
```

- [ ] **Step 1: Tests de `lib/conversaciones.ts` (reemplazar el archivo entero)**

```ts
import { describe, expect, it } from "vitest";
import {
  coincideConAncla,
  mapearBandeja,
  mapearConversacion,
  mapearEvento,
  mapearMensaje,
  mensajeDeError,
  mensajeTieneContenido,
  pesoSugeridoVigente,
  tieneSinLeer,
  ultimoDelProfeAnclado,
  type FilaConversacion,
  type MensajeConversacion,
} from "./conversaciones";
import { filaVista } from "./conversaciones.fixtures";

function mensaje(cambios: Partial<MensajeConversacion> = {}): MensajeConversacion {
  return { ...(mapearMensaje(filaVista())!), ...cambios };
}

function filaConversacion(cambios: Partial<FilaConversacion> = {}): FilaConversacion {
  return {
    id: "c1",
    alumno_id: "a1",
    ultimo_mensaje_at: "2026-10-05T12:00:00Z",
    ultimo_del_alumno_at: null,
    ultimo_del_profe_at: null,
    leida_alumno_at: null,
    leida_profe_at: null,
    ...cambios,
  };
}

describe("mapearMensaje", () => {
  it("mapea un mensaje directo sin contexto", () => {
    const m = mapearMensaje(filaVista())!;
    expect(m).toMatchObject({ id: "m1", autor: "alumno", origen: "mensaje", texto: "¿Va con barra?", dia: null, respondeA: null });
  });

  it("mapea un comentario de ejercicio con su día", () => {
    const m = mapearMensaje(
      filaVista({
        origen: "comentario_ejercicio",
        texto: "Me costaron las últimas",
        dia_id: "d1",
        numero_semana: 2,
        numero_dia: 1,
        nombre_ancla: "Press de banca",
        rutina_ejercicio_id: "re1",
      }),
    )!;
    expect(m.dia).toEqual({ numeroSemana: 2, numeroDia: 1, nombre: null });
    expect(m.nombreAncla).toBe("Press de banca");
    expect(m.rutinaEjercicioId).toBe("re1");
  });

  it("arma la cita y lee el peso aunque venga como texto", () => {
    const m = mapearMensaje(
      filaVista({ autor: "profe", peso_sugerido: "42.50", responde_a_id: "m0", responde_a_autor: "alumno", responde_a_texto: "Me dolió" }),
    )!;
    expect(m.pesoSugerido).toBe(42.5);
    expect(m.respondeA).toEqual({ id: "m0", autor: "alumno", texto: "Me dolió" });
  });

  it("descarta autores u orígenes desconocidos", () => {
    expect(mapearMensaje(filaVista({ autor: "otro" }))).toBeNull();
    expect(mapearMensaje(filaVista({ origen: "raro" }))).toBeNull();
  });
});

describe("mapearEvento", () => {
  it("toma lo justo de una fila de Realtime", () => {
    expect(
      mapearEvento({ id: "m1", alumno_id: "a1", autor: "profe", origen: "mensaje", dia_id: "d1", peso_sugerido: 40 }),
    ).toEqual({ id: "m1", alumnoId: "a1", autor: "profe", origen: "mensaje", diaId: "d1", conPeso: true });
  });

  it("una fila sin origen (cliente viejo) es un mensaje", () => {
    expect(mapearEvento({ id: "m1", alumno_id: "a1", autor: "alumno", dia_id: null })?.origen).toBe("mensaje");
  });

  it("descarta lo que no se puede leer", () => {
    expect(mapearEvento(null)).toBeNull();
    expect(mapearEvento({ id: "m1", autor: "alumno" })).toBeNull();
  });
});

describe("tieneSinLeer", () => {
  it("el alumno tiene algo sin leer si el profe escribió después de su lectura", () => {
    const c = mapearConversacion(filaConversacion({ ultimo_del_profe_at: "2026-10-05T12:00:00Z", leida_alumno_at: "2026-10-05T11:00:00Z" }));
    expect(tieneSinLeer(c, "alumno")).toBe(true);
    expect(tieneSinLeer(c, "profe")).toBe(false);
  });

  it("sin nada del otro lado no hay nada sin leer", () => {
    expect(tieneSinLeer(mapearConversacion(filaConversacion()), "alumno")).toBe(false);
  });
});

describe("mapearBandeja", () => {
  it("mapea el renglón con su último mensaje", () => {
    const item = mapearBandeja({
      alumno_id: "a1",
      nombre: "Ana",
      ultimo_mensaje_at: "2026-10-05T12:00:00Z",
      sin_leer: 2,
      leida_alumno_at: null,
      ultimo: filaVista(),
    });
    expect(item).toMatchObject({ alumnoId: "a1", nombre: "Ana", sinLeer: 2 });
    expect(item.ultimo?.id).toBe("m1");
  });

  it("tolera un renglón sin último mensaje", () => {
    const item = mapearBandeja({
      alumno_id: "a1",
      nombre: "Ana",
      ultimo_mensaje_at: "2026-10-05T12:00:00Z",
      sin_leer: 0,
      leida_alumno_at: null,
      ultimo: null,
    });
    expect(item.ultimo).toBeNull();
  });
});

describe("mensajeTieneContenido", () => {
  it("texto, peso o video", () => {
    expect(mensajeTieneContenido({ texto: "  " })).toBe(false);
    expect(mensajeTieneContenido({ texto: "hola" })).toBe(true);
    expect(mensajeTieneContenido({ texto: "", pesoSugerido: 40 })).toBe(true);
    expect(mensajeTieneContenido({ texto: "", videoPath: "a/b.mp4" })).toBe(true);
  });
});

describe("pesoSugeridoVigente", () => {
  const sugerencia = { autor: "profe" as const, pesoSugerido: 42.5, ejercicioIdAncla: "e1", creadoEn: "2026-10-05T12:00:00Z" };

  it("vale mientras no haya una sesión posterior con el ejercicio", () => {
    expect(pesoSugeridoVigente([sugerencia], "e1", [])).toBe(42.5);
    expect(pesoSugeridoVigente([sugerencia], "e1", ["2026-10-06T12:00:00Z"])).toBeNull();
  });

  it("gana la más reciente y no mezcla ejercicios", () => {
    const nueva = { ...sugerencia, pesoSugerido: 45, creadoEn: "2026-10-06T12:00:00Z" };
    expect(pesoSugeridoVigente([sugerencia, nueva], "e1", [])).toBe(45);
    expect(pesoSugeridoVigente([sugerencia], "e2", [])).toBeNull();
  });
});

describe("anclas", () => {
  it("coincide por ejercicio o por bloque", () => {
    const m = mensaje({ rutinaEjercicioId: "re1" });
    expect(coincideConAncla(m, { rutinaEjercicioId: "re1" })).toBe(true);
    expect(coincideConAncla(m, { rutinaBloqueId: "rb1" })).toBe(false);
    expect(coincideConAncla(m, {})).toBe(false);
  });

  it("el último del profe anclado", () => {
    const viejo = mensaje({ id: "1", autor: "profe", rutinaEjercicioId: "re1", creadoEn: "2026-10-05T10:00:00Z", texto: "viejo" });
    const nuevo = mensaje({ id: "2", autor: "profe", rutinaEjercicioId: "re1", creadoEn: "2026-10-05T11:00:00Z", texto: "nuevo" });
    const delAlumno = mensaje({ id: "3", autor: "alumno", rutinaEjercicioId: "re1", creadoEn: "2026-10-05T12:00:00Z" });
    expect(ultimoDelProfeAnclado([viejo, nuevo, delAlumno], { rutinaEjercicioId: "re1" })?.texto).toBe("nuevo");
  });
});

describe("mensajeDeError", () => {
  it("traduce los códigos de la base", () => {
    expect(mensajeDeError("ritmo_limitado")).toMatch(/segundos/);
    expect(mensajeDeError("alumno_inactivo")).toMatch(/pausada/);
    expect(mensajeDeError("respuesta_invalida")).toMatch(/ya no está/);
    expect(mensajeDeError("fuera_de_periodo")).toMatch(/período/);
    expect(mensajeDeError("cualquier cosa")).toMatch(/Probá de nuevo/);
  });
});
```

- [ ] **Step 2: Tests de `lib/conversacion-vista.ts`**

```ts
import { describe, expect, it } from "vitest";
import {
  armarItems,
  estaVisto,
  etiquetaFecha,
  etiquetaOrigen,
  extracto,
  horaDelMensaje,
  primerSinLeer,
  resumenUltimo,
  unirMensajes,
} from "./conversacion-vista";
import { mapearConversacion, mapearMensaje, type MensajeConversacion } from "./conversaciones";
import { filaVista } from "./conversaciones.fixtures";

function m(cambios: Partial<MensajeConversacion> = {}): MensajeConversacion {
  return { ...(mapearMensaje(filaVista())!), ...cambios };
}

describe("unirMensajes", () => {
  it("ordena por fecha y desempata por id, como la base", () => {
    const lista = unirMensajes([], [
      m({ id: "b", creadoEn: "2026-10-05T12:00:00Z" }),
      m({ id: "a", creadoEn: "2026-10-05T12:00:00Z" }),
      m({ id: "c", creadoEn: "2026-10-05T11:00:00Z" }),
    ]);
    expect(lista.map((x) => x.id)).toEqual(["c", "a", "b"]);
  });

  it("no duplica: el que llega del servidor pisa al optimista", () => {
    const optimista = m({ id: "x", estadoEnvio: "enviando", creadoEn: "2026-10-05T12:00:00.100Z" });
    const delServidor = m({ id: "x", creadoEn: "2026-10-05T12:00:00.250+00:00" });
    const lista = unirMensajes([optimista], [delServidor]);
    expect(lista).toHaveLength(1);
    expect(lista[0].estadoEnvio).toBeUndefined();
  });

  it("une una página anterior sin pisar lo que ya estaba", () => {
    const nuevos = [m({ id: "3", creadoEn: "2026-10-05T12:00:00Z" })];
    const anteriores = [m({ id: "1", creadoEn: "2026-10-04T12:00:00Z" }), m({ id: "2", creadoEn: "2026-10-04T13:00:00Z" })];
    expect(unirMensajes(nuevos, anteriores).map((x) => x.id)).toEqual(["1", "2", "3"]);
  });
});

describe("etiquetaFecha", () => {
  it("Hoy, Ayer, día de la semana y otro año", () => {
    expect(etiquetaFecha("2026-10-09", "2026-10-09")).toBe("Hoy");
    expect(etiquetaFecha("2026-10-08", "2026-10-09")).toBe("Ayer");
    expect(etiquetaFecha("2026-10-05", "2026-10-09")).toBe("lun 5 de oct.");
    expect(etiquetaFecha("2025-12-31", "2026-10-09")).toBe("mié 31 de dic. de 2025");
  });
});

describe("armarItems", () => {
  it("separador por día (en hora argentina) y marca de sin leer", () => {
    const items = armarItems(
      [
        // 01:00 UTC del 6 = 22:00 del 5 en Argentina.
        m({ id: "1", creadoEn: "2026-10-06T01:00:00Z" }),
        m({ id: "2", creadoEn: "2026-10-06T15:00:00Z" }),
        m({ id: "3", creadoEn: "2026-10-06T16:00:00Z" }),
      ],
      { hoy: "2026-10-06", primerSinLeerId: "3" },
    );
    expect(items.map((i) => (i.tipo === "mensaje" ? i.mensaje.id : i.tipo === "fecha" ? i.etiqueta : "sin-leer"))).toEqual([
      "Ayer",
      "1",
      "Hoy",
      "2",
      "sin-leer",
      "3",
    ]);
  });
});

describe("primerSinLeer", () => {
  it("el primero del otro lado después de la lectura, sin contar lo importado", () => {
    const lista = [
      m({ id: "1", autor: "profe", creadoEn: "2026-10-05T10:00:00Z" }),
      m({ id: "2", autor: "alumno", creadoEn: "2026-10-05T11:00:00Z", importado: true, origen: "comentario_general" }),
      m({ id: "3", autor: "alumno", creadoEn: "2026-10-05T12:00:00Z" }),
    ];
    expect(primerSinLeer(lista, "profe", "2026-10-05T10:30:00Z")).toBe("3");
    expect(primerSinLeer(lista, "alumno", "2026-10-05T09:00:00Z")).toBe("1");
    expect(primerSinLeer(lista, "alumno", "2026-10-05T10:00:00Z")).toBeNull();
  });
});

describe("etiquetaOrigen", () => {
  const dia = { numeroSemana: 2, numeroDia: 1, nombre: null };
  it("por origen", () => {
    expect(etiquetaOrigen(m({ origen: "comentario_ejercicio", nombreAncla: "Press de banca", dia }))).toBe("Press de banca · Sem 2 · Día 1");
    expect(etiquetaOrigen(m({ origen: "comentario_general", dia }))).toBe("Entrenamiento del día · Sem 2 · Día 1");
    expect(etiquetaOrigen(m({ origen: "comentario_bloque", nombreAncla: null, dia: null }))).toBe("Bloque");
    expect(etiquetaOrigen(m({ origen: "mensaje", nombreAncla: "Sentadilla" }))).toBe("Sobre Sentadilla");
    expect(etiquetaOrigen(m({ origen: "mensaje", dia }))).toBe("Sobre Sem 2 · Día 1");
    expect(etiquetaOrigen(m({ origen: "mensaje" }))).toBeNull();
  });
});

describe("horaDelMensaje", () => {
  it("lo importado no muestra una hora que no es la de escritura", () => {
    expect(horaDelMensaje(m({ origen: "comentario_general", importado: true }))).toBe("Al terminar el entrenamiento");
    expect(horaDelMensaje(m({ origen: "comentario_general", creadoEn: "2026-10-05T21:42:00Z" }))).toBe("Al terminar · 18:42");
    expect(horaDelMensaje(m({ creadoEn: "2026-10-05T21:42:00Z" }))).toBe("18:42");
  });
});

describe("estaVisto", () => {
  const conversacion = mapearConversacion({
    id: "c1",
    alumno_id: "a1",
    ultimo_mensaje_at: "2026-10-05T12:00:00Z",
    ultimo_del_alumno_at: null,
    ultimo_del_profe_at: null,
    leida_alumno_at: null,
    leida_profe_at: "2026-10-05T12:00:00Z",
  });
  it("propio y leído por el otro lado", () => {
    expect(estaVisto(m({ autor: "alumno", creadoEn: "2026-10-05T11:59:00Z" }), conversacion, "alumno")).toBe(true);
    expect(estaVisto(m({ autor: "alumno", creadoEn: "2026-10-05T12:01:00Z" }), conversacion, "alumno")).toBe(false);
    expect(estaVisto(m({ autor: "profe", creadoEn: "2026-10-05T11:00:00Z" }), conversacion, "alumno")).toBe(false);
    expect(estaVisto(m({ autor: "alumno", estadoEnvio: "enviando" }), conversacion, "alumno")).toBe(false);
  });
});

describe("extracto y resumenUltimo", () => {
  it("una línea y cortada", () => {
    expect(extracto("hola\n\n  che", 50)).toBe("hola che");
    expect(extracto("a".repeat(10), 5)).toBe("aaaa…");
  });
  it("archivado, video y comentario sin fuente", () => {
    expect(resumenUltimo(m({ archivado: true, texto: "viejo" }))).toBe("Comentario de un entrenamiento reabierto");
    expect(resumenUltimo(m({ texto: null, videoPath: "a/b.mp4" }))).toBe("Video");
    expect(resumenUltimo(m({ texto: null, origen: "comentario_general" }))).toBe("Comentario no disponible");
  });
});
```

- [ ] **Step 3: Correr y ver que fallan**

Run: `npm test -- lib/conversaciones.test.ts lib/conversacion-vista.test.ts`
Expected: FAIL (exports inexistentes / módulo no encontrado).

- [ ] **Step 4: `lib/fecha.ts` — exportar la hora**

Agregar debajo de `fechaYHoraArgentina`:

```ts
/** "HH:MM" de un instante en Argentina (la hora de un mensaje). */
export function horaArgentina(iso: string): string {
  return fechaYHoraArgentina(new Date(iso)).hora;
}
```

- [ ] **Step 5: Reescribir `lib/conversaciones.ts`**

```ts
/**
 * Conversación con el profe: UNA conversación permanente por alumno con su
 * profesor responsable. Los comentarios que el alumno deja al terminar un
 * entrenamiento entran como renglones con su origen (el texto sigue viviendo
 * en la sesión). Las reglas viven en la base (conversacion_enviar,
 * conversacion_listar, conversacion_marcar_leida, conversaciones_bandeja y la
 * RLS); acá están los tipos, los mapeos y los textos de error. Ver
 * docs/superpowers/specs/2026-10-09-conversacion-unica-por-alumno-design.md.
 */

/** Mismo tope que el CHECK de `conversacion_mensajes` para los mensajes directos. */
export const LARGO_MAXIMO_MENSAJE = 1000;
/** Mismo número que el ritmo de `conversacion_enviar` (solo el alumno, solo mensajes directos). */
export const SEGUNDOS_ENTRE_MENSAJES = 15;
/** Cuánto vive el archivo de un video: después el mensaje queda con "Video no disponible". */
export const DIAS_DE_VIDEO = 15;
/** Cuántos mensajes trae cada página del historial. */
export const MENSAJES_POR_PAGINA = 40;
/** Cuántas conversaciones trae cada página de la bandeja del profe. */
export const CONVERSACIONES_POR_PAGINA = 30;

/** Desde qué lado se mira o se escribe. Lo declara la vista; la base verifica que corresponda. */
export type LadoConversacion = "alumno" | "profe";

/** Qué es cada renglón: un mensaje directo o un comentario del entrenamiento. */
export type OrigenMensaje = "mensaje" | "comentario_general" | "comentario_ejercicio" | "comentario_bloque";

const ORIGENES: readonly string[] = ["mensaje", "comentario_general", "comentario_ejercicio", "comentario_bloque"];

export type MensajeConversacion = {
  id: string;
  alumnoId: string;
  autor: LadoConversacion;
  origen: OrigenMensaje;
  /** Null en un comentario cuya fuente ya no está (solo por una falla) o en un mensaje que es solo video o peso. */
  texto: string | null;
  /** Comentario de un entrenamiento que se reabrió: el texto quedó congelado. */
  archivado: boolean;
  /** Comentario anterior a la conversación única: sin hora de escritura confiable y nunca "sin leer". */
  importado: boolean;
  creadoEn: string;
  diaId: string | null;
  dia: { numeroSemana: number; numeroDia: number; nombre: string | null } | null;
  rutinaEjercicioId: string | null;
  rutinaBloqueId: string | null;
  /** El ejercicio del catálogo: sobrevive si el profe saca el ejercicio de la rutina. */
  ejercicioIdAncla: string | null;
  /** Nombre del ejercicio o bloque al que se refiere, si hay. */
  nombreAncla: string | null;
  /** Solo lo pone el profe, anclado a un ejercicio. Una referencia: el alumno carga lo que quiera. */
  pesoSugerido: number | null;
  /** Ruta en el bucket privado, solo mientras el archivo vive (15 días). */
  videoPath: string | null;
  /** Tenía video y el archivo ya se borró: "Video no disponible". */
  videoVencido: boolean;
  respondeA: { id: string; autor: LadoConversacion | null; texto: string | null } | null;
  /** Solo en el navegador: el envío optimista mientras viaja o si falló. */
  estadoEnvio?: "enviando" | "error";
};

/** Una fila de `conversacion_listar` / `conversacion_enviar` (tipo `conversacion_mensaje_vista`). */
export type FilaMensajeVista = {
  id: string;
  alumno_id: string;
  autor: string;
  autor_admin_id: string | null;
  origen: string;
  texto: string | null;
  archivado: boolean | null;
  importado: boolean | null;
  created_at: string;
  dia_id: string | null;
  numero_semana: number | null;
  numero_dia: number | null;
  nombre_dia: string | null;
  rutina_ejercicio_id: string | null;
  rutina_bloque_id: string | null;
  ejercicio_id_ancla: string | null;
  nombre_ancla: string | null;
  /** numeric: PostgREST lo puede devolver como número o como texto. */
  peso_sugerido: number | string | null;
  video_path: string | null;
  video_vencido: boolean | null;
  responde_a_id: string | null;
  responde_a_autor: string | null;
  responde_a_texto: string | null;
};

function esLado(valor: unknown): valor is LadoConversacion {
  return valor === "alumno" || valor === "profe";
}

function esOrigen(valor: unknown): valor is OrigenMensaje {
  return typeof valor === "string" && ORIGENES.includes(valor);
}

function numeroONull(valor: unknown): number | null {
  if (valor === null || valor === undefined || valor === "") return null;
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : null;
}

export function mapearMensaje(fila: FilaMensajeVista): MensajeConversacion | null {
  if (!fila || !esLado(fila.autor) || !esOrigen(fila.origen)) return null;
  const semana = numeroONull(fila.numero_semana);
  const dia = numeroONull(fila.numero_dia);
  return {
    id: fila.id,
    alumnoId: fila.alumno_id,
    autor: fila.autor,
    origen: fila.origen,
    texto: fila.texto ?? null,
    archivado: Boolean(fila.archivado),
    importado: Boolean(fila.importado),
    creadoEn: fila.created_at,
    diaId: fila.dia_id ?? null,
    dia: semana !== null && dia !== null ? { numeroSemana: semana, numeroDia: dia, nombre: fila.nombre_dia ?? null } : null,
    rutinaEjercicioId: fila.rutina_ejercicio_id ?? null,
    rutinaBloqueId: fila.rutina_bloque_id ?? null,
    ejercicioIdAncla: fila.ejercicio_id_ancla ?? null,
    nombreAncla: fila.nombre_ancla ?? null,
    pesoSugerido: numeroONull(fila.peso_sugerido),
    videoPath: fila.video_path ?? null,
    videoVencido: Boolean(fila.video_vencido),
    respondeA: fila.responde_a_id
      ? { id: fila.responde_a_id, autor: esLado(fila.responde_a_autor) ? fila.responde_a_autor : null, texto: fila.responde_a_texto ?? null }
      : null,
  };
}

/**
 * Lo que avisa Realtime de un INSERT en `conversacion_mensajes`. La fila cruda
 * no trae el texto de los comentarios (vive en la sesión): con esto solo se
 * decide qué pedir después por `conversacion_listar`.
 */
export type EventoMensaje = {
  id: string;
  alumnoId: string;
  autor: LadoConversacion;
  origen: OrigenMensaje;
  diaId: string | null;
  conPeso: boolean;
};

export function mapearEvento(fila: unknown): EventoMensaje | null {
  if (typeof fila !== "object" || fila === null) return null;
  const f = fila as Record<string, unknown>;
  if (typeof f.id !== "string" || typeof f.alumno_id !== "string" || !esLado(f.autor)) return null;
  return {
    id: f.id,
    alumnoId: f.alumno_id,
    autor: f.autor,
    // Una fila escrita por un cliente viejo puede no traer origen: es un mensaje.
    origen: esOrigen(f.origen) ? f.origen : "mensaje",
    diaId: typeof f.dia_id === "string" ? f.dia_id : null,
    conPeso: f.peso_sugerido !== null && f.peso_sugerido !== undefined,
  };
}

export type Conversacion = {
  id: string;
  alumnoId: string;
  ultimoMensajeAt: string;
  ultimoDelAlumnoAt: string | null;
  ultimoDelProfeAt: string | null;
  leidaAlumnoAt: string | null;
  leidaProfeAt: string | null;
};

export type FilaConversacion = {
  id: string;
  alumno_id: string;
  ultimo_mensaje_at: string;
  ultimo_del_alumno_at: string | null;
  ultimo_del_profe_at: string | null;
  leida_alumno_at: string | null;
  leida_profe_at: string | null;
};

export function mapearConversacion(fila: FilaConversacion): Conversacion {
  return {
    id: fila.id,
    alumnoId: fila.alumno_id,
    ultimoMensajeAt: fila.ultimo_mensaje_at,
    ultimoDelAlumnoAt: fila.ultimo_del_alumno_at,
    ultimoDelProfeAt: fila.ultimo_del_profe_at,
    leidaAlumnoAt: fila.leida_alumno_at,
    leidaProfeAt: fila.leida_profe_at,
  };
}

/** Si el otro lado escribió algo después de la última vez que `lado` la leyó. */
export function tieneSinLeer(conversacion: Conversacion, lado: LadoConversacion): boolean {
  const delOtro = lado === "alumno" ? conversacion.ultimoDelProfeAt : conversacion.ultimoDelAlumnoAt;
  const leida = lado === "alumno" ? conversacion.leidaAlumnoAt : conversacion.leidaProfeAt;
  if (!delOtro) return false;
  return !leida || new Date(delOtro).getTime() > new Date(leida).getTime();
}

/** Un renglón de la bandeja del profe. */
export type ItemBandeja = {
  alumnoId: string;
  nombre: string;
  ultimoMensajeAt: string;
  sinLeer: number;
  /** Hasta dónde leyó el alumno: el "visto" del último mensaje del profe. */
  leidaAlumnoAt: string | null;
  ultimo: MensajeConversacion | null;
};

export type FilaBandeja = {
  alumno_id: string;
  nombre: string;
  ultimo_mensaje_at: string;
  sin_leer: number | null;
  leida_alumno_at: string | null;
  ultimo: FilaMensajeVista | null;
};

export function mapearBandeja(fila: FilaBandeja): ItemBandeja {
  return {
    alumnoId: fila.alumno_id,
    nombre: fila.nombre,
    ultimoMensajeAt: fila.ultimo_mensaje_at,
    sinLeer: Number(fila.sin_leer ?? 0),
    leidaAlumnoAt: fila.leida_alumno_at,
    // Un último sin id viene de un `select v from …` sin filas: no hay mensaje.
    ultimo: fila.ultimo?.id ? mapearMensaje(fila.ultimo) : null,
  };
}

/** A qué se refiere un mensaje al enviarlo. Todo opcional; ejercicio y bloque son excluyentes y piden día. */
export type AnclaMensaje = {
  diaId?: string;
  rutinaEjercicioId?: string;
  rutinaBloqueId?: string;
  pesoSugerido?: number;
  videoPath?: string;
  respondeAId?: string;
};

/**
 * Si un mensaje tiene algo que mandar. El texto vacío solo vale si hay ficha,
 * peso sugerido o video (misma regla que el CHECK y `conversacion_enviar`).
 */
export function mensajeTieneContenido(m: {
  texto: string;
  ficha?: string | null;
  pesoSugerido?: number | null;
  videoPath?: string | null;
}): boolean {
  if (m.texto.trim().length > 0) return true;
  return Boolean(m.ficha) || (m.pesoSugerido !== null && m.pesoSugerido !== undefined) || Boolean(m.videoPath);
}

/** Lo que hace falta de un mensaje del profe para saber si su peso sugerido sigue valiendo. */
export type SugerenciaPeso = Pick<MensajeConversacion, "autor" | "pesoSugerido" | "ejercicioIdAncla" | "creadoEn">;

/**
 * El peso que el profe sugirió para un ejercicio del catálogo, si todavía vale:
 * el de su último mensaje con peso para ese ejercicio, en cualquier día o
 * semana, mientras no haya una sesión posterior que ya registró el ejercicio.
 * `sesionesPosteriores` son las fechas (ISO) de esas sesiones.
 */
export function pesoSugeridoVigente(
  sugerencias: SugerenciaPeso[],
  ejercicioId: string,
  sesionesPosteriores: string[],
): number | null {
  if (!ejercicioId) return null;
  let ultimo: SugerenciaPeso | null = null;
  for (const m of sugerencias) {
    if (m.autor !== "profe" || m.pesoSugerido === null || m.ejercicioIdAncla !== ejercicioId) continue;
    if (!ultimo || m.creadoEn >= ultimo.creadoEn) ultimo = m;
  }
  if (!ultimo) return null;
  const desde = new Date(ultimo.creadoEn).getTime();
  if (sesionesPosteriores.some((fecha) => new Date(fecha).getTime() > desde)) return null;
  return ultimo.pesoSugerido;
}

/** ¿El mensaje está anclado a ese ejercicio o bloque? Sin ancla indicada, nunca. */
export function coincideConAncla(
  mensaje: Pick<MensajeConversacion, "rutinaEjercicioId" | "rutinaBloqueId">,
  ancla: { rutinaEjercicioId?: string; rutinaBloqueId?: string },
): boolean {
  if (ancla.rutinaEjercicioId) return mensaje.rutinaEjercicioId === ancla.rutinaEjercicioId;
  if (ancla.rutinaBloqueId) return mensaje.rutinaBloqueId === ancla.rutinaBloqueId;
  return false;
}

/** El último mensaje del profe anclado a un ejercicio o bloque, para el renglón "Rami: …". */
export function ultimoDelProfeAnclado(
  mensajes: MensajeConversacion[],
  ancla: { rutinaEjercicioId?: string; rutinaBloqueId?: string },
): MensajeConversacion | null {
  let ultimo: MensajeConversacion | null = null;
  for (const m of mensajes) {
    if (m.autor === "profe" && coincideConAncla(m, ancla) && (!ultimo || m.creadoEn >= ultimo.creadoEn)) ultimo = m;
  }
  return ultimo;
}

/** Los errores que levanta `conversacion_enviar`, en palabras del alumno o del profe. */
export function mensajeDeError(error: string): string {
  if (error.includes("ritmo_limitado")) return "Esperá unos segundos antes de mandar otro mensaje.";
  if (error.includes("fuera_de_periodo")) {
    return "Ese día ya no es de tu período actual. Escribile al profe sin elegir un ejercicio.";
  }
  if (error.includes("alumno_inactivo")) return "Tu cuenta está pausada: por ahora no podés mandar mensajes.";
  if (error.includes("no_es_responsable")) return "Solo el profe responsable del alumno puede escribir en esta conversación.";
  if (error.includes("texto_invalido")) return `El mensaje tiene que tener entre 1 y ${LARGO_MAXIMO_MENSAJE} caracteres.`;
  if (error.includes("ancla_invalida")) return "Ese ejercicio ya no está en este día.";
  if (error.includes("respuesta_invalida")) return "El mensaje que querías responder ya no está.";
  if (error.includes("cuota_videos")) {
    return `Ya tenés 3 videos enviados que el profe todavía puede ver. Se borran solos a los ${DIAS_DE_VIDEO} días.`;
  }
  if (error.includes("video_invalido")) return "No pudimos adjuntar ese video. Probá de nuevo con otro.";
  return "No se pudo mandar el mensaje. Probá de nuevo.";
}
```

- [ ] **Step 6: Crear `lib/conversacion-vista.ts`**

```ts
import { fechaISODesdeTimestamp, horaArgentina } from "./fecha";
import type { Conversacion, LadoConversacion, MensajeConversacion } from "./conversaciones";

/*
 * Lógica pura de la vista de la conversación (los dos lados): cómo se unen
 * las páginas, dónde van los separadores y qué rótulos lleva cada mensaje.
 */

/** Orden cronológico como el de la base: fecha y, a igual fecha, id. */
export function compararMensajes(a: MensajeConversacion, b: MensajeConversacion): number {
  const diferencia = Date.parse(a.creadoEn) - Date.parse(b.creadoEn);
  if (diferencia !== 0) return diferencia;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Suma mensajes (una página, lo que avisó Realtime o el propio recién mandado)
 * sin duplicar: el que llega pisa al que estaba con el mismo id (así el del
 * servidor reemplaza al optimista) y la lista queda en orden.
 */
export function unirMensajes(actual: MensajeConversacion[], nuevos: MensajeConversacion[]): MensajeConversacion[] {
  const porId = new Map(actual.map((m) => [m.id, m]));
  for (const m of nuevos) porId.set(m.id, m);
  return [...porId.values()].sort(compararMensajes);
}

export function quitarMensaje(lista: MensajeConversacion[], id: string): MensajeConversacion[] {
  return lista.filter((m) => m.id !== id);
}

const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "Hoy", "Ayer", "lun 5 de oct." (y "de 2025" si es de otro año). Fechas "YYYY-MM-DD" de Argentina. */
export function etiquetaFecha(fecha: string, hoy: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const [anioHoy, mesHoy, diaHoy] = hoy.split("-").map(Number);
  const dias = Math.round((Date.UTC(anioHoy, mesHoy - 1, diaHoy) - Date.UTC(anio, mes - 1, dia)) / 86_400_000);
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  const base = `${DIAS[new Date(Date.UTC(anio, mes - 1, dia)).getUTCDay()]} ${dia} de ${MESES[mes - 1]}.`;
  return anio === anioHoy ? base : `${base} de ${anio}`;
}

export type ItemChat =
  | { tipo: "fecha"; clave: string; etiqueta: string }
  | { tipo: "sin-leer"; clave: "sin-leer" }
  | { tipo: "mensaje"; clave: string; mensaje: MensajeConversacion };

/** La lista que se dibuja: un separador cada vez que cambia el día y "Mensajes sin leer" antes del primero nuevo. */
export function armarItems(
  mensajes: MensajeConversacion[],
  opciones: { hoy: string; primerSinLeerId?: string | null },
): ItemChat[] {
  const items: ItemChat[] = [];
  let fechaAnterior: string | null = null;
  for (const mensaje of mensajes) {
    const fecha = fechaISODesdeTimestamp(mensaje.creadoEn);
    if (fecha !== fechaAnterior) {
      items.push({ tipo: "fecha", clave: `fecha-${fecha}`, etiqueta: etiquetaFecha(fecha, opciones.hoy) });
      fechaAnterior = fecha;
    }
    if (opciones.primerSinLeerId && mensaje.id === opciones.primerSinLeerId) {
      items.push({ tipo: "sin-leer", clave: "sin-leer" });
    }
    items.push({ tipo: "mensaje", clave: mensaje.id, mensaje });
  }
  return items;
}

/** El primer mensaje del otro lado posterior a la última lectura de `lado` (lo importado no cuenta). */
export function primerSinLeer(
  mensajes: MensajeConversacion[],
  lado: LadoConversacion,
  leidaAt: string | null,
): string | null {
  const desde = leidaAt ? Date.parse(leidaAt) : -Infinity;
  for (const m of mensajes) {
    if (m.autor !== lado && !m.importado && !m.estadoEnvio && Date.parse(m.creadoEn) > desde) return m.id;
  }
  return null;
}

/**
 * El rótulo chico de arriba de la burbuja: "Press de banca · Sem 2 · Día 1",
 * "Entrenamiento del día · Sem 2 · Día 1", "Sobre Press de banca" (o "Sobre
 * Sem 2 · Día 1") para un mensaje directo con contexto, o null si no tiene.
 */
export function etiquetaOrigen(m: MensajeConversacion): string | null {
  if (m.origen === "mensaje") {
    if (m.nombreAncla) return `Sobre ${m.nombreAncla}`;
    return m.dia ? `Sobre Sem ${m.dia.numeroSemana} · Día ${m.dia.numeroDia}` : null;
  }
  const que =
    m.origen === "comentario_general"
      ? "Entrenamiento del día"
      : (m.nombreAncla ?? (m.origen === "comentario_bloque" ? "Bloque" : "Ejercicio"));
  return m.dia ? `${que} · Sem ${m.dia.numeroSemana} · Día ${m.dia.numeroDia}` : que;
}

/**
 * La hora del pie. Los comentarios se registran al terminar el entrenamiento;
 * los importados (anteriores a la conversación única) no tienen una hora de
 * escritura confiable, así que no se muestra ninguna.
 */
export function horaDelMensaje(m: MensajeConversacion): string {
  if (m.origen === "mensaje") return horaArgentina(m.creadoEn);
  if (m.importado) return "Al terminar el entrenamiento";
  return `Al terminar · ${horaArgentina(m.creadoEn)}`;
}

/** ¿El otro lado ya vio este mensaje propio? */
export function estaVisto(
  m: MensajeConversacion,
  conversacion: Conversacion | null,
  lado: LadoConversacion,
): boolean {
  if (!conversacion || m.autor !== lado || m.estadoEnvio) return false;
  const leida = lado === "alumno" ? conversacion.leidaProfeAt : conversacion.leidaAlumnoAt;
  return leida !== null && Date.parse(leida) >= Date.parse(m.creadoEn);
}

/** Una línea, sin espacios de más, cortada con "…". */
export function extracto(texto: string | null, largo = 120): string {
  const limpio = (texto ?? "").replace(/\s+/g, " ").trim();
  return limpio.length > largo ? `${limpio.slice(0, largo - 1).trimEnd()}…` : limpio;
}

/** Lo que muestra la bandeja (y una cita) de un mensaje. */
export function resumenUltimo(m: MensajeConversacion | null): string {
  if (!m) return "";
  if (m.archivado) return "Comentario de un entrenamiento reabierto";
  if (m.texto) return extracto(m.texto);
  if (m.videoPath || m.videoVencido) return "Video";
  if (m.pesoSugerido !== null) return `Peso sugerido: ${String(m.pesoSugerido).replace(".", ",")} kg`;
  return "Comentario no disponible";
}
```

- [ ] **Step 7: Correr los tests de los dos módulos**

Run: `npm test -- lib/conversaciones.test.ts lib/conversacion-vista.test.ts`
Expected: PASS.

- [ ] **Step 8: `lib/avisos-profe.ts` y su test**

Reemplazar el archivo por:

```ts
import type { MensajeConversacion } from "./conversaciones";

/**
 * Aviso al alumno de que el profe le contestó: la tarjeta del Inicio, el sobre
 * del dock y el puntito por ejercicio. Solo dentro de la app.
 */

/** "Rami te respondió". Sin nombre del responsable, "Tu profe". */
export function textoDelAviso(nombreProfe: string | null): string {
  const quien = nombreProfe?.trim() || "Tu profe";
  return `${quien} te respondió`;
}

/**
 * Los ejercicios y bloques (ids de rutina) con una respuesta del profe que el
 * alumno todavía no vio: mensajes del profe anclados, posteriores a la última
 * vez que leyó la conversación.
 */
export function anclasSinLeer(mensajes: MensajeConversacion[], leidaAlumnoAt: string | null): Set<string> {
  const desde = leidaAlumnoAt ? new Date(leidaAlumnoAt).getTime() : -Infinity;
  const ids = new Set<string>();
  for (const m of mensajes) {
    if (m.autor !== "profe" || new Date(m.creadoEn).getTime() <= desde) continue;
    if (m.rutinaEjercicioId) ids.add(m.rutinaEjercicioId);
    if (m.rutinaBloqueId) ids.add(m.rutinaBloqueId);
  }
  return ids;
}
```

Y `lib/avisos-profe.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { anclasSinLeer, textoDelAviso } from "./avisos-profe";
import { mapearMensaje, type MensajeConversacion } from "./conversaciones";
import { filaVista } from "./conversaciones.fixtures";

function mensaje(cambios: Partial<MensajeConversacion> = {}): MensajeConversacion {
  return { ...(mapearMensaje(filaVista({ autor: "profe" }))!), ...cambios };
}

describe("textoDelAviso", () => {
  it("con y sin nombre", () => {
    expect(textoDelAviso("Rami")).toBe("Rami te respondió");
    expect(textoDelAviso(null)).toBe("Tu profe te respondió");
  });
});

describe("anclasSinLeer", () => {
  it("solo lo del profe anclado y posterior a la lectura", () => {
    const ids = anclasSinLeer(
      [
        mensaje({ id: "1", rutinaEjercicioId: "re1", creadoEn: "2026-10-06T12:00:00Z" }),
        mensaje({ id: "2", rutinaBloqueId: "rb1", creadoEn: "2026-10-06T09:00:00Z" }),
        mensaje({ id: "3", autor: "alumno", rutinaEjercicioId: "re2", creadoEn: "2026-10-06T12:00:00Z" }),
      ],
      "2026-10-06T10:00:00Z",
    );
    expect([...ids]).toEqual(["re1"]);
  });
});
```

- [ ] **Step 9: "Sin responder" por alumno**

`lib/sin-responder.ts` entero:

```ts
import type { Conversacion } from "./conversaciones";
import type { Notificacion } from "./notificaciones";

/**
 * "Sin responder" del profe (filtro de /admin/comentarios), sobre la
 * conversación única del alumno:
 * - `mensaje_alumno`: el último del alumno es posterior al último del profe
 *   (o el profe nunca escribió).
 * - `entrenamiento_completado` con comentario o ficha: no hay ningún mensaje
 *   del profe posterior a la notificación.
 *
 * Que la notificación esté leída NO la saca de "sin responder": "Ya lo vi"
 * limpia la campana, no la deuda con el alumno.
 */
export function esSinResponder(
  notificacion: Notificacion,
  porAlumno: Record<string, Conversacion | undefined>,
): boolean {
  const conversacion = notificacion.alumnoId ? porAlumno[notificacion.alumnoId] : undefined;
  const creada = new Date(notificacion.creadaEn).getTime();
  const delProfe = conversacion?.ultimoDelProfeAt ?? null;

  if (notificacion.tipo === "entrenamiento_completado") {
    const conAlgoQueContestar = Boolean(notificacion.cuerpo) || notificacion.datos.fichas.length > 0;
    if (!conAlgoQueContestar) return false;
    return !delProfe || new Date(delProfe).getTime() <= creada;
  }

  const delAlumno = conversacion?.ultimoDelAlumnoAt ?? null;
  if (!delAlumno) return false;
  return !delProfe || new Date(delAlumno).getTime() > new Date(delProfe).getTime();
}

/**
 * Las conversaciones por alumno. `respondidosAca` son los alumnos a los que el
 * profe contestó en esta pantalla (alumno -> ISO): se refleja como su último
 * mensaje sin esperar a recargar.
 */
export function conversacionesPorAlumno(
  conversaciones: Conversacion[],
  respondidosAca: Record<string, string> = {},
): Record<string, Conversacion | undefined> {
  const porAlumno: Record<string, Conversacion | undefined> = {};
  for (const c of conversaciones) porAlumno[c.alumnoId] = c;
  for (const [alumnoId, cuando] of Object.entries(respondidosAca)) {
    const base = porAlumno[alumnoId];
    porAlumno[alumnoId] = {
      id: base?.id ?? alumnoId,
      alumnoId,
      ultimoMensajeAt: cuando,
      ultimoDelAlumnoAt: base?.ultimoDelAlumnoAt ?? null,
      ultimoDelProfeAt: cuando,
      leidaAlumnoAt: base?.leidaAlumnoAt ?? null,
      leidaProfeAt: base?.leidaProfeAt ?? null,
    };
  }
  return porAlumno;
}
```

`lib/sin-responder.test.ts` entero:

```ts
import { describe, expect, it } from "vitest";
import { conversacionesPorAlumno, esSinResponder } from "./sin-responder";
import type { Conversacion } from "./conversaciones";
import type { Notificacion } from "./notificaciones";

const conv = (alumno: string | null, profe: string | null): Conversacion => ({
  id: "c",
  alumnoId: "a",
  ultimoMensajeAt: alumno ?? profe ?? "2026-10-06T00:00:00Z",
  ultimoDelAlumnoAt: alumno,
  ultimoDelProfeAt: profe,
  leidaAlumnoAt: null,
  leidaProfeAt: null,
});

function entreno(extra: { cuerpo?: string | null; fichas?: boolean; creadaEn?: string } = {}): Notificacion {
  return {
    id: "n",
    tipo: "entrenamiento_completado",
    alumnoId: "a",
    titulo: "t",
    cuerpo: extra.cuerpo ?? null,
    datos: {
      sesionId: "s",
      diaId: "d",
      numeroSemana: 1,
      numeroDia: 1,
      nombreDia: null,
      duracionSegundos: null,
      fichas: extra.fichas ? [{ nombre: "Sentadilla", ficha: "muy_pesado" }] : [],
      hayDolor: false,
    },
    leida: false,
    creadaEn: extra.creadaEn ?? "2026-10-06T10:00:00Z",
  };
}

function mensaje(): Notificacion {
  return {
    id: "n",
    tipo: "mensaje_alumno",
    alumnoId: "a",
    titulo: "t",
    cuerpo: "hola",
    datos: { conversacionId: "c", diaId: null, numeroSemana: null, numeroDia: null, nombreDia: null },
    leida: true,
    creadaEn: "2026-10-06T10:00:00Z",
  };
}

describe("esSinResponder", () => {
  it("entrenamiento sin comentario ni ficha no se debe", () => {
    expect(esSinResponder(entreno(), {})).toBe(false);
  });

  it("entrenamiento con comentario: se debe hasta que el profe escribe después", () => {
    expect(esSinResponder(entreno({ cuerpo: "Me costó" }), {})).toBe(true);
    expect(esSinResponder(entreno({ cuerpo: "Me costó" }), { a: conv(null, "2026-10-06T09:00:00Z") })).toBe(true);
    expect(esSinResponder(entreno({ cuerpo: "Me costó" }), { a: conv(null, "2026-10-06T11:00:00Z") })).toBe(false);
  });

  it("mensaje: se debe si lo último es del alumno, aunque esté leída", () => {
    expect(esSinResponder(mensaje(), { a: conv("2026-10-06T10:00:00Z", null) })).toBe(true);
    expect(esSinResponder(mensaje(), { a: conv("2026-10-06T10:00:00Z", "2026-10-06T11:00:00Z") })).toBe(false);
    expect(esSinResponder(mensaje(), {})).toBe(false);
  });
});

describe("conversacionesPorAlumno", () => {
  it("lo respondido acá cuenta como último del profe", () => {
    const porAlumno = conversacionesPorAlumno([conv("2026-10-06T10:00:00Z", null)], { a: "2026-10-06T12:00:00Z" });
    expect(porAlumno.a?.ultimoDelProfeAt).toBe("2026-10-06T12:00:00Z");
    expect(porAlumno.a?.ultimoDelAlumnoAt).toBe("2026-10-06T10:00:00Z");
  });
});
```

- [ ] **Step 10: `mensaje_alumno` sin día obligatorio (`lib/notificaciones.ts`)**

Reemplazar el tipo:

```ts
/** Un mensaje del alumno en su "Conversación con el profe" (lib/conversaciones.ts). El día solo si lo mandó desde un ejercicio. */
export type DatosMensajeAlumno = {
  conversacionId: string;
  diaId: string | null;
  numeroSemana: number | null;
  numeroDia: number | null;
  nombreDia: string | null;
};
```

La entrada `mensaje_alumno` de `REGISTRO_NOTIFICACIONES`:

```ts
  // La crea conversacion_enviar (en la base): una pendiente por alumno, que se
  // actualiza con el último mensaje mientras no se lea.
  mensaje_alumno: {
    leerDatos: leerDatosMensaje,
    href: (alumnoId) =>
      alumnoId ? `/admin/conversaciones?alumno=${encodeURIComponent(alumnoId)}` : "/admin/conversaciones",
    detalle: (datos) =>
      datos.numeroSemana !== null && datos.numeroDia !== null
        ? [`Semana ${datos.numeroSemana}`, `Día ${datos.numeroDia}`, datos.nombreDia?.trim() || null].filter(Boolean).join(" · ")
        : null,
  },
```

Y `leerDatosMensaje`:

```ts
function leerDatosMensaje(datos: unknown): DatosMensajeAlumno | null {
  if (typeof datos !== "object" || datos === null) return null;
  const d = datos as Record<string, unknown>;
  if (typeof d.conversacionId !== "string") return null;
  return {
    conversacionId: d.conversacionId,
    diaId: typeof d.diaId === "string" ? d.diaId : null,
    numeroSemana: typeof d.numeroSemana === "number" ? d.numeroSemana : null,
    numeroDia: typeof d.numeroDia === "number" ? d.numeroDia : null,
    nombreDia: typeof d.nombreDia === "string" ? d.nombreDia : null,
  };
}
```

En `lib/notificaciones.test.ts`, buscar los casos de `mensaje_alumno` (`grep -n mensaje_alumno lib/notificaciones.test.ts`) y: cambiar la expectativa de `hrefNotificacion` a `/admin/conversaciones?alumno=<id>`; agregar:

```ts
it("lee un mensaje_alumno sin día (mensaje directo)", () => {
  const n = mapearFilaNotificacion({
    id: "n1",
    tipo: "mensaje_alumno",
    alumno_id: "a1",
    titulo: "Ana te escribió.",
    cuerpo: "hola",
    datos: { conversacionId: "c1", diaId: null, numeroSemana: null, numeroDia: null, nombreDia: null },
    leida_at: null,
    created_at: "2026-10-09T12:00:00Z",
  });
  expect(n).not.toBeNull();
  expect(detalleNotificacion(n!)).toBeNull();
  expect(hrefNotificacion(n!)).toBe("/admin/conversaciones?alumno=a1");
});
```

- [ ] **Step 11: Correr toda la suite**

Run: `npm test`
Expected: PASS. (Si un test viejo importa algo borrado — `armarAvisosDelProfe`, `etiquetaDelDia`, `mapearConversacionesPorDia`, `agregarMensaje`, `DIAS_DE_VIGENCIA` — ya fue reemplazado en estos pasos; cualquier otro uso en componentes se arregla en las tasks 4–7 y lo detecta `tsc` en la Task 8.)

- [ ] **Step 12: Commit**

```bash
git add lib/conversaciones.ts lib/conversaciones.fixtures.ts lib/conversaciones.test.ts lib/conversacion-vista.ts lib/conversacion-vista.test.ts lib/fecha.ts lib/avisos-profe.ts lib/avisos-profe.test.ts lib/sin-responder.ts lib/sin-responder.test.ts lib/notificaciones.ts lib/notificaciones.test.ts
git commit -m "Conversacion unica: tipos, mapeos y logica pura del chat con tests"
```

---

### Task 4: Capa de datos, reconciliación diaria y guardado del entrenamiento

**Files:**
- Modify (reescribir): `lib/conversaciones-datos.ts`
- Modify (reescribir): `lib/conversaciones-server.ts`
- Modify: `app/api/cron/vencimiento-cuota/route.ts`
- Modify: `app/entrenamientos/actions.ts:7,443-457`
- Modify: `lib/notificaciones-server.ts:148-176`

**Interfaces:**
- Consumes: Task 1 (RPC), Task 3 (tipos y mapeos).
- Produces (`lib/conversaciones-datos.ts`):
  - `listarMensajes(supabase, p: { alumnoId: string; como: LadoConversacion; antes?: { creadoEn: string; id: string }; limite?: number; diaId?: string; ids?: string[] }): Promise<MensajeConversacion[]>` (ascendente)
  - `type EnvioMensaje = AnclaMensaje & { id: string; alumnoId: string; como: LadoConversacion; texto: string }`
  - `enviarMensaje(supabase, envio: EnvioMensaje): Promise<MensajeConversacion>` (tira `Error(codigo)`)
  - `marcarLeida(supabase, alumnoId: string, como: LadoConversacion): Promise<void>`
  - `consultarConversacion(supabase, alumnoId: string): Promise<Conversacion | null>`
  - `consultarConversacionesDeAlumnos(supabase, alumnoIds: string[]): Promise<Conversacion[]>`
  - `consultarBandeja(supabase, antes?: { ultimoMensajeAt: string; alumnoId: string }): Promise<ItemBandeja[]>`
  - `consultarSugerenciasDePeso(supabase, alumnoId): Promise<{ sugerencias: SugerenciaPeso[]; sesionesPorEjercicio: Record<string, string[]> }>`
  - `suscribirConversacion(supabase, alumnoId, m: { alInsertar?: (e: EventoMensaje) => void; alActualizar?: (c: Conversacion) => void; alConectar?: () => void }): () => void`
  - `suscribirBandeja(supabase, alCambiar: () => void): () => void`
  - sin cambios: `SEGUNDOS_LINK_VIDEO`, `subirVideoConversacion`, `urlFirmadaVideo`
- Produces (`lib/conversaciones-server.ts`): `reconciliarComentarios(): Promise<number | null>`

- [ ] **Step 1: Reescribir `lib/conversaciones-datos.ts`**

```ts
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  CONVERSACIONES_POR_PAGINA,
  MENSAJES_POR_PAGINA,
  mapearBandeja,
  mapearConversacion,
  mapearEvento,
  mapearMensaje,
  type AnclaMensaje,
  type Conversacion,
  type EventoMensaje,
  type FilaBandeja,
  type FilaConversacion,
  type FilaMensajeVista,
  type ItemBandeja,
  type LadoConversacion,
  type MensajeConversacion,
  type SugerenciaPeso,
} from "./conversaciones";
import { BUCKET_VIDEOS, ErrorVideo, rutaVideo } from "./comprimir-video";

/*
 * Lecturas y escrituras de la "Conversación con el profe", compartidas entre
 * servidor y navegador. Siempre con un cliente con la SESIÓN de quien mira: las
 * funciones de la base deciden quién es quién con auth.uid() y la RLS deja ver
 * solo lo propio (el alumno, lo suyo; el admin, solo si es el responsable actual).
 */

const COLUMNAS_CONVERSACION =
  "id, alumno_id, ultimo_mensaje_at, ultimo_del_alumno_at, ultimo_del_profe_at, leida_alumno_at, leida_profe_at";

function mapearFilas(data: unknown): MensajeConversacion[] {
  return ((data ?? []) as FilaMensajeVista[]).map(mapearMensaje).filter((m): m is MensajeConversacion => m !== null);
}

/** Mensajes en orden cronológico: la última página, la anterior a un cursor, los de un día o unos ids puntuales. */
export async function listarMensajes(
  supabase: SupabaseClient,
  p: {
    alumnoId: string;
    como: LadoConversacion;
    antes?: { creadoEn: string; id: string };
    limite?: number;
    diaId?: string;
    ids?: string[];
  },
): Promise<MensajeConversacion[]> {
  const { data, error } = await supabase.rpc("conversacion_listar", {
    p_alumno_id: p.alumnoId,
    p_como: p.como,
    p_antes_at: p.antes?.creadoEn ?? null,
    p_antes_id: p.antes?.id ?? null,
    p_limite: p.limite ?? MENSAJES_POR_PAGINA,
    p_dia_id: p.diaId ?? null,
    p_ids: p.ids ?? null,
  });
  if (error) throw new Error(error.message);
  return mapearFilas(data);
}

export type EnvioMensaje = AnclaMensaje & {
  /** Lo genera el navegador (crypto.randomUUID): un reintento con el mismo id no duplica. */
  id: string;
  alumnoId: string;
  como: LadoConversacion;
  texto: string;
};

/** Manda un mensaje. Si la base lo rechaza, el Error trae su código (ver `mensajeDeError`). */
export async function enviarMensaje(supabase: SupabaseClient, envio: EnvioMensaje): Promise<MensajeConversacion> {
  const { data, error } = await supabase.rpc("conversacion_enviar", {
    p_id: envio.id,
    p_alumno_id: envio.alumnoId,
    p_como: envio.como,
    p_texto: envio.texto,
    p_dia_id: envio.diaId ?? null,
    p_rutina_ejercicio_id: envio.rutinaEjercicioId ?? null,
    p_rutina_bloque_id: envio.rutinaBloqueId ?? null,
    p_peso_sugerido: envio.pesoSugerido ?? null,
    p_video_path: envio.videoPath ?? null,
    p_responde_a_id: envio.respondeAId ?? null,
  });
  if (error) throw new Error(error.message);
  const [mensaje] = mapearFilas(data);
  if (!mensaje) throw new Error("respuesta_invalida");
  return mensaje;
}

export async function marcarLeida(supabase: SupabaseClient, alumnoId: string, como: LadoConversacion): Promise<void> {
  const { error } = await supabase.rpc("conversacion_marcar_leida", { p_alumno_id: alumnoId, p_como: como });
  if (error) throw new Error(error.message);
}

/** La cabecera de la conversación (lecturas y últimos de cada lado), o null si todavía no hay. */
export async function consultarConversacion(supabase: SupabaseClient, alumnoId: string): Promise<Conversacion | null> {
  const { data, error } = await supabase
    .from("conversaciones")
    .select(COLUMNAS_CONVERSACION)
    .eq("alumno_id", alumnoId)
    .maybeSingle();
  if (error) throw new Error(`No se pudo cargar la conversación: ${error.message}`);
  return data ? mapearConversacion(data as FilaConversacion) : null;
}

/** Las conversaciones de unos alumnos (para "Sin responder"). En tandas, para no armar una URL gigante. */
export async function consultarConversacionesDeAlumnos(
  supabase: SupabaseClient,
  alumnoIds: string[],
): Promise<Conversacion[]> {
  const unicos = [...new Set(alumnoIds)];
  const resultado: Conversacion[] = [];
  for (let i = 0; i < unicos.length; i += 50) {
    const { data, error } = await supabase
      .from("conversaciones")
      .select(COLUMNAS_CONVERSACION)
      .in("alumno_id", unicos.slice(i, i + 50));
    if (error) throw new Error(`No se pudieron cargar las conversaciones: ${error.message}`);
    resultado.push(...((data ?? []) as FilaConversacion[]).map(mapearConversacion));
  }
  return resultado;
}

/** Una página de la bandeja del profe, por actividad reciente. */
export async function consultarBandeja(
  supabase: SupabaseClient,
  antes?: { ultimoMensajeAt: string; alumnoId: string },
): Promise<ItemBandeja[]> {
  const { data, error } = await supabase.rpc("conversaciones_bandeja", {
    p_limite: CONVERSACIONES_POR_PAGINA,
    p_antes_at: antes?.ultimoMensajeAt ?? null,
    p_antes_alumno_id: antes?.alumnoId ?? null,
  });
  if (error) throw new Error(error.message);
  return ((data ?? []) as FilaBandeja[]).map(mapearBandeja);
}

/**
 * Los pesos que el profe sugirió al alumno (en cualquier día), con las fechas
 * de las sesiones que registraron cada ejercicio desde la sugerencia más vieja.
 * Con eso `pesoSugeridoVigente` decide cuál sigue valiendo.
 */
export async function consultarSugerenciasDePeso(
  supabase: SupabaseClient,
  alumnoId: string,
): Promise<{ sugerencias: SugerenciaPeso[]; sesionesPorEjercicio: Record<string, string[]> }> {
  const { data, error } = await supabase
    .from("conversacion_mensajes")
    .select("autor, peso_sugerido, ejercicio_id_ancla, created_at")
    .eq("alumno_id", alumnoId)
    .eq("autor", "profe")
    .not("peso_sugerido", "is", null)
    .not("ejercicio_id_ancla", "is", null);
  if (error) throw new Error(`No se pudieron cargar las sugerencias: ${error.message}`);
  const sugerencias: SugerenciaPeso[] = (
    (data ?? []) as { autor: string; peso_sugerido: number | string; ejercicio_id_ancla: string; created_at: string }[]
  ).map((f) => ({
    autor: f.autor === "profe" ? "profe" : "alumno",
    pesoSugerido: Number(f.peso_sugerido),
    ejercicioIdAncla: f.ejercicio_id_ancla,
    creadoEn: f.created_at,
  }));
  const sesionesPorEjercicio: Record<string, string[]> = {};
  if (sugerencias.length === 0) return { sugerencias, sesionesPorEjercicio };

  const desde = sugerencias.reduce((min, m) => (m.creadoEn < min ? m.creadoEn : min), sugerencias[0].creadoEn);
  const { data: sesiones, error: errorSesiones } = await supabase
    .from("sesiones")
    .select("created_at, sesion_ejercicios(ejercicio_id)")
    .eq("alumno_id", alumnoId)
    .gte("created_at", desde);
  if (errorSesiones) throw new Error(`No se pudieron cargar las sesiones: ${errorSesiones.message}`);
  for (const sesion of (sesiones ?? []) as { created_at: string; sesion_ejercicios: { ejercicio_id: string }[] | null }[]) {
    for (const e of sesion.sesion_ejercicios ?? []) {
      (sesionesPorEjercicio[e.ejercicio_id] ??= []).push(sesion.created_at);
    }
  }
  return { sugerencias, sesionesPorEjercicio };
}

/**
 * Un canal por alumno: los mensajes nuevos (INSERT) y los cambios de su
 * cabecera (lecturas, para el "visto"). La RLS hace que solo lleguen si quien
 * escucha es ese alumno o su responsable. Antes de suscribirse le da a
 * Realtime el token de la sesión: si no, se une como `anon` y la base rechaza
 * el filtro (ver la nota en useNotificaciones). `alConectar` corre cada vez que
 * la suscripción queda activa (también al reconectar): ahí conviene ponerse al día.
 */
export function suscribirConversacion(
  supabase: SupabaseClient,
  alumnoId: string,
  manejadores: {
    alInsertar?: (evento: EventoMensaje) => void;
    alActualizar?: (conversacion: Conversacion) => void;
    alConectar?: () => void;
  },
): () => void {
  let terminado = false;
  let canal: ReturnType<SupabaseClient["channel"]> | null = null;

  void (async () => {
    try {
      await supabase.realtime.setAuth();
    } catch {
      return;
    }
    if (terminado) return;
    canal = supabase
      .channel(`conversacion-${alumnoId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "conversacion_mensajes", filter: `alumno_id=eq.${alumnoId}` },
        (payload) => {
          const evento = mapearEvento(payload.new);
          if (evento) manejadores.alInsertar?.(evento);
        },
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "conversaciones", filter: `alumno_id=eq.${alumnoId}` },
        (payload) => {
          const fila = payload.new as FilaConversacion | undefined;
          if (fila?.id) manejadores.alActualizar?.(mapearConversacion(fila));
        },
      )
      .subscribe((estado) => {
        if (estado === "SUBSCRIBED") manejadores.alConectar?.();
      });
  })();

  return () => {
    terminado = true;
    if (canal) void supabase.removeChannel(canal);
  };
}

/**
 * La bandeja del profe: cualquier cambio en las conversaciones de sus alumnos
 * (la RLS deja pasar solo esas). Sin filtro de columna porque Realtime filtra
 * por una sola y el responsable no está en la tabla. Un solo canal.
 */
export function suscribirBandeja(supabase: SupabaseClient, alCambiar: () => void): () => void {
  let terminado = false;
  let canal: ReturnType<SupabaseClient["channel"]> | null = null;

  void (async () => {
    try {
      await supabase.realtime.setAuth();
    } catch {
      return;
    }
    if (terminado) return;
    canal = supabase
      .channel(`bandeja-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "conversaciones" }, () => alCambiar())
      .subscribe((estado) => {
        if (estado === "SUBSCRIBED") alCambiar();
      });
  })();

  return () => {
    terminado = true;
    if (canal) void supabase.removeChannel(canal);
  };
}

/** Cuánto vale el link de un video: lo justo para que cargue y se mire; no se guarda en ninguna caché. */
export const SEGUNDOS_LINK_VIDEO = 300;

/**
 * Sube el video ya comprimido a la carpeta del alumno y devuelve su ruta. Con
 * la sesión del alumno: la policy de Storage solo deja escribir en su carpeta
 * (y hasta 5 archivos sin enviar). Nunca pisa un archivo existente.
 */
export async function subirVideoConversacion(supabase: SupabaseClient, alumnoId: string, video: Blob): Promise<string> {
  const ruta = rutaVideo(alumnoId, crypto.randomUUID());
  const { error } = await supabase.storage
    .from(BUCKET_VIDEOS)
    .upload(ruta, video, { contentType: "video/mp4", upsert: false, cacheControl: "3600" });
  if (error) {
    const texto = `${error.message} ${(error as { statusCode?: string }).statusCode ?? ""}`.toLowerCase();
    // La policy rechaza al pasar el tope de subidas sin enviar: se avisa como cuota.
    if (texto.includes("row-level security") || texto.includes("403") || texto.includes("unauthorized")) {
      throw new ErrorVideo("cuota");
    }
    if (texto.includes("too large") || texto.includes("413") || texto.includes("size")) throw new ErrorVideo("tamano");
    throw new ErrorVideo("red");
  }
  return ruta;
}

/** Link firmado de corta vida para mirar un video (alumno dueño o su responsable, según la RLS de Storage). */
export async function urlFirmadaVideo(supabase: SupabaseClient, ruta: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET_VIDEOS).createSignedUrl(ruta, SEGUNDOS_LINK_VIDEO);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
```

- [ ] **Step 2: `lib/conversaciones-server.ts` entero**

```ts
import "server-only";
import { supabaseAdmin } from "./supabase/admin";

/**
 * Crea en la conversación los renglones de comentarios que falten (función SQL
 * `conversacion_reconciliar_comentarios`, idempotente). Normalmente no hay
 * nada que hacer: los triggers de las sesiones los crean al guardar. Si un
 * trigger falló (el guardado del entrenamiento nunca se frena por eso), esto
 * lo arregla. Va con la clave de servicio porque la función solo se le concede
 * a ese rol. Nunca tira error: devuelve cuántos creó, o null si falló.
 */
export async function reconciliarComentarios(): Promise<number | null> {
  try {
    if (!supabaseAdmin) return null;
    const { data, error } = await supabaseAdmin.rpc("conversacion_reconciliar_comentarios", { p_importado: false });
    if (error) throw new Error(error.message);
    return typeof data === "number" ? data : Number(data ?? 0);
  } catch (error) {
    console.error("[conversaciones] reconciliacion:", error instanceof Error ? error.message : error);
    return null;
  }
}
```

- [ ] **Step 3: Cron diario**

En `app/api/cron/vencimiento-cuota/route.ts`, importar `import { reconciliarComentarios } from "@/lib/conversaciones-server";` y, justo después del bloque `try { … limpiarVideosHuerfanos … }`, agregar:

```ts
  // Y para crear en la conversación los comentarios que un trigger no haya
  // podido sincronizar (raro: el guardado nunca se frena por eso). No frena nada.
  const reconciliados = await reconciliarComentarios();
  if (reconciliados) console.warn(`[cron vencimiento-cuota] comentarios reconciliados: ${reconciliados}`);
```

Y cambiar el comentario de la limpieza de videos a: `// … para liberar los archivos de video con más de 15 días (el mensaje queda). Si falla no frena los avisos.`

- [ ] **Step 4: El guardado del entrenamiento ya no copia comentarios**

En `app/entrenamientos/actions.ts`:
- borrar `import { crearMensajesDeSesion } from "@/lib/conversaciones-server";`
- reemplazar el comentario y el `after` del final de `guardarSesionAction` por:

```ts
  // Los comentarios ya están en la conversación del alumno: los crean los
  // triggers de sesiones/sesion_ejercicios/sesion_bloques en la base, en el
  // mismo guardado (y si fallan, la reconciliación diaria).
  after(async () => {
    await notificarEntrenamientoCompletado({
      alumnoId: user.id,
      sesionId: sesion.id,
      diaId,
      duracionSegundos,
      comentarioGeneral: comentarioSesion,
      comentariosEjercicios,
      fichas,
    });
  });
```

- [ ] **Step 5: Contexto de "Sin responder" por alumno (`lib/notificaciones-server.ts`)**

Reemplazar el import `consultarConversacionesDeDias` por `consultarConversacionesDeAlumnos` y, en `obtenerContextoSinResponder`, la consulta de conversaciones por:

```ts
    const alumnoIds = [...new Set(historial.map((n) => n.alumnoId).filter((id): id is string => id !== null))];
    const conversaciones = await consultarConversacionesDeAlumnos(supabase, alumnoIds);
```
(borrando la declaración duplicada de `alumnoIds` de más abajo, que ya queda arriba). Actualizar el JSDoc: "las conversaciones de los alumnos del historial".

- [ ] **Step 6: Verificar tipos de lo tocado**

Run: `npx tsc --noEmit -p . 2>&1 | grep -E "conversaciones-datos|conversaciones-server|vencimiento-cuota|entrenamientos/actions|notificaciones-server" ; echo listo`
Expected: ninguna línea de error de esos archivos (los componentes que todavía usan la API vieja se arreglan en las tasks 5–7).

- [ ] **Step 7: Commit**

```bash
git add lib/conversaciones-datos.ts lib/conversaciones-server.ts app/api/cron/vencimiento-cuota/route.ts app/entrenamientos/actions.ts lib/notificaciones-server.ts
git commit -m "Conversacion unica: capa de datos por alumno, reconciliacion diaria y guardado sin copias"
```

---

### Task 5: Componentes compartidos del chat

**Files:**
- Modify: `lib/conversaciones.ts` (agregar `esErrorDeRegla`), `lib/conversaciones.test.ts`
- Create: `components/conversacion/useConversacion.ts`
- Create: `components/conversacion/BurbujaMensaje.tsx`
- Create: `components/conversacion/Compositor.tsx`
- Create: `components/conversacion/Chat.tsx`

**Interfaces:**
- Consumes: Task 3 (`lib/conversaciones.ts`, `lib/conversacion-vista.ts`), Task 4 (`lib/conversaciones-datos.ts`); sin cambios: `AdjuntarVideo`, `VideoMensaje`, `listarRespuestas`, `insertarFrase`, `formatearPeso`, `hoyArgentina`, `fechaISO`.
- Produces:
  - `esErrorDeRegla(error: string): boolean` en `lib/conversaciones.ts`
  - `useConversacion.ts`: tipos `ManejadoresConversacion`, `Escuchar = (m: ManejadoresConversacion) => () => void`, `NuevoMensaje`, `ResultadoEnvio = { error: string | null; quitado: boolean }`; hook `useConversacion({ alumnoId, lado, escuchar?, alLeer? })` → `{ mensajes, conversacion, cargando, errorCarga, hayAnteriores, cargandoAnteriores, leidaAlAbrir, cargarAnteriores(): Promise<void>, enviar(n: NuevoMensaje): Promise<ResultadoEnvio>, reintentar(id): Promise<void>, descartar(id): void }`
  - `Chat.tsx`: tipo `AnclaChat = { diaId: string; rutinaEjercicioId?: string; rutinaBloqueId?: string; nombre: string | null }`; componente `Chat({ alumnoId, lado, nombreOtro, escuchar?, ancla?, alQuitarAncla?, conFrases?, puedeEscribir?, avisoSinEscritura?, alLeer?, className? })`

- [ ] **Step 1: Test de `esErrorDeRegla` (agregar a `lib/conversaciones.test.ts`)**

```ts
describe("esErrorDeRegla", () => {
  it("las reglas de la base no se reintentan; la red sí", () => {
    expect(esErrorDeRegla("ritmo_limitado")).toBe(true);
    expect(esErrorDeRegla("fuera_de_periodo")).toBe(true);
    expect(esErrorDeRegla("Failed to fetch")).toBe(false);
  });
});
```
(sumar `esErrorDeRegla` al import del archivo)

Run: `npm test -- lib/conversaciones.test.ts` → FAIL (no existe).

- [ ] **Step 2: Implementar en `lib/conversaciones.ts` (debajo de `mensajeDeError`)**

```ts
const CODIGOS_DE_REGLA = [
  "ritmo_limitado",
  "fuera_de_periodo",
  "alumno_inactivo",
  "no_es_responsable",
  "no_autorizado",
  "texto_invalido",
  "ancla_invalida",
  "respuesta_invalida",
  "cuota_videos",
  "video_invalido",
  "peso_invalido",
  "id_invalido",
];

/**
 * Si la base rechazó el mensaje por una regla (reintentarlo daría lo mismo):
 * el texto vuelve al compositor con el aviso. Si no, fue la red: el mensaje
 * queda en la lista con "Reintentar".
 */
export function esErrorDeRegla(error: string): boolean {
  return CODIGOS_DE_REGLA.some((codigo) => error.includes(codigo));
}
```

Run: `npm test -- lib/conversaciones.test.ts` → PASS.

- [ ] **Step 3: `components/conversacion/useConversacion.ts`**

```ts
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  consultarConversacion,
  enviarMensaje,
  listarMensajes,
  marcarLeida,
  subirVideoConversacion,
  suscribirConversacion,
} from "@/lib/conversaciones-datos";
import {
  MENSAJES_POR_PAGINA,
  esErrorDeRegla,
  mensajeDeError,
  tieneSinLeer,
  type AnclaMensaje,
  type Conversacion,
  type EventoMensaje,
  type LadoConversacion,
  type MensajeConversacion,
} from "@/lib/conversaciones";
import { quitarMensaje, unirMensajes } from "@/lib/conversacion-vista";
import { ErrorVideo } from "@/lib/comprimir-video";

export type ManejadoresConversacion = {
  alInsertar?: (evento: EventoMensaje) => void;
  alActualizar?: (conversacion: Conversacion) => void;
  alConectar?: () => void;
};

/** Cómo escuchar Realtime: el canal único del proveedor del alumno, o uno propio (el profe). Devuelve cómo soltarlo. */
export type Escuchar = (manejadores: ManejadoresConversacion) => () => void;

/** Lo que se manda desde el compositor. */
export type NuevoMensaje = Omit<AnclaMensaje, "videoPath"> & {
  texto: string;
  video?: Blob | null;
  /** Para pintar el optimista con su rótulo y su cita mientras viaja. */
  nombreAncla?: string | null;
  respondeA?: MensajeConversacion | null;
};

/** `quitado`: la base lo rechazó por una regla y el texto vuelve al compositor. */
export type ResultadoEnvio = { error: string | null; quitado: boolean };

type Pendiente = { nuevo: NuevoMensaje; videoPath: string | null };

/** Varios INSERT seguidos (los comentarios de una sesión) se piden en una sola llamada. */
const MS_AGRUPAR_EVENTOS = 150;

/**
 * Estado de UNA conversación abierta (los dos lados): la última página, las
 * anteriores a pedido, lo que llega por Realtime, el envío optimista con
 * reintento y la lectura. Mientras está abierta y la pestaña a la vista, lo
 * que llega del otro lado se marca como leído.
 */
export function useConversacion({
  alumnoId,
  lado,
  escuchar,
  alLeer,
}: {
  alumnoId: string;
  lado: LadoConversacion;
  escuchar?: Escuchar;
  /** Avisa que se marcó como leída (el proveedor apaga el puntito sin esperar a Realtime). */
  alLeer?: () => void;
}) {
  const [mensajes, setMensajes] = useState<MensajeConversacion[]>([]);
  const [conversacion, setConversacion] = useState<Conversacion | null>(null);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [hayAnteriores, setHayAnteriores] = useState(false);
  const [cargandoAnteriores, setCargandoAnteriores] = useState(false);
  const [leidaAlAbrir, setLeidaAlAbrir] = useState<string | null>(null);
  const pendientes = useRef(new Map<string, Pendiente>());
  const pidiendoAnteriores = useRef(false);
  const alLeerRef = useRef(alLeer);
  useEffect(() => {
    alLeerRef.current = alLeer;
  }, [alLeer]);

  const leer = useCallback(
    (c: Conversacion | null) => {
      const supabase = createClient();
      if (!supabase || !c || !tieneSinLeer(c, lado) || document.visibilityState !== "visible") return;
      marcarLeida(supabase, alumnoId, lado)
        .then(() => alLeerRef.current?.())
        .catch(() => {});
    },
    [alumnoId, lado],
  );

  /** Cabecera y última página, unidas a lo que ya hay (no pisa páginas anteriores ni optimistas). */
  const ponerseAlDia = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) return null;
    const [c, ultimos] = await Promise.all([
      consultarConversacion(supabase, alumnoId),
      listarMensajes(supabase, { alumnoId, como: lado }),
    ]);
    setConversacion(c);
    setMensajes((actual) => unirMensajes(actual, ultimos));
    return { c, ultimos };
  }, [alumnoId, lado]);

  // Carga inicial.
  useEffect(() => {
    let vigente = true;
    ponerseAlDia()
      .then((r) => {
        if (!vigente || !r) return;
        setLeidaAlAbrir(lado === "alumno" ? (r.c?.leidaAlumnoAt ?? null) : (r.c?.leidaProfeAt ?? null));
        setHayAnteriores(r.ultimos.length >= MENSAJES_POR_PAGINA);
        leer(r.c);
      })
      .catch(() => vigente && setErrorCarga(true))
      .finally(() => vigente && setCargando(false));
    return () => {
      vigente = false;
    };
  }, [ponerseAlDia, leer, lado]);

  // En vivo, y al volver a la pestaña o reconectarse, ponerse al día.
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    let primeraConexion = true;
    let porPedir = new Set<string>();
    let temporizador: ReturnType<typeof setTimeout> | null = null;

    function pedir() {
      temporizador = null;
      const ids = [...porPedir];
      porPedir = new Set();
      if (!supabase || ids.length === 0) return;
      listarMensajes(supabase, { alumnoId, como: lado, ids })
        .then((nuevos) => vigente && setMensajes((actual) => unirMensajes(actual, nuevos)))
        .catch(() => {});
    }
    function alDia() {
      ponerseAlDia()
        .then((r) => vigente && r && leer(r.c))
        .catch(() => {});
    }

    const fuente: Escuchar = escuchar ?? ((m) => suscribirConversacion(supabase, alumnoId, m));
    const soltar = fuente({
      alInsertar: (evento) => {
        if (evento.alumnoId !== alumnoId) return;
        porPedir.add(evento.id);
        temporizador ??= setTimeout(pedir, MS_AGRUPAR_EVENTOS);
      },
      alActualizar: (c) => {
        if (c.alumnoId !== alumnoId || !vigente) return;
        setConversacion(c);
        leer(c);
      },
      alConectar: () => {
        // La primera conexión coincide con la carga inicial: no hace falta pedir dos veces.
        if (primeraConexion) {
          primeraConexion = false;
          return;
        }
        alDia();
      },
    });
    function alVolver() {
      if (document.visibilityState === "visible") alDia();
    }
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      vigente = false;
      if (temporizador) clearTimeout(temporizador);
      soltar();
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [alumnoId, lado, escuchar, leer, ponerseAlDia]);

  const cargarAnteriores = useCallback(async () => {
    const supabase = createClient();
    const primero = mensajes.find((m) => !m.estadoEnvio);
    if (!supabase || !primero || !hayAnteriores || pidiendoAnteriores.current) return;
    pidiendoAnteriores.current = true;
    setCargandoAnteriores(true);
    try {
      const anteriores = await listarMensajes(supabase, {
        alumnoId,
        como: lado,
        antes: { creadoEn: primero.creadoEn, id: primero.id },
      });
      setMensajes((actual) => unirMensajes(actual, anteriores));
      setHayAnteriores(anteriores.length >= MENSAJES_POR_PAGINA);
    } catch {
      // Se vuelve a intentar al subir de nuevo.
    } finally {
      pidiendoAnteriores.current = false;
      setCargandoAnteriores(false);
    }
  }, [alumnoId, lado, mensajes, hayAnteriores]);

  const mandar = useCallback(
    async (id: string): Promise<ResultadoEnvio> => {
      const supabase = createClient();
      const pendiente = pendientes.current.get(id);
      if (!supabase || !pendiente) return { error: null, quitado: false };
      setMensajes((actual) => actual.map((m) => (m.id === id ? { ...m, estadoEnvio: "enviando" } : m)));
      try {
        const { nuevo } = pendiente;
        if (nuevo.video && !pendiente.videoPath) {
          pendiente.videoPath = await subirVideoConversacion(supabase, alumnoId, nuevo.video);
        }
        const real = await enviarMensaje(supabase, {
          id,
          alumnoId,
          como: lado,
          texto: nuevo.texto,
          diaId: nuevo.diaId,
          rutinaEjercicioId: nuevo.rutinaEjercicioId,
          rutinaBloqueId: nuevo.rutinaBloqueId,
          pesoSugerido: nuevo.pesoSugerido,
          respondeAId: nuevo.respondeAId,
          videoPath: pendiente.videoPath ?? undefined,
        });
        pendientes.current.delete(id);
        setMensajes((actual) => unirMensajes(actual, [real]));
        return { error: null, quitado: false };
      } catch (error) {
        if (error instanceof ErrorVideo) {
          setMensajes((actual) => actual.map((m) => (m.id === id ? { ...m, estadoEnvio: "error" } : m)));
          return { error: error.message, quitado: false };
        }
        const codigo = error instanceof Error ? error.message : "";
        if (esErrorDeRegla(codigo)) {
          pendientes.current.delete(id);
          setMensajes((actual) => quitarMensaje(actual, id));
          return { error: mensajeDeError(codigo), quitado: true };
        }
        setMensajes((actual) => actual.map((m) => (m.id === id ? { ...m, estadoEnvio: "error" } : m)));
        return { error: mensajeDeError(codigo), quitado: false };
      }
    },
    [alumnoId, lado],
  );

  const enviar = useCallback(
    async (nuevo: NuevoMensaje): Promise<ResultadoEnvio> => {
      const id = crypto.randomUUID();
      pendientes.current.set(id, { nuevo, videoPath: null });
      const optimista: MensajeConversacion = {
        id,
        alumnoId,
        autor: lado,
        origen: "mensaje",
        texto: nuevo.texto.trim() || null,
        archivado: false,
        importado: false,
        creadoEn: new Date().toISOString(),
        diaId: nuevo.diaId ?? null,
        dia: null,
        rutinaEjercicioId: nuevo.rutinaEjercicioId ?? null,
        rutinaBloqueId: nuevo.rutinaBloqueId ?? null,
        ejercicioIdAncla: null,
        nombreAncla: nuevo.nombreAncla ?? null,
        pesoSugerido: nuevo.pesoSugerido ?? null,
        videoPath: null,
        videoVencido: false,
        respondeA: nuevo.respondeA
          ? { id: nuevo.respondeA.id, autor: nuevo.respondeA.autor, texto: nuevo.respondeA.texto }
          : null,
        estadoEnvio: "enviando",
      };
      setMensajes((actual) => unirMensajes(actual, [optimista]));
      return mandar(id);
    },
    [alumnoId, lado, mandar],
  );

  const reintentar = useCallback(
    async (id: string) => {
      await mandar(id);
    },
    [mandar],
  );

  const descartar = useCallback((id: string) => {
    pendientes.current.delete(id);
    setMensajes((actual) => quitarMensaje(actual, id));
  }, []);

  return {
    mensajes,
    conversacion,
    cargando,
    errorCarga,
    hayAnteriores,
    cargandoAnteriores,
    leidaAlAbrir,
    cargarAnteriores,
    enviar,
    reintentar,
    descartar,
  };
}
```

- [ ] **Step 4: `components/conversacion/BurbujaMensaje.tsx`**

```tsx
"use client";

import { useState } from "react";
import { AlertCircle, Check, CheckCheck, Clock, CornerUpLeft } from "lucide-react";
import { formatearPeso } from "@/lib/progreso";
import { etiquetaOrigen, extracto, horaDelMensaje } from "@/lib/conversacion-vista";
import type { LadoConversacion, MensajeConversacion } from "@/lib/conversaciones";
import { VideoMensaje } from "./VideoMensaje";

/**
 * Una burbuja de la conversación. Los comentarios del entrenamiento llevan
 * borde punteado y su rótulo de origen; uno archivado (día reabierto) queda
 * plegado y apagado: es rastro, no información vigente.
 */
export function BurbujaMensaje({
  mensaje: m,
  lado,
  nombreOtro,
  visto,
  alResponder,
  alReintentar,
  alDescartar,
  alIrA,
}: {
  mensaje: MensajeConversacion;
  lado: LadoConversacion;
  /** "El profe" del lado del alumno; el nombre del alumno del lado del profe. */
  nombreOtro: string;
  visto: boolean;
  alResponder: (mensaje: MensajeConversacion) => void;
  alReintentar: (id: string) => void;
  alDescartar: (id: string) => void;
  alIrA: (id: string) => void;
}) {
  const propio = m.autor === lado;
  const [desplegado, setDesplegado] = useState(false);
  const etiqueta = etiquetaOrigen(m);
  const esComentario = m.origen !== "mensaje";
  const autorCita = m.respondeA?.autor ? (m.respondeA.autor === lado ? "Vos" : nombreOtro) : null;

  return (
    <li
      id={`mensaje-${m.id}`}
      className={`flex scroll-mt-16 flex-col gap-1 rounded-lg transition-colors duration-500 data-[resaltado=true]:bg-blue/10 ${
        propio ? "items-end" : "items-start"
      }`}
    >
      <div
        className={`max-w-[85%] rounded-2xl px-3.5 py-2 ${
          propio ? "rounded-br-md bg-blue/20 text-ink" : "rounded-bl-md bg-surface-high text-body"
        } ${esComentario ? "border border-dashed border-muted/40" : ""} ${m.archivado ? "opacity-70" : ""}`}
      >
        {etiqueta && (
          <p className="mb-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light">{etiqueta}</p>
        )}
        {m.respondeA && (
          <button
            type="button"
            onClick={() => m.respondeA && alIrA(m.respondeA.id)}
            className="mb-1 block w-full rounded-md border-l-2 border-blue-light bg-night/30 px-2 py-1 text-left text-xs"
          >
            {autorCita && <span className="block font-bold text-blue-light">{autorCita}</span>}
            <span className="line-clamp-2 text-muted">
              {m.respondeA.texto ? extracto(m.respondeA.texto, 140) : "Mensaje no disponible"}
            </span>
          </button>
        )}
        {m.archivado && (
          <button
            type="button"
            onClick={() => setDesplegado((d) => !d)}
            aria-expanded={desplegado}
            className="text-left text-xs italic text-muted hover:text-body"
          >
            Comentario de un entrenamiento reabierto · {desplegado ? "ocultar" : "ver"}
          </button>
        )}
        {(!m.archivado || desplegado) && m.texto && (
          <p className="whitespace-pre-wrap break-words text-sm leading-snug">{m.texto}</p>
        )}
        {!m.texto && esComentario && !m.archivado && (
          <p className="text-sm italic text-muted">Comentario no disponible</p>
        )}
        {m.videoPath && <VideoMensaje ruta={m.videoPath} />}
        {m.videoVencido && <p className="text-xs italic text-muted">Video no disponible</p>}
        {m.pesoSugerido !== null && (
          <p className="mt-0.5 text-xs font-bold text-emerald-500">Peso sugerido: {formatearPeso(m.pesoSugerido)}</p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-1.5 px-1 text-[0.65rem] text-muted">
        <span>
          {propio ? "Vos" : nombreOtro} · {horaDelMensaje(m)}
        </span>
        {propio && m.estadoEnvio === "enviando" && (
          <span className="flex items-center gap-0.5">
            <Clock className="h-3 w-3" /> Enviando…
          </span>
        )}
        {propio &&
          !m.estadoEnvio &&
          (visto ? (
            <CheckCheck role="img" aria-label="Visto" className="h-3.5 w-3.5 text-blue-light" />
          ) : (
            <Check role="img" aria-label="Enviado" className="h-3.5 w-3.5" />
          ))}
        {m.estadoEnvio === "error" ? (
          <>
            <span className="flex items-center gap-0.5 text-danger">
              <AlertCircle className="h-3 w-3" /> No se envió
            </span>
            <button type="button" onClick={() => alReintentar(m.id)} className="font-bold text-blue-light hover:underline">
              Reintentar
            </button>
            <button type="button" onClick={() => alDescartar(m.id)} className="hover:text-ink">
              Descartar
            </button>
          </>
        ) : (
          !m.estadoEnvio && (
            <button
              type="button"
              onClick={() => alResponder(m)}
              className="flex items-center gap-0.5 font-bold text-blue-light/80 hover:text-blue-light"
            >
              <CornerUpLeft className="h-3 w-3" />
              Responder
            </button>
          )
        )}
      </div>
    </li>
  );
}
```

- [ ] **Step 5: `components/conversacion/Compositor.tsx`**

```tsx
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Loader2, Send, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { LARGO_MAXIMO_MENSAJE, type LadoConversacion, type MensajeConversacion } from "@/lib/conversaciones";
import { resumenUltimo } from "@/lib/conversacion-vista";
import { listarRespuestas } from "@/lib/respuestas-frecuentes-datos";
import { insertarFrase, type RespuestaFrecuente } from "@/lib/respuestas-frecuentes";
import { AdjuntarVideo } from "./AdjuntarVideo";
import type { AnclaChat } from "./Chat";
import type { ResultadoEnvio } from "./useConversacion";

/**
 * Caja para escribir: crece hasta 5 renglones, muestra a qué se responde y
 * sobre qué ejercicio, adjunta video (solo el alumno, sobre un ejercicio) e
 * inserta respuestas frecuentes (solo el profe). Al mandar se vacía al toque;
 * si la base lo rechaza por una regla, el texto vuelve con el aviso.
 */
export function Compositor({
  lado,
  nombreOtro,
  respondiendoA,
  alCancelarRespuesta,
  ancla,
  alQuitarAncla,
  permitirVideo,
  conFrases,
  alEnviar,
}: {
  lado: LadoConversacion;
  nombreOtro: string;
  respondiendoA: MensajeConversacion | null;
  alCancelarRespuesta: () => void;
  ancla: AnclaChat | null;
  alQuitarAncla?: () => void;
  permitirVideo: boolean;
  conFrases: boolean;
  alEnviar: (texto: string, video: Blob | null) => Promise<ResultadoEnvio>;
}) {
  const [texto, setTexto] = useState("");
  const [video, setVideo] = useState<Blob | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [frases, setFrases] = useState<RespuestaFrecuente[] | null>(null);
  const caja = useRef<HTMLTextAreaElement>(null);

  // Al elegir "Responder" o abrir desde un ejercicio, el cursor ya queda en la caja.
  useEffect(() => {
    if (respondiendoA || ancla) caja.current?.focus({ preventScroll: true });
  }, [respondiendoA, ancla]);

  // Las respuestas frecuentes se cargan una vez, al abrir la conversación.
  useEffect(() => {
    if (!conFrases) return;
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    listarRespuestas(supabase)
      .then((lista) => vigente && setFrases(lista))
      .catch(() => vigente && setFrases([]));
    return () => {
      vigente = false;
    };
  }, [conFrases]);

  // Alto automático hasta ~5 renglones.
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 136)}px`;
  }, [texto]);

  const conVideo = permitirVideo && video !== null;
  const puedeEnviar = !enviando && (texto.trim().length > 0 || conVideo);

  async function enviar(evento?: React.FormEvent) {
    evento?.preventDefault();
    if (!puedeEnviar) return;
    const guardado = texto;
    const videoGuardado = conVideo ? video : null;
    setEnviando(true);
    setError(null);
    setTexto("");
    setVideo(null);
    const resultado = await alEnviar(guardado.trim(), videoGuardado);
    if (resultado.quitado) {
      setTexto(guardado);
      setVideo(videoGuardado);
      setError(resultado.error);
    }
    setEnviando(false);
  }

  return (
    <form
      onSubmit={enviar}
      className="flex shrink-0 flex-col gap-2 border-t border-surface-high bg-surface px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2"
    >
      {respondiendoA && (
        <div className="flex items-start gap-2 rounded-md border-l-2 border-blue-light bg-surface-high px-3 py-1.5 text-xs">
          <span className="min-w-0 flex-1">
            <span className="block font-bold text-blue-light">
              Respondiendo a {respondiendoA.autor === lado ? "tu mensaje" : nombreOtro}
            </span>
            <span className="line-clamp-2 text-body">{resumenUltimo(respondiendoA)}</span>
          </span>
          <button
            type="button"
            onClick={alCancelarRespuesta}
            aria-label="No responder a ese mensaje"
            className="shrink-0 text-muted hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      {ancla && (
        <p className="flex items-center justify-between gap-2 rounded-md bg-blue/15 px-3 py-1.5 text-xs text-ink">
          <span className="min-w-0 truncate">
            Sobre: <strong>{ancla.nombre ?? "este ejercicio"}</strong>
          </span>
          {alQuitarAncla && (
            <button
              type="button"
              onClick={alQuitarAncla}
              aria-label="Escribir sin elegir un ejercicio"
              className="shrink-0 text-blue-light hover:text-ink"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </p>
      )}
      <div className="flex items-end gap-2">
        <textarea
          ref={caja}
          value={texto}
          onChange={(e) => setTexto(e.target.value.slice(0, LARGO_MAXIMO_MENSAJE))}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void enviar();
          }}
          rows={1}
          maxLength={LARGO_MAXIMO_MENSAJE}
          placeholder={lado === "alumno" ? "Escribile al profe…" : `Escribile a ${nombreOtro}…`}
          aria-label="Mensaje"
          // 16px en mobile: con menos, iOS hace zoom al enfocar.
          className="hover-field max-h-[8.5rem] min-h-11 w-full resize-none rounded-2xl bg-surface-high px-3.5 py-2.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light sm:text-sm"
        />
        <button
          type="submit"
          disabled={!puedeEnviar}
          aria-label="Enviar"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue text-ink transition-opacity disabled:cursor-not-allowed disabled:opacity-50"
        >
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </div>
      {(permitirVideo || conFrases || texto.length > LARGO_MAXIMO_MENSAJE * 0.8) && (
        <div className="flex flex-wrap items-center gap-2">
          {permitirVideo && <AdjuntarVideo video={video} alCambiar={setVideo} deshabilitado={enviando} />}
          {conFrases &&
            frases !== null &&
            (frases.length > 0 ? (
              <select
                value=""
                onChange={(e) => {
                  const frase = frases.find((f) => f.id === e.target.value);
                  if (frase) setTexto((actual) => insertarFrase(actual, frase.texto, LARGO_MAXIMO_MENSAJE));
                }}
                aria-label="Insertar una respuesta frecuente"
                className="hover-field max-w-full rounded-md bg-surface-high px-2 py-1.5 text-xs text-body outline-none focus:ring-2 focus:ring-blue-light"
              >
                <option value="">Respuesta frecuente…</option>
                {frases.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.texto.length > 60 ? `${f.texto.slice(0, 59)}…` : f.texto}
                  </option>
                ))}
              </select>
            ) : (
              <Link href="/admin/respuestas" prefetch={false} className="text-xs font-bold text-blue-light hover:underline">
                Armá tus respuestas frecuentes
              </Link>
            ))}
          {texto.length > LARGO_MAXIMO_MENSAJE * 0.8 && (
            <span className="ml-auto text-[0.7rem] text-muted">
              {texto.length}/{LARGO_MAXIMO_MENSAJE}
            </span>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </form>
  );
}
```

- [ ] **Step 6: `components/conversacion/Chat.tsx`**

```tsx
"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Loader2 } from "lucide-react";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { armarItems, estaVisto, primerSinLeer } from "@/lib/conversacion-vista";
import type { LadoConversacion, MensajeConversacion } from "@/lib/conversaciones";
import { BurbujaMensaje } from "./BurbujaMensaje";
import { Compositor } from "./Compositor";
import { useConversacion, type Escuchar } from "./useConversacion";

/** Sobre qué ejercicio, bloque o día se escribe (al abrir desde un ejercicio). */
export type AnclaChat = {
  diaId: string;
  rutinaEjercicioId?: string;
  rutinaBloqueId?: string;
  nombre: string | null;
};

/** Cuántos píxeles del final cuentan como "estoy abajo de todo". */
const CERCA_DEL_FINAL = 120;

/**
 * La conversación permanente de un alumno, para los dos lados (modal del
 * alumno y bandeja del profe). Abre en lo último (o en "Mensajes sin leer"),
 * carga lo anterior al llegar arriba sin saltar, y solo baja sola si ya
 * estabas abajo; si no, avisa con "Mensajes nuevos". Ocupa el alto que le dé
 * el padre (`className` con alto o flex-1).
 */
export function Chat({
  alumnoId,
  lado,
  nombreOtro,
  escuchar,
  ancla = null,
  alQuitarAncla,
  conFrases = false,
  puedeEscribir = true,
  avisoSinEscritura = "",
  alLeer,
  className = "",
}: {
  alumnoId: string;
  lado: LadoConversacion;
  nombreOtro: string;
  escuchar?: Escuchar;
  ancla?: AnclaChat | null;
  alQuitarAncla?: () => void;
  conFrases?: boolean;
  puedeEscribir?: boolean;
  avisoSinEscritura?: string;
  alLeer?: () => void;
  className?: string;
}) {
  const estado = useConversacion({ alumnoId, lado, escuchar, alLeer });
  const [respondiendoA, setRespondiendoA] = useState<MensajeConversacion | null>(null);
  const [nuevosAbajo, setNuevosAbajo] = useState(false);
  const [hoy] = useState(() => fechaISO(hoyArgentina()));
  const lista = useRef<HTMLDivElement>(null);
  const centinela = useRef<HTMLDivElement>(null);
  const cerca = useRef(true);
  const posicionado = useRef(false);
  const ultimoId = useRef<string | null>(null);
  const alturaAntes = useRef<{ alto: number; arriba: number } | null>(null);

  const sinLeerId = useMemo(
    () => primerSinLeer(estado.mensajes, lado, estado.leidaAlAbrir),
    [estado.mensajes, lado, estado.leidaAlAbrir],
  );
  const items = useMemo(
    () => armarItems(estado.mensajes, { hoy, primerSinLeerId: sinLeerId }),
    [estado.mensajes, hoy, sinLeerId],
  );

  // Primera carga: al separador de sin leer, o al final.
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el || estado.cargando || posicionado.current) return;
    posicionado.current = true;
    const marca = el.querySelector<HTMLElement>("[data-sin-leer]");
    el.scrollTop = marca ? Math.max(0, marca.offsetTop - 16) : el.scrollHeight;
    ultimoId.current = estado.mensajes.at(-1)?.id ?? null;
  }, [estado.cargando, estado.mensajes]);

  // Llegó una página anterior: se mantiene a la vista lo que se estaba leyendo.
  useLayoutEffect(() => {
    const el = lista.current;
    const antes = alturaAntes.current;
    if (!el || !antes) return;
    alturaAntes.current = null;
    el.scrollTop = el.scrollHeight - antes.alto + antes.arriba;
  }, [estado.mensajes]);

  // Mensaje nuevo al final: baja si ya estabas abajo o si es tuyo; si no, avisa.
  useEffect(() => {
    if (!posicionado.current) return;
    const ultimo = estado.mensajes.at(-1);
    if (!ultimo || ultimo.id === ultimoId.current) return;
    ultimoId.current = ultimo.id;
    const el = lista.current;
    if (!el) return;
    if (cerca.current || ultimo.autor === lado) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reacciona a un mensaje que llegó de afuera (Realtime)
    else setNuevosAbajo(true);
  }, [estado.mensajes, lado]);

  // Lo anterior se pide al acercarse al principio.
  const { hayAnteriores, cargarAnteriores } = estado;
  useEffect(() => {
    const el = centinela.current;
    const raiz = lista.current;
    if (!el || !raiz || !hayAnteriores || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (!posicionado.current || !entradas.some((e) => e.isIntersecting)) return;
        alturaAntes.current = { alto: raiz.scrollHeight, arriba: raiz.scrollTop };
        void cargarAnteriores().finally(() => {
          // Si no llegó nada, que la marca no quede para el próximo cambio.
          requestAnimationFrame(() => {
            alturaAntes.current = null;
          });
        });
      },
      { root: raiz, rootMargin: "200px 0px 0px 0px" },
    );
    observador.observe(el);
    return () => observador.disconnect();
  }, [hayAnteriores, cargarAnteriores]);

  function alScrollear() {
    const el = lista.current;
    if (!el) return;
    cerca.current = el.scrollHeight - el.scrollTop - el.clientHeight < CERCA_DEL_FINAL;
    if (cerca.current && nuevosAbajo) setNuevosAbajo(false);
  }

  function bajar() {
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: "smooth" });
    setNuevosAbajo(false);
  }

  function irA(id: string) {
    const el = document.getElementById(`mensaje-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.dataset.resaltado = "true";
    window.setTimeout(() => delete el.dataset.resaltado, 1600);
  }

  const vacio =
    lado === "alumno"
      ? "Todavía no hay mensajes. Escribile al profe acá: todo lo que le cuentes queda guardado en esta conversación."
      : `Todavía no hay mensajes con ${nombreOtro}.`;

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div className="relative min-h-0 flex-1">
        <div
          ref={lista}
          onScroll={alScrollear}
          role="log"
          aria-label="Mensajes"
          className="scroll-blue relative h-full overflow-y-auto px-3 py-3"
        >
          {estado.cargando ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
            </p>
          ) : estado.errorCarga ? (
            <p className="text-sm text-danger">No se pudo cargar la conversación. Probá de nuevo en un rato.</p>
          ) : estado.mensajes.length === 0 ? (
            <p className="text-sm text-muted">{vacio}</p>
          ) : (
            <>
              <div ref={centinela} aria-hidden="true" className="h-px" />
              {estado.cargandoAnteriores && (
                <p className="flex justify-center py-2 text-muted">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </p>
              )}
              {!estado.hayAnteriores && (
                <p className="pb-2 text-center text-[0.7rem] text-muted">Este es el comienzo de la conversación.</p>
              )}
              <ul className="flex flex-col gap-2">
                {items.map((item) =>
                  item.tipo === "fecha" ? (
                    <li key={item.clave} className="sticky top-0 z-10 flex justify-center py-1">
                      <span className="rounded-full bg-surface-high/90 px-3 py-0.5 text-[0.7rem] font-bold text-muted backdrop-blur">
                        {item.etiqueta}
                      </span>
                    </li>
                  ) : item.tipo === "sin-leer" ? (
                    <li
                      key={item.clave}
                      data-sin-leer
                      className="flex items-center gap-2 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light"
                    >
                      <span aria-hidden="true" className="h-px flex-1 bg-blue-light/40" />
                      Mensajes sin leer
                      <span aria-hidden="true" className="h-px flex-1 bg-blue-light/40" />
                    </li>
                  ) : (
                    <BurbujaMensaje
                      key={item.clave}
                      mensaje={item.mensaje}
                      lado={lado}
                      nombreOtro={nombreOtro}
                      visto={estaVisto(item.mensaje, estado.conversacion, lado)}
                      alResponder={setRespondiendoA}
                      alReintentar={(id) => void estado.reintentar(id)}
                      alDescartar={estado.descartar}
                      alIrA={irA}
                    />
                  ),
                )}
              </ul>
            </>
          )}
        </div>
        {nuevosAbajo && (
          <button
            type="button"
            onClick={bajar}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-blue px-3 py-1.5 text-xs font-bold text-ink shadow-lg"
          >
            Mensajes nuevos <ArrowDown className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {puedeEscribir ? (
        <Compositor
          lado={lado}
          nombreOtro={nombreOtro}
          respondiendoA={respondiendoA}
          alCancelarRespuesta={() => setRespondiendoA(null)}
          ancla={ancla}
          alQuitarAncla={alQuitarAncla}
          permitirVideo={lado === "alumno" && Boolean(ancla?.rutinaEjercicioId || ancla?.rutinaBloqueId)}
          conFrases={conFrases}
          alEnviar={async (texto, video) => {
            const resultado = await estado.enviar({
              texto,
              video,
              diaId: ancla?.diaId,
              rutinaEjercicioId: ancla?.rutinaEjercicioId,
              rutinaBloqueId: ancla?.rutinaBloqueId,
              nombreAncla: ancla?.nombre ?? null,
              respondeAId: respondiendoA?.id,
              respondeA: respondiendoA,
            });
            if (!resultado.quitado) {
              setRespondiendoA(null);
              alQuitarAncla?.();
            }
            return resultado;
          }}
        />
      ) : (
        <p className="shrink-0 border-t border-surface-high px-3 py-3 text-xs text-muted">{avisoSinEscritura}</p>
      )}
    </div>
  );
}
```

- [ ] **Step 7: Tipos y lint de los componentes nuevos**

Run: `npx tsc --noEmit -p . 2>&1 | grep -E "components/conversacion/(useConversacion|BurbujaMensaje|Compositor|Chat)" ; npx eslint components/conversacion/useConversacion.ts components/conversacion/BurbujaMensaje.tsx components/conversacion/Compositor.tsx components/conversacion/Chat.tsx`
Expected: sin errores en esos archivos (los que todavía usan la API vieja se arreglan en las tasks 6 y 7). Si la regla `react-hooks/set-state-in-effect` marca otra línea, seguir el patrón del repo: `eslint-disable-next-line` con el motivo.

- [ ] **Step 8: Commit**

```bash
git add lib/conversaciones.ts lib/conversaciones.test.ts components/conversacion/useConversacion.ts components/conversacion/BurbujaMensaje.tsx components/conversacion/Compositor.tsx components/conversacion/Chat.tsx
git commit -m "Chat de la conversacion unica: burbujas, compositor con cita, paginacion y envio optimista"
```

---

### Task 6: Lado del alumno — sobre en el dock, modal, día y Inicio

**Files:**
- Create: `components/conversacion/ProveedorConversacionAlumno.tsx`
- Create: `components/conversacion/ModalConversacion.tsx`
- Delete: `components/conversacion/ProveedorConversacionesAlumno.tsx`, `components/conversacion/ConversacionDelDia.tsx`
- Modify (reescribir): `components/conversacion/MensajesDelDia.tsx`
- Modify: `components/conversacion/AvisoDelProfe.tsx` (sin cambios de API; revisar textos)
- Modify: `lib/conversaciones-server.ts` (agregar `obtenerConversacionDelAlumno`)
- Modify: `app/entrenamientos/layout.tsx`, `app/nutricion/layout.tsx`
- Modify: `app/entrenamientos/NavEntrenamientos.tsx`
- Modify: `app/entrenamientos/EntrenamientoDashboard.tsx`
- Modify: `components/inicio/AvisosDelProfe.tsx`, `app/page.tsx`

**Interfaces:**
- Consumes: Task 5 (`Chat`, `AnclaChat`, `Escuchar`, `ManejadoresConversacion`), Task 4.
- Produces:
  - `ProveedorConversacionAlumno({ alumnoId, conversacionInicial, children })` y `useConversacionAlumno(): { disponible: boolean; alumnoId: string | null; conversacion: Conversacion | null; sinLeer: boolean; abierta: boolean; abrir: (ancla?: AnclaChat) => void; cerrar: () => void; escuchar: Escuchar }`
  - `obtenerConversacionDelAlumno(alumnoId: string): Promise<Conversacion | null>` (servidor, con la sesión)
  - `ProveedorMensajesDia` mantiene su API pública salvo: se van `filtro`, `limpiarFiltro`, `marcarHiloVisto`; `abrirHilo(ancla)` abre el modal.

- [ ] **Step 1: `obtenerConversacionDelAlumno` en `lib/conversaciones-server.ts`**

Agregar (con los imports `createClient` de `./supabase/server`, `consultarConversacion` de `./conversaciones-datos` y el tipo `Conversacion`):

```ts
/** La cabecera de la conversación del alumno logueado, para el primer render (el puntito del sobre). Si falla, null: el layout no se cae por eso. */
export async function obtenerConversacionDelAlumno(alumnoId: string): Promise<Conversacion | null> {
  try {
    const supabase = await createClient();
    return supabase ? await consultarConversacion(supabase, alumnoId) : null;
  } catch {
    return null;
  }
}
```

- [ ] **Step 2: `components/conversacion/ProveedorConversacionAlumno.tsx`**

```tsx
"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { consultarConversacion, suscribirConversacion } from "@/lib/conversaciones-datos";
import { tieneSinLeer, type Conversacion } from "@/lib/conversaciones";
import type { AnclaChat } from "./Chat";
import type { Escuchar, ManejadoresConversacion } from "./useConversacion";
import { ModalConversacion } from "./ModalConversacion";

type Contexto = {
  /** Falso fuera del área del alumno (el lado del profe): todo lo demás no hace nada. */
  disponible: boolean;
  alumnoId: string | null;
  conversacion: Conversacion | null;
  /** El profe escribió algo que el alumno todavía no vio: puntito del sobre. */
  sinLeer: boolean;
  abierta: boolean;
  abrir: (ancla?: AnclaChat) => void;
  cerrar: () => void;
  /** El canal único de Realtime del alumno, compartido (modal, día, Inicio no: está fuera del layout). */
  escuchar: Escuchar;
};

const VACIO: Contexto = {
  disponible: false,
  alumnoId: null,
  conversacion: null,
  sinLeer: false,
  abierta: false,
  abrir: () => {},
  cerrar: () => {},
  escuchar: () => () => {},
};

const ContextoConversacion = createContext<Contexto>(VACIO);

/**
 * La conversación del alumno en sus pantallas (/entrenamientos y /nutricion):
 * UN canal de Realtime, el estado "sin leer" del sobre y el modal, que se abre
 * desde el sobre del dock, la barra lateral, "Responder" en un ejercicio o el
 * link del Inicio (`?conversacion=1`).
 */
export function ProveedorConversacionAlumno({
  alumnoId,
  conversacionInicial,
  children,
}: {
  alumnoId: string;
  conversacionInicial: Conversacion | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [conversacion, setConversacion] = useState<Conversacion | null>(conversacionInicial);
  const [abierta, setAbierta] = useState(false);
  const [ancla, setAncla] = useState<AnclaChat | null>(null);
  const oyentes = useRef(new Set<ManejadoresConversacion>());

  // Navegar cierra el modal (como los del nav). Ajustado durante el render, mismo patrón que NavEntrenamientos.
  const [pathnamePrevio, setPathnamePrevio] = useState(pathname);
  if (pathname !== pathnamePrevio) {
    setPathnamePrevio(pathname);
    setAbierta(false);
    setAncla(null);
  }

  const abrir = useCallback((nuevaAncla?: AnclaChat) => {
    setAncla(nuevaAncla ?? null);
    setAbierta(true);
  }, []);
  const cerrar = useCallback(() => {
    setAbierta(false);
    setAncla(null);
  }, []);

  const escuchar = useCallback<Escuchar>((manejadores) => {
    oyentes.current.add(manejadores);
    return () => {
      oyentes.current.delete(manejadores);
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    const soltar = suscribirConversacion(supabase, alumnoId, {
      alInsertar: (evento) => oyentes.current.forEach((o) => o.alInsertar?.(evento)),
      alActualizar: (c) => {
        setConversacion(c);
        oyentes.current.forEach((o) => o.alActualizar?.(c));
      },
      alConectar: () => oyentes.current.forEach((o) => o.alConectar?.()),
    });
    // Al volver a la pestaña, por lo que se haya perdido con la conexión cortada.
    function alVolver() {
      if (document.visibilityState !== "visible" || !supabase) return;
      consultarConversacion(supabase, alumnoId)
        .then((c) => c && setConversacion(c))
        .catch(() => {});
    }
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      soltar();
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [alumnoId]);

  // Link del Inicio: /entrenamientos?conversacion=1 abre el modal y limpia la URL.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("conversacion") !== "1") return;
    url.searchParams.delete("conversacion");
    window.history.replaceState(window.history.state, "", url.toString());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee la URL una sola vez, al montar
    setAbierta(true);
  }, []);

  // Se leyó en el modal: el puntito se apaga sin esperar a Realtime.
  const alLeer = useCallback(() => {
    setConversacion((c) => (c ? { ...c, leidaAlumnoAt: new Date().toISOString() } : c));
  }, []);

  const sinLeer = conversacion ? tieneSinLeer(conversacion, "alumno") : false;
  const valor = useMemo<Contexto>(
    () => ({ disponible: true, alumnoId, conversacion, sinLeer, abierta, abrir, cerrar, escuchar }),
    [alumnoId, conversacion, sinLeer, abierta, abrir, cerrar, escuchar],
  );

  return (
    <ContextoConversacion value={valor}>
      {children}
      <ModalConversacion
        abierta={abierta}
        alCerrar={cerrar}
        alumnoId={alumnoId}
        ancla={ancla}
        alQuitarAncla={() => setAncla(null)}
        escuchar={escuchar}
        alLeer={alLeer}
      />
    </ContextoConversacion>
  );
}

export function useConversacionAlumno(): Contexto {
  return useContext(ContextoConversacion);
}
```

- [ ] **Step 3: `components/conversacion/ModalConversacion.tsx`**

```tsx
"use client";

import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { MessageCircleHeart, X } from "lucide-react";
import { EASE_DRAWER, MOTION_DURATION } from "@/lib/motion";
import { Chat, type AnclaChat } from "./Chat";
import type { Escuchar } from "./useConversacion";

/**
 * La "Conversación con el profe" del alumno: pantalla completa en el celular
 * (con el teclado no tapa la caja: alto `100dvh`) y diálogo en desktop. El chat
 * se monta solo mientras está abierto: cerrado no carga ni escucha nada.
 */
export function ModalConversacion({
  abierta,
  alCerrar,
  alumnoId,
  ancla,
  alQuitarAncla,
  escuchar,
  alLeer,
}: {
  abierta: boolean;
  alCerrar: () => void;
  alumnoId: string;
  ancla: AnclaChat | null;
  alQuitarAncla: () => void;
  escuchar: Escuchar;
  alLeer: () => void;
}) {
  const prefiereMenosMovimiento = useReducedMotion();

  useEffect(() => {
    if (!abierta) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") alCerrar();
    }
    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", alTeclear);
    return () => {
      document.body.style.overflow = overflowPrevio;
      window.removeEventListener("keydown", alTeclear);
    };
  }, [abierta, alCerrar]);

  return (
    <AnimatePresence>
      {abierta && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          onClick={alCerrar}
          className="fixed inset-0 z-[80] flex items-end justify-center bg-night/90 lg:items-center lg:p-6"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Conversación con el profe"
            initial={{ opacity: 0, transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(0, 6%, 0)" }}
            animate={{ opacity: 1, transform: "translate3d(0, 0, 0)" }}
            exit={{ opacity: 0, transform: prefiereMenosMovimiento ? "translate3d(0, 0, 0)" : "translate3d(0, 6%, 0)" }}
            transition={{ duration: MOTION_DURATION.panel, ease: EASE_DRAWER }}
            onClick={(e) => e.stopPropagation()}
            className="flex h-[100dvh] w-full flex-col overflow-hidden bg-surface lg:h-[min(85vh,52rem)] lg:w-[min(92vw,40rem)] lg:rounded-2xl lg:border lg:border-surface-high"
          >
            <header className="flex shrink-0 items-center gap-2 border-b border-surface-high px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
              <MessageCircleHeart className="h-5 w-5 text-blue-light" />
              <h2 className="flex-1 text-sm font-bold text-ink">Conversación con el profe</h2>
              <button
                type="button"
                onClick={alCerrar}
                aria-label="Cerrar"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
              >
                <X className="h-4 w-4" />
              </button>
            </header>
            <Chat
              alumnoId={alumnoId}
              lado="alumno"
              nombreOtro="El profe"
              escuchar={escuchar}
              ancla={ancla}
              alQuitarAncla={alQuitarAncla}
              alLeer={alLeer}
              className="flex-1"
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
```

- [ ] **Step 4: Reescribir `components/conversacion/MensajesDelDia.tsx`**

```tsx
"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { consultarSugerenciasDePeso, listarMensajes, suscribirConversacion } from "@/lib/conversaciones-datos";
import { anclasSinLeer as calcularAnclasSinLeer } from "@/lib/avisos-profe";
import { unirMensajes } from "@/lib/conversacion-vista";
import {
  pesoSugeridoVigente,
  type AnclaMensaje,
  type LadoConversacion,
  type MensajeConversacion,
  type SugerenciaPeso,
} from "@/lib/conversaciones";
import { useConversacionAlumno } from "./ProveedorConversacionAlumno";
import type { Escuchar } from "./useConversacion";

/** El ejercicio o bloque al que se refiere un mensaje. */
export type AnclaFiltro = Pick<AnclaMensaje, "rutinaEjercicioId" | "rutinaBloqueId">;

type Contexto = {
  diaId: string;
  alumnoId: string;
  lado: LadoConversacion;
  cargando: boolean;
  errorCarga: boolean;
  /** Los mensajes de la conversación que son de este día (mensajes anclados y comentarios). */
  mensajes: MensajeConversacion[];
  agregar: (mensaje: MensajeConversacion) => void;
  /** Alumno: abre la conversación con ese ejercicio elegido. Profe: no hace nada (responde en el renglón). */
  abrirHilo: (ancla: AnclaFiltro) => void;
  /** El peso que el profe sugirió para ese ejercicio del catálogo y todavía vale (en cualquier día), o null. */
  pesoSugeridoPara: (ejercicioId: string) => number | null;
  /** Ejercicios y bloques con una respuesta del profe que el alumno todavía no vio (se apagan al leer la conversación). */
  anclasSinLeer: ReadonlySet<string>;
  /** Nombre del ejercicio o bloque, o null si no tiene ancla (o el ejercicio ya no está). */
  nombreDeAncla: (ancla: { rutinaEjercicioId?: string | null; rutinaBloqueId?: string | null }) => string | null;
};

const ContextoMensajes = createContext<Contexto | null>(null);
const VACIO = new Set<string>();

/**
 * Los mensajes de UN día de la conversación, para el renglón "Rami: …" de cada
 * ejercicio (alumno) y la respuesta por ejercicio (profe). La conversación
 * completa vive en el modal / la bandeja; acá solo lo de este día. Del lado
 * del alumno usa el canal único del proveedor; del lado del profe, uno propio.
 *
 * Sin `alumnoId` (vista previa del profe) no hace nada: los componentes que lo
 * leen devuelven null.
 */
export function ProveedorMensajesDia({
  diaId,
  alumnoId,
  lado,
  nombresAncla = {},
  children,
}: {
  diaId: string;
  alumnoId: string | null;
  lado: LadoConversacion;
  /** id de rutina_ejercicio o rutina_bloque → nombre. */
  nombresAncla?: Record<string, string>;
  children: React.ReactNode;
}) {
  const delAlumno = useConversacionAlumno();
  const usarCanalDelAlumno = lado === "alumno" && delAlumno.disponible;
  const escucharDelAlumno = delAlumno.escuchar;
  const abrirConversacion = delAlumno.abrir;
  const leidaAlumnoAt = delAlumno.conversacion?.leidaAlumnoAt ?? null;
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [mensajes, setMensajes] = useState<MensajeConversacion[]>([]);
  const [sugerencias, setSugerencias] = useState<SugerenciaPeso[]>([]);
  const [sesionesPorEjercicio, setSesionesPorEjercicio] = useState<Record<string, string[]>>({});

  useEffect(() => {
    const supabase = createClient();
    if (!alumnoId || !supabase) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sin Supabase o sin alumno no hay nada que cargar
      setCargando(false);
      return;
    }
    let vigente = true;
    setCargando(true);
    setErrorCarga(false);
    setMensajes([]);

    listarMensajes(supabase, { alumnoId, como: lado, diaId })
      .then((m) => vigente && setMensajes(m))
      .catch(() => vigente && setErrorCarga(true))
      .finally(() => vigente && setCargando(false));

    function cargarSugerencias() {
      if (!supabase || !alumnoId || lado !== "alumno") return;
      consultarSugerenciasDePeso(supabase, alumnoId)
        .then(({ sugerencias: s, sesionesPorEjercicio: p }) => {
          if (!vigente) return;
          setSugerencias(s);
          setSesionesPorEjercicio(p);
        })
        .catch(() => {});
    }
    cargarSugerencias();

    const fuente: Escuchar = usarCanalDelAlumno
      ? escucharDelAlumno
      : (m) => suscribirConversacion(supabase, alumnoId, m);
    const soltar = fuente({
      alInsertar: (evento) => {
        if (evento.conPeso) cargarSugerencias();
        if (evento.diaId !== diaId || !supabase) return;
        listarMensajes(supabase, { alumnoId, como: lado, ids: [evento.id] })
          .then((nuevos) => vigente && setMensajes((actual) => unirMensajes(actual, nuevos)))
          .catch(() => {});
      },
    });

    return () => {
      vigente = false;
      soltar();
    };
  }, [diaId, alumnoId, lado, usarCanalDelAlumno, escucharDelAlumno]);

  const agregar = useCallback((mensaje: MensajeConversacion) => {
    setMensajes((actual) => unirMensajes(actual, [mensaje]));
  }, []);

  // `nombresAncla` se arma de nuevo en cada render del padre: se compara por contenido.
  const claveNombres = JSON.stringify(nombresAncla);
  const nombreDeAncla = useCallback(
    (a: { rutinaEjercicioId?: string | null; rutinaBloqueId?: string | null }) =>
      (a.rutinaEjercicioId && nombresAncla[a.rutinaEjercicioId]) ||
      (a.rutinaBloqueId && nombresAncla[a.rutinaBloqueId]) ||
      null,
    // eslint-disable-next-line react-hooks/exhaustive-deps -- los nombres entran por `claveNombres`
    [claveNombres],
  );

  const abrirHilo = useCallback(
    (ancla: AnclaFiltro) => {
      if (lado !== "alumno") return;
      abrirConversacion({ diaId, ...ancla, nombre: nombreDeAncla(ancla) });
    },
    [lado, abrirConversacion, diaId, nombreDeAncla],
  );

  const pesoSugeridoPara = useCallback(
    (ejercicioId: string) => pesoSugeridoVigente(sugerencias, ejercicioId, sesionesPorEjercicio[ejercicioId] ?? []),
    [sugerencias, sesionesPorEjercicio],
  );

  const anclasSinLeer = useMemo(
    () => (lado === "alumno" ? calcularAnclasSinLeer(mensajes, leidaAlumnoAt) : VACIO),
    [lado, mensajes, leidaAlumnoAt],
  );

  const valor = useMemo<Contexto | null>(
    () =>
      alumnoId
        ? {
            diaId,
            alumnoId,
            lado,
            cargando,
            errorCarga,
            mensajes,
            agregar,
            abrirHilo,
            pesoSugeridoPara,
            anclasSinLeer,
            nombreDeAncla,
          }
        : null,
    [diaId, alumnoId, lado, cargando, errorCarga, mensajes, agregar, abrirHilo, pesoSugeridoPara, anclasSinLeer, nombreDeAncla],
  );

  return <ContextoMensajes value={valor}>{children}</ContextoMensajes>;
}

/** Los mensajes del día, o null si no hay proveedor (vista previa del profe, otras pantallas). */
export function useMensajesDelDia(): Contexto | null {
  return useContext(ContextoMensajes);
}
```

Revisar `AvisoDelProfe.tsx`: su JSDoc dice "abre el hilo del día filtrado"; cambiarlo a "abre la conversación con ese ejercicio elegido". La API (`estado.abrirHilo(ancla)`, `estado.anclasSinLeer`, `estado.pesoSugeridoPara`) no cambia. Su `texto` pasa a ser `ultimo?.texto ?? ""` (ya es así; `texto` ahora puede ser null).

- [ ] **Step 5: Layouts**

`app/entrenamientos/layout.tsx`: reemplazar el import `consultarDiasSinLeerAlumno` y la función `obtenerDiasSinLeer` por `import { obtenerConversacionDelAlumno } from "@/lib/conversaciones-server";`; el proveedor viejo por `ProveedorConversacionAlumno`; y:

```tsx
  // La cabecera de la conversación: el puntito del sobre arranca bien desde el servidor.
  const conversacion = await obtenerConversacionDelAlumno(alumno.id);

  return (
    <MotionProvider>
      <ProveedorConversacionAlumno alumnoId={alumno.id} conversacionInicial={conversacion}>
```
(cerrando con `</ProveedorConversacionAlumno>` donde estaba el viejo).

`app/nutricion/layout.tsx`: lo mismo (hoy no tiene proveedor): `const conversacion = await obtenerConversacionDelAlumno(alumno.id);` y envolver el `<div className="flex w-full flex-1 …">` con `<ProveedorConversacionAlumno alumnoId={alumno.id} conversacionInicial={conversacion}>`.

- [ ] **Step 6: El sobre en el dock y en la barra lateral (`NavEntrenamientos.tsx`)**

1. Imports: cambiar `useConversacionesAlumno` de `ProveedorConversacionesAlumno` por `useConversacionAlumno` de `@/components/conversacion/ProveedorConversacionAlumno`; sumar `Mail` a los íconos de `lucide-react`.
2. En `ItemsNav`: borrar `const { diasSinLeer } = useConversacionesAlumno();` y el puntito dentro del link "Entrenamiento". Agregar `const conversacion = useConversacionAlumno();` y, dentro de `{mostrarNavPrincipal && (<> <RotuloGrupo>Secciones</RotuloGrupo>`, justo antes del link a `/entrenamientos`:

```tsx
          {/* Una acción, no una ruta: abre la conversación en un modal desde cualquier página. */}
          {conversacion.disponible && (
            <button
              type="button"
              onClick={() => {
                onNavegar();
                conversacion.abrir();
              }}
              aria-haspopup="dialog"
              className={ITEM_CLASE(conversacion.abierta, tema)}
            >
              <ContenidoItem icono={Mail} activo={conversacion.abierta} tema={tema}>
                Conversación con el profe
                {conversacion.sinLeer && (
                  <span
                    role="img"
                    aria-label="Respuesta nueva del profe"
                    className="ml-2 inline-block h-2 w-2 rounded-full bg-blue-light align-middle"
                  />
                )}
              </ContenidoItem>
            </button>
          )}
```
3. En `NavegacionInferior`: borrar `const { diasSinLeer } = useConversacionesAlumno();` y el puntito de `item.href === "/entrenamientos"`. Agregar `const conversacion = useConversacionAlumno();` y, como PRIMER hijo del `<div className="sticky order-last …">` (antes del `<nav>`), la píldora gemela de la del menú:

```tsx
      {/* El sobre: a la izquierda del dock, gemelo del botón del menú. Abre la conversación con el profe. */}
      {conversacion.disponible && (
        <div className={`mobile-glass-dock mobile-glass-dock-circulo flex items-center p-1 ${dockTema}`}>
          <div
            data-active={conversacion.abierta ? "true" : "false"}
            className={`glass-button-wrap mobile-nav-glass-wrap rounded-full ${wrapMenu}`}
          >
            <button
              type="button"
              onClick={() => conversacion.abrir()}
              aria-haspopup="dialog"
              aria-label={
                conversacion.sinLeer ? "Conversación con el profe: respuesta nueva" : "Conversación con el profe"
              }
              className={`glass-button mobile-nav-glass-button group ${variante} flex h-[48px] w-[48px] items-center justify-center focus-visible:outline-none focus-visible:ring-2 ${anillo} ${
                conversacion.abierta ? "text-ink" : "text-muted"
              }`}
            >
              <span className="glass-button-text flex items-center justify-center">
                <span className="relative inline-flex">
                  <Mail className="h-5 w-5 transition-transform duration-150 group-active:scale-95" />
                  {conversacion.sinLeer && (
                    <span
                      aria-hidden="true"
                      className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-blue-light ring-2 ring-night"
                    />
                  )}
                </span>
              </span>
            </button>
            <span aria-hidden="true" className="glass-button-shadow rounded-full" />
          </div>
        </div>
      )}
```

- [ ] **Step 7: Pantalla del día (`EntrenamientoDashboard.tsx`)**

- Borrar los imports de `ConversacionDelDia` y `useConversacionesAlumno`, la línea `const { diasSinLeer } = useConversacionesAlumno();` y el bloque `{diasSinLeer.has(dia.id) && (…)}` del botón de cada día (línea ~235).
- Borrar el bloque `{alumnoId && (<div className="mt-4"><ConversacionDelDia … /></div>)}` con su comentario.
- Actualizar el comentario de `ProveedorMensajesDia`: `{/* Los mensajes del día (renglón "Rami: …" de cada ejercicio). La conversación completa está en el sobre. */}`.
- `nombreAlumno` queda sin uso en el componente: si `tsc`/eslint lo marcan, dejar la prop (la usa `app/dev-reel`, fuera de git) y no desestructurarla.

- [ ] **Step 8: Tarjeta del Inicio**

`components/inicio/AvisosDelProfe.tsx` entero:

```tsx
"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircleHeart } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { consultarConversacion, suscribirConversacion } from "@/lib/conversaciones-datos";
import { textoDelAviso } from "@/lib/avisos-profe";
import { tieneSinLeer, type Conversacion } from "@/lib/conversaciones";
import { CAJA_TARJETA } from "./TarjetaInicio";

/**
 * Una tarjeta arriba de las secciones del Inicio cuando el profe escribió algo
 * que el alumno todavía no vio. Lleva a la conversación (`?conversacion=1`
 * abre el modal). El Inicio está fuera de los layouts del alumno, así que no
 * tiene el proveedor: escucha por su cuenta (solo la cabecera).
 */
export function AvisosDelProfe({
  alumnoId,
  conversacionInicial,
  nombreProfe = null,
}: {
  alumnoId: string;
  conversacionInicial: Conversacion | null;
  /** El responsable del alumno, si ya se conoce; si no, "Tu profe". */
  nombreProfe?: string | null;
}) {
  const [conversacion, setConversacion] = useState<Conversacion | null>(conversacionInicial);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    const soltar = suscribirConversacion(supabase, alumnoId, {
      alActualizar: (c) => vigente && setConversacion(c),
    });
    function alVolver() {
      if (document.visibilityState !== "visible" || !supabase) return;
      consultarConversacion(supabase, alumnoId)
        .then((c) => vigente && setConversacion(c))
        .catch(() => {});
    }
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vigente = false;
      soltar();
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [alumnoId]);

  if (!conversacion || !tieneSinLeer(conversacion, "alumno")) return null;

  return (
    <section aria-label="Conversación con el profe" className="flex flex-col gap-3">
      <Link
        href="/entrenamientos?conversacion=1"
        prefetch={false}
        className={`${CAJA_TARJETA} flex-row items-center gap-4 hover:-translate-y-0.5 hover:border-blue-light/45 active:translate-y-0 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-blue-light`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(120%_140%_at_0%_0%,rgb(201_23_37_/_26%),transparent_62%)]"
        />
        <span className="glow-blue relative flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
          <MessageCircleHeart className="h-5 w-5" />
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-blue-light ring-2 ring-surface"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-blue-light">
            Conversación con el profe
          </span>
          <span className="text-base font-extrabold leading-tight text-ink">{textoDelAviso(nombreProfe)}</span>
        </span>
        <ArrowRight className="h-5 w-5 shrink-0 text-blue-light transition-transform group-hover:translate-x-0.5" />
      </Link>
    </section>
  );
}
```

En `app/page.tsx`: `LecturaInicio` pasa a `{ estado; alumnoId: string | null; conversacion: Conversacion | null }`; los dos `avisos: []` pasan a `conversacion: null`; la consulta pasa a `const conversacion = await consultarConversacion(supabase, user.id).catch(() => null);`; el import `consultarAvisosDelProfe` → `consultarConversacion`, y `AvisoProfe` → `type Conversacion` de `@/lib/conversaciones`; el render: `<AvisosDelProfe alumnoId={alumnoId} conversacionInicial={conversacion} />`.

- [ ] **Step 9: Borrar lo que quedó sin uso**

```bash
git rm components/conversacion/ProveedorConversacionesAlumno.tsx components/conversacion/ConversacionDelDia.tsx
```
Run: `grep -rn "ProveedorConversacionesAlumno\|ConversacionDelDia\|useConversacionesAlumno\|diasSinLeer\|ID_HILO_DEL_DIA\|consultarAvisosDelProfe\|consultarDiasSinLeerAlumno" app components lib`
Expected: sin resultados.

- [ ] **Step 10: Tipos**

Run: `npx tsc --noEmit -p . 2>&1 | grep -v "app/admin\|components/admin\|RespuestaPorEjercicio" ; echo listo`
Expected: sin errores fuera del lado del profe (Task 7).

- [ ] **Step 11: Commit**

```bash
git add -A components/conversacion components/inicio lib/conversaciones-server.ts app/entrenamientos app/nutricion/layout.tsx app/page.tsx
git commit -m "Alumno: conversacion unica en un modal desde el sobre del dock y la barra lateral"
```

---

### Task 7: Lado del profe — bandeja `/admin/conversaciones` y adaptaciones

**Files:**
- Create: `app/admin/conversaciones/page.tsx`, `app/admin/conversaciones/BandejaConversaciones.tsx`
- Modify: `components/admin/NavegacionAdmin.tsx` (ítem nuevo)
- Modify: `components/admin/BotonNotificaciones.tsx` (no se muestra en la bandeja)
- Modify: `app/admin/entrenamientos/alumnos/[id]/ControlDia.tsx`
- Modify: `components/conversacion/RespuestaPorEjercicio.tsx`
- Modify: `components/admin/RespuestaInline.tsx`, `components/admin/RenglonNotificacion.tsx`
- Modify: `app/admin/comentarios/ListaComentarios.tsx`, `app/admin/comentarios/page.tsx`

**Interfaces:**
- Consumes: Tasks 3–5.
- Produces: la ruta `/admin/conversaciones?alumno=<id>` (la usan la notificación `mensaje_alumno` y `ControlDia`).

- [ ] **Step 1: Leer la guía de la versión de Next del repo**

Run: `ls node_modules/next/dist/docs/ && grep -ril "searchParams" node_modules/next/dist/docs | head`
Confirmar cómo recibe `searchParams` una página (en las versiones recientes es una `Promise`) y si `window.history.pushState` se integra con el router. Ajustar los pasos 2–3 si la guía dice otra cosa.

- [ ] **Step 2: `app/admin/conversaciones/page.tsx`**

```tsx
import { redirect } from "next/navigation";
import { getAdminActual } from "@/lib/admin-auth";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { consultarBandeja } from "@/lib/conversaciones-datos";
import { EncabezadoAdmin } from "@/components/admin/EncabezadoAdmin";
import { BandejaConversaciones, type AlumnoElegido } from "./BandejaConversaciones";

export const metadata = { title: "Conversaciones" };

/**
 * La bandeja del profe: una conversación por alumno, por actividad reciente.
 * `?alumno=<id>` abre una (viene de la notificación o de la ficha del alumno,
 * aunque todavía no tenga mensajes). La bandeja se lee con la sesión del admin
 * (solo sus alumnos); el nombre del alumno pedido, con la clave de servicio,
 * para poder decir "es entre X y su responsable" si no es suyo.
 */
export default async function ConversacionesPage({
  searchParams,
}: {
  searchParams: Promise<{ alumno?: string }>;
}) {
  const admin = await getAdminActual();
  if (!admin) redirect("/admin/login");
  const { alumno: alumnoPedido } = await searchParams;

  const supabase = await createClient();
  const bandeja = supabase ? await consultarBandeja(supabase).catch(() => null) : null;

  let elegido: AlumnoElegido | null = null;
  if (alumnoPedido && supabaseAdmin) {
    const { data } = await supabaseAdmin
      .from("alumnos")
      .select("id, nombre, owner_admin_id")
      .eq("id", alumnoPedido)
      .maybeSingle();
    if (data) {
      let responsable: string | null = null;
      if (data.owner_admin_id && data.owner_admin_id !== admin.id) {
        const { data: otro } = await supabaseAdmin.from("admins").select("nombre").eq("id", data.owner_admin_id).maybeSingle();
        responsable = otro?.nombre ?? null;
      }
      elegido = { id: data.id, nombre: data.nombre, esMio: data.owner_admin_id === admin.id, responsable };
    }
  }

  return (
    <main className="w-full flex-1 px-4 py-8 sm:py-12 lg:px-6">
      <div className="flex flex-col gap-6">
        <EncabezadoAdmin
          eyebrow="Gestión"
          titulo="Conversaciones"
          descripcion="Una conversación por alumno, con sus mensajes y los comentarios que deja en los entrenamientos. Las más recientes arriba."
        />
        <BandejaConversaciones inicial={bandeja} elegidoInicial={elegido} />
      </div>
    </main>
  );
}
```

- [ ] **Step 3: `app/admin/conversaciones/BandejaConversaciones.tsx`**

```tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, MessagesSquare } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { consultarBandeja, suscribirBandeja } from "@/lib/conversaciones-datos";
import { CONVERSACIONES_POR_PAGINA, type ItemBandeja } from "@/lib/conversaciones";
import { etiquetaOrigen, resumenUltimo } from "@/lib/conversacion-vista";
import { momentoRelativo } from "@/lib/fecha";
import { Chat } from "@/components/conversacion/Chat";

export type AlumnoElegido = { id: string; nombre: string; esMio: boolean; responsable: string | null };

/** Varios cambios seguidos (una sesión con comentarios) se reflejan con un solo pedido. */
const MS_AGRUPAR = 400;

function unirBandeja(actual: ItemBandeja[], nuevos: ItemBandeja[]): ItemBandeja[] {
  const porAlumno = new Map(actual.map((i) => [i.alumnoId, i]));
  for (const i of nuevos) porAlumno.set(i.alumnoId, i);
  return [...porAlumno.values()].sort(
    (a, b) => b.ultimoMensajeAt.localeCompare(a.ultimoMensajeAt) || (a.alumnoId < b.alumnoId ? 1 : -1),
  );
}

function iniciales(nombre: string): string {
  return nombre
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Lista de conversaciones (por actividad, en vivo) y la conversación elegida.
 * En desktop, lado a lado; en mobile, primero la lista y después la
 * conversación con "Volver". La elegida va en la URL (`?alumno=`) sin recargar.
 */
export function BandejaConversaciones({
  inicial,
  elegidoInicial,
}: {
  inicial: ItemBandeja[] | null;
  elegidoInicial: AlumnoElegido | null;
}) {
  const [items, setItems] = useState<ItemBandeja[]>(inicial ?? []);
  const [errorCarga] = useState(inicial === null);
  const [hayMas, setHayMas] = useState((inicial?.length ?? 0) >= CONVERSACIONES_POR_PAGINA);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [elegido, setElegido] = useState<AlumnoElegido | null>(elegidoInicial);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  // En vivo: cualquier cambio en las conversaciones de mis alumnos → la primera página otra vez.
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    const soltar = suscribirBandeja(supabase, () => {
      if (temporizador.current) return;
      temporizador.current = setTimeout(() => {
        temporizador.current = null;
        consultarBandeja(supabase)
          .then((nuevos) => vigente && setItems((actual) => unirBandeja(actual, nuevos)))
          .catch(() => {});
      }, MS_AGRUPAR);
    });
    return () => {
      vigente = false;
      if (temporizador.current) clearTimeout(temporizador.current);
      soltar();
    };
  }, []);

  // Atrás/adelante del navegador mueve la elegida.
  useEffect(() => {
    function alVolverAtras() {
      const id = new URL(window.location.href).searchParams.get("alumno");
      if (!id) return setElegido(null);
      const item = items.find((i) => i.alumnoId === id);
      if (item) setElegido({ id, nombre: item.nombre, esMio: true, responsable: null });
    }
    window.addEventListener("popstate", alVolverAtras);
    return () => window.removeEventListener("popstate", alVolverAtras);
  }, [items]);

  function elegir(item: ItemBandeja) {
    setElegido({ id: item.alumnoId, nombre: item.nombre, esMio: true, responsable: null });
    window.history.pushState(null, "", `/admin/conversaciones?alumno=${encodeURIComponent(item.alumnoId)}`);
  }

  function volver() {
    setElegido(null);
    window.history.pushState(null, "", "/admin/conversaciones");
  }

  async function cargarMas() {
    const supabase = createClient();
    const ultimo = items.at(-1);
    if (!supabase || !ultimo || cargandoMas) return;
    setCargandoMas(true);
    try {
      const mas = await consultarBandeja(supabase, { ultimoMensajeAt: ultimo.ultimoMensajeAt, alumnoId: ultimo.alumnoId });
      setItems((actual) => unirBandeja(actual, mas));
      setHayMas(mas.length >= CONVERSACIONES_POR_PAGINA);
    } finally {
      setCargandoMas(false);
    }
  }

  // Abierta y leída: su contador baja a 0 sin esperar a Realtime.
  const alLeer = useCallback(() => {
    if (!elegido) return;
    setItems((actual) => actual.map((i) => (i.alumnoId === elegido.id ? { ...i, sinLeer: 0 } : i)));
  }, [elegido]);

  return (
    <div className="flex h-[calc(100dvh-14rem)] min-h-[28rem] overflow-hidden rounded-lg border border-surface-high bg-surface lg:h-[calc(100dvh-13rem)]">
      <nav
        aria-label="Conversaciones"
        className={`scroll-blue w-full shrink-0 overflow-y-auto border-surface-high lg:block lg:w-80 lg:border-r ${
          elegido ? "hidden" : "block"
        }`}
      >
        {errorCarga ? (
          <p className="p-5 text-center text-sm text-danger">No se pudieron cargar las conversaciones. Probá recargar.</p>
        ) : items.length === 0 ? (
          <p className="p-5 text-center text-sm text-muted">
            Todavía no hay conversaciones. Cuando un alumno te escriba o comente un entrenamiento, aparece acá.
          </p>
        ) : (
          <ul className="flex flex-col">
            {items.map((item) => {
              const activo = elegido?.id === item.alumnoId;
              const etiqueta = item.ultimo ? etiquetaOrigen(item.ultimo) : null;
              return (
                <li key={item.alumnoId}>
                  <button
                    type="button"
                    onClick={() => elegir(item)}
                    aria-current={activo ? "true" : undefined}
                    className={`flex w-full items-center gap-3 border-b border-surface-high px-4 py-3 text-left transition-colors hover:bg-surface-high/60 ${
                      activo ? "bg-surface-high" : ""
                    }`}
                  >
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-blue/20 text-sm font-bold text-ink">
                      {iniciales(item.nombre)}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center justify-between gap-2">
                        <span className={`truncate text-sm ${item.sinLeer > 0 ? "font-extrabold text-ink" : "font-bold text-body"}`}>
                          {item.nombre}
                        </span>
                        <span className="shrink-0 text-[0.7rem] text-muted" suppressHydrationWarning>
                          {momentoRelativo(item.ultimoMensajeAt)}
                        </span>
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-muted">
                          {etiqueta && <span className="font-bold text-blue-light/80">{etiqueta} · </span>}
                          {item.ultimo?.autor === "profe" ? "Vos: " : ""}
                          {resumenUltimo(item.ultimo)}
                        </span>
                        {item.sinLeer > 0 && (
                          <span
                            aria-label={`${item.sinLeer} sin leer`}
                            className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-blue px-1.5 text-[0.7rem] font-bold tabular-nums text-ink"
                          >
                            {item.sinLeer > 99 ? "99+" : item.sinLeer}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {hayMas && (
          <button
            type="button"
            onClick={() => void cargarMas()}
            className="flex w-full items-center justify-center gap-2 py-3 text-xs font-bold text-blue-light hover:underline"
          >
            {cargandoMas && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Ver más conversaciones
          </button>
        )}
      </nav>

      <section className={`min-w-0 flex-1 flex-col ${elegido ? "flex" : "hidden lg:flex"}`}>
        {elegido ? (
          <>
            <header className="flex shrink-0 items-center gap-2 border-b border-surface-high px-3 py-2.5">
              <button
                type="button"
                onClick={volver}
                aria-label="Volver a las conversaciones"
                className="flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-surface-high lg:hidden"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <h2 className="truncate text-sm font-bold text-ink">{elegido.nombre}</h2>
            </header>
            {elegido.esMio ? (
              <Chat key={elegido.id} alumnoId={elegido.id} lado="profe" nombreOtro={elegido.nombre} conFrases alLeer={alLeer} className="flex-1" />
            ) : (
              <p className="p-5 text-sm text-muted">
                La conversación es entre {elegido.nombre} y su responsable
                {elegido.responsable ? ` (${elegido.responsable})` : ""}.
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted">
            <MessagesSquare className="h-8 w-8 text-blue-light/60" />
            Elegí un alumno para ver la conversación.
          </div>
        )}
      </section>
    </div>
  );
}
```

- [ ] **Step 4: Navegación y botón verde**

`components/admin/NavegacionAdmin.tsx`: importar `MessagesSquare` y agregar, justo antes del ítem de Comentarios (línea ~55):

```ts
      { href: "/admin/conversaciones", etiqueta: "Conversaciones", icono: MessagesSquare },
```

`components/admin/BotonNotificaciones.tsx`: importar `usePathname` de `next/navigation` y, al principio del componente (después de los hooks existentes, antes del `return`):

```ts
  const pathname = usePathname();
  // En la bandeja taparía el botón de enviar, y lo que avisa ya está a la vista.
  if (pathname.startsWith("/admin/conversaciones")) return null;
```
(si `useState`/`useNotificaciones` van antes, dejarlos antes: los hooks no pueden quedar después de un `return`.)

- [ ] **Step 5: Ficha del alumno (`ControlDia.tsx`)**

Reemplazar el `<ConversacionDelDia … />` del bloque `conversacion.responsable.esElQueMira ? (…)` por:

```tsx
          <Link
            href={`/admin/conversaciones?alumno=${encodeURIComponent(conversacion.alumnoId)}`}
            prefetch={false}
            className="flex items-center justify-center gap-2 rounded-lg border border-surface-high bg-surface p-4 text-sm font-bold text-blue-light transition-colors hover:border-blue-light"
          >
            <MessageCircleHeart className="h-4 w-4" />
            Abrir la conversación con {conversacion.nombreAlumno}
          </Link>
```
Borrar el import de `ConversacionDelDia`; sumar `Link` de `next/link` (si no está) y `MessageCircleHeart` de `lucide-react`. Cambiar el texto del caso "no es el que mira" a: `La conversación es entre {nombre} y su responsable…` (ya dice eso). Actualizar el comentario del final: "los mensajes del día se cargan una vez y los comparten las respuestas por ejercicio".

- [ ] **Step 6: `RespuestaPorEjercicio.tsx`**

- El envío pasa a:

```ts
      const nuevo = await enviarMensaje(supabase, {
        id: crypto.randomUUID(),
        alumnoId: estado.alumnoId,
        como: "profe",
        texto: limpio,
        diaId: estado.diaId,
        ...ancla,
        ...(pesoLeido !== null ? { pesoSugerido: pesoLeido } : {}),
      });
```
- En la lista de anclados: `{m.texto ?? (m.origen !== "mensaje" ? "Comentario no disponible" : "")}`, y si `m.origen !== "mensaje"` anteponer `<span className="text-muted">(comentario) </span>`; si `m.archivado`, `<span className="text-muted">(de un entrenamiento reabierto) </span>`.
- Borrar `ancla` sin día: `const ancla = { rutinaEjercicioId, rutinaBloqueId };` queda igual.

- [ ] **Step 7: Responder desde las notificaciones y "Sin responder" por alumno**

`components/admin/RespuestaInline.tsx`: props `{ alumnoId: string; diaId: string | null; nombreAlumno; onEnviado; onCancelar }`; el envío:

```ts
      await enviarMensaje(supabase, {
        id: crypto.randomUUID(),
        alumnoId,
        como: "profe",
        texto: limpio,
        ...(diaId ? { diaId } : {}),
      });
```
y el JSDoc: "Va a la conversación del alumno, con el día de contexto si la notificación lo tiene."

`components/admin/RenglonNotificacion.tsx` (línea ~108): `{respondiendo && n.alumnoId && (… <RespuestaInline alumnoId={n.alumnoId} diaId={n.datos.diaId} … />)}`.

`app/admin/comentarios/ListaComentarios.tsx`:
- imports: `conversacionesPorAlumno` y `esSinResponder` de `@/lib/sin-responder` (sale `mapearConversacionesPorDia`).
- borrar `ahoraAlAbrir`.
- `sinResponderIds`: `const porAlumno = conversacionesPorAlumno(conversaciones ?? [], respondidosAca);` y `esSinResponder(n, porAlumno)`.
- `onRespondido`: `if (n.alumnoId) setRespondidosAca((actual) => ({ ...actual, [n.alumnoId as string]: new Date().toISOString() }));`
- JSDoc de la prop `conversaciones`: "Las conversaciones de los alumnos del historial; null = no se pudieron cargar".

`app/admin/comentarios/page.tsx`: descripción → `"Los comentarios que te dejaron tus alumnos al terminar un entrenamiento y sus mensajes, leídos o no. Contestá desde acá; la conversación completa de cada alumno está en Conversaciones."`

- [ ] **Step 8: Tipos y lint de todo el repo**

Run: `npx tsc --noEmit -p . && npm run lint`
Expected: sin errores nuevos. (El memory del proyecto registra lint preexistente: comparar contra `git stash`/`origin/main` si aparece algo fuera de lo tocado.)

- [ ] **Step 9: Commit**

```bash
git add -A app/admin components/admin components/conversacion/RespuestaPorEjercicio.tsx
git commit -m "Profe: bandeja de conversaciones por alumno, en vivo, y respuestas desde notificaciones a la conversacion"
```

---

### Task 8: Versión, verificación completa y revisión

**Files:**
- Modify: `lib/version.ts` (`VERSION_APP = "2.27"`)

- [ ] **Step 1: Versión**

`lib/version.ts`: `export const VERSION_APP = "2.27";`

- [ ] **Step 2: Suite, tipos, lint y build**

Run: `npm test && npx tsc --noEmit -p . && npm run lint && npm run build`
Expected: todo en verde. Copiar el resumen de cada uno para el informe al usuario.

- [ ] **Step 3: Restos del modelo viejo**

Run: `grep -rn "DIAS_DE_VIGENCIA\|mapearConversacionesPorDia\|consultarConversacionDelDia\|consultarConversacionesDeDias\|crearMensajesDeSesion\|marcarConversacionLeida\|vence\b\|Se borra sola" app components lib`
Expected: sin resultados (salvo comentarios históricos en specs).

- [ ] **Step 4: Revisión del branch entero**

Usar `superpowers:requesting-code-review` sobre `origin/main..HEAD` con foco en: la migración (integridad, idempotencia, RLS, `security definer` con `search_path`), las cascadas/triggers, el envío optimista y el scroll. Aplicar lo que corresponda y volver a correr el Step 2.

- [ ] **Step 5: Commit**

```bash
git add lib/version.ts
git commit -m "Version 2.27: conversacion unica por alumno"
```

- [ ] **Step 6: Informe al usuario y pedido de autorización (PARAR acá)**

Mostrarle:
1. Resultado de la prueba en seco (Task 2 Step 2): `TODAS LAS PRUEBAS PASARON` y los conteos (conversaciones antes/después, mensajes, importados, copias convertidas, sin leer de cada lado).
2. Resultado de `npm test`, `tsc`, `lint`, `build`.
3. Lo que hará la migración en producción y que el código viejo (el de producción) sigue funcionando con ella aplicada.
4. Preguntar: **¿aplico la migración en producción?** No seguir sin un sí explícito.

---

### Task 9: Aplicar (solo con autorización), probar en vivo y entregar

- [ ] **Step 1: Aplicar la migración**

Con `mcp__supabase__apply_migration`, nombre `conversacion_unica_por_alumno`, contenido = el archivo de la Task 1. Después:

```sql
select
  (select count(*) from public.conversaciones) as conversaciones,
  (select count(*) from (select alumno_id from public.conversaciones group by 1 having count(*) > 1) x) as duplicadas,
  (select count(*) from public.conversacion_mensajes where not importado) as mensajes,
  (select count(*) from public.conversacion_mensajes where importado) as importados,
  (select count(*) from cron.job where jobname = 'limpiar-conversaciones-vencidas') as cron_viejo;
```
Expected: los números de la prueba en seco, `duplicadas = 0`, `cron_viejo = 0`.

- [ ] **Step 2: Transición real (producción todavía con el código viejo)**

Con las cuentas de prueba del memory ("Alumno de Prueba" con `es_prueba=false` y responsable "Admin de prueba (Claude)" mientras dura la prueba; restaurar al final), en la app de producción (código viejo): mandar un mensaje desde un ejercicio y terminar un día con comentarios. Verificar por SQL: un solo mensaje, en la conversación única, sin copias del comentario.

- [ ] **Step 3: Prueba de punta a punta del código nuevo (local, `npm run dev`)**

Con Playwright (en `brag-output/work/node_modules`, `NODE_PATH`) y login por magic link como en `brag-output/work/login.mjs`, en 390 px y en desktop:
- el sobre aparece a la izquierda del dock y en la barra lateral; abre el modal; Escape y la X lo cierran;
- el alumno manda un mensaje → aparece en la bandeja del profe arriba de todo, con contador, sin recargar;
- el profe responde citándolo → el alumno lo ve en vivo con la cita, el puntito del sobre se prende y se apaga al abrir;
- "visto": ✓ pasa a ✓✓ cuando el otro abre;
- el alumno termina un día con comentario general y de ejercicio → aparecen en la conversación con sus rótulos, y en la pantalla del día siguen sus comentarios;
- "Responder" desde un ejercicio abre el modal con "Sobre: …";
- con 45+ mensajes: abre en lo último, al subir carga lo anterior sin saltar;
- reabrir el día desde el admin → el comentario queda plegado como "de un entrenamiento reabierto".
Restaurar las cuentas de prueba y borrar lo que se creó para la prueba.

- [ ] **Step 4: Memoria del proyecto**

Actualizar `project_conversacion_profe.md` (modelo nuevo, migración aplicada, envoltorios pendientes de borrar) y el índice `MEMORY.md`.

- [ ] **Step 5: Entrega**

Usar `superpowers:finishing-a-development-branch`. Push (por SSH, ver memory) y merge **solo** si el usuario lo pide. Recordar la migración de limpieza pendiente (borrar envoltorios, `conversaciones.dia_id`, `conversacion_verificar_acceso`) para dentro de 1–2 semanas.
