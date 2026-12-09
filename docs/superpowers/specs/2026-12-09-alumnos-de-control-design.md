# Alumnos de control — diseño corto (2026-12-09)

## Por qué
Rami tiene alumnos que entrenan solo en el presencial y no usan la app (por ejemplo,
adultos mayores). Hoy no los puede cargar sin un correo, así que no le aparecen en
la cuenta de alumnos ni en Finanzas. Quiere que estén en la app para llevar el
registro de cuántos alumnos tiene y cuánto le entra. Qué más hace con ellos
(rutinas, períodos, mediciones) lo decide él.

## Objetivos
- Desde el alta, crear un alumno solo con el nombre (y el responsable), sin correo.
- Que ese alumno no pueda entrar nunca a la app.
- Que cuente como un alumno real: en la lista, en "alumnos activos" y en Finanzas
  (cuotas, períodos, cobros pendientes), igual que cualquier otro.
- Que el resto de la ficha (rutina, períodos, mediciones, fijado) siga disponible.

## Fuera de alcance
- Convertir más adelante un alumno de control en uno con acceso. Si hace falta, se
  hace aparte.
- Cambiar cómo funcionan las cuentas de prueba (`es_prueba`), que siguen sin contar.

## Lo que no puede pasar
- Que se mande un mail o se arme un acceso para un alumno de control.
- Que se muestre en algún lado el correo de relleno como si fuera real.
- Que alguien pueda iniciar sesión con esa cuenta.

## Formas que se consideraron
1. **Cuenta interna con correo de relleno + marca `es_control` (elegida).** No
   cambia la estructura (`alumnos.id` sigue atado a Auth y `alumnos.email` sigue
   siendo NOT NULL), así que todo lo que ya existe funciona sin tocarlo.
2. Soltar la relación `alumnos.id → auth.users` para que haya alumnos sin cuenta.
   Toca la base de producción y todo el código que supone que un alumno puede
   iniciar sesión. Descartada.
3. Cobros sueltos en Finanzas con un nombre escrito a mano. No cuentan como
   alumnos ni tienen ficha. Descartada, porque Rami quiere saber cuántos alumnos tiene.

## Diseño
- **Migración:** `alumnos.es_control boolean not null default false`. Va en
  `supabase/migrations/` y se aplica antes del push.
- **Alta (`FormAltaAlumno` + `crearAlumnoAction` + `crearAlumno`):** una casilla
  "Alumno de control (sin acceso a la app)". Al marcarla se oculta el campo Email.
  El servidor crea el usuario de Auth con un correo de relleno único que no recibe
  nada, una clave aleatoria larga que no se guarda ni se muestra, y la cuenta
  bloqueada (`ban_duration`) para que no pueda iniciar sesión. No guarda
  `accesos_temporales` ni manda la bienvenida. El aviso de éxito dice "Alumno de
  control creado", sin acceso para compartir.
- **Lista (`TablaAlumnos`):** donde va el correo, una etiqueta "Alumno de control".
  Sin semáforo de conexión.
- **Ficha (`AlumnoDetalle`):** debajo del nombre, la etiqueta en lugar del correo.
  Sin la sección de acceso/reenviar. Al editar se puede cambiar el nombre pero no
  el correo.
- **Conteos y Finanzas:** no cambian, porque no filtran por `es_control`. Cuentan
  como alumnos.
- **Versión:** sube el número que siga en `lib/version.ts`.

## Cómo quedó resuelto al construir (2.59)
- Correo de relleno: `control-<uuid>@alumnos-control.invalid` (`lib/alumnos-control.ts`).
  `.invalid` es un dominio reservado que nunca existe. Supabase lo acepta, y con
  `ban_duration` el login responde "User is banned" (probado contra la base real).
- El servidor nunca le pasa ese correo al panel: en `listarAlumnos` y
  `obtenerAlumnoPorId` llega vacío, así que tampoco se encuentra con el buscador.
- Bloqueo en capas: cuenta baneada en Auth; `getAlumnoActual` lo da como no activo
  (los layouts del alumno no lo dejan pasar); el login lo rechaza; "olvidé mi
  contraseña" ni le pide el mail a Supabase si el correo es de relleno.
- Mails apagados: el cron de vencimiento filtra `es_control`, reenviar acceso lo
  rechaza y el resultado de antropometría no se manda (en la ficha aparece
  "Descargar PDF" para pasárselo a mano). Las notificaciones solo las genera el
  alumno desde la app, así que no hay ninguna.
- En la ficha no aparece "Última conexión" para estos alumnos.
