---
name: Turnero Antropométrico
description: Reserva de turnos de antropometría con la identidad visual de Profesor Ramiro Paz
colors:
  bg: "#060d19"
  surface: "#0f1927"
  surface-high: "#1a2434"
  ink: "#f2f5fb"
  body: "#cbd1da"
  muted: "#8e96a2"
  lime: "#b7ff2c"
  blue: "#1e64ef"
  danger: "#ff5c5c"
typography:
  display:
    fontFamily: "'Bebas Neue', Impact, system-ui, sans-serif"
    fontSize: "clamp(2.25rem, 6vw, 3.75rem)"
    fontWeight: 400
    lineHeight: 0.95
    letterSpacing: "-0.02em"
  title:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "normal"
  body:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.5
    letterSpacing: "normal"
  label:
    fontFamily: "Inter, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.08em"
rounded:
  sm: "10px"
  md: "16px"
  lg: "24px"
  pill: "999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "20px"
  lg: "32px"
components:
  button-primary:
    backgroundColor: "{colors.lime}"
    textColor: "{colors.bg}"
    rounded: "{rounded.pill}"
    padding: "16px 28px"
  button-primary-disabled:
    backgroundColor: "{colors.surface-high}"
    textColor: "{colors.muted}"
    rounded: "{rounded.pill}"
    padding: "16px 28px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.body}"
    rounded: "{rounded.lg}"
    padding: "20px"
---

# Design System: Turnero Antropométrico

## 1. Overview

**Creative North Star: "El carrusel de Instagram, convertido en herramienta."**

Este no es un sitio de wellness: es la marca de entrenamiento de Profesor Ramiro Paz haciendo su trabajo en forma de reserva de turnos. Fondo negro azulado casi total, dos acentos neón (verde lima y azul eléctrico) usados con la misma dureza que en sus carruseles ("8 HORAS SENTADO", números gigantes en lime), tipografía de título en mayúsculas bien pesada. La app sigue siendo una herramienta —reservar un turno, cargar días de atención— así que la agresividad visual nunca puede costarle claridad al flujo: los títulos gritan, los formularios no.

Rechaza explícitamente cualquier cosa que huela a wellness/spa genérico: nada de pasteles, nada de celestes o verdes suaves, nada de tipografía redondeada tipo salud corporativa.

**Key Characteristics:**
- Fondo casi negro (#060d19) en todo el sitio, no solo en secciones "de impacto".
- Verde lima (#b7ff2c) para toda acción primaria, estado activo y estados de hover/foco interactivos; azul eléctrico (#1e64ef) para superficies secundarias con carga semántica puntual (día de hoy, franja del panel admin).
- Titulares en Bebas Neue, todo mayúsculas, tracking negativo, line-height apretado — el mismo peso visual que "TU CUERPO NO FUE HECHO PARA ESTAR SENTADO".
- Cuerpo de texto e inputs en Inter: legible, sin decoración, la marca no compite ahí.
- Bordes casi inexistentes; la separación de superficies se hace con capas de oscuridad (bg → surface → surface-high), no con líneas.

## 2. Colors

Paleta Committed: el fondo oscuro y los dos acentos neón cubren la mayoría de cada pantalla; no es un acento tímido sobre blanco.

### Primary
- **Lima ácido** (#b7ff2c / oklch(0.92 0.23 128)): acción primaria (botón "Confirmar turno", "Generar turnos"), estado seleccionado, indicadores de "hay turnos cargados". Es el color que dice "tocá acá".

### Secondary
- **Azul eléctrico** (#1e64ef / oklch(0.55 0.22 262)): superficies secundarias con carga semántica puntual (día de hoy en el calendario admin, franja del panel admin). No compite con el lima como acción primaria; es apoyo, nunca el CTA principal.

### Neutral
- **Fondo** (#060d19): color de página en todo el sitio, público y admin.
- **Superficie** (#0f1927): cards, inputs, secciones agrupadas.
- **Superficie alta** (#1a2434): elementos dentro de una superficie (ej. celdas de calendario sobre la card del admin).
- **Tinta** (#f2f5fb): titulares y texto de alto énfasis.
- **Cuerpo** (#cbd1da): texto de párrafo, valores de formulario.
- **Muted** (#828a96): texto secundario, placeholders, ayudas — contraste 5.5:1 sobre fondo, no bajar de ahí.

### Named Rules
**La regla del 4.5:1.** Ningún texto de cuerpo va en azul eléctrico directo sobre el fondo (contrasta 3.8:1, insuficiente para texto normal). El azul se usa como *relleno* (con tinta encima) o en titulares grandes/bold, nunca como color de texto pequeño sobre `bg`.

## 3. Typography

**Display Font:** Bebas Neue (system-ui como fallback)
**Body Font:** Inter (system-ui como fallback)

**Character:** Un contraste de peso extremo a propósito — titulares que pesan como un golpe, cuerpo que se lee sin esfuerzo. La marca vive en los títulos; el producto vive en el cuerpo.

### Hierarchy
- **Display** (Bebas Neue 400, `clamp(2.25rem, 6vw, 3.75rem)`, line-height 0.95, letter-spacing -0.02em, MAYÚSCULAS): H1 de cada página ("RESERVÁ TU ANTROPOMETRÍA", "TURNOS").
- **Title** (Inter 700, 1.125rem, line-height 1.2): títulos de paso/sección dentro del flujo ("1 Elegí el día").
- **Body** (Inter 400, 1rem, line-height 1.5): texto de párrafo, valores de input, listas.
- **Label** (Inter 700, 0.75rem, letter-spacing 0.08em, MAYÚSCULAS): eyebrows de marca ("PROFESOR RAMIRO PAZ"), labels de formulario, badges de estado.

### Named Rules
**La regla del grito único.** Solo el H1 de cada pantalla usa Bebas Neue. Si todo grita, nada grita — subtítulos y botones usan Inter en peso alto, no la display font.

## 4. Elevation

Sin sombras. La profundidad se transmite por capas de oscuridad (bg #060d19 → surface #0f1927 → surface-high #1a2434) y por el brillo propio del lima/azul, no por `box-shadow`. Excepción puntual: un resplandor de color (`box-shadow` con el propio acento en baja opacidad) detrás de botones primarios, como eco del "glow" neón del carrusel — nunca gris.

### Shadow Vocabulary
- **glow-lime** (`box-shadow: 0 8px 24px -8px rgb(183 255 44 / 45%)`): detrás del botón primario y del check de éxito.
- **glow-blue** (`box-shadow: 0 8px 24px -8px rgb(30 100 239 / 40%)`): detrás de elementos azules destacados (día de hoy en el calendario).

### Named Rules
**La regla del brillo, no la sombra.** Ningún `box-shadow` gris. Si un elemento necesita elevarse, se ilumina con su propio color o sube una capa de superficie.

## 5. Components

### Buttons
- **Shape:** píldora completa (`border-radius: 999px`).
- **Primary:** fondo lima (#b7ff2c), texto `bg` (#060d19) en Inter 700, padding 16px 28px, `glow-lime` detrás. El contraste bg-sobre-lima es 16:1, holgado.
- **Disabled:** fondo `surface-high`, texto `muted`, sin glow.
- **Hover/Focus:** el botón sube 1-2px (`translateY(-2px)`) y el glow crece; sin cambio de color (el lima ya es el pico de energía).
- **Secondary/Ghost:** borde 1.5px `surface-high`, texto `body`, fondo transparente; hover pasa el borde a lima.

### Cards / Containers
- **Corner Style:** 24px (`rounded.lg`) en cards de sección, 16px en elementos internos (inputs, celdas).
- **Background:** `surface` sobre `bg`; nunca blanco.
- **Shadow Strategy:** ninguna; ver Elevation.
- **Border:** ninguno por defecto; solo aparece (1px `surface-high`) para separar inputs del fondo de la card.

### Inputs / Fields
- **Style:** fondo `surface-high`, texto `ink`, sin borde en reposo, radius 16px.
- **Hover** (solo desktop, `hover: hover` + `pointer: fine`): borde interno de 1.5px en lima al 45%, vía `box-shadow` inset — no mueve layout.
- **Focus:** anillo de 2px en lima (`box-shadow: 0 0 0 2px var(--lime)`), no cambia el fondo. Mismo verde que el resto de los estados interactivos del sitio.
- **Error:** texto y anillo en `danger` (#ff5c5c), fondo se mantiene.

### Navigation
- No hay nav persistente. La home (`/`) es una pantalla de decisión con dos opciones —"Nuevo turno" (card lima, primaria) y "Gestionar turno" (card ghost, borde `surface-high`)— y de ahí en más cada flujo es lineal (día → hora → datos → éxito, o buscar → encontrado → reprogramar/cancelar). El admin es un panel único, accesible directo por `/admin` (sin link visible desde el flujo del paciente). Dentro de cada flujo, un link "Inicio" (texto `muted`, tamaño label) vuelve a la home; el cruce directo entre flujos ("¿Ya tenés un turno? Gestionalo acá") se mantiene como atajo discreto.

### Calendario admin (componente de marca)
Grilla 7 columnas sobre `surface`. Celdas de día: `surface-high` en reposo, lima sólido + texto `bg` cuando están seleccionadas para carga, punto lima chico cuando ya tienen turnos cargados. El botón de borrar por día es un badge rojo diminuto, nunca protagonista.

**La regla del borde vs. el brillo.** El día de hoy se marca con `border` azul (dato fijo, no interactivo); el hover/selección se marca con `box-shadow` lima (`.hover-select`, acción disponible). Nunca la misma propiedad CSS para dos significados distintos en el mismo elemento — así no compiten entre sí cuando "hoy" también es hoverable.

## 6. Do's and Don'ts

### Do:
- **Do** usar fondo casi negro (#060d19) en toda página, pública y admin, sin excepciones "más suaves" para el admin.
- **Do** reservar Bebas Neue exclusivamente para el H1 de cada pantalla; todo lo demás en Inter.
- **Do** usar lima (#b7ff2c) solo para la acción primaria y estados seleccionados — si aparece en más de un elemento por pantalla fuera de esos casos, es demasiado.
- **Do** verificar 4.5:1 en cualquier texto nuevo sobre `bg` o `surface` antes de shippear.

### Don't:
- **Don't** usar pasteles, celestes o verdes suaves, ni tipografía redondeada tipo salud/wellness genérico — es la marca que este proyecto explícitamente rechaza.
- **Don't** poner texto de cuerpo en azul eléctrico directo sobre el fondo (falla contraste); el azul es relleno o texto grande/bold únicamente.
- **Don't** usar `box-shadow` gris para elevar algo; en este sistema la profundidad es color o capa, no sombra neutra.
- **Don't** meter una tercera familia tipográfica “para variar” — Bebas Neue + Inter es el sistema completo.
