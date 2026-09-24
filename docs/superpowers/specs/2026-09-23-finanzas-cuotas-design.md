# Finanzas: cuotas con vida propia

**Fecha:** 2026-09-23
**Reemplaza en parte a:** `2026-09-10-finanzas-design.md` (el modelo de mensualidad atada al período actual).

## Problema

La mensualidad dependía del período *actual* del alumno (`alumnos.periodo_inicio`):
al renovar el período, la deuda anterior dejaba de ser alcanzable; los ingresos
se contaban por el inicio del período y no por cuándo entró la plata; la
mensualidad quedaba a nombre del admin que ejecutaba la acción; y borrar un
alumno borraba en cascada su historial financiero.

## Modelo

`alumno → admin dueño → cuotas`

- **`alumnos.owner_admin_id`** (FK a `admins`, `on delete set null`): el admin
  responsable. Los alumnos existentes se asignaron a Ramiro Paz (dato, no
  migración). Los nuevos: el admin que da el alta, con selector. Se cambia desde
  la ficha del alumno; las cuotas ya creadas no se mueven.
- **`finanzas_mensualidades`** = la cuota de UN período:
  - `periodo_inicio`: a qué período corresponde (una cuota por período, dure
    4, 12 o 20 semanas; no se asume período = mes ni se inventan cobros).
  - `monto`, `estado_pago`, **`fecha_pago`** (cuándo se cobró).
  - **`vigente`**: la cuota del período actual del alumno. A lo sumo una por
    alumno (índice único parcial). Al archivar el período pasa a `false` y
    queda como historial, pendiente o pagada.
  - **`alumno_id` nullable, `on delete set null`** + **`alumno_nombre`**
    (copia del nombre): borrar un alumno no cambia ningún total.
  - `admin_id`: el dueño del alumno al crear la cuota.
- Borrar un **admin** sigue borrando sus finanzas en cascada (decisión explícita).

### Reglas en la base (valen para cualquier escritura)

- `pagado ⇔ fecha_pago is not null`; pagada requiere `monto > 0`; `monto ≥ 0`.
- Ingresos extra: `monto > 0`; `cantidad` presente y > 0 solo en antropometrías.
- Trigger `finanzas_mensualidades_a_completar`: al insertar, `admin_id` = dueño
  del alumno (si tiene) y copia el nombre; pagada sin fecha → hoy (Argentina);
  pendiente → sin fecha; sin alumno → no vigente.
- Trigger `finanzas_mensualidades_b_cerrar_vigente_anterior`: una cuota vigente
  nueva cierra la anterior del mismo alumno.

## Flujos

| Acción | Efecto en cuotas |
|---|---|
| Crear período nuevo | cierra la vigente, crea la nueva (monto precargado con la última cuota) |
| Editar fecha del período | mueve la vigente |
| Dar período a alumno sin período | crea cuota pendiente con la última cuota como monto |
| Borrar el período | vigente pendiente → se borra; pagada → queda como historial |
| Cobrar | `pagado` + `fecha_pago` (hoy, editable) |
| Volver a pendiente | borra `fecha_pago` → deja de contar como cobrado |

Cuentas de prueba (`es_prueba`) no generan cuotas.

## Métricas

- **Cobrado en el mes**: cuotas por `fecha_pago` + ingresos extra por `fecha`.
  Los gráficos usan esto.
- **Cuotas del mes**: cuotas de períodos que arrancan en el mes (pagadas /
  pendientes / monto pendiente / sin monto).
- **Pendientes de meses anteriores**: cuotas pendientes con período anterior al mes.
- **Alumnos activos (hoy)**: activos, sin prueba, del admin.

## Pantallas

- **Resumen** (`/admin/finanzas`): las métricas de arriba.
- **Estado de pagos** (`/pagos`): cuotas del mes (pendientes primero, por
  nombre), pendientes de meses anteriores, y "Períodos actuales sin cuota"
  (períodos anteriores a este modelo; no se crean solas, el admin decide).
- **Ingresos extra** (`/ingresos`): listado con editar y borrar.
- Montos atípicos (≥ 2× o ≤ ½ de la cuota anterior) piden confirmación.
- Si falla una consulta, la pantalla muestra un error, nunca `$0`.

## Migraciones

- `20260923160000_versionar_finanzas.sql`: estado original, idempotente.
- `20260923160100_finanzas_cuotas_con_historial.sql`: **fase 1**, compatible
  con el código viejo de Finanzas que sigue en producción (`main`), que guarda
  con upsert sobre la clave `(admin_id, alumno_id, periodo_inicio)`.

### Fase 2 — PENDIENTE, aplicar cuando este código llegue a `main`

Recién ahí se puede borrar la clave vieja (el código viejo la usa en su
`onConflict`). Hasta entonces, recrear un período con la MISMA fecha que una
cuota archivada da un error claro en vez de pisarla.

```sql
alter table public.finanzas_mensualidades
  drop constraint finanzas_mensualidades_admin_id_alumno_id_periodo_inicio_key;

create or replace function public.finanzas_mensualidad_cerrar_vigente_anterior()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.vigente and new.alumno_id is not null then
    update public.finanzas_mensualidades
    set vigente = false
    where alumno_id = new.alumno_id and vigente and id <> new.id;
  end if;
  return new;
end;
$$;
```

Además, backfill de `owner_admin_id` para alumnos dados de alta en producción
con el código viejo mientras tanto (`where owner_admin_id is null`).

## Datos

- No se crearon cuotas retroactivas (decisión explícita): los 25 períodos
  actuales sin cuota aparecen en "Períodos actuales sin cuota".
- La cuota de $600.000 quedó sin tocar; queda para confirmar a mano.
