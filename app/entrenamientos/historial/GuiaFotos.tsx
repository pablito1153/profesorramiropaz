"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { POSES, type Pose } from "@/lib/fotos-progreso";
import { SiluetaPose } from "@/components/progreso/SiluetaPose";

const INSTRUCCION: Record<Pose, string> = {
  frente: "Parate derecho mirando a la cámara, con los brazos relajados al costado.",
  perfil: "Girá hacia tu derecha, con los brazos al costado y la mirada al frente.",
  espalda: "Dale la espalda a la cámara, con la misma postura que de frente.",
};

const CONSEJOS = [
  "Mismo lugar y misma luz en todas las tomas: de frente a una ventana o con una luz pareja.",
  "Celular vertical, a la altura de la cintura y a unos 2 metros. Si podés, que te la saque otra persona o usá el temporizador.",
  "Ropa ajustada parecida cada vez, así las fotos se pueden comparar.",
  "A la misma hora del día, por ejemplo a la mañana.",
  "Cada 2 a 4 semanas alcanza para ir viendo diferencias.",
];

/**
 * Cómo sacarse las fotos para que sirvan para comparar: lo que las hace
 * comparables es que salgan siempre igual, no la cantidad. Arranca abierta
 * mientras no haya ninguna toma y después queda plegada.
 */
export function GuiaFotos({ abiertaInicial }: { abiertaInicial: boolean }) {
  const [abierta, setAbierta] = useState(abiertaInicial);

  return (
    <div className="rounded-lg bg-surface-high">
      <button
        type="button"
        onClick={() => setAbierta((v) => !v)}
        aria-expanded={abierta}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-bold text-ink outline-none focus-visible:ring-2 focus-visible:ring-celeste-light"
      >
        Cómo sacarte las fotos
        <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${abierta ? "rotate-180" : ""}`} />
      </button>

      {abierta && (
        <div className="flex flex-col gap-4 px-4 pb-4">
          <ol className="grid grid-cols-3 gap-2">
            {POSES.map(({ pose, etiqueta }, indice) => (
              <li key={pose} className="flex flex-col items-center gap-2 rounded-lg bg-surface p-2 text-center">
                <span className="text-[0.6875rem] font-bold uppercase tracking-wide text-celeste-light">
                  {indice + 1}. {etiqueta}
                </span>
                <SiluetaPose pose={pose} className="h-28 w-full text-body/70" />
                <span className="text-[0.6875rem] leading-snug text-muted">{INSTRUCCION[pose]}</span>
              </li>
            ))}
          </ol>
          <ul className="flex flex-col gap-2 text-sm text-body">
            {CONSEJOS.map((consejo) => (
              <li key={consejo} className="flex items-start gap-2.5">
                <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-celeste-light" />
                {consejo}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
