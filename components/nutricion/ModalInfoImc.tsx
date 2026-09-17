"use client";

import { Info } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";

/**
 * Aclaración legal del módulo de IMC, en una hoja inferior (mismo patrón que
 * `HistorialImc`). Antes vivía siempre visible debajo de la tarjeta; ahora
 * sólo aparece si el alumno toca el botón "i" del encabezado, para no
 * competir en tamaño con el resultado en sí.
 */
export function ModalInfoImc({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  return (
    <HojaInferior abierto={abierto} etiqueta="Sobre el IMC" onCerrar={onCerrar}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-surface text-verde-light">
            <Info className="h-4 w-4" />
          </span>
          <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">Sobre el IMC</h2>
        </div>
        <p className="text-sm leading-relaxed text-body">
          El IMC es un indicador general, calculado con la fórmula y los rangos estándar para adultos (solo peso y
          altura), y no reemplaza una evaluación de composición corporal ni un diagnóstico profesional.
        </p>
      </div>
    </HojaInferior>
  );
}
