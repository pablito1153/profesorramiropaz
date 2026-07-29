# Editor masivo de series/repeticiones/tiempo/lado por día

## Contexto y motivación

Hoy, para cambiar series/repeticiones/por-tiempo/por-lado de un ejercicio en el constructor de rutina, el profe tiene que abrir la tarjeta de cada ejercicio una por una (`ModalRepeticiones` en `TarjetaEjercicio.tsx`). Para un día con varios bloques y ejercicios, es lento. El profe pidió un botón nuevo, al lado de "Nombrar día" y "Guardar día como plantilla", que abra un cuadro con **todos los ejercicios del día en una sola tabla**, editable ahí mismo.

Confirmado con el usuario:
- Los ejercicios se agrupan por bloque (nombre del bloque como separador), no en una lista plana.
- La cantidad de series es editable en la tabla: cambiarla ahí agrega/quita casilleros de repeticiones al instante, en el mismo lugar donde hoy se hace desde la tarjeta.

## Diseño

**Botón nuevo**: "Editar repeticiones/tiempos", en la fila de botones de `ConstructorRutina.tsx` junto a "Nombrar día" / "Guardar día como plantilla", deshabilitado si el día no tiene ejercicios (mismo criterio que los botones vecinos).

**Modal nuevo** (`ModalEditarSeriesDia`, mismo lenguaje visual que `ModalRepeticiones`/`ModalDemoEjercicio`: overlay oscuro, tarjeta centrada, Escape/backdrop cierran): por cada bloque del borrador con al menos un ejercicio, una sección con el nombre del bloque y una tabla de sus ejercicios con columnas Series / Repeticiones (un casillero editable por serie) / ¿Por tiempo? / ¿Por lado? — igual estructura que el boceto que pasó el profe.

**Sin guardado propio**: el modal edita el mismo `borrador` en memoria que ya usa el resto del constructor (vía un callback que llega hasta `setBorrador`, mismo patrón que `onCambiarEjercicio` ya usa por bloque). No hay botón "Guardar" en el modal — cerrar el modal no descarta nada, y la barra "Confirmar cambios" de siempre sigue siendo la que persiste a la base.

**Reuso, no duplicación**: la lógica de "cambiar un valor de una serie puntual" y "cambiar la cantidad de series" (hoy vive inline dentro de `ModalRepeticiones`, como `cambiarValor`/`agregarSerie`/`quitarSerie`) se extrae a dos funciones puras en `lib/repeticiones.ts` (`conValorDeSerieCambiado`, `conCantidadDeSeriesCambiada`), y `ModalRepeticiones` se refactoriza para usarlas — así el modal nuevo no duplica esa lógica.

## Fuera de alcance

- No cambia el flujo de guardado, ni el RPC, ni ninguna tabla de la base — es puramente una UI de edición del borrador ya existente.
- No agrega una vista "por alumno" ni afecta plantillas directamente (aunque el profe puede seguir guardando el día como plantilla después de editar acá, sin cambios en ese flujo).
