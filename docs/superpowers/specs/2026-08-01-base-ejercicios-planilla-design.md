# Base de ejercicios como planilla

La página de Ejercicios pasa a ser una grilla tipo Excel: una fila por
ejercicio, con categoría, nombre y video demostrativo editables en la misma
celda. Las categorías dejan de ser texto suelto y pasan a ser entidades que se
crean, renombran y borran.

## Problema

Hoy `ejercicios.categoria` es una columna de texto. La lista de categorías sale
de un `distinct`, así que:

- **No se puede crear una categoría vacía.** No tiene dónde existir hasta que
  algún ejercicio la use.
- **Renombrar es un `UPDATE` masivo por texto** y cualquier typo crea una
  categoría fantasma ("CORE" y "Core" serían dos).
- La página actual muestra los ejercicios como tarjetas desplegables: para ver
  la categoría de veinte ejercicios hay que abrir veinte tarjetas.

Datos reales al 2026-08-01: **977 ejercicios**, 31 categorías, **407 ejercicios
(42%) sin categoría**, 968 con video de YouTube y **1 solo con imagen**.

## Alcance

- Tabla `categorias` y FK en `ejercicios`, con orfanato nativo al borrar.
- La página de Ejercicios se reemplaza por la grilla.
- Edición en la celda de categoría, nombre y video.
- Panel para crear, renombrar y borrar categorías.

Fuera de alcance: cambiar cómo el constructor consume el catálogo, y borrar la
columna de texto `categoria` (ver "Transición").

## Modelo de datos

```
categorias
  id          uuid pk
  nombre      text not null unique
  created_at  timestamptz not null default now()

ejercicios
  categoria_id uuid references categorias(id) ON DELETE SET NULL
```

`ON DELETE SET NULL` es toda la implementación del requisito "si se borra una
categoría con ejercicios adentro, los ejercicios quedan huérfanos": no hay
código que lo haga, así que no puede fallar a medias ni dejar filas colgadas.
Y ser huérfano ya es el estado normal — 42% de los ejercicios lo son hoy.

RLS activado sin políticas, como el resto de las tablas: sólo entra el service
role desde el servidor.

### Transición sin que el profe note nada

La migración es **puramente aditiva**: no borra ni modifica ninguna columna
existente, así que el código que está corriendo en producción sigue
funcionando exactamente igual desde el momento en que se aplica.

`ejercicios.categoria` (text) **no se borra en esta tanda**. Durante la ventana
entre aplicar la migración y desplegar el código nuevo conviven las dos
columnas, y un trigger las mantiene sincronizadas en ambas direcciones:

- si se escribe `categoria_id` (código nuevo), se completa el texto;
- si se escribe `categoria` texto (código viejo), se busca o se crea la
  categoría y se completa el id.

Con eso, la ventana no puede perder datos y un rollback del despliegue tampoco.
El trigger y la columna de texto se borran en un commit posterior, una vez
verificado en producción.

## Capa de datos

`listarEjercicios` y `listarEjerciciosConMedia` pasan a joinear
`categorias(nombre)` pero **siguen devolviendo `categoria: string | null`**.
Eso es lo que mantiene el cambio contenido: el cajón del constructor, la
tarjeta de ejercicio y el buscador no se tocan.

`crearEjercicio` y `editarEjercicio` pasan a recibir `categoriaId: string | null`.

Módulo nuevo `lib/categorias-admin.ts`: `listarCategorias` (con la cuenta de
ejercicios de cada una), `crearCategoria`, `renombrarCategoria`,
`eliminarCategoria`.

Nombre duplicado → el `unique` de la base lo rechaza y se traduce a un mensaje
("Ya existe una categoría con ese nombre"), igual que ya hace `crearEjercicio`
con el código `23505`.

## La grilla

Columnas: **★ · Categoría · Nombre · Video · borrar**.

Encabezado fijo al hacer scroll, filas densas con bordes de celda y zebra —
que se lea como planilla y no como lista de tarjetas.

- **Categoría**: `<select>` con las categorías y "Sin categoría".
- **Nombre**: input en la celda, se guarda al salir del campo.
- **Video**: miniatura de YouTube con carga diferida, que abre el modal de demo
  que ya existe. Se edita pegando el link; se valida con `extraerYoutubeId`,
  que ya está escrito.
- **★**: favorito, como hoy.

Cada celda guarda al salir del campo, de forma optimista y revirtiendo si el
servidor falla — el mismo patrón que ya usa la estrella hoy. Sin barra de
"confirmar cambios": es lo que hace que se sienta una planilla, y es el
comportamiento que la página ya tiene.

Arriba quedan el buscador, el filtro por categoría y "sólo favoritos" que ya
existen; con 977 filas son lo que hace la vista usable. La última fila da de
alta un ejercicio.

Las 977 miniaturas se cargan diferidas (`loading="lazy"` de `next/image`), así
que la grilla no baja 977 imágenes de entrada.

## Panel de categorías

Lista con el nombre y cuántos ejercicios tiene cada una; crear, renombrar
en línea y borrar. Al borrar, la confirmación dice cuántos ejercicios van a
quedar sin categoría antes de aceptar.

## Lo que se pierde

Reemplazar la página saca el panel de hasta 4 archivos por ejercicio. Se
conserva la carga de imágenes detrás de un botón por fila, para no perder la
función: la usa 1 ejercicio de 977, pero sacarla del todo no era el pedido.

## Errores

- Nombre de ejercicio o de categoría vacío → no se envía, aviso en la fila.
- Nombre repetido → mensaje del `unique`, la celda vuelve a su valor anterior.
- Link de YouTube inválido → aviso, no se guarda.
- Fallo de red → la celda vuelve a su valor anterior y se avisa.
- Borrar un ejercicio usado en una rutina → ya falla hoy con un mensaje claro,
  se conserva.

## Testing

- Tests de la conversión de fila a `EjercicioConMedia` con la categoría
  joineada, incluyendo el caso sin categoría.
- Verificación del trigger de sincronización con SQL sobre filas de prueba
  propias, en las dos direcciones, borradas al terminar.
- Verificación de que `ON DELETE SET NULL` deja huérfanos y no borra ejercicios.
- Manual: que el cajón del constructor siga mostrando y filtrando por categoría
  igual que antes, que es lo que no se toca pero se podría romper.

## Riesgo

Es una migración sobre la tabla más consultada de la app, con el profe
usándola. Se mitiga con que sea aditiva, con el trigger de sincronización, y
aplicándola y verificándola en su propio paso antes de tocar una línea de UI.
