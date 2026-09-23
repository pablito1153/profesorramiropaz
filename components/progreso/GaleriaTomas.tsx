"use client";

import { useState } from "react";
import Image from "next/image";
import { Loader2, Trash2 } from "lucide-react";
import { POSES, fechaTomaLegible, type FotoProgreso, type TomaProgreso } from "@/lib/fotos-progreso";
import { HojaInferior } from "@/components/HojaInferior";
import { SiluetaPose } from "./SiluetaPose";

/**
 * Tomas de fotos de progreso, de la más reciente a la más vieja, con una
 * miniatura por pose. Tocar una la abre en grande. `onEliminar` sólo lo pasa
 * la pantalla del alumno: en la ficha del admin la galería es de sólo
 * lectura.
 *
 * Las imágenes van `unoptimized`: son URLs firmadas que vencen en una hora,
 * así que pasarlas por el optimizador sólo sumaría transformaciones (y
 * copias en caché) de fotos privadas que no se vuelven a pedir igual.
 */
export function GaleriaTomas({
  tomas,
  onEliminar,
  eliminandoId,
}: {
  tomas: TomaProgreso[];
  onEliminar?: (foto: FotoProgreso) => void;
  eliminandoId?: string | null;
}) {
  const [abierta, setAbierta] = useState<FotoProgreso | null>(null);

  return (
    <>
      <ul className="flex flex-col gap-4">
        {tomas.map((toma) => (
          <li key={toma.fecha} className="flex flex-col gap-2">
            <p className="text-xs font-bold uppercase tracking-wide text-muted">{fechaTomaLegible(toma.fecha)}</p>
            <div className="grid grid-cols-3 gap-2">
              {POSES.map(({ pose, etiqueta }) => {
                const foto = toma.fotos[pose];
                return foto?.url ? (
                  <button
                    key={pose}
                    type="button"
                    onClick={() => setAbierta(foto)}
                    aria-label={`Ver foto de ${etiqueta.toLowerCase()} del ${fechaTomaLegible(toma.fecha)}`}
                    className="relative aspect-[3/4] overflow-hidden rounded-lg bg-surface-high outline-none focus-visible:ring-2 focus-visible:ring-celeste-light"
                  >
                    <Image src={foto.url} alt="" fill unoptimized sizes="33vw" className="object-cover" />
                    <span className="absolute inset-x-0 bottom-0 bg-night/70 py-1 text-center text-[0.6875rem] font-bold text-ink">
                      {etiqueta}
                    </span>
                  </button>
                ) : (
                  <div
                    key={pose}
                    className="flex aspect-[3/4] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-surface-high text-muted/40"
                  >
                    <SiluetaPose pose={pose} className="h-3/5 w-full" />
                    <span className="text-[0.6875rem] font-bold text-muted">{etiqueta}</span>
                  </div>
                );
              })}
            </div>
          </li>
        ))}
      </ul>

      <HojaInferior abierto={abierta !== null} etiqueta="Foto de progreso" onCerrar={() => setAbierta(null)}>
        {abierta?.url && (
          <div className="flex flex-col gap-4">
            <div className="pr-10">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-celeste-light">
                {POSES.find((p) => p.pose === abierta.pose)?.etiqueta}
              </p>
              <p className="font-bold text-ink">{fechaTomaLegible(abierta.fecha)}</p>
            </div>
            <div className="relative mx-auto aspect-[3/4] w-full max-w-sm overflow-hidden rounded-lg bg-surface">
              <Image src={abierta.url} alt="" fill unoptimized sizes="384px" className="object-contain" />
            </div>
            {onEliminar && (
              <button
                type="button"
                onClick={() => {
                  onEliminar(abierta);
                  setAbierta(null);
                }}
                disabled={eliminandoId === abierta.id}
                className="flex items-center justify-center gap-2 rounded-lg bg-surface px-4 py-3 text-sm font-bold text-danger transition-colors hover:bg-night disabled:opacity-50"
              >
                {eliminandoId === abierta.id ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Trash2 className="h-4 w-4" />
                )}
                Borrar esta foto
              </button>
            )}
          </div>
        )}
      </HojaInferior>
    </>
  );
}
