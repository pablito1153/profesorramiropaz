# Panel de alumnos: vista desktop con filtros y orden

**Fecha:** 2026-08-12
**Componente:** `app/admin/entrenamientos/alumnos/` (panel, página y actions)

## Problema

El panel de alumnos tiene una sola vista, pensada para mobile, estirada en
desktop. Dos síntomas concretos:

- `page.tsx:12` capa el contenido en `max-w-2xl lg:max-w-3xl`, o sea 768px
  dentro de un área de ~1700px. Más de la mitad de la pantalla queda vacía.
- `listarAlumnos` (`lib/rutina-admin.ts:342`) ya devuelve `periodoInicio`,
  `periodoFin`, `entrenamientosPorSemana`, `cantidadSemanas` y `mensajePeriodo`,
  pero el tipo local del panel (`AlumnosPanel.tsx:10`) los descarta. Se están
  trayendo datos de la base que nunca se muestran.

No hay buscador, no hay filtros y el orden es fijo. Los dados de baja viven en
una sección colapsada al pie.

## Objetivo

Que el profe pueda, desde una sola pantalla y sin scrollear de más: dar de alta,
dar de baja, ver de un vistazo a quién se le vence el acceso, detectar quién dejó
de entrenar, y entrar rápido a la ficha de cualquiera.

## Diseño

### Layout

`page.tsx` pasa de `max-w-3xl` a `max-w-7xl`.

En `lg` y arriba, el panel es `grid-cols-[minmax(0,1fr)_20rem]`: la tabla a la
izquierda y el alta a la derecha con `sticky top-8`, para que el formulario siga
al scroll.

Abajo de `lg` vuelve a una sola columna: el alta arriba y los alumnos como
tarjetas apiladas. **La vista mobile actual no se modifica** — esto le suma una
vista desktop, no la reemplaza.

### Toolbar

- **Buscador** que filtra por nombre y email, sin distinguir mayúsculas ni
  acentos.
- **Chips de estado con el conteo**: `Todos` · `Vence pronto` · `Vencidos` ·
  `Sin período` · `Dados de baja`. Mutuamente excluyentes.

`Todos` es el default y significa "cuentas dadas de alta" (`activo === true`),
que es exactamente lo que la pantalla muestra hoy. Los dados de baja
(`activo === false`) dejan de ser la sección colapsada del pie y pasan a ser un
chip más.

### Tabla

| Columna | Contenido | Ordenable |
|---|---|---|
| Alumno | nombre (`ink`, bold) + email (`muted`, chico) | sí |
| Estado | el badge que ya existe (`ESTADO_INFO`) | no |
| Período | `2/6 → 2/9` con `fechaCorta` | sí, por `periodoFin` |
| Última actividad | "hoy" / "ayer" / "hace N días" | sí |
| — | botón de dar de baja / reactivar | no |

Los encabezados ordenables son botones; volver a clickear invierte la dirección.

**Orden por defecto: nombre A→Z.** Esto es un cambio deliberado. Hoy la lista
ordena por urgencia de estado (`ORDEN_ESTADO`) y recién después por nombre. Con
los chips mostrando el conteo, la urgencia ya se ve sin necesidad de que el orden
la codifique, y un orden alfabético es más predecible en una tabla que tiene una
columna Nombre. Aprobado explícitamente por el dueño del producto.

### Acciones por fila

La fila sigue siendo un link a la ficha del alumno. Al final va un botón aparte
de dar de baja / reactivar, con confirmación.

Esto obliga a **romper el `<Link>` que hoy envuelve la fila entera**
(`AlumnosPanel.tsx:201`): no se puede anidar un `<button>` adentro de un `<a>`.
La fila pasa a ser un contenedor con el link cubriendo las celdas de datos y el
botón como hermano.

Reusa `cambiarEstadoAlumnoAction` (`actions.ts:89`), que ya existe y hoy sólo usa
la ficha del alumno. No hace falta backend nuevo para esto.

### Última actividad

Única pieza que necesita datos nuevos. Función `listarUltimaActividad()` en
`lib/rutina-admin.ts`:

```
select alumno_id, created_at from sesiones order by created_at desc
→ reduce quedándose con el primer created_at de cada alumno_id
→ Record<alumnoId, string>
```

Se expone con `listarUltimaActividadAction` y el panel la pide en paralelo con
`listarAlumnos`.

Para mostrarla se agrega `diasDesde(iso: string): number` en `lib/fecha.ts`, con
test — el resto de `lib/fecha.ts` ya tiene cobertura y esto es aritmética de
fechas, justo lo que conviene fijar con un test.

**Deuda conocida y aceptada:** esa query trae *todas* las filas de `sesiones`,
no una por alumno, porque el cliente de Supabase no expone `GROUP BY`. Con la
escala actual (decenas de alumnos) no se nota. Si el historial crece, hay que
moverlo a un RPC de Postgres que haga
`select alumno_id, max(created_at) ... group by alumno_id`. No se hace ahora
para no sumar una migración a un cambio que es de UI.

### Partición de archivos

`AlumnosPanel.tsx` tiene hoy 222 líneas y con esto llegaría a ~450. Se parte en:

- `FormAltaAlumno.tsx` — el formulario de alta y el panel de credenciales.
- `FiltrosAlumnos.tsx` — buscador y chips.
- `TablaAlumnos.tsx` — la tabla desktop y las tarjetas mobile.
- `AlumnosPanel.tsx` — queda con el estado (lista, filtro, búsqueda, orden) y
  reparte props.

### Cuentas de prueba (agregado el mismo día)

Hay dos cuentas que son del equipo y no alumnos reales: `zzzpablo vozzi`
(pablovozzi2002@gmail.com) y `Ramiro paz` (rami.paz2003@gmail.com).

Se agrega la columna `alumnos.es_prueba` (`boolean not null default false`) y un
sexto chip, `Alumnos de prueba`.

**Regla:** una cuenta de prueba aparece **sólo** en su propio chip, en ninguno
de los otros. No alcanza con sacarlas de `Todos`: si siguieran apareciendo en
`Vence pronto` y `Vencidos` seguirían ensuciando justo la pantalla donde el
profe decide a quién renovarle, que es donde confundirlas con alumnos reales
sale más caro. `pasaElFiltro` tiene test que fija esto en los seis filtros.

La migración se aplicó directo a producción vía MCP (es aditiva, con default, y
no toca ninguna fila existente). Igual que el resto de las migraciones del
proyecto, no queda versionada en el repo.

**Pendiente relacionado, NO resuelto acá:** `lib/estadisticas.ts` cuenta
`alumnos` sin filtrar (`alumnosTotal`, `alumnosActivos`,
`alumnosNuevosEsteMes`). Las dos cuentas de prueba inflan esos números. Es la
misma clase de confusión que este cambio busca evitar, pero es otra pantalla y
queda para decidir aparte.

## Fuera de alcance

- La ficha del alumno (`[id]/AlumnoDetalle.tsx`) no se toca.
- No se agrega paginación: con la cantidad de alumnos actual no hace falta, y
  sumarla ahora complicaría el orden y el filtrado sin beneficio.
- No se toca el envío de credenciales por mail.

## Verificación

- `tsc --noEmit`, `eslint` sobre los archivos tocados y `vitest` en verde.
- Test nuevo para `diasDesde`.
- Chequeo visual en desktop y en 390px de ancho: que la tabla no desborde
  horizontalmente y que abajo de `lg` siga siendo la vista de tarjetas.
