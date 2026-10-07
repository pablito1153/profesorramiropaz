# Comunicación profe–alumno Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Implementar las partes A–H del spec, una por tarea, en la rama `comunicacion-profe-alumno`.

**Architecture:** Se extiende `conversacion_mensajes` con anclas a ejercicio/bloque, peso sugerido y video. Las reglas viven en funciones SQL (`security definer`), la UI usa los helpers de `lib/conversaciones*.ts`. Cada parte es una migración aditiva + lib con tests + UI.

**Tech Stack:** Next.js (versión con cambios: leer `node_modules/next/dist/docs/` antes de tocar APIs), Supabase (Postgres + RLS + Storage + Realtime), Tailwind, Vitest.

**Spec:** `docs/superpowers/specs/2026-10-07-comunicacion-profe-alumno-design.md` (leerlo completo antes de empezar).

## Global Constraints

- La base es la de **producción** (el `.env.local` apunta a ella). Migraciones **aditivas**, versionadas en `supabase/migrations/` con timestamp `2026100713xxxx` en adelante, y se aplican con el MCP de Supabase (`apply_migration`) **antes** de probar el código. Nunca borrar ni reescribir datos; no tocar tablas fuera del alcance.
- **No hacer `git push`, ni merge a `main`, ni deploy.** Solo commits locales en la rama `comunicacion-profe-alumno`. Cada tarea termina con un commit.
- Copy en español rioplatense (voseo). En la interfaz del alumno es "Conversación con el profe": nada de "chat". Nada prescriptivo sobre el cuerpo del alumno (encuadrar en el ejercicio/receta, no en la persona). Texto del profe literal.
- Encabezados centrados en mobile, a la izquierda desde `lg` (salvo admin).
- Seguir el estilo de comentarios y nombres del código vecino (comentarios en español, explican el porqué).
- Antes de dar por terminada la tarea: `npx tsc --noEmit` limpio, `npx vitest run` (o el script de tests del `package.json`) sin fallas nuevas y `npx eslint` sobre los archivos tocados sin errores nuevos (hay lint preexistente; no arreglarlo).
- Cuentas de prueba (`alumnos.es_prueba`) ahora sí notifican; el alumno de prueba para E2E es "Alumno de Prueba". Datos de prueba reales: alumno "zzzpablo vozzi" (admin y alumno son la misma persona).
- Versión: `lib/version.ts` ya está en 2.18; cada parte que se cierre suma un paso (2.19, 2.20…).
- RLS siempre: nada de leer con service role en rutas del alumno si la RLS alcanza.

## Review Focus

- Un ancla (`rutina_ejercicio_id`) que ya no existe (el profe borró el ejercicio) no rompe el hilo ni la pantalla del día.
- Alumno cuyo responsable cambió: el nuevo responsable ve los hilos y las respuestas frecuentes del anterior no se mezclan.
- Mensaje con solo ficha/peso/video y texto vacío es válido; texto vacío sin nada de eso se rechaza.
- Conversación vencida (15 días) con video: el archivo no queda huérfano en el bucket.
- Dos admins: las respuestas frecuentes y las notas de fijados de uno no las ve ni edita el otro.

## Tareas (en este orden, secuenciales)

### Task 1 — Parte A: hilos anclados + peso sugerido
**Files:** migración `supabase/migrations/20261007130000_hilos_por_ejercicio.sql`; `lib/conversaciones.ts`, `lib/conversaciones-datos.ts` (+ tests en `lib/conversaciones.test.ts`); `app/entrenamientos/actions.ts` (+ función SQL `crear_mensajes_de_sesion`); UI alumno (`components/conversacion/ConversacionDelDia.tsx`, pantalla del día/registrar) y profe (`ControlDia.tsx`).
**Produces (contratos para tareas siguientes):**
- `MensajeConversacion` gana `rutinaEjercicioId: string | null`, `rutinaBloqueId: string | null`, `pesoSugerido: number | null`, `videoPath: string | null`.
- `enviarMensaje(supabase, diaId, texto, como, ancla?: { rutinaEjercicioId?: string; rutinaBloqueId?: string; pesoSugerido?: number; videoPath?: string })`.
- SQL: `enviar_mensaje_conversacion(p_dia_id, p_texto, p_como, p_rutina_ejercicio_id default null, p_rutina_bloque_id default null, p_peso_sugerido default null, p_video_path default null)`; `crear_mensajes_de_sesion(p_sesion_id uuid)`.
- `lib/conversaciones.ts`: `pesoSugeridoVigente(mensajes, ejercicioId /* catálogo */, sesionesPosteriores)` puro y testeado; `MensajeConversacion.ejercicioIdAncla`; migración `20261007130500_peso_sugerido_por_ejercicio.sql`.
- [ ] Escribir tests puros primero (vigencia del peso sugerido, validación de texto vacío con ficha/peso/video), ver que fallan, implementar, verlos pasar.
- [ ] Migración aditiva aplicada; verificar con SQL que mensaje anclado y sin ancla funcionan y que borrar el ejercicio deja el ancla en null.
- [ ] Commit.

### Task 2 — Parte B: fichas rápidas y dolor arriba
**Files:** migración `20261007131000_fichas_sesion.sql`; `lib/notificaciones.ts` (+ test en `lib/notificaciones.test.ts`); `app/entrenamientos/actions.ts`, `RegistrarEntrenamiento.tsx`, `BloqueCronometrado.tsx`/`ModoCronometrado.tsx` si aplica; `lib/notificaciones-datos.ts` (orden con `hayDolor` primero); `components/admin/RenglonNotificacion.tsx`, `app/admin/comentarios/ListaComentarios.tsx`.
**Produces:** tipo `Ficha = "dolor" | "muy_pesado" | "muy_liviano" | "no_termine"` y `FICHAS` con etiquetas en `lib/fichas.ts`; `datos.fichas` y `datos.hayDolor` en `entrenamiento_completado`.
- [ ] Tests de `lib/fichas.ts` y del texto de la notificación; implementar; migración; UI; commit.

### Task 3 — Parte C: herramientas del profe
**Files:** migración `20261007132000_respuestas_frecuentes.sql`; `lib/respuestas-frecuentes.ts` (+test); `app/admin/respuestas/` (page + actions); `components/admin/RenglonNotificacion.tsx` y `ListaComentarios.tsx` (cuadro de respuesta inline, selector de frases, filtro "Sin responder", acción "Ya lo vi").
**Consumes:** `enviarMensaje` con ancla de Task 1. **Produces:** `esSinResponder(notificacion, conversaciones)` puro y testeado.
- [ ] Tests de `esSinResponder` (conversación del alumno sin respuesta posterior; entrenamiento_completado con comentario sin respuesta; con respuesta posterior = respondido), implementar, UI, commit.

### Task 4 — Parte D: avisos al alumno
**Files:** `app/entrenamientos/page.tsx` o la portada `/` del alumno (tarjeta en Inicio), `components/inicio/*`, `components/conversacion/ProveedorConversacionesAlumno.tsx`, `lib/conversaciones-datos.ts` (traer nombre del día), pantalla del día (puntito por ejercicio).
- [ ] Función pura para armar "Semana X · Día Y" de las conversaciones sin leer con test; UI; commit.

### Task 5 — Parte G: mensaje previo por día
**Files:** migración `20261007133000_mensaje_previo_dia.sql`; `lib/rutinas.ts`, `lib/rutina-admin.ts`; `ControlDia.tsx` (edición del profe); `EntrenamientoDashboard.tsx` (tarjeta "Antes de empezar").
- [ ] Test del largo/normalización; migración; UI; commit.

### Task 6 — Parte H: nota en los fijados
**Files:** migración `20261007134000_nota_alumnos_fijados.sql`; `app/admin/entrenamientos/alumnos/` (acciones de fijar, lista con nota editable); tests de normalización de la nota (≤200, recorte, vacío = null).
- [ ] Tests, migración, UI, commit.

### Task 7 — Parte F: ejercicios usados recientemente por alumno
**Files:** `lib/ejercicios-recientes.ts` (+test: "hace N sem", ocultar usados, orden menos usados primero); consulta una vez por alumno al abrir el constructor (`app/admin/entrenamientos/constructor/*`, selector de ejercicios).
- [ ] Tests puros, consulta, UI (etiqueta, orden, interruptor), commit.

### Task 8 — Parte E: videos de técnica del alumno
**Files:** migración `20261007135000_videos_conversacion.sql` (bucket privado `conversacion-videos`, 6 MB, `video/mp4`, policies, trigger de limpieza, límite de 3 por alumno dentro de `enviar_mensaje_conversacion`); `lib/comprimir-video.ts` (WebCodecs + `mp4-muxer`, fallback `MediaRecorder`; 480p, ~700 kbps, sin audio, máx. 20 s; funciones puras de cálculo de parámetros con tests); UI de adjuntar en `ConversacionDelDia.tsx`; reproducción con URL firmada (`lib/firma-imagenes.ts` como referencia).
- [ ] Tests de las funciones puras (parámetros de compresión, validación de duración y tamaño), migración, UI, commit. Si WebCodecs no existe en el navegador, caer al fallback; si ninguno sirve, mostrar mensaje claro y no adjuntar.

## Cierre
- [ ] Revisión final de toda la rama (`git diff main...HEAD`), `tsc`, tests y lint. Informe al usuario: qué quedó, qué falta probar con un alumno real, y que **nada fue pusheado ni mergeado**.
