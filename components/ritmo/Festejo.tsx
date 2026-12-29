"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { avanceFestejo, cifrasDeSesion, nombreEnDisco, recordsDeSesion } from "@/lib/festejo";
import { vibrar } from "@/lib/haptics";
import { MOTION_DURATION } from "@/lib/motion";
import type { EntrenamientoDia, EntrenamientoSemana } from "@/lib/rutinas";
import { Cifras } from "./Cifras";
import { Franjas } from "./Franjas";
import { PesasSemana } from "./PesasSemana";
import { Records } from "./Records";

/**
 * El festejo al guardar un entrenamiento: el disco de hoy que entra en la barra de la semana,
 * los números del día y cómo viene la semana. Lo abre el panel de Entrenar y no
 * el formulario, que desaparece de la pantalla apenas se guarda.
 */
export function Festejo({
  dia,
  semanas,
  nombreAlumno,
  onCerrar,
}: {
  dia: EntrenamientoDia;
  semanas: EntrenamientoSemana[];
  /** Va escrito en los discos de la barra. */
  nombreAlumno?: string;
  onCerrar: () => void;
}) {
  const botonRef = useRef<HTMLButtonElement>(null);
  const avance = avanceFestejo(semanas, dia.id);
  // La marca de hoy se llena cuando el disco golpea (o un rato después, si la barra no carga).
  const [lanzado, setLanzado] = useState(false);
  const lanzar = useCallback(() => {
    vibrar([30, 50, 18]);
    setLanzado(true);
  }, []);

  useEffect(() => {
    botonRef.current?.focus({ preventScroll: true });
    const reloj = setTimeout(() => setLanzado(true), 2400);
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
  }, [onCerrar]);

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
              <PesasSemana hechos={avance.hechos} total={avance.total} festejo nombre={nombreEnDisco(nombreAlumno)} alCompletar={lanzar} />
            </div>
          </div>
          <div className="pointer-events-none relative flex flex-col gap-4 pt-[calc(var(--alto-modelo)+3.5rem)] lg:gap-6 *:pointer-events-auto lg:max-w-[46%] lg:pt-0">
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
