# Fotos de progreso en Historial

Fecha: 2026-09-23 · Rama: `nutricion` (junta la actualización grande antes de `main`)

## Para qué

Que el alumno pueda registrar su cambio físico con fotos sacadas siempre
igual (frente, perfil, espalda) y compararlas en el tiempo, y que el profe
las vea en la ficha del alumno para el seguimiento. Hoy hay 20-30 alumnos;
no se espera que todos lo usen.

## Decisiones (tomadas con el usuario)

- **Quién ve:** el alumno y el profe (admins). Nadie más. Sólo el alumno
  sube y borra; el profe sólo mira.
- **Estructura:** una **toma** = las fotos de un alumno en una fecha, con
  hasta 3 poses (`frente`, `perfil`, `espalda`). Se puede subir sólo alguna.
- **Límite:** una foto por pose por día. Subir otra el mismo día para la
  misma pose la **reemplaza** (con aviso previo en la UI).
- **Ilustraciones:** las siluetas del usuario (`siluetas.svg`, tres figuras
  en un lienzo de 1536×1024), separadas en tres SVG y usadas como máscara
  para teñirlas con los colores de la app.

## Datos

- Tabla `progreso_fotos`: `id uuid pk`, `alumno_id uuid → alumnos(id) on
  delete cascade`, `fecha date`, `pose text check in (frente, perfil,
  espalda)`, `storage_path text unique`, `created_at timestamptz`.
  `unique (alumno_id, fecha, pose)`.
- RLS: el alumno (`auth.uid() = alumno_id`) puede `select`, `insert` y
  `delete` lo suyo; los admins (`public.admins`) pueden `select` todo.
- Bucket `progreso-fotos`: privado, `image/webp`, 2 MB, **sin policies**
  en `storage.objects`: sólo lo toca el servidor con la service role,
  después de verificar la sesión (mismo patrón que `antropometria-resultados`).
- Ruta del archivo: `<alumno_id>/<fecha>-<pose>-<uuid>.webp`.
- Las fotos se muestran con URLs firmadas de 1 hora.

## Flujo de subida

1. El alumno elige pose y fecha (hoy por defecto; nunca futura, formato
   `YYYY-MM-DD`).
2. El navegador comprime a WebP (`comprimirImagen`, 1200 px, calidad 0,8).
3. La acción del servidor verifica alumno activo, fecha, pose y firma WebP
   (≤ 2 MB), sube el archivo y hace upsert de la fila por
   `(alumno_id, fecha, pose)`. Si reemplaza, borra el archivo viejo. Si la
   fila falla, borra el archivo recién subido.
4. Borrar una foto borra la fila y el archivo.

## UI

- **Historial (alumno)**, sección "Fotos de progreso" con tema celeste:
  - Botón "?" arriba a la derecha que abre la guía "Cómo sacarte las fotos" en una hoja: 3 pasos con silueta + consejos
    (misma luz y lugar, celular a la altura de la cintura a ~2 m o que te la
    saque otra persona, ropa ajustada parecida, misma hora, cada 2 a 4
    semanas).
  - Nueva toma: fecha + una tarjeta por pose con la silueta y "Subir foto"
    (cámara o galería). Si esa pose ya tiene foto ese día, confirma antes de
    reemplazar. Aviso de privacidad visible antes de subir: "Tus fotos las
    ven solo vos y tu profe. Las podés borrar cuando quieras."
  - Mis tomas: lista por fecha (más reciente arriba) con miniaturas; cada
    foto se abre en grande y se puede borrar (con confirmación).
  - Comparar (con 2+ tomas): dos selectores de fecha (por defecto la primera
    y la última) + pestañas Frente/Perfil/Espalda, fotos lado a lado.
- **Admin, ficha del alumno:** sección "Fotos de progreso" de sólo lectura
  con las tomas y el mismo comparador.
- Copy neutro: "tomas", "comparar". Nada sobre el cuerpo ni juicios de
  cambio.

## Fuera de alcance

Recorte/alineación automática de fotos, notas por toma, compartir fotos,
recordatorios para sacarse fotos.
