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
  blue: "#1657ee"
  blue-light: "#6d94ff"
  danger: "#ff5c5c"
  whatsapp: "#25d366"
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
    backgroundColor: "{colors.blue}"
    textColor: "{colors.ink}"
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

Este no es un sitio de wellness: es la marca de entrenamiento de Profesor Ramiro Paz haciendo su trabajo en forma de reserva de turnos. Fondo negro azulado casi total, un único acento (azul eléctrico) usado con la misma dureza que en sus carruseles (números gigantes en azul, CTA sólido azul con texto blanco), tipografía de título en mayúsculas bien pesada. La app sigue siendo una herramienta —reservar un turno, cargar días de atención— así que la agresividad visual nunca puede costarle claridad al flujo: los títulos gritan, los formularios no.

Rechaza explícitamente cualquier cosa que huela a wellness/spa genérico: nada de pasteles, nada de verdes, nada de tipografía redondeada tipo salud corporativa. El azul es *el único* acento de marca — no hay un segundo color compitiendo por atención.

> **Nota de corrección:** una versión anterior de este documento describía una paleta de dos acentos neón (verde lima + azul). Eso fue una suposición hecha sin ver el material real de Rami. Al recibir el carrusel de Instagram real (fondo negro/azul marino, un único azul saturado, texto blanco — sin verde en absoluto), la paleta se corrigió a un solo acento. Si algo en este documento contradice el carrusel real, el carrusel gana.

**Key Characteristics:**
- Fondo casi negro (#060d19) en todo el sitio, no solo en secciones "de impacto".
- Azul eléctrico en dos variantes con roles distintos (ver Colors): uno rico/profundo para rellenos sólidos, uno más claro/accesible para texto, íconos, bordes y focos.
- Titulares en Bebas Neue, todo mayúsculas, tracking negativo, line-height apretado.
- Cuerpo de texto e inputs en Inter: legible, sin decoración, la marca no compite ahí.
- Bordes casi inexistentes; la separación de superficies se hace con capas de oscuridad (bg → surface → surface-high), no con líneas.

## 2. Colors

Paleta Committed: el fondo oscuro y el acento azul cubren la mayoría de cada pantalla; no es un acento tímido sobre blanco.

### Primary — dos roles, un solo hue
- **Azul rico** (#1657ee / oklch(0.51 0.22 264)): SOLO para rellenos sólidos donde hay texto/ícono claro encima — botón primario, badge de paso, día seleccionado en el calendario, ícono de ayuda flotante. Contra `surface-high` este tono cae por debajo del piso de contraste no-textual (2.7:1), así que nunca se usa como color de texto/ícono/borde suelto sobre una superficie oscura.
- **Azul claro** (#6d94ff / oklch(0.71 0.14 264)): el acento de uso general — texto de eyebrow, íconos sueltos, bordes, anillos de foco, hover de links. Da ≥4.5:1 contra `bg`/`surface`/`surface-high`, incluido texto pequeño. Es el color que aparece en más lugares del sitio.

Regla simple: **¿el elemento entero es una superficie de color con contenido claro adentro? Azul rico. ¿Es un detalle sobre una superficie oscura (texto, ícono, borde, anillo)? Azul claro.**

### Neutral
- **Fondo** (#060d19): color de página en todo el sitio, público y admin.
- **Superficie** (#0f1927): cards, inputs, secciones agrupadas.
- **Superficie alta** (#1a2434): elementos dentro de una superficie (ej. celdas de calendario sobre la card del admin).
- **Tinta** (#f2f5fb): titulares y texto de alto énfasis; también el texto que va *encima* de un relleno de azul rico (botones, badges).
- **Cuerpo** (#cbd1da): texto de párrafo, valores de formulario.
- **Muted** (#8e96a2): texto secundario, placeholders, ayudas.

### Named Rules
**La regla del 4.5:1.** Ningún texto de cuerpo va en azul rico directo sobre el fondo o sobre `surface-high` (contraste insuficiente, ver arriba). El azul rico se usa como *relleno* (con `ink` encima) o en titulares grandes/bold (≥3:1 alcanza); para cualquier otro texto/ícono/borde suelto sobre fondo oscuro, usar azul claro.

**La excepción WhatsApp.** El botón de WhatsApp en la lista de reservados del admin (`#25d366`) es la única superficie del sitio que no es azul/neutro. Es una excepción deliberada y acotada a ese único componente: el verde de marca de WhatsApp es más reconocible en su contexto (abrir un chat) que forzarlo a la paleta del sitio, y no compite por atención en ningún otro lugar. No es precedente para sumar un segundo acento en ningún otro componente — ver Don'ts.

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

Sin sombras grises. La profundidad se transmite por capas de oscuridad (bg #060d19 → surface #0f1927 → surface-high #1a2434) y por el brillo propio del azul. Excepción puntual: un resplandor de color (`box-shadow` con el propio acento en baja opacidad) detrás de botones primarios, como eco del "glow" del carrusel — nunca gris.

### Shadow Vocabulary
- **glow-blue** (`box-shadow: 0 8px 24px -8px rgb(22 87 238 / 45%)`): detrás de cualquier relleno de azul rico — botón primario, check de éxito, día seleccionado.

### Named Rules
**La regla del brillo, no la sombra.** Ningún `box-shadow` gris. Si un elemento necesita elevarse, se ilumina con su propio color o sube una capa de superficie.

## 5. Components

### Buttons
- **Shape:** píldora completa (`border-radius: 999px`).
- **Primary:** fondo azul rico (#1657ee), texto `ink` (#f2f5fb) en Inter 700, padding 16px 28px, `glow-blue` detrás. Contraste ~5.2:1.
- **Disabled:** fondo `surface-high`, texto `muted`, sin glow.
- **Hover/Focus:** el botón sube 1-2px (`translateY(-2px)`) y el glow crece; sin cambio de color.
- **Secondary/Ghost:** borde 1.5px `surface-high`, texto `body`, fondo transparente; hover pasa el borde a azul claro. Variante con borde azul claro desde el inicio (ej. "Reprogramar horario"): mismo hue que el primario, la fuerza visual la da el relleno (outline vs. sólido), no el color.

### Cards / Containers
- **Corner Style:** 24px (`rounded.lg`) en cards de sección, 16px en elementos internos (inputs, celdas).
- **Background:** `surface` sobre `bg`; nunca blanco.
- **Shadow Strategy:** ninguna; ver Elevation.
- **Border:** ninguno por defecto; solo aparece (1px `surface-high`) para separar inputs del fondo de la card.

### Inputs / Fields
- **Style:** fondo `surface-high`, texto `ink`, sin borde en reposo, radius 16px.
- **Hover** (solo desktop, `hover: hover` + `pointer: fine`): borde interno de 1.5px en azul claro al 45%, vía `box-shadow` inset — no mueve layout.
- **Focus:** anillo de 2px en azul claro (`box-shadow: 0 0 0 2px var(--blue-light)`), no cambia el fondo. Azul claro, no el rico: contra `surface-high` es el único de los dos que pasa 3:1.
- **Error:** texto y anillo en `danger` (#ff5c5c), fondo se mantiene.

### Navigation
- No hay nav persistente. La home (`/`) es la primera bifurcación: "Antropometría" (card azul rico, primaria) vs. "Entrenamientos" (card ghost, borde `surface-high`, con badge "Próximamente"). Elegir Antropometría lleva a una segunda pantalla de decisión (`/antropometria`) con "Nuevo turno" y "Gestionar turno", y de ahí en más cada flujo es lineal (día → hora → datos → éxito, o buscar → encontrado → reprogramar/cancelar). El admin (`/admin`, sin link visible desde el flujo del paciente) es la misma bifurcación en espejo: elegís entre el panel de antropometrías (`/admin/turnos`) y el de entrenamientos (`/admin/entrenamientos`). Dentro de cada flujo, un link "Inicio"/"Admin" (texto `muted`, tamaño label) vuelve a la pantalla anterior; el cruce directo entre flujos ("¿Ya tenés un turno? Gestionalo acá") se mantiene como atajo discreto.

### Calendario admin (componente de marca)
Grilla 7 columnas sobre `surface`. Celdas de día: `surface-high` en reposo, azul rico sólido + texto `ink` cuando están seleccionadas para carga, punto azul claro chico cuando ya tienen turnos cargados (punto pasa a `ink` si la celda está seleccionada, para seguir contrastando contra el relleno azul). El botón de borrar por día es un badge rojo diminuto, nunca protagonista.

**La regla del borde vs. el relleno.** El día de hoy se marca con `border` azul claro (dato fijo, no interactivo); el hover se marca con `box-shadow` azul claro (`.hover-select`, acción disponible); la selección se marca con relleno sólido azul rico. Mismo hue en los tres casos — lo que los distingue es la propiedad CSS (border vs. box-shadow vs. background), nunca dos significados compitiendo por la misma propiedad en el mismo elemento.

## 6. Do's and Don'ts

### Do:
- **Do** usar fondo casi negro (#060d19) en toda página, pública y admin, sin excepciones "más suaves" para el admin.
- **Do** reservar Bebas Neue exclusivamente para el H1 de cada pantalla; todo lo demás en Inter.
- **Do** usar azul rico solo en rellenos sólidos con texto/ícono `ink` encima; azul claro para todo lo demás (texto, íconos, bordes, anillos).
- **Do** verificar 4.5:1 en cualquier texto nuevo sobre `bg` o `surface` antes de shippear.

### Don't:
- **Don't** usar pasteles, verdes, ni tipografía redondeada tipo salud/wellness genérico — es la marca que este proyecto explícitamente rechaza.
- **Don't** poner azul rico como color de texto/ícono/borde suelto sobre `bg` o `surface-high` (falla contraste); ese rol es de azul claro.
- **Don't** usar `box-shadow` gris para elevar algo; en este sistema la profundidad es color o capa, no sombra neutra.
- **Don't** meter una tercera familia tipográfica “para variar” — Bebas Neue + Inter es el sistema completo.
- **Don't** reintroducir un segundo color de acento (verde u otro) — el carrusel real de Rami es monocromático en azul; agregar un segundo hue traiciona la marca real. La única excepción sancionada es el verde de marca de WhatsApp (`#25d366`), acotado al botón de contacto en el admin — ver la regla en Colors.
