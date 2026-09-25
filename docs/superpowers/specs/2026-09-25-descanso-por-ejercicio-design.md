# Descanso por ejercicio

**Fecha:** 2026-09-25 · **Rama:** `descanso-por-ejercicio` (sale de `main` local)

## Qué resuelve

Al marcar una serie como hecha arranca el descanso entre series. Hasta ahora
era un único tiempo (1:30, o lo último que el alumno dejó en su celular).
Ahora el profe puede definir el descanso de cada ejercicio (3:00 en una
sentadilla pesada, 1:00 en un accesorio). Es secundario: si no lo toca, sigue
siendo 1:30.

## Pedido del usuario

- Descanso por ejercicio, 1:30 por defecto.
- En el admin no es una función principal: un botón que permite modificarlo y
  listo.
- En el alumno el dato **sólo se usa** al terminar una serie; no se menciona
  ni se muestra en ningún otro lado.

## Datos

`descanso_segundos smallint NULL`, `CHECK (descanso_segundos between 15 and
600)`, en `rutina_ejercicios`, `plantilla_ejercicios` y
`plantilla_dia_ejercicios`. `NULL` = el default (1:30): no se guarda nada si
el profe no lo cambia, y los 15/600 son los mismos límites que ya tenía el
temporizador (`DESCANSO_MIN`/`DESCANSO_MAX`).

`guardar_rutina_dia`: si el ejercicio trae la clave `descansoSegundos` la usa
(null = default); si no la trae y el ejercicio ya existe, **conserva** el valor
guardado (mismo criterio que `modalidad`): el admin de producción, que todavía
no conoce el campo, sigue guardando días sin borrar descansos. Un ejercicio
nuevo sin la clave queda en null. Devuelve `descansoSegundos` en el resultado.

Migración aditiva y compatible con `main` de producción: se aplica antes del
push.

## Admin (constructor de rutinas y plantillas)

En cada tarjeta de ejercicio de un bloque normal, un botón chico "Descanso
1:30" (muestra el valor efectivo). Al tocarlo, un control − / + de a 15 s
entre 0:15 y 10:00, con "Volver a 1:30". Oculto en bloques AMRAP/EMOM (no hay
series que marcar). Viaja con las plantillas de bloque y de día igual que el
resto de los atributos del ejercicio.

## Alumno

`EjercicioPlanificado.descansoSegundos: number | null`. Al marcar una serie,
el descanso arranca con `descansoSegundos ?? 90`. Los − / + de la píldora
ajustan sólo ese descanso. Se deja de recordar una duración global en el
celular: la define el profe por ejercicio (y el default es el mismo 1:30).
No se muestra en la tarjeta del ejercicio ni en ningún otro lado.

## Pruebas

- Unitarias: parseo del borrador (clave ausente → null; valor fuera de rango →
  inválido), duración del descanso a usar.
- Base: en una transacción deshecha, guardar un día con descanso, re-guardar
  sin la clave (conserva), guardar con null (vuelve al default), valor fuera de
  rango (rechaza).
- Visual: tarjeta del admin y píldora del alumno en tamaño celular.
