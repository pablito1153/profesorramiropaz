import { Timer } from "lucide-react";
import { resumenResultado } from "@/lib/bloques-cronometrados";
import { cifrasDeSesion, recordsDeSesion } from "@/lib/festejo";
import type { SesionRegistrada } from "@/lib/rutinas";
import { Cifras } from "./Cifras";
import { Records } from "./Records";

/** Los números de un día ya completado, los récords y lo que hizo en cada AMRAP/EMOM. */
export function ResumenHecho({ sesion }: { sesion: SesionRegistrada }) {
  return (
    <section aria-label="Resumen del día" className="flex flex-col gap-5 pb-2">
      <Cifras datos={cifrasDeSesion(sesion, true)} />
      <Records nombres={recordsDeSesion(sesion)} />
      {sesion.bloques.map((bloque) => (
        <p key={`${bloque.rutinaBloqueId}-${bloque.orden}`} className="flex items-center gap-2 text-base text-body">
          <Timer className="h-5 w-5 shrink-0 text-ambar-light" />
          <span className="font-bold text-ink">{bloque.modalidad === "amrap" ? "AMRAP" : "EMOM"}</span>
          {resumenResultado(bloque)}
        </p>
      ))}
    </section>
  );
}
