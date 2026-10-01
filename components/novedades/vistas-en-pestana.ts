/**
 * Si el alumno ya vio (u omitió) la presentación de novedades en esta pestaña.
 *
 * Entrenamientos y Nutrición montan cada uno su propio menú
 * (`NavEntrenamientos`), y el "pendiente" que le pasa cada layout puede venir
 * viejo: Next reusa el layout de Nutrición desde la caché del navegador, con
 * el valor de antes de verla. Por eso lo que se vio acá se recuerda a nivel
 * de módulo, compartido por los dos menús. Una recarga lo resetea, pero ahí
 * el layout llega fresco del servidor con lo que quedó guardado en la base.
 */
let vistas = false;

export function registrarNovedadesVistas(): void {
  vistas = true;
}

/** Si la presentación se abre sola: pendiente según el server y no vista en esta pestaña. */
export function abrirNovedadesSola(pendienteSegunServidor: boolean): boolean {
  return pendienteSegunServidor && !vistas;
}
