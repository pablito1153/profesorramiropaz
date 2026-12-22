import { EntrenamientoDashboard } from "@/app/entrenamientos/EntrenamientoDashboard";
import { hoyDemo, planDemo, ultimosDemo } from "../datos";

export default async function EntrenarDemo({ searchParams }: { searchParams: Promise<{ dia?: string | string[] }> }) {
  const { dia } = await searchParams;
  const hoy = hoyDemo();
  return (
    <EntrenamientoDashboard
      plan={planDemo(hoy)}
      ultimosRegistros={ultimosDemo(hoy)}
      periodoInicio={null}
      periodoFin={null}
      hoyISO={hoy}
      diaInicialId={typeof dia === "string" ? dia : null}
    />
  );
}
