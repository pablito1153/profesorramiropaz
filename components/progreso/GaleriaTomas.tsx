"use client";

import { useState } from "react";
import Image from "next/image";
import { POSES, fechaTomaLegible, type FotoProgreso, type TomaProgreso } from "@/lib/fotos-progreso";
import { SiluetaPose } from "./SiluetaPose";
import { VisorFoto } from "./VisorFoto";

/**
 * Tomas de fotos de progreso, de la más reciente a la más vieja, con una
 * miniatura por pose. Tocar una la abre a pantalla completa (`VisorFoto`).
 * `onEliminar` sólo lo pasa la pantalla del alumno: en la ficha del admin la
 * galería es de sólo lectura.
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

      <VisorFoto
        foto={abierta}
        onCerrar={() => setAbierta(null)}
        eliminando={abierta ? eliminandoId === abierta.id : false}
        onEliminar={
          onEliminar
            ? (foto) => {
                setAbierta(null);
                onEliminar(foto);
              }
            : undefined
        }
      />
    </>
  );
}
