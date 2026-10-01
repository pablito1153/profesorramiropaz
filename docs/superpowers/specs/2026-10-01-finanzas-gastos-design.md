# Finanzas: cierre de fase 2 y gastos

**Fecha:** 2026-10-01
**Amplía:** `2026-09-23-finanzas-cuotas-design.md` (cuotas con historial) y
`2026-09-10-finanzas-design.md` (que dejó los gastos fuera de alcance).

## Objetivo

Que Rami vea cuánto le queda de verdad: lo cobrado del mes menos lo gastado.
Tres entregas independientes: fase 2 de la base, gastos, y una pasada de
pulido de las pantallas (ya con gastos incluidos).

## 1. Fase 2 de la base

El código en producción ya no usa la clave vieja (no hay `upsert` ni
`onConflict` sobre `finanzas_mensualidades`), así que se puede cerrar:

- Se borra `finanzas_mensualidades_admin_id_alumno_id_periodo_inicio_key`.
- `finanzas_mensualidad_cerrar_vigente_anterior` compara por `id <> new.id`
  (antes por `periodo_inicio`): recrear un período con la misma fecha que una
  cuota archivada crea la cuota nueva y archiva la vigente, en vez de dar error.
- Dato (no migración): los alumnos dados de alta con el código viejo sin
  `owner_admin_id` pasan a Ramiro, dueño de todos los demás.

Migración: `20261001150000_finanzas_fase_2.sql`.

## 2. Gastos

### Datos

`finanzas_gastos`, espejo de `finanzas_ingresos_extra`:

| Columna | Regla |
|---|---|
| `admin_id` | dueño; `on delete cascade` (igual que ingresos y cuotas) |
| `fecha` | día del gasto |
| `monto` | entero > 0 (pesos) |
| `categoria` | alquiler, equipamiento, publicidad, colaboradores, software, impuestos, otros (CHECK) |
| `nota` | opcional, 1 a 120 caracteres; **obligatoria si la categoría es `otros`** |

RLS: cada admin gestiona sólo lo suyo (`(select auth.uid()) = admin_id`). El
código de la app escribe con el cliente de servicio filtrando siempre por el
admin de la sesión, igual que ingresos.

Migración: `20261001150100_crear_finanzas_gastos.sql`. Es aditiva: el código
anterior no la conoce y no se rompe.

### Cuentas

`ganancia neta del mes = cobrado del mes − gastado del mes`, ambos por su
fecha (la de pago para las cuotas, la del gasto para los gastos). Puede dar
negativa: se muestra tal cual, en rojo.

### Pantallas

- **Pestaña Gastos** (`/admin/finanzas/gastos`): navegación de mes, total
  gastado y lista del más nuevo al más viejo con editar y borrar (el borrado
  pide confirmación).
- **Registrar** (`/admin/finanzas/registrar`): selector Ingreso | Gasto
  (`?tipo=gasto`). Gasto: fecha (hoy), categoría, monto, nota.
- **Resumen**: grupo "Gastos y ganancia de {mes}" (total gastado, ganancia
  neta, mayor gasto), bloque "Gastado por categoría" y, en el historial de 6
  meses, "Gastos por mes".
- Si una consulta falla, la pantalla muestra el error; nunca "$0".

### Fuera de alcance

Gastos recurrentes automáticos, comprobantes adjuntos, exportar y presupuestos.

## 3. Pulido

Pasada por las pantallas de Finanzas en celular y escritorio, con capturas
antes y después, una vez que gastos esté publicado.

## Pruebas

- Tests de lógica pura: validación del gasto y cuentas del resumen (gastado,
  ganancia neta, negativa, por categoría, mayor gasto, agrupado por mes).
- Aislamiento: se verifica en la base que un admin no lee ni toca los gastos
  de otro.
- Datos de ejemplo cargados para mirar las pantallas y borrados al terminar.
