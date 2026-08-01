# Deuda: sacar `ejercicios.categoria` (texto) y sus dos triggers

**Pendiente desde:** 2026-08-01, con la migración `categorias_tabla_y_fk`.
**Hacer:** después de verificar en producción que la planilla de ejercicios
anda bien. No antes.

## Qué quedó de más

La migración a la tabla `categorias` fue aditiva a propósito: el profe estaba
usando la app y el código desplegado seguía leyendo y escribiendo la columna de
texto `ejercicios.categoria`. Para que las dos representaciones no se
desincronizaran durante esa ventana quedaron vivos:

| Objeto | Para qué |
|---|---|
| `ejercicios.categoria` (text) | Lo que lee el código viejo, y todavía hoy `lib/rutina-admin.ts`. |
| trigger `sincronizar_categoria_ejercicio_trg` en `ejercicios` | Si se escribe el id completa el texto, y si se escribe el texto busca o crea la categoría y completa el id. |
| trigger `propagar_nombre_categoria_trg` en `categorias` | Renombrar toca sólo `categorias`, así que sin esto el texto de los ejercicios quedaría con el nombre viejo. |

## Qué falta para poder sacarlos

`lib/rutina-admin.ts` todavía lee la columna de texto en tres lugares:
`listarEjercicios`, `listarEjerciciosMasUtilizados` y lo que devuelve la RPC
`ejercicios_recientes`. Es el catálogo del constructor de rutinas, y se dejó
sin tocar a propósito para que esa tanda no lo pusiera en riesgo.

Orden para cerrarla:

1. Pasar esos tres a `categorias(id, nombre)`, incluida la RPC
   `ejercicios_recientes` (es una función en la base, hay que editarla).
2. Desplegar y verificar que el cajón del constructor sigue mostrando y
   filtrando por categoría.
3. Recién ahí: `drop trigger` los dos, `drop function` las dos, y
   `alter table ejercicios drop column categoria`.

Antes del paso 3, confirmar que nadie más lee la columna:
`grep -rn '"categoria"' lib app`.
