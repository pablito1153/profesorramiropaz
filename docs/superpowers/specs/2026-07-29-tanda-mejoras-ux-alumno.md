# Tanda de mejoras UX (rutina del alumno + admin ejercicios)

## Contexto

Batch de 10 ajustes de UI/UX pedidos por el profe sobre pantallas ya construidas, la mayoría del lado del alumno (`app/entrenamientos/`). Nueve son polish visual/interacción sin tocar el modelo de datos; uno (racha → meta mensual) sí necesita una columna nueva y una decisión de producto, ya confirmada con el usuario.

## 1. Día seleccionado marcado

`EntrenamientoDashboard.tsx`: hoy el día seleccionado sólo tiene `ring-2 ring-inset ring-blue-light`, muy sutil sobre `bg-surface-high`. Se reemplaza por el mismo lenguaje visual que ya usa `.hover-select` (glow + inset border), como una nueva clase `.dia-seleccionado` en `globals.css`, aplicada de forma permanente (no sólo hover) cuando `seleccionado` es true.

## 2. Recomendaciones alimenticias — mejor decorado

`NavEntrenamientos.tsx` → `ModalRecomendaciones`: reborde con acento de marca, y un ícono de tilde (`CircleCheck`, color `blue-light`) reemplazando el "• " de texto plano en cada `<li>`.

## 3. Bloque: ícono rojo, nombre gris clarito

`RegistrarEntrenamiento.tsx` y `PlanSoloLectura.tsx`: el header de cada bloque comparte una sola clase (`text-blue-light`) para ícono y texto. Se separa: el `<IconoBloque>` mantiene `text-blue-light` (rojo), el `<h3>` pasa a `text-body` (`#cbd1da`, gris claro — confirmado contra `globals.css`).

## 4. Registro reps/kg — diferenciar "hoy" de "última vez"

`RegistrarEntrenamiento.tsx`: la celda "Últ. vez" (`<span>` de solo lectura) y el input "Hoy" tienen hoy el mismo tamaño/forma/fondo (`bg-surface-high`), sólo cambia el color de texto — fácil de confundir cuál hay que completar. La celda de referencia pasa a fondo transparente/sin borde (lectura pura, no parece un campo); el input "Hoy" gana un borde de acento (`border border-blue-light/50`) para leerse claramente como el campo activo a completar.

## 5. Un solo bloque abierto a la vez

`RegistrarEntrenamiento.tsx` y `PlanSoloLectura.tsx` usan `<details>` nativos sin coordinar su estado. Se agrega el atributo nativo `name="bloques-dia"` a cada `<details>` de un mismo día — comportamiento de acordeón exclusivo sin JS (soportado en los navegadores modernos que ya soporta el resto de la app).

## 6. Vista de rendimiento del día completo — cuadro de kilos por serie

`PlanSoloLectura.tsx`: hoy cada serie es una línea de texto ("SERIE 1 ⊙ 0kg × 10"). Se rediseña como una grilla de tarjetas chicas (`grid-cols-2 sm:grid-cols-4`), una por serie, con el número de serie arriba y el peso como número grande — así se compara de un vistazo el kilaje real hecho serie a serie (no siempre es el mismo).

## 7. Esfuerzo percibido — número del mismo color que la carita

`RegistrarEntrenamiento.tsx`: el número grande de RPE usa `text-ink` fijo; la carita (`CaraRpe`) ya varía de verde a rojo según `CARA_RPE[valor].color` (`lib/rpe.ts`). Se aplica ese mismo color al número vía `style`.

## 8. Ícono de bloque "Aeróbico"

`components/IconoBloque.tsx` ya mapea `"Aeróbico"` → `Wind` (viento). Se reemplaza por un ícono de figura corriendo (no existe en el set de `lucide-react` instalado — se agrega como SVG propio, mismo lenguaje visual que el resto: trazo, sin relleno, `stroke-width` consistente).

## 9. YouTube al crear un ejercicio nuevo

`GestionEjercicios.tsx`: el form rápido "Nuevo ejercicio" sólo tiene nombre + categoría. Se agrega un tercer campo opcional "Link de YouTube", validado con `extraerYoutubeId` (ya existe en `lib/ejercicios-admin.ts`) antes de crear el ejercicio; si es inválido no se crea nada. La edición de ejercicios ya cargados **ya admite** agregar/editar YouTube hoy (flujo de expandir fila) — no requiere cambios.

## 10. Racha → meta mensual de entrenamientos

Confirmado con el usuario: el denominador lo carga el profe por alumno (no se deriva del cuestionario de ingreso ni del plan armado).

- **DB**: `alumnos.entrenamientos_por_semana smallint null check (entrenamientos_por_semana > 0)`, editable desde `AlumnoDetalle.tsx` (mismo bloque/botón que ya edita período de acceso).
- **Cálculo**: `metaEsteMes = round(entrenamientosPorSemana * díasDelMesActual / 7)`, `null` si el profe no cargó el número — reemplaza `PlanAlumno.rachaActual`/`calcularRachaSemanas` (sin otros consumidores, se elimina esa función).
- **UI**: `EntrenamientoDashboard.tsx` pasa de dos estadísticas (racha + este mes) a una sola: "X/Y entrenamientos completados este mes" (sólo "X" si `metaEsteMes` es null).

## Fuera de alcance

- No se toca el modelo de `entrenamiento_dias`/semanas ni el RPC `guardar_rutina_dia`.
- No se agrega descarga real de PDF de recomendaciones (sigue como nota "Pronto vas a poder…").
