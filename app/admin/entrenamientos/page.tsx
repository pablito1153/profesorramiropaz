import { redirect } from "next/navigation";

/**
 * Era el menú de tarjetas de Entrenamientos (Alumnos, Ejercicios,
 * Plantillas). Ahora esas secciones están en la navegación del panel y el
 * inicio es `/admin`; queda la ruta para no romper links ni marcadores viejos.
 */
export default function EntrenamientosInicio() {
  redirect("/admin");
}
