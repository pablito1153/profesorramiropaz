# Base de ejercicios como planilla — Implementation Plan

**Goal:** Que la página de Ejercicios sea una grilla tipo Excel (categoría, nombre, video, editables en la celda) y que las categorías sean entidades que se crean, renombran y borran, dejando los ejercicios huérfanos al borrarlas.

**Architecture:** `categorias` pasa a ser una tabla y `ejercicios.categoria_id` una FK `ON DELETE SET NULL` — el orfanato es del esquema, no del código. La consulta sigue devolviendo `categoria: string | null`, así que el cajón del constructor, la tarjeta y el buscador no se enteran: el cambio queda contenido en la capa de datos y en la página de Ejercicios.

**Tech Stack:** Next.js 16 (App Router, Server Actions), React 19, TypeScript, Tailwind v4, Supabase, vitest.

Spec de referencia: `docs/superpowers/specs/2026-08-01-base-ejercicios-planilla-design.md`.

## Global Constraints

- **PRODUCCIÓN ESTÁ VIVA Y NO SE PUEDE NOTAR NADA HASTA EL DESPLIEGUE.** Toda la migración es aditiva: no se borra ni se altera ninguna columna existente. Ninguna task puede tocar `ejercicios.categoria` (text), ni el `select` que usa el código desplegado. Una task que proponga `drop column` o `alter column` en esta tanda está mal.
- **La columna de texto y el trigger se borran en OTRA tanda**, después de verificar en producción. Queda anotado en `docs/` y en memoria, no se hace acá.
- `.env.local` apunta al MISMO proyecto Supabase que producción. Las verificaciones se hacen con filas de prueba propias, claramente nombradas y borradas al terminar. **Nunca** editar ni borrar datos que ya existían.
- **Migraciones:** se aplican con `mcp__supabase__apply_migration` (el repo no tiene `supabase/migrations`). El SQL se transcribe en este plan para que quede registro.
- **Idioma del código:** identificadores, comentarios y texto de UI en español rioplatense (voseo).
- **Colores:** tokens del `@theme` de `app/globals.css`. `blue`/`blue-light` son ROJOS.
- **Verificación en cada task:** `npx tsc --noEmit -p tsconfig.json` y `npx eslint <archivos tocados>` limpios.
- **Línea de base del repo:** `tsc` limpio · `npm test` 43 tests verdes · `npm run lint` con **2 errores PREEXISTENTES** (`app/turnos/page.tsx:69` y `app/admin/turnos/TurnosPanel.tsx:161`) + 4 warnings. No son de este trabajo.
- **Datos de referencia (2026-08-01):** 977 ejercicios, 44 categorías, 407 sin categoría, 968 con video, 1 con imagen.
- **Commits:** en `main` local, sin push. Terminar cada mensaje con `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`.

---

## File Structure

| Archivo | Responsabilidad |
|---|---|
| `lib/categorias-admin.ts` **(nuevo)** | CRUD de categorías + la cuenta de ejercicios de cada una. |
| `lib/ejercicios-admin.ts` | Join a `categorias`, y `categoriaId` en crear/editar. |
| `lib/rutina-admin.ts` | Mismo join en `listarEjercicios` (el catálogo del constructor). |
| `app/admin/entrenamientos/ejercicios/actions.ts` | Actions de categorías + las de ejercicio con `categoriaId`. |
| `app/admin/entrenamientos/ejercicios/PlanillaEjercicios.tsx` **(nuevo)** | La grilla. |
| `app/admin/entrenamientos/ejercicios/FilaEjercicio.tsx` **(nuevo)** | Una fila con sus celdas editables. |
| `app/admin/entrenamientos/ejercicios/PanelCategorias.tsx` **(nuevo)** | Crear, renombrar y borrar categorías. |
| `app/admin/entrenamientos/ejercicios/GestionEjercicios.tsx` | Se borra: lo reemplaza la planilla. |
| `app/admin/entrenamientos/ejercicios/page.tsx` | Carga en el servidor y baja por props. |

---

### Task 1: Migración (aditiva) y trigger de sincronización

**Files:** ninguno del repo — se aplica con `mcp__supabase__apply_migration`, nombre `categorias_tabla_y_fk`.

```sql
create table categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text not null unique,
  created_at timestamptz not null default now()
);
alter table categorias enable row level security;

insert into categorias (nombre)
  select distinct categoria from ejercicios where categoria is not null;

alter table ejercicios
  add column categoria_id uuid references categorias(id) on delete set null;

update ejercicios e set categoria_id = c.id
  from categorias c where c.nombre = e.categoria;

create index on ejercicios (categoria_id);
```

Después, el trigger que sostiene la ventana entre migración y despliegue
(migración aparte, `sincronizar_categoria_ejercicio`): en `INSERT`/`UPDATE`
sobre `ejercicios`, si cambió `categoria_id` completa el texto, y si cambió el
texto busca o crea la categoría y completa el id. Buscar o crear replica lo que
hace hoy el código viejo, que acepta cualquier nombre nuevo.

Ojo con el orden: `ON DELETE SET NULL` dispara un `UPDATE` real sobre
`ejercicios`, así que el trigger también corre ahí y limpia el texto — que es
justo lo que se quiere.

**Verification:**
- [ ] `select count(*) from categorias` = 44.
- [ ] `select count(*) from ejercicios where categoria is not null and categoria_id is null` = 0.
- [ ] `select count(*) from ejercicios where categoria is null` = 407 (no se movió nadie).
- [ ] Sobre una fila de prueba propia: escribir sólo `categoria` texto y ver que se completa `categoria_id`; escribir sólo `categoria_id` y ver que se completa el texto; borrar la categoría de prueba y ver que el ejercicio queda con las dos en null y **sigue existiendo**. Borrar todo lo de prueba.
- [ ] El `select` que usa el código desplegado (`id, nombre, categoria, favorito, ejercicio_media(...)`) devuelve exactamente lo mismo que antes.

---

### Task 2: Capa de datos

**Files:** Create `lib/categorias-admin.ts`; Modify `lib/ejercicios-admin.ts`, `lib/rutina-admin.ts`.

**Interfaces:**
```ts
export type Categoria = { id: string; nombre: string; cantidadEjercicios: number };
listarCategorias(): Promise<Categoria[]>
crearCategoria(nombre): Promise<{ id: string } | { error: string }>
renombrarCategoria(id, nombre): Promise<{ ok: true } | { error: string }>
eliminarCategoria(id): Promise<{ ok: true } | { error: string }>
```

`EjercicioConMedia` suma `categoriaId: string | null` y **conserva** `categoria: string | null`. El `select` pasa a `categorias(id, nombre)`; el orden por categoría se resuelve en JS (977 filas, es gratis) porque PostgREST no ordena el padre por una columna de la tabla referenciada.

`crearEjercicio(nombre, categoriaId)` y `editarEjercicio(id, nombre, categoriaId)` escriben `categoria_id`; el trigger completa el texto.

`listarCategorias` de `ejercicios-admin.ts` (la vieja, que devolvía `string[]`) se borra si no queda nadie usándola.

**Verification:**
- [ ] `tsc` y `eslint` limpios.
- [ ] Tests del mapeo de fila con categoría joineada y sin categoría.
- [ ] `npm test` verde.

---

### Task 3: Actions

**Files:** Modify `app/admin/entrenamientos/ejercicios/actions.ts`.

Actions nuevas para el CRUD de categorías (todas con `getAdminActual()` primero y `revalidatePath` al final). `crearEjercicioAction` y `editarEjercicioAction` pasan a tomar `categoriaId`.

**Verification:**
- [ ] `tsc` y `eslint` limpios.

---

### Task 4: La planilla

**Files:** Create `PlanillaEjercicios.tsx`, `FilaEjercicio.tsx`; Modify `page.tsx`; Delete `GestionEjercicios.tsx`.

Grilla con encabezado fijo, bordes de celda y zebra. Columnas ★ · Categoría · Nombre · Video · borrar. Cada celda guarda al salir del campo, optimista y revirtiendo si falla (mismo patrón que la estrella de hoy). Miniaturas de YouTube diferidas. Arriba, buscador + filtro por categoría + sólo favoritos. Última fila para dar de alta.

Reusar: `extraerYoutubeId` (validar el link), `ModalDemoEjercicio` (ver el video), `buscarEjercicios` o `normalizarTexto` (el buscador), `useConfirm` (borrar), `comprimirImagen` (el botón de imagen por fila).

**Verification:**
- [ ] `tsc`, `eslint` y `npm run build` limpios.
- [ ] Manual: editar categoría, nombre y video de un ejercicio de prueba propio y recargar para ver que persistió; que un link inválido no se guarde; que el buscador y los filtros anden con las 977 filas.

---

### Task 5: Panel de categorías

**Files:** Create `PanelCategorias.tsx`; Modify `PlanillaEjercicios.tsx`.

Lista con nombre y cantidad, crear, renombrar en línea, borrar. La confirmación de borrado dice cuántos ejercicios van a quedar sin categoría.

**Verification:**
- [ ] `tsc` y `eslint` limpios.
- [ ] Manual con una categoría de prueba propia: crearla vacía, asignarle un ejercicio, renombrarla, borrarla y ver que el ejercicio sigue existiendo sin categoría. Dejar todo como estaba.

---

### Task 6: Verificación final

- [ ] `tsc` limpio · `npm test` verde · `npm run build` OK.
- [ ] `npm run lint` con **exactamente** los 2 errores preexistentes.
- [ ] **El constructor de un alumno**: que el cajón siga mostrando la categoría en cada tarjeta y filtrando por categoría. Es lo que no se toca pero se podría romper.
- [ ] La página de Plantillas y su editor (lo de la tanda anterior) siguen andando.
- [ ] SQL: cero ejercicios perdidos (977), cero `categoria_id` colgando de una categoría inexistente.
- [ ] Anotar en `docs/` la deuda de borrar la columna de texto y el trigger.
- [ ] Preguntarle al usuario si se pushea.
