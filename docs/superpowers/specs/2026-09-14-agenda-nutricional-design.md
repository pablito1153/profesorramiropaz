# Agenda nutricional para alumnos

## Contexto

`/nutricion` hoy es una biblioteca informativa de recetas (por objetivo y por
categoría de comida). Se agrega una **Agenda**: el alumno planifica, día por
día, qué receta existente quiere comer en cada tipo de comida. No es una
prescripción médica ni hace seguimiento de calorías/macros — es organización
personal sobre el catálogo ya existente.

## Reutilización (no se inventa nada en paralelo)

- **Tipo de comida** = `nutricion_categorias` (desayuno/almuerzo/merienda/cena/
  colación), ya existente. No se crea un enum nuevo.
- **Etiquetas de filtro** = `nutricion_etiquetas`, ya existente. No hay
  sistema de favoritos en el proyecto — el filtro "Favoritas" del pedido
  original se omite porque no hay nada que reutilizar sin inventar una
  arquitectura nueva.
- **Auth/ownership**: `alumnos.id = auth.users.id`. Mismo patrón de RLS que
  `sesiones`/`rutina_bloques`/`alumno_perfiles` (comparación directa contra
  `auth.uid()`), más el helper existente `nutricion_es_alumno_activo()`.
- **Fechas**: `lib/fecha.ts` (`hoyArgentina`, `fechaISO`, `diasDelMes`,
  `MESES`) — fechas de calendario parseadas a mano, sin `new Date(iso)`, para
  no correrse un día por UTC.
- **UI**: `useConfirm` (diálogo del día destino con comidas), `SuccessToast`
  (feedback de guardado/copiado), banner rojo `bg-surface text-danger` para
  errores (patrón de `app/turnos/page.tsx`), chips de `ExploradorRecetas`,
  `RecetaCard`/`ImagenReceta` para las tarjetas del selector.
- **Server Actions**: función `async` en un archivo `"use server"`, llamada
  directo desde el cliente (sin `<form>`), igual que
  `marcarMensajeVistoAction` — permite actualizar la UI sin recargar la
  página.

## Modelo de datos

```sql
create table public.nutricion_agenda (
  id           uuid primary key default gen_random_uuid(),
  alumno_id    uuid not null references public.alumnos(id) on delete cascade,
  fecha        date not null,
  categoria_id uuid not null references public.nutricion_categorias(id) on delete restrict,
  receta_id    uuid not null references public.nutricion_recetas(id) on delete cascade,
  created_at   timestamptz not null default now(),
  unique (alumno_id, fecha, categoria_id, receta_id)
);

create index nutricion_agenda_alumno_fecha_idx on public.nutricion_agenda (alumno_id, fecha);
```

- Cada receta planificada es una fila independiente: **no** hay unique en
  `(alumno_id, fecha, categoria_id)`, para poder tener más de una receta por
  comida a futuro (ej. desayuno = omelette + fruta + café).
- El unique en `(alumno_id, fecha, categoria_id, receta_id)` sólo evita cargar
  la misma receta duplicada en el mismo slot exacto, y su índice ya cubre las
  consultas por `(alumno_id, fecha)` y por `(alumno_id, fecha, categoria_id)`.
- No se duplica nombre/imagen/descripción/etiquetas: todo sale de un join a
  `nutricion_recetas`.
- `receta_id` en cascada: si el admin borra una receta, las filas de agenda
  que la referenciaban desaparecen (igual que el resto de las tablas hijas de
  `nutricion_recetas`). Si el admin sólo la despublica (`estado='borrador'`),
  la fila de agenda queda pero el join a la receta vuelve `null` por RLS —
  la UI lo trata como "receta ya no disponible" (mismo tratamiento que una
  imagen faltante).

### RLS

- `SELECT`/`INSERT`/`DELETE` en `nutricion_agenda`: `auth.uid() = alumno_id
  and public.nutricion_es_alumno_activo()`.
- El `INSERT` valida además, en la propia policy, que la receta esté
  `publicada` y que `categoria_id` sea una de las categorías reales de esa
  receta — no confía en lo que mande el cliente.
- No hay policy de `UPDATE`: "cambiar una receta" es borrar la fila vieja +
  insertar la nueva (registros independientes, sin duplicar validaciones de
  un UPDATE).
- Sin policies para `admins`: la agenda es exclusivamente del alumno.

## Navegación

`/nutricion` (Contenido, ya existe) y `/nutricion/agenda` (nueva), con un
segmented control compartido arriba del header (mismo lenguaje visual que los
chips de `ExploradorRecetas`). El dock inferior mobile no cambia — sigue
siendo Entrenamiento / Historial / Nutrición.

Se elimina la pantalla "Próximamente" de `app/nutricion/layout.tsx` (bloqueaba
toda la sección).

## Pantalla Agenda

- Calendario mensual (grilla de 7 columnas hecha a mano, sin librería),
  navegación mes anterior/siguiente, día actual resaltado, punto en días con
  comidas cargadas.
- Al seleccionar un día: detalle debajo con las 5 categorías en su orden real
  de `nutricion_categorias.orden` (desayuno/colación/almuerzo/merienda/cena),
  cada una mostrando la(s) receta(s) cargada(s) o un botón "+ Elegir <comida>".
- El mes completo se trae en **una sola query** (join a receta + etiquetas,
  sin ingredientes/pasos que no hacen falta acá). Cambiar de mes dispara una
  Server Action puntual; seleccionar un día no dispara ninguna query si el
  mes ya está en memoria — se actualiza localmente.

## Selector de receta

Bottom sheet (mismo lenguaje visual que `ModalNav`/`DrawerMobile` del nav
existente). Lista las recetas publicadas que ya se cargaron para toda la
sección (mismo catálogo que la home de Nutrición), filtradas client-side por
la categoría tocada — sin queries nuevas por categoría. Filtros: "Todas" +
chips dinámicos con las etiquetas que realmente aparecen entre las recetas
compatibles (no se inventan etiquetas que no existen, como "Rápida").

Al tocar una receta: Server Action inserta la fila, el sheet cierra y el
estado local del día/mes se actualiza sin recargar la página. "Cambiar" hace
lo mismo reemplazando la fila anterior; "Quitar" llama a la Server Action de
borrado.

## Copiar comidas

Desde el detalle de un día con comidas cargadas: botón "Copiar comidas" abre
el mismo calendario en un sheet para elegir el día destino. Si el destino ya
tiene alguna comida cargada, se pide confirmación (`useConfirm`) antes de
copiar. La copia **nunca borra ni sobrescribe**: sólo agrega las
combinaciones categoría+receta del día origen que no estén ya en el destino.

## Estados

Loading (skeleton, mismo patrón que `app/nutricion/loading.tsx`), calendario
sin datos, día sin comidas, categoría sin recetas compatibles, error al
guardar/eliminar/copiar (banner rojo, se puede reintentar), receta faltante
(borrada o despublicada) e imagen de receta faltante (ya resuelto por
`ImagenReceta`).

## Fuera de alcance

Calorías/macros, seguimiento de peso, recomendaciones automáticas,
notificaciones, lista de compras, recetas personalizadas del alumno, cambios
en `/admin`.

## Archivos

**Nuevos**: migración SQL, `lib/nutricion-agenda.ts`,
`app/nutricion/agenda/page.tsx` + `actions.ts` + `AgendaNutricion.tsx` +
`SelectorReceta.tsx` + `CopiarDia.tsx`, `app/nutricion/TabsNutricion.tsx`,
tests.

**Modificados**: `app/nutricion/layout.tsx`, `app/nutricion/page.tsx`,
`lib/nutricion.ts` (exporta `urlFirmada`).

**Sin tocar**: `/admin`, dock inferior mobile.
