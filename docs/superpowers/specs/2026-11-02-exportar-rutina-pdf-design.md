# Exportar rutinas a PDF — diseño

Fecha: 2026-11-02 · Se trabaja directo sobre `main` (desde 5af4635), sin rama aparte, por pedido del usuario.

## 1. Por qué existe

Una parte grande de los alumnos de Rami son profesionales sedentarios y gente con
poca movilidad, muchas veces adultos mayores, que **no usan la app**. Para ellos
el papel *es* la rutina. Hoy el circuito real es:

1. Rami le manda el PDF por **WhatsApp**.
2. El alumno lo **imprime en su casa** (impresora común, muchas veces blanco y negro).
3. Entrena con la hoja y le devuelve **feedback por WhatsApp** (a veces una foto de la hoja anotada).

El PDF tiene que sentirse como una **guía de entrenamiento personalizada, de
producto premium hecho para Rami**, no como un reporte administrativo ni una
planilla tipo Excel. Tiene que ser lindo, legible, consistente y realmente útil
para entrenar en papel.

## 2. Objetivos

- Desde la ficha del alumno en el admin, exportar a PDF:
  - **un día**,
  - **una semana completa**,
  - **un período completo** (el vigente o uno archivado),
  - **una selección personalizada** de días (cualquier combinación dentro de un período).
- Dos estilos: **Profesional** y **Lectura fácil** (accesible para personas mayores).
- Opciones independientes al exportar: portada, fotos, QR al video, espacios para anotar.
- **Vista previa** antes de descargar.
- Documento A4, que se ve bien en el celular (WhatsApp) y se imprime bien en
  blanco y negro con poca tinta.
- Pruebas de generación con documentos cortos y largos, saltos de página,
  textos extensos, bloques especiales y casos sin datos.

## 3. No-objetivos

- **No se toca la lógica de entrenamientos**: ni cómo se arman, guardan,
  duplican o completan las rutinas, ni el esquema de la base. Cero migraciones.
  El PDF sólo *lee*, con las mismas consultas/tipos que ya existen (agregando
  funciones de lectura nuevas si hace falta, nunca modificando las que usa el resto).
- No exporta lo que el alumno ya registró (kilos, RPE, historial). El PDF es el **plan**.
- No lo genera el alumno desde su app; es una herramienta del admin.
- No se envía por WhatsApp desde la app: Rami descarga y comparte él.
- No se guarda el PDF en ningún lado (se genera al vuelo, no hay almacenamiento).

## 4. Anti-objetivos (sería un fracaso aunque "funcione")

- Que parezca una tabla de Excel o un reporte genérico (grillas con bordes en
  todas las celdas, filas cebra, encabezados de columna "Ejercicio | Series | Reps").
- Que gaste tinta: fondos de página oscuros, bloques grandes rellenos de color.
- Que sólo se entienda en color: un bloque, una biserie o un AMRAP tienen que
  identificarse impresos en blanco y negro (por texto, forma y posición, el
  color es refuerzo).
- Que en Lectura fácil haya texto chico, gris claro o apretado.
- Que un ejercicio quede cortado entre dos páginas, o un título de bloque solo
  al pie de una página.
- Que aparezcan huecos vacíos (marcos de foto vacíos, "Sin imagen", QR faltante).
- Un PDF tan pesado que WhatsApp tarde en mandarlo.
- Copy prescriptivo sobre el cuerpo del alumno, o en primera persona de Rami
  (ver tono abajo).

## 5. Usuarios

- **Quien exporta:** cualquier admin logueado (Rami y su equipo), probablemente
  desde el celular.
- **Quien lee:** el alumno, en papel A4, muchas veces adulto mayor, con la hoja
  apoyada en el piso o en una silla mientras entrena. Tiene que poder encontrar
  "qué ejercicio sigue" de un vistazo.

## 6. Modelo de datos que se reutiliza (sólo lectura)

Tipos de `lib/rutinas.ts` (`BloquePlanificado`, `EjercicioPlanificado`,
`MediaEjercicio`) y lecturas de admin con `supabaseAdmin`:

- Días: `entrenamiento_dias` (`numero_semana`, `numero_dia`, `nombre`,
  `mensaje_previo`, `periodo_archivado_id`). Período vigente = `periodo_archivado_id is null`.
- Bloques: `rutina_bloques` con `modalidad` (`normal|amrap|emom`),
  `duracion_segundos` (AMRAP), `vueltas` (EMOM).
- Ejercicios: `rutina_ejercicios` con `series`, `repeticiones` ("10" o "8-8-6"),
  `por_lado`, `tipo_medida`, `unidad_tiempo`, `sin_peso`, `al_fallo`,
  `agrupado_con_anterior` (biseries/triseries), `descanso_segundos`, `observaciones`
  (nota del profe), y del catálogo `ejercicios(nombre, ejercicio_media(tipo, valor))`.
- Período: `alumnos.periodo_inicio/periodo_fin/mensaje_periodo` (vigente) y
  `periodos_archivados` (cerrados, con `inicio/fin/mensaje/numero`).

`obtenerRutinaAlumno` de `lib/rutina-admin.ts` **no trae media** (devuelve
`media: []` a propósito para el calendario). El export necesita una lectura
propia (nueva función en un archivo nuevo, ej. `lib/exportar-rutina/datos.ts`)
que traiga bloques + ejercicios + media **sólo de los días pedidos** y filtrando
por `alumno_id`. No se modifica `obtenerRutinaAlumno`.

Formato de textos: reutilizar `formatearRepeticiones` / `formatearObjetivo`
(`lib/repeticiones.ts`), `prescripcion`, `minutosDelCiclo` y `ETIQUETA_MODALIDAD`
(`lib/bloques-cronometrados.ts`), `agruparEnCorridas` y `nombreDeGrupo` /
`cantidadDeVueltas` (`lib/agrupamiento.ts`), `descansoEfectivo` / `DESCANSO_POR_DEFECTO`
(`lib/descanso.ts`), `colorDeBloque` (`lib/bloque-nombres.ts`). El papel tiene
que decir lo mismo que la app.

Semántica que el PDF tiene que respetar:
- **Biserie/triserie/circuito:** corrida de ejercicios consecutivos con
  `agrupadoConAnterior` (el flag del primero se ignora). Se hacen alternados.
- **AMRAP:** tantas vueltas como se pueda del circuito en `duracionSegundos`.
- **EMOM:** cada minuto arranca un intervalo; cada corrida (ejercicio suelto o
  grupo) es un minuto, en orden; el ciclo se repite `vueltas` veces.
  Duración total = `minutosDelCiclo × vueltas` minutos.
- **Descanso:** null = 1:30 por defecto. Mostrarlo sólo si es distinto del defecto
  (en Lectura fácil puede mostrarse siempre; decisión del builder).
- **Por tiempo:** el número son segundos (o minutos en filas viejas, ver
  `unidadTiempo` + `aSegundos`). Nunca mostrar el número crudo.

## 7. Cómo se genera (decisiones técnicas)

**Decisión de Claude, aceptada por el usuario en la conversación:** el PDF se
genera **en el servidor** con **`@react-pdf/renderer`** (dibuja el A4 directo,
control real de saltos de página, fuentes embebidas, archivos livianos), no con
"imprimir página" del navegador (inconsistente en celulares) ni con Chromium
headless (pesado en Vercel).

- **Endpoint:** route handler del App Router bajo `app/api/admin/...` (ej.
  `POST /api/admin/exportar-rutina`) que recibe la selección y las opciones,
  y devuelve `application/pdf`. Leer la guía de route handlers de Next 16 en
  `node_modules/next/dist/docs/` antes de escribirlo (AGENTS.md).
- **Permisos:** `getAdminActual()`; sin admin → 401. Validar UUIDs; todos los
  días pedidos tienen que ser del `alumnoId` (si no, 404/400). Es sólo lectura.
- **Runtime:** Node.js (no Edge). Puede hacer falta `serverExternalPackages` en
  `next.config.ts` para `@react-pdf/renderer`; verificarlo con `next build`.
- **Fuentes:** Bebas Neue (títulos) e Inter (texto), los mismos de la marca.
  Archivos TTF estáticos (licencia OFL) dentro del repo y registrados con
  `Font.register` desde ruta local; no se bajan de Google en runtime. Desactivar
  la separación en sílabas automática (o definir un callback que no corte
  palabras en español de forma rara).
- **Fotos:** las imágenes de `ejercicio_media` (`tipo: "imagen"`, bucket público
  `ejercicio-media`) pueden estar en WebP, que react-pdf no soporta. Se bajan en
  el servidor y se convierten a **JPEG** reducido con `sharp` (agregarlo como
  dependencia explícita; hoy viene transitivo de Next). Tamaño objetivo:
  ~600 px de lado mayor en Profesional, ~900 px en Lectura fácil, calidad ~75.
  Caché por URL dentro del pedido (el mismo ejercicio repetido en 12 semanas se
  convierte una vez). Bajadas en paralelo con límite y timeout; si una falla, el
  ejercicio se dibuja **sin foto** (nunca rompe el PDF).
- **"Imagen útil":** el primer media `tipo: "imagen"` del ejercicio que se pueda
  bajar y decodificar. **Nunca** usar miniaturas de YouTube como foto.
- **QR:** al primer media `tipo: "youtube"` del ejercicio (la URL guardada en
  `valor`). Generado con una librería de QR (ej. `qrcode`, su matriz dibujada
  como vector `Svg` de react-pdf, no como imagen), con nivel de corrección medio
  y zona de silencio. Si el ejercicio no tiene video, no hay QR ni hueco.
- **Peso del archivo:** objetivo orientativo < 5 MB para un período de 4 semanas
  con fotos en Profesional. Si react-pdf duplica la misma imagen por cada uso,
  buscar la forma de reutilizarla (misma instancia/buffer) y, si no se puede,
  documentarlo y bajar el tamaño de las fotos.
- **Nombre del archivo:** `Rutina - {Nombre del alumno} - {selección}.pdf`
  (ej. "Semana 2", "Semana 1 Día 3", "Período completo", "Selección").

## 8. Interfaz de exportación (admin)

En la ficha del alumno (`app/admin/entrenamientos/alumnos/[id]/AlumnoDetalle.tsx`),
un botón **"Exportar PDF"** cerca del selector de período/semanas, que abre
una hoja/modal (reusar `HojaInferior` o el patrón de modales que ya usa el
admin; respetar DESIGN.md oscuro de la app). Agregar el botón es la única
modificación a archivos existentes del admin; no cambia ningún comportamiento.

Contenido del panel, en este orden:

1. **Qué exportar**
   - Período: vigente (por defecto) o uno archivado (si el admin está mirando
     un archivado, arranca en ese).
   - Alcance: **Día · Semana · Período completo · Personalizado**.
     - Día y Semana arrancan en el día/semana que el admin tiene seleccionado.
     - Personalizado: lista de días agrupados por semana con casillas, y una
       casilla por semana para marcarla entera. El orden del PDF es siempre el
       del plan (semana, día), no el del clic.
   - Se muestra cuántos días quedan seleccionados. Sin días → botón deshabilitado.
2. **Estilo:** Profesional / Lectura fácil (tarjetas grandes con una mini
   muestra de cada uno). Por defecto: **Lectura fácil** (es el público principal;
   decisión de Claude, ver §13).
3. **Opciones** (interruptores independientes):
   - Portada — por defecto **sí** para Período completo/Semana/Personalizado de
     más de un día, **no** para un solo día.
   - Fotos de los ejercicios — por defecto **sí** (sólo aparecen donde hay imagen útil).
   - QR al video — por defecto **no**.
   - Espacios para anotar — por defecto **sí** en Lectura fácil, **no** en Profesional
     (al cambiar de estilo se ajusta el default si el admin no lo tocó).
4. **Vista previa** y **Descargar PDF**.

**Vista previa:** genera el mismo PDF (misma llamada) y lo muestra adentro del
panel antes de descargar, para poder volver atrás y cambiar opciones. En el
celular un `<iframe>` con un PDF no se ve (Android no lo renderiza y iOS muestra
sólo la primera página), así que la vista previa dibuja las páginas con
**pdf.js** (`pdfjs-dist`, cargado sólo al abrir la vista previa) como imágenes
apiladas, con "Página X de Y". Desde la vista previa, "Descargar" reusa el
mismo archivo ya generado (no lo vuelve a pedir). Si pdf.js resulta muy costoso
de integrar con Turbopack, alternativa aceptable: iframe en escritorio y, en
celular, abrir el PDF en una pestaña nueva — documentar la razón.

Estados: generando (con indicador; un período largo con fotos puede tardar
unos segundos), error (mensaje en lenguaje llano + reintentar), vacío.

## 9. Sistema de composición visual

### 9.1 Principios

- **Papel blanco, tinta negra, rojo de marca como detalle.** El rojo crimson
  (`#c91725`) aparece en: el logo, filetes finos, numerales, el eyebrow de marca,
  marcas de bloque. Nunca rellenos grandes. Todo texto de lectura en negro o
  casi negro (`#111`–`#1a1a1a`). En Lectura fácil, ningún texto de contenido en gris.
- **Bebas Neue sólo para títulos** (portada, título de día, nombre de bloque,
  numerales grandes); todo lo demás en Inter. Misma "regla del grito único" que
  DESIGN.md, adaptada a página: un título grande por día.
- **Composición editorial**, no grilla de planilla: jerarquía por tamaño, peso y
  aire; separadores finos; tarjetas definidas por un filete lateral o un
  contorno fino, no por cajas rellenas.
- **B/N primero:** cada elemento se distingue sin color (texto, forma, posición).

### 9.2 Colores de bloque para papel

`colorDeBloque` devuelve colores pensados para pantalla oscura (Movilidad es
casi blanco, "Recovery" no tiene color). Se define un mapa para papel en el
módulo del PDF (sin tocar `lib/bloque-nombres.ts`), con tonos lo bastante
oscuros para usarse como filete/marca sobre blanco y que en B/N queden como
grises distinguibles:

- Movilidad → gris piedra oscuro; Recovery o elongación / Otro / nombre libre →
  gris neutro; Activación → azul; Bloque 1 → violeta; Bloque 2 → naranja;
  Bloque 3 → celeste oscurecido; Bloque 4 → verde; Bloque 5 → mostaza
  oscurecido; Fuerza → rojo de marca; Potencia → naranja; Aeróbico → rosa.

Cada color se usa sólo como: filete vertical de la sección del bloque (3–4 pt),
la marca cuadrada/redonda junto al nombre del bloque y el número del ejercicio.
Nunca como fondo de área grande (como mucho un tinte ≤ 8 % detrás de una
etiqueta chica). El nombre del bloque siempre está escrito.

### 9.3 Estructura del documento

1. **Portada (opcional)** — una página. Logo RP grande, eyebrow "PROFESOR RAMIRO
   PAZ", título en Bebas ("PLAN DE ENTRENAMIENTO"), nombre del alumno, qué
   incluye (ej. "Período 3 · Semanas 1 a 4 · 12 días"), fechas del período si
   existen (inicio–fin), y el **mensaje del período** del profe si hay, como
   cita destacada. Mucho aire, sin fondos.
2. **Cómo leer esta guía** — bloque corto (media página o al pie de la portada;
   sin portada, al comienzo del primer día). Sólo explica lo que **aparece** en
   el documento: "4 × 10 = 4 series de 10 repeticiones", "c/lado", "al fallo",
   tiempo, descanso, biserie/triserie, AMRAP, EMOM, cómo usar los espacios para
   anotar. En Lectura fácil esta sección es más grande y con ejemplos.
3. **Un día por página nueva.** Encabezado del día: eyebrow "SEMANA 2 · DÍA 3",
   título del día (nombre si existe, si no "Día 3") en Bebas, y una línea con
   resumen (cantidad de bloques/ejercicios). Si el día tiene **"Antes de
   empezar"** (`mensajePrevio`), va arriba como recuadro de nota del profe
   (filete rojo a la izquierda, texto completo, respeta saltos de línea).
4. **Bloques** en orden, cada uno con encabezado: marca de color + nombre del
   bloque + (si es especial) etiqueta de modalidad.
5. **Ejercicios** como tarjetas (ver 9.4).
6. **Registro del día (si "Espacios para anotar")** al final de cada día: Fecha
   ____ · Esfuerzo del 1 al 10 (fila de números para marcar con un círculo) ·
   líneas para notas / "¿Qué le querés contar a tu profe?". Texto neutro, sin
   prescripciones.
7. **Encabezado y pie de página en todas las páginas salvo la portada:**
   arriba, eyebrow de marca chico + logo RP chico; abajo, nombre del alumno,
   "Semana X · Día Y" de la página, y "Página N de M". Discretos, en gris medio
   (son la única excepción al "nada de gris": no es contenido de lectura).

### 9.4 Tarjeta de ejercicio

Contenido: número del ejercicio dentro del día (o del bloque; ver §13), nombre,
prescripción grande ("4 × 10", "3 × 30 s c/lado", "3 series al fallo",
"8-8-6-4"), descanso si corresponde, **nota del profe** (`observaciones`)
completa en estilo cita, foto (si la opción está activa y hay imagen útil), QR
(si la opción está activa y hay video) con una leyenda chica "Escaneá para ver
el video", y espacios para anotar (si la opción está activa).

Layout adaptativo **sin huecos**: con foto → foto a la izquierda y texto a la
derecha (Profesional) o foto grande arriba/al costado (Lectura fácil); sin foto
→ el texto ocupa todo el ancho; el QR va a la derecha sólo si existe. Nunca un
marco vacío.

**Espacios para anotar por ejercicio:** una fila por serie con casilleros:
`Serie 1  [ kg ]  [ reps ]`. Adaptar: `sinPeso` → sin kg; `tipoMedida: tiempo`
→ casillero "tiempo" en vez de reps; `alFallo` → reps sin objetivo; `porLado` →
nota "por lado". Estilo de casilleros: contorno fino gris oscuro, sin relleno.
Con muchas series (ej. 8) se arma en dos filas antes que achicar los casilleros.

**Una tarjeta nunca se parte entre páginas** (`wrap={false}`). Si una nota del
profe es tan larga que la tarjeta no entra en una página entera, se permite
partir sólo ese caso (evitar que react-pdf deje la página en blanco o desborde);
la prueba de textos extensos cubre esto. El encabezado de bloque nunca queda
solo al pie (`minPresenceAhead` o equivalente).

### 9.5 Biseries / triseries / circuitos

Se conserva la relación visual: un contenedor común con un **corchete/filete
vertical** que une las tarjetas del grupo, una etiqueta "BISERIE" / "TRISERIE" /
"CIRCUITO" (de `nombreDeGrupo`) con "alterná los ejercicios · N vueltas" (de
`cantidadDeVueltas`), y los ejercicios numerados como **A1, A2** (B1, B2 para el
siguiente grupo del día). Si un grupo no entra en lo que queda de página, va
entero a la página siguiente; si el grupo solo no entra en una página, se
permite partir entre tarjetas (nunca dentro de una), repitiendo la etiqueta del
grupo "(continúa)".

### 9.6 Bloques AMRAP y EMOM

Presentación diferenciada y entendible para alguien que nunca oyó la sigla:

- **AMRAP:** encabezado con una "insignia" de contorno (no relleno) "AMRAP ·
  12 MIN" y una frase en llano: "Hacé tantas vueltas como puedas de este
  circuito en 12 minutos." Ejercicios como lista de circuito numerada con su
  `prescripcion` ("10", "30 s", "12 c/lado"), sin series. Registro (si está
  activo): "Vueltas completas: ____  + repeticiones extra: ____".
- **EMOM:** insignia "EMOM · 4 VUELTAS · 12 MIN" y frase "Cada minuto, al
  arrancar el minuto, hacé lo que dice ese minuto; descansá lo que sobre." Lista
  **por minuto**: "Minuto 1 — Sentadilla 10", "Minuto 2 — Remo 12 + Plancha 30 s"
  (grupos comparten minuto), y "Repetir el ciclo 4 veces". Registro: casilleros
  por vuelta para tildar.
- Un bloque especial sin ejercicios no se dibuja.

### 9.7 Estilo Profesional

Para quien lo lee en el celular o lo quiere compacto. Texto base ~10 pt, nombre
de ejercicio ~13 pt, título de día ~34 pt Bebas. Márgenes ~16 mm. Fotos
~30 mm. Varias tarjetas por página. Tono sobrio, aspecto de guía de autor.

### 9.8 Estilo Lectura fácil

Para adultos mayores. Prioriza: **fotos grandes** (≥ 55–60 mm), **texto grande**
(texto base ≥ 14 pt, nombre de ejercicio ≥ 20 pt, prescripción ≥ 22 pt, nada
por debajo de 12 pt salvo el pie de página), **contraste alto** (negro puro
sobre blanco en todo el contenido), **espaciado generoso**, **un ejercicio por
fila**, número de ejercicio grande y bien visible para "¿por cuál voy?",
prescripción también escrita en palabras ("4 series de 10 repeticiones"), y
espacios para anotar más grandes. Menos ejercicios por página es correcto.

### 9.9 Tono del texto fijo

- Neutro, en segunda persona del alumno con voseo ("Hacé", "Anotá"), consistente
  con la app. Nada en primera persona de Rami ni firmas personales.
- Nada prescriptivo sobre el cuerpo del alumno.
- Los textos del profe (nota del período, "Antes de empezar", notas de
  ejercicio) van **literales**, respetando saltos de línea.
- La app se llama "RP Entrenamiento"; la marca, "Profesor Ramiro Paz".

### 9.10 Casos sin datos

- Selección sin días → no se puede exportar (botón deshabilitado, mensaje).
- Día sin bloques/ejercicios → la página del día igual aparece con su encabezado
  y una nota sobria "Este día todavía no tiene ejercicios cargados." (en
  Profesional puede compartir página con el siguiente día en vez de ocupar una
  hoja entera; decisión del builder si queda mejor).
- Bloque sin ejercicios → se omite.
- Ejercicio sin foto/video → layout sin hueco (9.4).
- Período sin fechas/mensaje → la portada omite esas líneas.
- Alumno sin período vigente cargado pero con días → se exporta igual (los días
  son del período vigente por `periodo_archivado_id is null`).

## 10. Arquitectura del código (orientativa)

Archivos nuevos, sin tocar los existentes salvo el botón y `package.json`/`next.config.ts`:

- `lib/exportar-rutina/modelo.ts` — **puro**: de (días + bloques + opciones) a
  un "documento" ya resuelto (secciones, numeración A1/A2, textos de
  prescripción, minutos de EMOM, qué leyendas incluir, nombre de archivo). Es lo
  que más tests tiene.
- `lib/exportar-rutina/datos.ts` — `server-only`: lecturas con `supabaseAdmin`.
- `lib/exportar-rutina/imagenes.ts` — `server-only`: bajada + conversión a JPEG con caché.
- `lib/exportar-rutina/qr.ts` — matriz QR.
- `lib/exportar-rutina/pdf/*.tsx` — componentes react-pdf (documento, portada,
  día, bloque, tarjeta, grupo, AMRAP, EMOM, registro, estilos por tema, paleta papel, fuentes).
- `app/api/admin/exportar-rutina/route.ts` — endpoint.
- `app/admin/entrenamientos/alumnos/[id]/ExportarPdf*.tsx` — panel + vista previa.
- Fuentes TTF y logo (PNG para PDF, con transparencia) en una carpeta del repo
  que el servidor pueda leer en Vercel (verificar que se incluyan en el bundle
  de la función, ej. `outputFileTracingIncludes` si hace falta).

## 11. Pruebas y validación

Vitest (ya configurado). Fixtures sintéticos, **nunca la base real** (el
`.env.local` apunta a producción).

- **Modelo (unitarias):** numeración de grupos A1/A2/B1, EMOM por minuto con
  grupos compartiendo minuto, prescripciones (tiempo, por lado, al fallo,
  variables 8-8-6), leyenda sólo con lo que aparece, nombre de archivo, orden de
  días en Personalizado, descanso por defecto vs propio, defaults de opciones.
- **Generación (integración):** renderizar a buffer y verificar que es un PDF
  válido y la cantidad de páginas esperada, en ambos estilos, para:
  - documento corto (1 día, 1 bloque),
  - documento largo (período de 12 semanas × 4 días),
  - textos extensos (nombre de ejercicio muy largo, nota del profe de varios
    párrafos, "Antes de empezar" largo, nota que no entra en una página),
  - bloques especiales (AMRAP, EMOM con grupos, biserie, triserie, grupo largo),
  - casos sin datos (día vacío, bloque vacío, sin fotos, sin videos, sin período),
  - fotos (imagen válida, imagen rota/caída → sin foto, WebP convertido) y QR.
- **Endpoint:** 401 sin admin, 400 con selección inválida, días de otro alumno rechazados.
- **Validación visual:** script que genera PDFs de muestra desde los fixtures y
  los rasteriza a PNG para mirarlos página por página (saltos, huérfanos,
  huecos, B/N). Revisar también una versión en escala de grises.
- `npm run lint`, `npm test`, `next build`.

## 12. Entrega

- Directo sobre `main` local, commits en español como el resto del repo. Cada
  commit tiene que dejar `main` funcionando (lint, tests y build), porque no hay
  rama que aísle el trabajo a medias.
- Al terminar: versión **2.37** en `lib/version.ts` (regla del proyecto: cada
  cambio subido suma .01). Es una herramienta del admin: no lleva slide de novedades.
- No se pushea ni mergea sin preguntar.

## 13. Decisiones tomadas por Claude (para revisar)

- Estilo por defecto al abrir el panel: **Lectura fácil**.
- Portada por defecto: sí para más de un día, no para un día suelto.
- Espacios para anotar por defecto: sí en Lectura fácil, no en Profesional.
- Numeración: **por día**, un número por *paso*. Un ejercicio suelto es un paso
  (1, 2…); una biserie/triserie es un paso y sus ejercicios llevan letra (3A, 3B,
  3C); un bloque AMRAP o EMOM entero es un paso (5), y adentro su circuito se
  lista con letras (AMRAP: 5A, 5B…) o por minuto (EMOM: "Minuto 1", "Minuto 2"…).
  Así el alumno dice "voy por el 3B" sin depender del bloque. (Esto reemplaza la
  notación A1/A2 mencionada en §9.5.)
- El botón "Exportar PDF" queda **deshabilitado (con aviso al pasar el cursor)
  mientras el admin está en "Editar rutina"** (el estado `modoEdicion` ya vive en
  `AlumnoDetalle`), para que nunca se exporte sin querer una versión vieja con
  cambios sin guardar. Se exporta el período que se está mirando en la ficha; para
  otro período se lo cambia arriba como siempre.
- Implementado: la vista previa dibuja las páginas con pdf.js (sin iframe). Fotos
  a 420 px (Profesional) / 1000 px (Lectura fácil) en JPEG calidad 72. Un grupo de
  más de 4 ejercicios puede partirse entre páginas (sin repetir la etiqueta
  "continúa"). No se usa Inter ExtraBold: el archivo corrompía letras sueltas.
- **Fotos:** al 2026-11-02 ningún ejercicio del catálogo tiene imagen cargada
  (1.214 de 1.221 tienen sólo video de YouTube, guardado como id del video en
  `ejercicio_media.valor`). Por pedido del usuario no se usan miniaturas de
  YouTube: el PDF sale sin fotos hasta que se carguen imágenes, y el diseño sin
  foto es el caso principal y tiene que verse completo. La URL del QR se arma con
  el id (`https://youtu.be/{id}`, o la URL tal cual si ya viene completa).
- Descanso: se muestra sólo si es distinto de 1:30 en Profesional; siempre en Lectura fácil.
- Vista previa con pdf.js para que funcione en el celular.
- Sin libro de marca en el repo: referencia DESIGN.md + logo RP raster
  (`public/og-mark.png`, 460 px, suficiente para ~3 cm impreso). Si llega el
  libro de marca o el logo vectorial, se ajusta la paleta/tipografías del módulo PDF.
