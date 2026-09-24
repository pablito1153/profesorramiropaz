"use client";

import { useState } from "react";
import Image from "next/image";
import { POSES, fechaTomaCorta, type FotoProgreso, type Pose, type TomaProgreso } from "@/lib/fotos-progreso";
import { SiluetaPose } from "./SiluetaPose";
import { VisorFoto } from "./VisorFoto";

/**
 * Dos tomas lado a lado, en la misma pose. Arranca comparando la primera
 * contra la última; cualquiera de las dos fechas se puede cambiar. Con menos
 * de dos tomas no hay nada que comparar y no se muestra.
 */
export function ComparadorTomas({ tomas }: { tomas: TomaProgreso[] }) {
  // `tomas` viene de la más reciente a la más vieja.
  const [fechaAntes, setFechaAntes] = useState(tomas.at(-1)?.fecha ?? "");
  const [fechaDespues, setFechaDespues] = useState(tomas[0]?.fecha ?? "");
  const [pose, setPose] = useState<Pose>("frente");
  const [ampliada, setAmpliada] = useState<FotoProgreso | null>(null);

  if (tomas.length < 2) return null;

  // Si una de las fechas elegidas se borró, cae en la más vieja / la más nueva.
  const antes = tomas.find((t) => t.fecha === fechaAntes) ?? tomas[tomas.length - 1];
  const despues = tomas.find((t) => t.fecha === fechaDespues) ?? tomas[0];
  const etiquetaPose = POSES.find((p) => p.pose === pose)?.etiqueta.toLowerCase() ?? pose;

  const columnas = [
    { toma: antes, cambiar: setFechaAntes, etiqueta: "Primera toma a comparar" },
    { toma: despues, cambiar: setFechaDespues, etiqueta: "Segunda toma a comparar" },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div role="tablist" aria-label="Pose a comparar" className="grid grid-cols-3 gap-1 rounded-lg bg-surface-high p-1">
        {POSES.map((opcion) => (
          <button
            key={opcion.pose}
            type="button"
            role="tab"
            aria-selected={pose === opcion.pose}
            onClick={() => setPose(opcion.pose)}
            className={`rounded-md py-2 text-sm font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-celeste-light ${
              pose === opcion.pose ? "bg-celeste text-ink" : "text-muted hover:text-ink"
            }`}
          >
            {opcion.etiqueta}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-2">
        {columnas.map(({ toma, cambiar, etiqueta }) => {
          const foto = toma.fotos[pose];
          return (
            <div key={etiqueta} className="flex min-w-0 flex-col gap-2">
              <select
                value={toma.fecha}
                onChange={(event) => cambiar(event.target.value)}
                aria-label={etiqueta}
                className="w-full rounded-md bg-surface-high px-2 py-2 text-xs font-bold text-ink outline-none focus:ring-2 focus:ring-celeste-light"
              >
                {tomas.map((t) => (
                  <option key={t.fecha} value={t.fecha}>
                    {fechaTomaCorta(t.fecha)}
                  </option>
                ))}
              </select>
              <div className="relative aspect-[3/4] overflow-hidden rounded-lg bg-surface-high">
                {foto?.url ? (
                  <button
                    type="button"
                    onClick={() => setAmpliada(foto)}
                    aria-label={`Ver en grande la foto del ${fechaTomaCorta(toma.fecha)}`}
                    className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-celeste-light"
                  >
                    <Image src={foto.url} alt="" fill unoptimized sizes="50vw" className="object-cover" />
                  </button>
                ) : (
                  <div className="flex h-full flex-col items-center justify-center gap-2 p-3 text-center text-muted/40">
                    <SiluetaPose pose={pose} className="h-1/2 w-full" />
                    <span className="text-xs font-semibold text-muted">Sin foto de {etiquetaPose} ese día</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <VisorFoto foto={ampliada} onCerrar={() => setAmpliada(null)} />
    </div>
  );
}
