# Tips de Nutrición — diseño

## Contexto

Nutrición ya tiene IMC (con el nuevo estimador de agua) y una biblioteca de
recetas. Rami quiere agregar consejos cortos y prácticos (qué comer antes/
después de entrenar, cuándo y cuánta agua tomar, qué hacer si el alumno se
siente mareado o sin energía, cuántas horas dormir, etc.) que él mismo pueda
cargar y editar sin depender de un desarrollador — igual que ya hace con las
recetas desde `/admin/nutricion`.

## Datos y backend

Tabla nueva `nutricion_tips`, migración versionada en `supabase/migrations/`,
mismo estilo que `nutricion_recetas`:

```sql
create table public.nutricion_tips (
  id         uuid primary key default gen_random_uuid(),
  categoria  text not null check (length(btrim(categoria)) > 0),
  titulo     text not null check (length(btrim(titulo)) > 0),
  contenido  text not null check (length(btrim(contenido)) > 0),
  orden      smallint not null default 0 check (orden >= 0),
  estado     text not null default 'borrador' check (estado in ('borrador', 'publicada')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
```

`categoria` es texto libre que escribe Rami (ej. "Hidratación", "Antes de
entrenar") — no hay tabla de categorías separada, a diferencia de
`nutricion_categorias`/`nutricion_objetivos`: acá no hace falta reusar la
categoría desde otro lado ni validarla contra un catálogo fijo.

RLS calcada de `nutricion_recetas`, reutilizando las funciones ya existentes:

```sql
alter table public.nutricion_tips enable row level security;

create policy "alumnos leen tips publicados"
  on public.nutricion_tips for select to authenticated
  using (estado = 'publicada' and public.nutricion_es_alumno_activo());

create policy "admins gestionan tips nutricion"
  on public.nutricion_tips for all to authenticated
  using (public.nutricion_es_admin()) with check (public.nutricion_es_admin());
```

`lib/nutricion-tips.ts` (nuevo, mismo patrón que `lib/nutricion-imc.ts`):
tipo `TipNutricion`, `listarTipsPublicados()`, `listarTipsAdmin()`.

## Vista del alumno

Dentro de la pestaña "Contenido" de `/nutricion` (`app/nutricion/page.tsx`),
una card nueva `TipsNutricion` ubicada después de `ModuloImc` y antes de
`BibliotecaNutricion`. Si no hay ningún tip publicado, la card no se
renderiza (sin estado vacío).

Los tips se agrupan por `categoria` preservando el orden en que aparecen al
ordenar todos los tips por `orden` asc (así Rami controla con un solo campo
tanto el orden de categorías como el de tips dentro de cada una, sin
necesitar una tabla de categorías aparte). Cada grupo es un bloque con el
nombre de la categoría como encabezado; cada tip es un `<details>/<summary>`
nativo (accesible por teclado sin JS extra) con el título siempre visible y
el contenido colapsado hasta abrirlo. Estilo visual en línea con el resto de
Nutrición (verde/celeste, `bg-surface`/`bg-surface-high`).

## Panel admin

Botón "Tips" en el header de `/admin/nutricion/page.tsx` (mismo patrón que
el botón "Sugerencias" ya existente) que lleva a `/admin/nutricion/tips`.

Esa página server-side carga `listarTipsAdmin()` y renderiza
`PanelTips` (client component, mismo patrón de estado local +
`useTransition` que `PanelSugerencias`):

- Lista de tips agrupados por categoría, cada uno con badge de estado
  (Borrador/Publicada) y botones Editar / Publicar-Despublicar / Eliminar.
- Botón "Nuevo tip" que abre un `HojaInferior` (bottom sheet ya usado en
  Nutrición) con un formulario de 4 campos: categoría, título, contenido,
  estado. Editar reutiliza el mismo sheet precargado. Sin páginas
  separadas "nueva"/"editar" — a diferencia de recetas, acá no hay imagen
  ni listas de ingredientes/pasos que justifiquen una página propia.

`app/admin/nutricion/tips/actions.ts` (nuevo, mismo patrón que
`app/admin/nutricion/actions.ts` pero sin manejo de imágenes):
`guardarTipAction`, `cambiarEstadoTipAction`, `eliminarTipAction`. Todas
verifican `getAdminActual()` primero.

## Fuera de alcance

- Sin categorías predefinidas ni catálogo separado para `categoria`.
- Sin imágenes ni adjuntos en los tips.
- Sin páginas dedicadas de creación/edición en el admin (se resuelve con
  modal).
