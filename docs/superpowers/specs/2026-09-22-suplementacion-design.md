# Suplementación — diseño

## Contexto

La pestaña Contenido de Nutrición tiene hoy tres tarjetas bajo "Elegí tu
enfoque", una por cada fila de `nutricion_objetivos` (bajar de peso, ganar
masa muscular, mantenimiento), y cada una lleva a un recetario filtrado por
ese objetivo.

Rami quiere una cuarta: **Suplementación**. A diferencia de las otras, esta
sección no es principalmente un recetario — está cargada de tips y
recomendaciones sobre suplementos (qué es cada uno, para qué se usa, cuándo
se suele tomar) — pero *además* tiene recetas propias: batidos proteicos,
panqueques fitness y similares.

De ahí que la sección tenga dos mitades con orígenes distintos, y que el
diseño se ocupe sobre todo de no duplicar lo que ya existe.

## Decisiones de arquitectura

**Las recetas de suplementación son recetas normales.** Un batido proteico
tiene ingredientes, pasos, foto y nombre: exactamente `nutricion_recetas`,
que ya arrastra seis tablas, página de detalle, buscador, ABM en el admin e
integración con la Agenda. Una tabla paralela obligaría a reconstruir todo
eso para llegar al mismo lugar. Se marcan con un objetivo nuevo usando la
relación muchos-a-muchos `nutricion_receta_objetivos` que ya existe, así que
Rami las carga con el formulario de siempre tildando una casilla más.

Consecuencia aceptada y buscada: aparecen en el buscador general, en
`/nutricion/todas` y en el selector de la Agenda, como cualquier otra
receta. El alumno puede planificar el batido como colación del martes.

**Los tips de suplementación son tips.** Misma forma exacta que los de
Contenido (categoría, título, contenido, orden, borrador/publicado), así que
van en `nutricion_tips` con una columna que los separa, no en una tabla
calcada. Rami reusa el panel de Tips completo.

**La tarjeta sale de la base, no del código.** Agregar una fila a
`nutricion_objetivos` hace que la grilla dibuje la cuarta tarjeta sin tocar
el `.map()`, y de paso habilita el selector de Objetivos del formulario de
recetas. El precio es que "Suplementación" queda modelado como un objetivo
sin serlo del todo; se paga con un caso especial de una línea en el link de
la tarjeta y un redirect (ver abajo).

## Datos y backend

Dos migraciones, las dos aditivas.

**1. Columna `seccion` en `nutricion_tips`:**

```sql
alter table public.nutricion_tips
  add column seccion text not null default 'contenido'
  check (seccion in ('contenido', 'suplementacion'));

drop index if exists nutricion_tips_estado_orden_idx;
create index nutricion_tips_seccion_estado_orden_idx
  on public.nutricion_tips (seccion, estado, orden);
```

El `default 'contenido'` deja las 10 filas existentes donde están, sin
backfill. El índice se reemplaza porque ahora toda consulta filtra primero
por sección.

Las policies de RLS **no cambian**: siguen siendo "alumno activo lee
publicados" y "admin gestiona todo", que valen igual para las dos secciones.

**2. Objetivo nuevo:**

```sql
insert into public.nutricion_objetivos (slug, nombre, descripcion, orden)
values (
  'suplementacion',
  'Suplementación',
  'Qué son los suplementos más comunes, cómo se usan y recetas para aprovecharlos.',
  5
);
```

Orden 5: los existentes están en 1, 2 y 4, así que queda última en la grilla.

## Capa de datos

- `listarTipsPublicados(seccion)` en `lib/nutricion-tips.ts` pasa a recibir la
  sección. Las funciones del admin que listan tips reciben el mismo
  parámetro.
- `listarRecetasPublicadas(objetivoId)` ya existe y no se toca: la página de
  suplementación le pasa el id del objetivo nuevo.
- `agruparTipsPorCategoria` en `lib/tips.ts` se reusa tal cual, ya testeada.

## Vista del alumno

**La tarjeta** (`app/nutricion/BibliotecaNutricion.tsx`): entradas nuevas por
slug en `ICONOS` (`PillBottle` de lucide), `DESCRIPCIONES` e `IMAGENES`
(`/objetivos/suplementacion.webp`, 960×640 como las otras tres). El `href`
apunta a `/nutricion/suplementacion` en vez de `/nutricion/objetivos/[slug]`.

Con cuatro tarjetas la grilla cierra en un 2×2 parejo. El título de la
sección pasa de "¿Qué objetivo querés acompañar?" a **"¿Por dónde querés
empezar?"**, porque suplementación no es un objetivo y el título viejo deja
de describir lo que hay abajo. El eyebrow "Elegí tu enfoque" queda igual.

**La página** (`/nutricion/suplementacion`), Server Component, en este orden:

1. Header con link de vuelta a Nutrición, eyebrow y el nombre en la display
   font, igual que `/nutricion/objetivos/[slug]` y `/nutricion/todas`.
2. **Tips desplegados**, agrupados por categoría. En la card de Contenido los
   tips viven dentro de un acordeón cerrado porque compiten con el IMC y las
   recetas; acá los tips *son* la sección, así que esconderlos detrás de un
   click enterraría el contenido principal. Se renderizan directo, sin
   `TipsNutricion`, que es la card plegable, en un componente nuevo
   `components/nutricion/ListaTipsSuplementacion.tsx` que recibe los tips ya
   filtrados y los agrupa con `agruparTipsPorCategoria`.
3. **Recetas** con el `ExploradorRecetas` que ya existe, que trae buscador y
   filtro por categoría.
4. `DisclaimerNutricion` al pie, como el resto de Nutrición.

Si no hay tips publicados, el bloque de tips no se renderiza (mismo criterio
que `TipsNutricion`) y la página queda como un recetario. Si no hay recetas,
`ExploradorRecetas` ya resuelve su propio estado vacío.

**Redirect:** `/nutricion/objetivos/suplementacion` → `/nutricion/suplementacion`.
La página de detalle de cada receta muestra chips con sus objetivos que
linkean a `/nutricion/objetivos/[slug]`; sin el redirect, un batido tendría
un chip que lleva a una página casi igual pero sin los tips.

## Panel admin

`/admin/nutricion/tips` gana un selector de sección arriba de la lista
(Contenido / Suplementación) que decide qué tips se listan y en cuál se crea
el siguiente. Las server actions de crear y editar llevan la sección; la de
borrar no la necesita porque va por id.

Las recetas no necesitan nada nuevo: "Suplementación" aparece sola en el
selector de Objetivos del formulario de recetas, que se alimenta de
`nutricion_objetivos`.

## Tono

Las recomendaciones se encuadran en el suplemento, no en el alumno: qué es,
para qué se usa, qué conviene mirar. Nada de indicar dosis a una persona
concreta ni prometer resultados. Es el mismo criterio con el que se escribió
el resto de Nutrición, y acá pesa más porque es el terreno más delicado de
la app. El `DisclaimerNutricion` al pie refuerza que no reemplaza a un
profesional.

## Fuera de alcance

- Campos propios de suplemento (dosis, marca, advertencia estructurada): si
  hacen falta, el momento de separar `nutricion_tips` en dos tablas es ese,
  no ahora.
- Filtrar las recetas de suplementación del buscador general, de
  `/nutricion/todas` o de la Agenda — decisión explícita en contra.
- Tocar el IMC: `OBJETIVO_SUGERIDO_POR_CATEGORIA` mapea categorías de IMC a
  los tres objetivos de siempre y no sugiere suplementación.
- Borrar `public/objetivos/definicion.webp`, huérfano desde que se eliminó
  ese objetivo. Es limpieza aparte.
