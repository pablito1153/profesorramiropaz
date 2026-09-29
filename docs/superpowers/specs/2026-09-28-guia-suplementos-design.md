# Guía de suplementos — diseño

Fecha: 2026-09-28 · Rama: `nutricion`

## Por qué

`/nutricion/suplementacion` hoy es una lista de fichas desplegables más una
sección "Recetas con suplementos" que no tiene ninguna receta (0 asociadas al
objetivo `suplementacion`). Las fichas no son recetas: son fichas técnicas con
qué es, para qué sirve, cuándo y cuánto. La página pasa a ser una **guía de
suplementos**: una grilla de tarjetas con imagen, y una página propia por
suplemento.

Éxito: el alumno encuentra un suplemento de un vistazo (imagen + nombre +
familia), entra y lee la ficha partida en secciones claras; el profe puede
mandarle el link directo de una ficha.

## Restricciones que siguen vigentes

- El texto de la nutri se muestra **literal**: los títulos de sección salen del
  propio texto, no se reescriben ni se inventan secciones.
- Dosis como información general con el aviso "consultalo con un
  profesional"; **nunca** se calculan con el peso del alumno.
- Nada de copy prescriptivo sobre el cuerpo del alumno.
- Las imágenes no muestran cuerpos ni polvo suelto (ver Imágenes).
- Encabezados centrados en mobile y a la izquierda desde `lg`.

## 1. Listado: `/nutricion/suplementacion`

- Encabezado actual (volver a Nutrición, "Sección", nombre y descripción del
  objetivo) sin cambios.
- Aviso de información general arriba de la grilla (el mismo texto de hoy).
- Chips para filtrar por familia: "Todos" + una por cada `categoria` presente
  en las fichas publicadas, en el orden de las fichas. Estado del filtro sólo
  en el cliente; "Todos" por defecto.
- Grilla de tarjetas (1 columna en mobile, 2 desde `sm`). Cada tarjeta es un
  link a la ficha y muestra:
  - Imagen (relación 4:3). Sin imagen: degradé con el ícono de la familia
    (mismos íconos de `ICONOS_FAMILIA`).
  - Nombre del suplemento.
  - Resumen: la primera oración de la intro de la ficha (ver §3).
  - Chip con la familia.
- Se eliminan la sección "Recetas con suplementos" y su consulta de recetas.
- En `BibliotecaNutricion.tsx` el texto de la tarjeta de Suplementación deja de
  prometer recetas: "Qué es cada suplemento, para qué sirve, cuándo y cuánto."

## 2. Ficha: `/nutricion/suplementacion/[slug]`

- Server Component. Mismo control de acceso que el listado (alumno activo).
  Slug inexistente o ficha no publicada → `notFound()`.
- Contenido, de arriba a abajo:
  1. Link "Suplementación" para volver.
  2. Imagen grande (o el degradé con ícono si no tiene).
  3. Chip de familia + nombre (h1).
  4. Intro ("Es una sustancia…"), como párrafo destacado.
  5. Una tarjeta por cada sección de la ficha, en el orden del texto, con el
     título literal ("¿Cuándo puede ser útil?") y un ícono según su tipo:
     función, cuándo, cuánto. "TIP" y "A tener en cuenta" van como recuadros
     destacados (acento ámbar para "A tener en cuenta", verde para "TIP").
     Una ficha sin "¿Cuánto…?" simplemente no muestra esa tarjeta.
  6. Aviso de información general.
  7. "Otros suplementos de la misma familia": hasta 4 tarjetas chicas de la
     misma `categoria`, excluyendo la actual. Si no hay otros, no se muestra.
- `generateMetadata` con el título del suplemento.

## 3. Partir la ficha en secciones (lógica pura, testeada)

Nueva función en `lib/ficha-suplemento.ts`:

```ts
type TipoSeccion = "funcion" | "cuando" | "cuanto" | "tip" | "atencion" | "otra";
type SeccionFicha = { titulo: string; tipo: TipoSeccion; texto: string };
type FichaSuplemento = { intro: string; secciones: SeccionFicha[] };

function partirFichaSuplemento(contenido: string): FichaSuplemento;
function resumenFicha(intro: string): string; // primera oración
```

Reglas, sobre el formato real de las 17 fichas (un renglón por sección):

- Un renglón es **encabezado de sección** si empieza con una etiqueta corta
  terminada en `:` ("Función:", "TIP:", "A tener en cuenta:") o con una
  pregunta `¿…?` ("¿Cuándo tomar?"), seguida del texto. El título es la
  etiqueta tal cual (sin los `:` finales); el texto, el resto del renglón.
- Los renglones anteriores al primer encabezado forman la intro.
- Los renglones que siguen a un encabezado sin ser encabezados (por ejemplo
  "Su beneficio es más evidente…" en Beta-Alanina) se suman al texto de esa
  sección como párrafo aparte. El texto de cada sección se renderiza con
  `TextoTip`, así listas con viñetas siguen funcionando.
- El tipo se deduce del título normalizado (sin tildes, minúsculas):
  `funcion` → "funcion"; empieza con "cuando" → "cuando"; empieza con
  "cuanto" → "cuanto"; "tip" → "tip"; "a tener en cuenta" → "atencion";
  cualquier otro → "otra" (se muestra igual, con ícono genérico).
- Si no hay ningún encabezado, todo es intro y no hay secciones (la página
  muestra el texto completo, nada se pierde).
- `resumenFicha`: hasta el primer `. ` (incluido el punto); si no hay, la intro
  entera. Recorta a 140 caracteres con "…" si hiciera falta.

Tests: una ficha con todas las secciones (Cafeína), una con "¿Cuándo puede ser
útil?" + "¿Cuándo tomar?" (Bicarbonato), una sin "Función" (Bebidas
deportivas), renglón de continuación (Beta-Alanina), texto sin encabezados,
resumen con y sin punto.

## 4. Datos

Migración `supabase/migrations/20260928190000_slug_imagen_tips.sql`:

- `nutricion_tips.slug text` — único entre las fichas de suplementación
  (índice único parcial `where seccion = 'suplementacion'`). Backfill de las
  fichas existentes de esa sección desde el título (minúsculas, sin tildes,
  espacios → guiones: "Bicarbonato de sodio" → `bicarbonato-de-sodio`,
  "Omega 3" → `omega-3`). El backfill incluye las fichas en borrador
  (Carnitina, "Que es la creatina" → `que-es-la-creatina`), que no chocan con
  ninguna publicada. Las otras secciones quedan con `slug` null.
- `nutricion_tips.imagen_path text null` — ruta en el bucket existente
  `nutricion-recetas` (privado, URLs firmadas como las recetas). Desde el
  admin: `<admin id>/suplementos/<tip id>/<uuid>.webp`; las 17 iniciales:
  `suplementos/<tip id>/<uuid>.webp`.
- La policy de lectura del bucket (`usuarios autorizados leen imagenes
  nutricion`) sólo dejaba leer archivos referenciados por una receta: se
  recrea (misma rol `authenticated`) para aceptar también los referenciados
  por una ficha. Corre con la RLS del que lee, así la imagen de una ficha en
  borrador no la ve un alumno.
- Aditiva: el código actual no lee ni escribe estas columnas.
- Se aplica en producción **antes** del push (como siempre).

Lectura (`lib/nutricion-tips.ts`): `COLUMNAS` suma `slug, imagen_path`;
`TipNutricion` suma `slug: string | null`, `imagenPath`, `imagenUrl`
(firmada con `urlsFirmadas` de `lib/nutricion.ts`). Nueva
`obtenerFichaSuplemento(slug)` que trae una ficha publicada por slug.

## 5. Admin

En el panel de tips (`app/admin/nutricion/tips`), sólo para la sección
Suplementación:

- Al **crear** una ficha, el slug se genera del título; si ya existe, se le
  agrega `-2`, `-3`… Al **editar** el título, el slug no cambia (los links ya
  compartidos no se rompen).
- Campo de imagen: subir, reemplazar o quitar. Reutiliza la validación de
  imágenes de recetas (`app/admin/nutricion/actions.ts`: tipos y tamaño
  permitidos). Al reemplazar o quitar, se borra el archivo anterior del bucket.
- Miniatura de la imagen en la lista de fichas del admin.

## 6. Imágenes (Codex)

- 17 imágenes, una por ficha publicada, generadas con Codex, con un prompt fijo
  para que todas compartan estilo: envase genérico, sin marca real, con una
  etiqueta simple que dice el nombre del suplemento; fondo oscuro; luz lateral
  suave; producto centrado; 4:3.
- Envase según el producto: tarro (creatina, proteína, colágeno, beta-alanina,
  BCAAs, glutamina, ganadores de peso), frasco de cápsulas (cafeína, omega 3,
  magnesio, vitamina C, multivitamínicos), caja o frasco (bicarbonato de sodio),
  botella (bebidas deportivas), barra envuelta (barras), sachet (geles), tubo
  de efervescentes (electrolitos).
- Prohibido: polvo suelto o montañas de polvo, cucharas con polvo, pastillas
  sueltas desparramadas, cuerpos o personas, marcas reales.
- Revisión una por una: si la etiqueta está mal escrita o se ve poco creíble,
  se regenera. Se muestran todas al usuario **antes** de subirlas, porque
  subirlas escribe en el storage y la base de producción.
- Formato final WebP, ~1200×900, optimizado.
- La funcionalidad no depende de las imágenes: se puede publicar con el
  degradé y sumarlas después.

## Fuera de alcance

- Recetas que usen suplementos (si la nutri las manda, van al recetario con
  una etiqueta).
- Textos de introducción por familia (pendiente anotado aparte).
- Buscador dentro de la guía (con 17 fichas y filtro por familia alcanza).
- Resolver las dudas de contenido con la nutri (Proteína por día/toma,
  Glutamina).

## Verificación

- Tests unitarios de `lib/ficha-suplemento.ts` (TDD) y de la generación de
  slug.
- `tsc`, `eslint`, suite completa.
- En el navegador: listado con filtro, las 17 fichas abren y muestran sus
  secciones, un slug inexistente da 404, el admin sube y quita una imagen.
