# Biseries: ejercicios alternados

## Contexto y motivación

El profe quiere poder marcar que dos (o más) ejercicios de un bloque se hacen **alternados** entre sí: si son sentadilla y estocada, el orden real de entrenamiento es sentadilla → estocada → sentadilla → estocada, no las cuatro series de una y después las cuatro de la otra. El caso concreto que planteó es un bloque de 4 ejercicios donde solo los dos primeros van alternados.

Hoy eso no se puede expresar. El bloque ya se auto-rotula "Circuito" cuando tiene más de un ejercicio (`ConstructorRutina.tsx`), pero es puramente cosmético: al alumno se le muestran los ejercicios uno abajo del otro, cada uno con su propia tabla de series, sin ninguna señal de que van alternados. Y el rótulo es del bloque entero, así que no sirve para marcar un subconjunto.

Confirmado con el usuario:

- **Grupo de N**, no solo pares. El modelo es genérico y el nombre sale del tamaño: 2 = Biserie, 3 = Triserie, 4+ = Circuito.
- Los miembros de un grupo **pueden tener distinta cantidad de series**. El constructor lo permite y solo avisa.
- La vista del alumno es una **tabla por vueltas**: cada vuelta muestra los ejercicios del grupo seguidos, que es literalmente el orden de ejecución.
- Cuando un ejercicio tiene menos series que otro, la vuelta sobrante muestra **solo la fila del que sí la tiene**, sin dejar el renglón vacío del otro.
- En el constructor se agrupa **seleccionando tarjetas y apretando "Agrupar"**.

## Modelo de datos

Una sola columna nueva, en los mismos tres lugares donde ya viven `por_lado`/`tipo_medida`/`sin_peso` (ver spec `2026-07-29-ejercicios-sin-peso-design.md`), **menos** `sesion_ejercicios`:

```sql
alter table rutina_ejercicios add column agrupado_con_anterior boolean not null default false;
alter table plantilla_ejercicios add column agrupado_con_anterior boolean not null default false;
alter table plantilla_dia_ejercicios add column agrupado_con_anterior boolean not null default false;
```

**Un grupo es una corrida de ejercicios consecutivos** dentro de un bloque donde cada uno después del primero tiene el flag en `true`. No hay id de grupo ni tabla nueva:

```
orden  ejercicio      agrupado_con_anterior
  1    Sentadilla     false   ┐
  2    Estocada       true    ┘ biserie
  3    Prensa         false   ← suelto
  4    Peso muerto    false   ← suelto
```

### Por qué un flag y no un `grupo_id`

El constructor ya reordena ejercicios por arrastre, duplica días a otras semanas y aplica plantillas. Con un id de grupo, cada una de esas operaciones tendría que revalidar que el grupo siga siendo contiguo y remapear ids al copiar. Con el flag, **el grupo es derivado del orden**: no existe el estado inválido, y arrastrar, borrar y duplicar siguen funcionando sin lógica extra. Sacar el ejercicio del medio de una triserie deja a los otros dos contiguos y por lo tanto agrupados, sin que haya que hacer nada.

Invariante único: **el primer ejercicio de un bloque siempre tiene el flag en `false`**. Lo fuerza el RPC al guardar, y la vista lo ignora si llegara en `true`.

### Las sesiones no cambian

`sesiones`, `sesion_ejercicios` y `sesion_series` quedan intactas. Lo que el alumno registra sigue siendo por ejercicio y por serie; el agrupamiento es una propiedad **del plan**, no de lo ejecutado. Esto es distinto de `por_lado`/`tipo_medida`/`sin_peso`, que sí se denormalizan en `sesion_ejercicios` porque describen *cómo se mide* una serie registrada. Consecuencia: el historial, el "última vez" y `ControlDia` no se tocan.

### RPC

`guardar_rutina_dia` pasa a leer `agrupadoConAnterior` del jsonb del borrador, forzarlo a `false` cuando `v_orden_ejercicio = 1`, persistirlo en el insert/update y devolverlo en el jsonb de salida — mismo camino que ya recorren `porLado`/`tipoMedida`/`sinPeso`.

## Flujo del profe (constructor)

- **Checkbox de selección** en el canal izquierdo de cada `TarjetaEjercicio`, con `data-sin-arrastre` para no disparar el gesto de arrastre. La selección es estado local del componente y no viaja al server.
- **Botón "Agrupar (n)"** en el header del bloque. Se habilita con 2+ tarjetas tildadas **y contiguas**. Si la selección tiene huecos, queda deshabilitado con el tooltip *"Los ejercicios de una biserie tienen que estar uno al lado del otro."* (No se reordena solo: mover tarjetas sin que el profe lo pida es más sorpresivo que pedirle que las acomode.)
- Agrupar = prender el flag en todas las seleccionadas menos la primera. Desagrupar = apagarlo en todos los miembros, desde un botón en el chip del grupo.
- El grupo se dibuja envuelto en un contenedor con chip `🔁 BISERIE` / `TRISERIE` / `CIRCUITO` según el tamaño, más el botón Desagrupar.
- **Aviso de series distintas** en ese mismo chip: `⚠ Series distintas (4 y 3)`. Es solo informativo, no bloquea el guardado.

El flag viaja con la tarjeta al arrastrarla. Si una tarjeta con el flag queda primera del bloque, se ignora al dibujar y se normaliza a `false` al guardar.

Se propaga por los mismos caminos que `porLado`/`tipoMedida`/`sinPeso` ya recorren: `EjercicioBorrador`, `serializarBorrador`/`bloquesDesdePlan`, `parsearBorrador`/`parsearEjerciciosPlantilla`, `aplicarPlantilla`/`aplicarPlantillaDia`, `BotonGuardarPlantilla`/`BotonGuardarDiaComoPlantilla`, `duplicarRutinaDia`.

## Flujo del alumno

Componente nuevo `GrupoAlternado` en `app/entrenamientos/`. `RegistrarEntrenamiento` parte los ejercicios de cada bloque en corridas: la corrida de 1 sigue siendo la tarjeta actual **sin ningún cambio**, la de 2+ va a `GrupoAlternado`.

Estructura de la tarjeta unificada:

```
🔁 BISERIE · 4 vueltas
Hacé una serie de cada ejercicio, alternando

[ franja por ejercicio: nombre, objetivo, observaciones, miniaturas de demo ]

VUELTA 1
  Sentadilla   [10] reps   40   [ kg ]
  Estocada     [12] reps   20   [ kg ]
VUELTA 2
  ...
VUELTA 4
  Sentadilla   [10] reps   40   [ kg ]      ← la estocada ya terminó en la 3

Esfuerzo percibido — Sentadilla   [slider]
Esfuerzo percibido — Estocada     [slider]
```

- La cantidad de vueltas es `max(series)` de los miembros. Cada vuelta `n` muestra solo los ejercicios que tienen una serie `n`.
- Las miniaturas de video/foto se mudan a la franja de arriba: en la tabla por vueltas ya no hay un lugar natural por ejercicio.
- El RPE y el comentario siguen siendo **por ejercicio**, al pie del grupo, rotulados con el nombre.

**Los `name` de los inputs no cambian**: siguen siendo `reps-${ej.id}-${n}`, `peso-${ej.id}-${n}`, `rpe-${ej.id}`, `comentario-${ej.id}` y los hidden de `ejercicio`/`porLado`/`tipoMedida`/`sinPeso`. Por lo tanto **`guardarSesionAction` no se toca**: cambia cómo se ve y en qué orden se llena, no lo que se manda.

## Vistas de solo lectura

`PlanSoloLectura.tsx` (día ya completado) muestra el mismo agrupamiento en versión de solo lectura, reusando la misma función de partir en corridas.

`ControlDia.tsx` y `historial/page.tsx` no cambian: leen lo que el alumno registró, y eso no tiene noción de grupo.

## Casos borde

| Caso | Comportamiento |
|---|---|
| Se borra un miembro y queda uno solo | Deja de ser grupo, se dibuja como tarjeta suelta. No hay estado inválido: el grupo es derivado. |
| Flag en el primer ejercicio del bloque | Se ignora al dibujar, se normaliza a `false` en el RPC. |
| Plantilla aplicada al final del día | El primer ejercicio del bloque nuevo se normaliza igual. |
| Duplicar día a otras semanas | El RPC copia la columna como una más. |
| Día ya completado | El RPC ya rechaza editarlo; sin cambios. |

## Testing

El repo no tiene framework de tests hoy (`package.json` solo trae `lint`). Se suma **vitest** como devDependency para cubrir la única lógica no trivial de esta feature, que es pura:

- `agruparEnCorridas(ejercicios)` — parte una lista plana en corridas según el flag, incluyendo el caso del flag en el primero.
- Cantidad de vueltas y qué ejercicios entran en cada vuelta, con series iguales y distintas.

Son justo el tipo de función donde un off-by-one no se ve hasta que el alumno abre la app.

## Fuera de alcance

- No se agrega descanso configurable entre ejercicios del grupo ni entre vueltas.
- No se le pone nombre propio al grupo: el rótulo sale del tamaño.
- No se cambia el auto-rótulo "Circuito" que el bloque ya muestra según su cantidad de ejercicios.
- No se permiten grupos que crucen bloques.
- No se agrupa ni desagrupa desde `ModalEditarSeriesDia` (el editor masivo del día): ahí se siguen editando series/repeticiones nomás. Agrupar es una acción del bloque en el constructor.
