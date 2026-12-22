import { InicioAlumno } from "@/components/ritmo/InicioAlumno";
import { ALUMNO_DEMO, hoyDemo, planDemo } from "./datos";

export default function InicioDemo() {
  const hoy = hoyDemo();
  return <InicioAlumno nombre={ALUMNO_DEMO.nombre} plan={planDemo(hoy)} periodoFin={null} hoyISO={hoy} />;
}
