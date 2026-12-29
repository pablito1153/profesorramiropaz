"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { avanceFestejo, cifrasDeSesion, recordsDeSesion } from "@/lib/festejo";
import { vibrar } from "@/lib/haptics";
import { MOTION_DURATION } from "@/lib/motion";
import type { EntrenamientoDia, EntrenamientoSemana } from "@/lib/rutinas";
import { Cifras } from "./Cifras";
import { Franjas } from "./Franjas";
import { ImagenQuieta, Modelo3D } from "./Modelo3D";
import { Records } from "./Records";

const crear = async (canvas: HTMLCanvasElement) => (await import("./personaje-escena")).crearEscena(canvas, "festejo");

/**
 * El festejo al guardar un entrenamiento: el personaje con los puños arriba,
 * los números del día y cómo viene la semana. Lo abre el panel de Entrenar y no
 * el formulario, que desaparece de la pantalla apenas se guarda.
 */
export function Festejo({ dia, semanas, onCerrar }: { dia: EntrenamientoDia; semanas: EntrenamientoSemana[]; onCerrar: () => void }) {
  const botonRef = useRef<HTMLButtonElement>(null);
  const avance = avanceFestejo(semanas, dia.id);
  // La marca de hoy espera a que se vea el personaje (o un ratito, si no carga).
  const [lanzado, setLanzado] = useState(false);
  const lanzar = useCallback(() => setLanzado(true), []);

  useEffect(() => {
    vibrar([18, 60, 28]);
    botonRef.current?.focus({ preventScroll: true });
    const reloj = setTimeout(lanzar, 1500);
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      clearTimeout(reloj);
      window.removeEventListener("keydown", alTeclear);
      document.body.style.overflow = antes;
    };
  }, [onCerrar, lanzar]);

  if (!dia.sesion || !avance) return null;
  const hechos = lanzado ? avance.hechos : avance.hechos - 1;

  return (
    <PortalCuerpo>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: MOTION_DURATION.overlay }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="festejo-titulo"
        className="festejo fixed inset-0 z-[110] overflow-y-auto overflow-x-hidden overscroll-contain bg-night text-ink"
      >
        <div className="relative mx-auto flex min-h-full w-full max-w-lg flex-col justify-end px-5 pb-[calc(1.5rem+env(safe-area-inset-bottom))] lg:max-w-6xl lg:justify-center lg:px-12">
          <div aria-hidden="true" className="absolute inset-0 -mx-[50vw] px-[50vw]">
            <div className="relative h-full">
              <Modelo3D
                crear={crear}
                quieto={<ImagenQuieta src="/personaje/festejo.webp?v=3" />}
                pista="Tocalo o giralo"
                recuerdo="rp-personaje-tocado"
                alMostrar={lanzar}
              />
            </div>
          </div>
          <div className="pointer-events-none relative flex flex-col gap-4 pt-[calc(var(--alto-personaje)+3.75rem)] lg:gap-6 *:pointer-events-auto lg:max-w-[46%] lg:pt-0">
            <div className="festejo-entra flex flex-col gap-2">
              <p className="text-base font-semibold text-ink/90">
                Día {dia.numeroDia}, semana {avance.numeroSemana}
                {dia.nombre?.trim() ? `: ${dia.nombre.trim()}` : ""}
              </p>
              <h2 id="festejo-titulo" className="font-display text-[clamp(3.5rem,17vw,5rem)] leading-[0.86] lg:text-8xl">
                {avance.titulo}
              </h2>
            </div>
            <Cifras datos={cifrasDeSesion(dia.sesion)} className="festejo-entra" />
            {recordsDeSesion(dia.sesion).length > 0 && (
              <div className="festejo-entra">
                <Records nombres={recordsDeSesion(dia.sesion)} />
              </div>
            )}
            <div className="festejo-entra flex flex-col gap-2.5">
              <Franjas total={avance.total} hechas={hechos} />
              <p className="text-base text-ink/90">{avance.detalle}</p>
            </div>
            <button
              ref={botonRef}
              type="button"
              onClick={onCerrar}
              className="festejo-entra corte sticky bottom-[calc(1rem+env(safe-area-inset-bottom))] mt-1 flex min-h-16 shrink-0 items-center justify-center px-8 font-display text-3xl leading-none outline-none lg:self-start lg:px-16"
            >
              Listo
            </button>
          </div>
        </div>
      </motion.div>
    </PortalCuerpo>
  );
}
