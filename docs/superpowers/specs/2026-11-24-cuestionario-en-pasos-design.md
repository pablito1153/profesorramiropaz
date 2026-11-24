# Cuestionario del alumno en 4 pasos — diseño

Fecha: 2026-11-24 · Estado: aprobado en la conversación (estilo C elegido sobre bocetos)

## Para qué

El cuestionario inicial (`app/entrenamientos/cuestionario/`) junta los datos personales y de salud que el profe usa para armar el plan. Hoy es una página larga de 13 preguntas con dos tipos de problema:

- **Calidad del dato.** Las tres escalas 1–10 arrancan en 5 y se guardan aunque el alumno no las toque; peso y altura sólo exigen `> 0` (en producción hay 2 pesos fuera de 25–300 kg — 12 y 533 — y una altura cargada en metros); horas deseadas acepta 0; la limitación física es de opción única aunque alguien pueda tener varias.
- **Experiencia.** El error sale de a uno, abajo de todo, sin marcar la pregunta; el semáforo de 4 colores no significa nada ("Retomando" y "No estoy entrenando" en rojo); visualmente no acompaña la onda moderna/deportiva del resto de la app.

Del lado del profe (`PerfilAlumnoCard` en `app/admin/entrenamientos/alumnos/[id]/AlumnoDetalle.tsx`) todo pesa igual: una lesión o una condición médica no se destacan, y no se ve cuándo actualizó el alumno sus respuestas.

## Objetivos

1. Cuestionario en **4 pasos por tema**, con estética de la app (Bebas Neue en títulos, rojo de marca, chips).
2. Datos más confiables: escalas sin valor por defecto, rangos razonables, altura en metros convertida sola, limitaciones múltiples.
3. Errores en la pregunta que los causa, por paso.
4. En el admin: destacar lesión/condición médica cuando son "Sí" y mostrar la fecha de última actualización.

## No-objetivos

- Preguntas nuevas (teléfono, medicación, contacto de emergencia).
- Que el profe edite las respuestas del alumno.
- Corregir los datos raros que ya hay en producción (se corrigen solos cuando el alumno vuelve a guardar; el formulario no lo deja guardar fuera de rango).
- Tocar los textos de las preguntas más allá de lo necesario (tono: ver memoria "tono en temas de salud").

## Anti-objetivos

- Que el alumno pierda lo que cargó en un paso al ir y volver.
- Que el primer ingreso quede bloqueado (el `proxy.ts` obliga a completarlo) por un bug del paso a paso.
- Que la app desplegada se rompa en la ventana entre migración y push.

## Enfoques considerados

Se mostraron tres bocetos en el navegador:

- **A · Una pregunta por pantalla.** El más deportivo, pero 13 pantallas cansan y editar desde el Perfil obliga a saltar.
- **B · Una página con bloques por tema.** El cambio más chico, pero no gana el "ritmo de app".
- **C · 4 pasos por tema** ← **elegido.** Ritmo de app sin 13 pantallas; cada paso es un tema que se entiende solo.

## Diseño

### Pasos

| Paso | Eyebrow | Preguntas |
|---|---|---|
| 1 | Vos | fecha de nacimiento · peso y altura |
| 2 | Tu salud | condición médica (+cuál) · lesión (+cuál y hace cuánto) · limitaciones (varias) + "Otro" |
| 3 | Cómo entrenás | nivel · días que entrena hoy · estado físico · sueño · energía |
| 4 | Qué buscás | objetivos · días y horas por semana deseados · comentarios |

- Arriba: "Paso N de 4", barra segmentada de 4 partes, título del paso en Bebas Neue.
- Abajo: botón "←" (desde el paso 2) y CTA "Siguiente" / en el paso 4 "Guardar".
- **Un solo `<form>`** con un solo submit al final (`guardarPerfilAction` sigue siendo atómico). Los pasos no visibles quedan montados pero ocultos, así no se pierde nada al ir y volver.
- "Siguiente" valida sólo el paso actual en el cliente y marca cada pregunta con error (anillo rojo + mensaje debajo). No avanza hasta que el paso esté bien.
- Si el servidor rechaza, devuelve **qué campo** falló; el form salta al paso de ese campo y lo marca.
- Al cambiar de paso, scroll al principio del formulario.
- **Desde el Perfil** (`desdePerfil`): mismo componente, arranca en el paso 1, y los 4 segmentos de la barra son tocables para saltar a cualquier paso (en el primer ingreso no, para que se recorra en orden). Guardar sigue disponible desde el paso 4.

### Controles

- **Sí / No:** dos chips grandes. El detalle aparece debajo sólo con "Sí".
- **Opción única** (nivel, días actuales): chips/filas neutras, la elegida en rojo de marca. Sin colores de semáforo.
- **Limitaciones:** chips multiselección. "Ninguna" es excluyente: elegirla desmarca las demás y elegir otra desmarca "Ninguna". "Otro (opcional)" sigue como texto libre.
- **Escalas 1–10:** grilla de 10 botones (5×2), **ninguno elegido** en un cuestionario nuevo; obligatorias. Quien ya respondió ve su número.
- Fecha de nacimiento: se mantienen los tres campos actuales (día / mes / año) y su validación.

### Reglas de validación (cliente y servidor iguales, en un helper compartido)

- Peso: 20–400 kg y altura 90–250 cm — **cambio en la implementación:** se reusan los rangos de `lib/imc.ts` (los de una medición de IMC) en vez de los 25–300 / 100–230 de este borrador, así todo cuestionario válido genera el IMC inicial.
- Altura: si el valor es < 3 se toma como metros y se multiplica por 100 (en el cliente al salir del campo, con un aviso; el servidor hace lo mismo por las dudas).
- Horas por semana deseadas: > 0 y ≤ 20.
- Escalas: 1–10 obligatorias.
- Limitaciones: al menos una; valores válidos; "ninguna" sólo sola.
- El resto, como hoy.

### Base de datos (migración versionada en `supabase/migrations/`, aplicada antes del push)

- Columna nueva `limitaciones_fisicas text[] not null`, backfill `array[limitacion_fisica]` para las 55 filas.
- CHECK: no vacía, todos los elementos en `{ninguna, rigidez, articular, fatiga}`, y si contiene `ninguna` tiene un solo elemento.
- **Compatibilidad con la app desplegada:** `limitacion_fisica` (texto) se mantiene. El código nuevo escribe las dos (en la vieja, la primera de la lista). Un trigger puente cubre la ventana migración→push: si una escritura cambia `limitacion_fisica` sin cambiar `limitaciones_fisicas`, sincroniza el array con `array[limitacion_fisica]`. La columna vieja y el trigger se borran en una migración posterior, cuando el código nuevo esté en producción (anotar como deuda, igual que con `categoria`).
- Grants/RLS: mismas que la tabla (la columna nueva hereda; verificar que no haya grants por columna en `alumno_perfiles`).

### Admin

- "Enfermedad o condición médica" y "Lesiones": si es Sí, el dato va en un recuadro destacado (fondo de alerta suave + ícono), para que se vea primero.
- "Limitación física": un badge por cada limitación, con los mismos colores de siempre (el usuario pidió no tocar nada fuera del cuestionario).
- En el encabezado de la tarjeta: "Actualizado el {fecha}" a partir de `updated_at`.

### Versión

Sumar la versión siguiente en `lib/version.ts` (2.50) al subirlo.

## Notas de la implementación

- El envío es manual (`onSubmit` + `startTransition(() => action(datos))`), sin `<form action>`: con `action`, React reinicia el form después de cada respuesta y el `<select>` del mes (controlado) quedaba vacío en el DOM. Ese problema ya existía en el formulario viejo.
- Migración `20261124120000_limitaciones_fisicas_multiples.sql` aplicada a producción el 2026-11-24, antes del push.

## Lo que queda al criterio de quien lo construye

- Nombres de componentes y si los pasos van en archivos separados.
- Animación entre pasos (corta, respetando `prefers-reduced-motion`).
- Texto exacto de los mensajes de error, en el tono actual ("Contanos…", "Elegí…").
