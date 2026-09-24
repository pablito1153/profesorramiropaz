# Fotos de progreso — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que el alumno suba, vea, borre y compare fotos de progreso (frente/perfil/espalda por fecha) desde Historial, con una guía ilustrada, y que el profe las vea en la ficha del alumno.

**Architecture:** Tabla `progreso_fotos` con RLS + bucket privado `progreso-fotos` sin policies, tocado sólo por el servidor con la service role después de verificar la sesión (patrón de `antropometria-resultados`). Lógica pura (agrupar tomas, validar fecha/pose, firma WebP) en `lib/fotos-progreso.ts` con tests; acceso a datos en `lib/fotos-progreso-server.ts`; UI compartida en `components/progreso/`.

**Tech Stack:** Next.js 16 (App Router, Server Actions con límite de 3 MB), React 19, Tailwind v4, Supabase (Postgres + Storage), Vitest.

**Spec:** `docs/superpowers/specs/2026-09-23-fotos-de-progreso-design.md`

## Global Constraints

- Poses exactas: `frente`, `perfil`, `espalda`. Una foto por pose por día y alumno.
- Bucket privado `progreso-fotos`, sólo `image/webp`, 2 MB, sin policies en `storage.objects`.
- URLs firmadas de 1 hora.
- Fecha `YYYY-MM-DD`, nunca futura respecto de hoy en Argentina.
- `.env.local` apunta a producción: la migración se prueba en un bloque que termina en `raise` (rollback) y se aplica con OK del usuario.
- Copy neutro, sin juicios sobre el cuerpo (memoria `feedback_tono_salud`). Encabezados centrados en mobile, a la izquierda desde `lg`.

## Review Focus

1. Alumno A intenta leer/borrar filas de B por la API directa → RLS lo impide. (Task 1, prueba SQL)
2. Subir la misma pose dos veces el mismo día → queda una sola fila y el archivo viejo se borra. (Task 3)
3. Fecha futura o mal formada enviada a mano → rechazada en el servidor. (Task 2, test)
4. Archivo que no es WebP renombrado a .webp → rechazado por firma. (Task 2, test)
5. Alumno dado de baja (`activo = false`) → no puede subir. (Task 3)

---

### Task 1: Migración (tabla + RLS + bucket)

**Files:** Create `supabase/migrations/<version>_crear_progreso_fotos.sql`

- [ ] Tabla, índice `(alumno_id, fecha desc)`, RLS (4 policies: alumno select/insert/delete propias, admin select), bucket.
- [ ] Probar en un `do $$ … raise exception` con dos alumnos reales simulados por `request.jwt.claims`: A inserta, B no ve la fila de A, B no puede borrarla, un admin la ve, duplicado `(alumno, fecha, pose)` falla. Confirmar después que no quedó nada.
- [ ] Pedir OK y aplicar; renombrar el archivo con la versión remota.

### Task 2: `lib/fotos-progreso.ts` (puro) + tests

**Produces:**
- `type Pose = "frente" | "perfil" | "espalda"`; `const POSES: { pose: Pose; etiqueta: string }[]`; `esPose(v: unknown): v is Pose`
- `type FotoProgreso = { id: string; fecha: string; pose: Pose; url: string | null }`
- `type TomaProgreso = { fecha: string; fotos: Partial<Record<Pose, FotoProgreso>> }`
- `agruparTomas(fotos: FotoProgreso[]): TomaProgreso[]` — más reciente primero
- `validarFechaToma(fecha: string, hoy: string): string | null` — mensaje de error o null
- `esWebp(bytes: Uint8Array): boolean` — firma `RIFF....WEBP`
- `fechaTomaLegible(fecha: string): string` — "23 de septiembre de 2026"

- [ ] Tests primero (agrupar/ordenar, fecha futura/mal formada/válida, firma WebP válida e inválida, pose), verlos fallar, implementar, verlos pasar.

### Task 3: Servidor

**Files:** Create `lib/fotos-progreso-server.ts`, `app/entrenamientos/historial/actions.ts`

- [ ] `listarFotosProgreso(alumnoId): Promise<FotoProgreso[]>` con `supabaseAdmin` + `createSignedUrls` en una sola llamada.
- [ ] `subirFotoProgresoAction(formData)`: alumno activo, pose, fecha (`validarFechaToma` contra `hoyArgentina`), archivo ≤ 2 MB con firma WebP; sube, upsert por `(alumno_id, fecha, pose)` con `onConflict: "alumno_id,fecha,pose"`; si reemplazó, borra el archivo viejo; si la fila falla, borra el nuevo. `revalidatePath("/entrenamientos/historial")`. Devuelve `{ ok: true, foto } | { ok: false, error }`.
- [ ] `eliminarFotoProgresoAction(id)`: sólo filas del alumno logueado; borra fila y archivo.

### Task 4: UI del alumno

**Files:** Create `public/progreso/{frente,perfil,espalda}.svg`, `components/progreso/SiluetaPose.tsx`, `components/progreso/ComparadorTomas.tsx`, `components/progreso/GaleriaTomas.tsx`, `app/entrenamientos/historial/FotosProgreso.tsx`, `app/entrenamientos/historial/GuiaFotos.tsx`; Modify `app/entrenamientos/historial/page.tsx`.

- [ ] Separar las siluetas en 3 SVG (viewBox por figura, fill negro) y mostrarlas con `mask-image` teñida.
- [ ] Guía plegable, nueva toma (fecha + 3 tarjetas), galería con visor y borrar, comparador. Confirmaciones con `useConfirm`.

### Task 5: Admin

**Files:** Modify `app/admin/entrenamientos/alumnos/[id]/page.tsx` y `AlumnoDetalle.tsx`.

- [ ] Cargar `listarFotosProgreso(id)` y mostrar `GaleriaTomas` (sin borrar) + `ComparadorTomas`.

### Task 6: Verificación

- [ ] `vitest`, `tsc`, `eslint`, `next build`; página temporal con datos de ejemplo a 390 px; borrarla.
- [ ] Commit(s) en `nutricion` y push (el usuario ya pidió subir a `nutricion`; `main` no).
