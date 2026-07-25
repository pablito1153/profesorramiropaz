import { redirect } from "next/navigation";

/**
 * Ya no hay selector "entrenamientos o antropometría": son dos verticales de
 * cliente completamente separadas (cada una con su propia URL, login y
 * flujo). La raíz del sitio no es una pantalla real, sólo entra a
 * /entrenamientos por defecto.
 */
export default function Home() {
  redirect("/entrenamientos");
}
