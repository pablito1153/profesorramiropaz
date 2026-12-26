import { InicioAlumno } from "@/components/ritmo/InicioAlumno";
import { esEjercicio } from "@/lib/personaje";
import { ALUMNO_DEMO, hoyDemo, planDemo } from "./datos";

/** Con `?ejercicio=flexiones` (o cualquiera de lib/personaje.ts) se ve ese en vez del que toca por fecha. */
export default async function InicioDemo({ searchParams }: PageProps<"/demo">) {
  const hoy = hoyDemo();
  const { ejercicio } = await searchParams;
  return (
    <InicioAlumno
      nombre={ALUMNO_DEMO.nombre}
      plan={planDemo(hoy)}
      periodoFin={null}
      hoyISO={hoy}
      ejercicio={esEjercicio(ejercicio) ? ejercicio : undefined}
    />
  );
}
