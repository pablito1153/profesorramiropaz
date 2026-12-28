"use client";

import { useState } from "react";
import { MessageCircle, Play } from "lucide-react";
import type { EjercicioPlanificado, MediaEjercicio, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { CarruselDemo } from "@/components/CarruselDemo";
import { Toque } from "@/components/Toque";
import { AvisoDelProfe } from "@/components/conversacion/AvisoDelProfe";
import { useMensajesDelDia } from "@/components/conversacion/MensajesDelDia";
import { Miniatura, TarjetaRami } from "@/components/ritmo/Sesion";

/**
 * Cómo se hace el ejercicio: el video y lo que dice el profe. Con lugar (compu)
 * está todo a la vista; en el celular son dos botones que despliegan de a uno,
 * para que el registro quede siempre arriba.
 */
export function GuiaEjercicio({
  ejercicio,
  ultimoRegistro,
  chica = false,
  onAmpliarMedia,
}: {
  ejercicio: EjercicioPlanificado;
  ultimoRegistro: UltimoRegistroEjercicio | undefined;
  /** Los dos botones más chicos, para que entren al lado de la barra de una vuelta. */
  chica?: boolean;
  onAmpliarMedia: (media: MediaEjercicio, nombreEjercicio: string, disparador: HTMLElement) => void;
}) {
  const [abierta, setAbierta] = useState<"video" | "indicaciones" | null>(null);
  const mensajes = useMensajesDelDia();
  const conChat = mensajes?.lado === "alumno";
  const conIndicaciones = Boolean(ejercicio.observaciones) || conChat;
  const sinLeer = conChat && mensajes.anclasSinLeer.has(ejercicio.id);
  const conVideo = ejercicio.media.length > 0;
  if (!conIndicaciones && !conVideo) return null;

  // El kilo más alto de la última vez, para compararlo con lo que sugiere el profe.
  const pesos = ultimoRegistro?.series.map((s) => s.peso).filter((p): p is number => p !== null) ?? [];
  const alternar = (cual: "video" | "indicaciones") => setAbierta((actual) => (actual === cual ? null : cual));
  const carrusel = (
    <CarruselDemo
      media={ejercicio.media}
      nombreEjercicio={ejercicio.nombre}
      onAmpliar={(media, disparador) => onAmpliarMedia(media, ejercicio.nombre, disparador)}
      className="scroll-blue flex snap-x gap-2 overflow-x-auto"
    />
  );
  const unico = ejercicio.media.length === 1 && ejercicio.media[0].tipo !== "imagen" ? ejercicio.media[0] : null;

  return (
    <div className="flex flex-col gap-3 @min-[38rem]:gap-5">
      <div className={`flex flex-wrap ${chica ? "gap-x-4" : "gap-x-6"} @min-[38rem]:hidden`}>
        {conVideo && (
          <Desplegar abierto={abierta === "video"} onTocar={() => alternar("video")}>
            <span className="relative shrink-0">
              <Miniatura ejercicio={ejercicio} className={`${chica ? "h-9 w-9" : "h-11 w-11"} rounded-full!`} />
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-night/45">
                <Play className="ml-0.5 h-4 w-4 text-ink" fill="currentColor" />
              </span>
            </span>
            {abierta === "video" ? "Cerrar video" : "Ver video"}
          </Desplegar>
        )}
        {conIndicaciones && (
          <Desplegar abierto={abierta === "indicaciones"} onTocar={() => alternar("indicaciones")}>
            <span className={`relative flex shrink-0 items-center justify-center rounded-full bg-surface-high ${chica ? "h-9 w-9" : "h-11 w-11"}`}>
              <MessageCircle className="h-5 w-5" strokeWidth={2.5} />
              {sinLeer && <span aria-label="Respuesta nueva" className="absolute right-0 top-0 h-3 w-3 rounded-full bg-blue-light ring-2 ring-surface-high" />}
            </span>
            {ejercicio.observaciones ? "Indicaciones" : "Preguntarle"}
          </Desplegar>
        )}
      </div>

      {conIndicaciones && (
        <div className={`panel-entra flex-col gap-3 @min-[38rem]:flex ${abierta === "indicaciones" ? "flex" : "hidden"}`}>
          {ejercicio.observaciones && <TarjetaRami chica>{ejercicio.observaciones}</TarjetaRami>}
          <AvisoDelProfe
            rutinaEjercicioId={ejercicio.id}
            ejercicioId={ejercicio.ejercicioId}
            ultimoPeso={pesos.length > 0 ? Math.max(...pesos) : null}
          />
        </div>
      )}

      {conVideo && (
        <>
          <div className="hidden @min-[38rem]:block">{carrusel}</div>
          {abierta === "video" && (
            <div className="panel-entra @min-[38rem]:hidden">
              {/* Un solo video arranca ahí mismo, sin otro toque; con varios, la tira para elegir. */}
              {unico ? (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${unico.url}?autoplay=1&playsinline=1&rel=0`}
                  title={`Video de ejemplo: ${ejercicio.nombre}`}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  className="aspect-[4/3] w-full rounded-xl bg-night"
                />
              ) : (
                carrusel
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Desplegar({ abierto, onTocar, children }: { abierto: boolean; onTocar: () => void; children: React.ReactNode }) {
  return (
    <Toque
      onTocar={onTocar}
      aria-expanded={abierto}
      className={`flex min-h-12 cursor-pointer select-none items-center gap-2.5 rounded-full pr-2 text-base font-bold text-ink underline-offset-4 outline-none transition-transform active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-ink ${abierto ? "underline decoration-2" : ""}`}
    >
      {children}
    </Toque>
  );
}
