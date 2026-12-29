"use client";

import { useMemo, useState } from "react";
import { EntrenamientoDashboard } from "@/app/entrenamientos/EntrenamientoDashboard";
import { ALUMNO_DEMO, completarDiaDemo, planDemo, ultimosDemo } from "../datos";

/** Entrenar con datos inventados: al terminar un día queda hecho sólo en esta pantalla, así se ve el recorrido entero. */
export function EntrenarDemo({ hoyISO, diaInicialId }: { hoyISO: string; diaInicialId: string | null }) {
  const [plan, setPlan] = useState(() => planDemo(hoyISO));
  const ultimos = useMemo(() => ultimosDemo(hoyISO), [hoyISO]);
  return (
    <EntrenamientoDashboard
      plan={plan}
      ultimosRegistros={ultimos}
      periodoInicio={null}
      periodoFin={null}
      hoyISO={hoyISO}
      diaInicialId={diaInicialId}
      nombreAlumno={ALUMNO_DEMO.nombre}
      alTerminarDemo={(diaId) => setPlan((actual) => completarDiaDemo(actual, diaId, hoyISO))}
    />
  );
}
