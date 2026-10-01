"use client";

import { useState } from "react";
import { POSES, type Pose } from "@/lib/fotos-progreso";
import { SiluetaPose } from "@/components/progreso/SiluetaPose";
import { HojaInferior } from "@/components/HojaInferior";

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
 * comparables es que salgan siempre igual, no la cantidad. Es una píldora
 * ("¿Cómo sacar las fotos?") en la esquina de la tarjeta, a la derecha del
 * título, que abre la guía en una hoja, así la guía no ocupa lugar entre la
 * carga y las tomas. Antes era un "?" suelto y casi no se veía; la fila del
 * título (`FotosProgreso`) envuelve si en un celular angosto no entran juntos.
 */
export function GuiaFotos() {
  const [abierta, setAbierta] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierta(true)}
        className="flex shrink-0 items-center gap-2 rounded-full border border-celeste-light/40 bg-celeste/15 py-1.5 pl-1.5 pr-3.5 text-left text-sm font-bold text-celeste-light outline-none transition-colors hover:border-celeste-light hover:bg-celeste/30 hover:text-ink focus-visible:ring-2 focus-visible:ring-celeste-light"
      >
        <span
          aria-hidden="true"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-celeste-light text-sm font-extrabold text-night"
        >
          ?
        </span>
        ¿Cómo sacar las fotos?
      </button>

      <HojaInferior abierto={abierta} etiqueta="Cómo sacarte las fotos" onCerrar={() => setAbierta(false)}>
        <div className="flex flex-col gap-4">
          <div className="pr-10">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-celeste-light">Fotos de progreso</p>
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">Cómo sacarte las fotos</h2>
          </div>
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
      </HojaInferior>
    </>
  );
}
