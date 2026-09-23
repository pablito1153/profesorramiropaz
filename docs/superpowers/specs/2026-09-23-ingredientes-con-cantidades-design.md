# Ingredientes con cantidades + lista de ingredientes en Mis comidas

Fecha: 2026-09-23 · Rama: `nutricion`

## Para qué

El alumno planifica sus comidas en **Mis comidas** (ruta `/nutricion/agenda`).
Quiere saber qué ingredientes va a necesitar en el día, la semana o el mes,
para comprar. Hoy cada ingrediente de una receta es sólo un nombre
("Pechuga de pollo"), sin cantidad: no se puede sumar nada.

Dos partes:

1. El admin puede cargar **cantidad + unidad + ingrediente** en cada fila.
2. Mis comidas muestra la **lista de ingredientes** del período elegido,
   sumando cantidades.

## Decisiones (tomadas con el usuario)

- **Porciones:** las cantidades de una receta son siempre para **1 porción**.
  Una comida planificada = una porción.
- **Unidad:** lista fija. Códigos guardados → cómo se muestran:
  `g` "g", `kg` "kg", `ml` "ml", `l` "l", `unidad` "unid.", `cda` "cda.",
  `cdita` "cdita.", `taza` "taza"/"tazas", `pizca` "pizca"/"pizcas",
  `a_gusto` "a gusto".
- **Cantidad opcional.** El nombre es obligatorio. Reglas:
  - sin cantidad y sin unidad → válido (ingredientes viejos, o "Sal").
  - `a_gusto` → nunca lleva cantidad.
  - cualquier otra unidad → lleva cantidad > 0.
  - cantidad sin unidad → inválido.
- **Lista en Mis comidas:** disponible siempre que el período tenga al menos
  una comida; si faltan, un aviso "Faltan N comidas por planificar".
- **Tildar:** cada ingrediente se puede tachar; se guarda en `localStorage`
  de ese dispositivo, por período (semana del 21 ≠ semana del 28 ≠ mes).
  Si el storage falla, la lista funciona igual sin recordar.
- **Sugerencias de alumnos** (`nutricion_sugerencias.ingredientes text[]`)
  no cambian; al formalizar, cada línea entra como nombre sin cantidad.

## Datos

`nutricion_ingredientes` suma dos columnas nullable:

- `cantidad numeric(10,2)` — `> 0`.
- `unidad text` — uno de los 10 códigos.
- Check de consistencia con las reglas de arriba.

`guardar_nutricion_receta` **mantiene la firma**. `p_ingredientes` pasa a
aceptar, en cada elemento, un texto (formato viejo = sólo nombre) **o** un
objeto `{nombre, cantidad, unidad}`. Así el código que hoy está en
producción sigue guardando recetas aunque la migración entre antes que el
deploy.

## Suma de la lista

- Agrupa por nombre normalizado (sin mayúsculas, tildes ni espacios de más);
  muestra la primera escritura encontrada.
- Masa se suma en gramos, volumen en mililitros; desde 1000 se muestra en
  kg / l ("1,1 kg"). El resto de unidades se suma entre iguales.
- Unidades incompatibles del mismo ingrediente se muestran juntas:
  "40 g + 1 taza". Si alguna receta lo pide "a gusto": "+ a gusto". Si
  alguna lo lista sin cantidad y otras sí: "+ sin cantidad".
- Por ítem: en cuántas comidas aparece y en qué recetas (sin repetir).
- Comidas cuya receta ya no está publicada: se cuentan aparte ("1 comida con
  una receta que ya no está disponible").
- Números en formato es-AR, hasta 2 decimales ("0,5").

## UI

- **Admin (`FormularioReceta`):** cada fila de ingrediente =
  `[cantidad] [unidad ▾] [ingrediente]` + subir/bajar/eliminar. "A gusto"
  deshabilita la cantidad. La ayuda de la sección aclara "para 1 porción".
- **Receta (`/nutricion/recetas/[slug]`):** "**200 g** Pechuga de pollo",
  "Sal **a gusto**"; sin cantidad se ve como hoy.
- **Mis comidas:** botón "Ingredientes que vas a necesitar" arriba de
  "Explorar recetas" → hoja con selector Día / Semana / Mes (arranca en la
  vista actual), rango del período, resumen, aviso de faltantes, lista
  tildable y "Desmarcar todo".

## Fuera de alcance

Catálogo normalizado de ingredientes, conversión entre familias (taza ↔ g),
porciones por receta, tildes sincronizados entre dispositivos.
