"use client";

import { useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Scale } from "lucide-react";
import { SuccessToast } from "@/components/SuccessToast";
import { BarraImc } from "@/components/nutricion/BarraImc";
import { FormularioMedicionImc } from "@/components/nutricion/FormularioMedicionImc";
import { HistorialImc } from "@/components/nutricion/HistorialImc";
import { calcularImc, clasificarImc, formatearDecimal } from "@/lib/imc";
import { fechaCortaConAnio } from "@/lib/fecha";
import type { MedicionImc } from "@/lib/nutricion-imc";

/**
 * Card de seguimiento de IMC de la pestaña "Contenido" de Nutrición.
 * `medicionInicial` llega del Server Component de la página (última
 * medición del alumno, o null si todavía no cargó ninguna); a partir de ahí
 * la card se actualiza sola con lo que devuelve el formulario, sin refresh.
 */
export function ModuloImc({ medicionInicial }: { medicionInicial: MedicionImc | null }) {
  const [medicion, setMedicion] = useState(medicionInicial);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const [toast, setToast] = useState(false);

  function alGuardar(nueva: MedicionImc) {
    setMedicion(nueva);
    setToast(true);
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-surface-high bg-surface p-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Seguimiento</p>
        <h2 className="mt-1 text-lg font-extrabold text-ink">Índice de masa corporal (IMC)</h2>
      </div>

      {medicion ? (
        <ResultadoImc
          medicion={medicion}
          onActualizar={() => setFormularioAbierto(true)}
          onVerHistorial={() => setHistorialAbierto(true)}
        />
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg bg-surface-high p-6 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-md bg-surface text-verde-light">
            <Scale className="h-5 w-5" />
          </span>
          <p className="max-w-xs text-sm text-body">
            Registrá tus datos para conocer tu IMC y comenzar a llevar un seguimiento.
          </p>
          <button
            type="button"
            onClick={() => setFormularioAbierto(true)}
            className="glow-verde flex min-h-11 items-center justify-center rounded-full bg-verde px-5 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5"
          >
            Calcular IMC
          </button>
        </div>
      )}

      <FormularioMedicionImc
        abierto={formularioAbierto}
        ultimaMedicion={medicion}
        onCerrar={() => setFormularioAbierto(false)}
        onGuardado={alGuardar}
      />
      <HistorialImc abierto={historialAbierto} onCerrar={() => setHistorialAbierto(false)} />

      <AnimatePresence>
        {toast && (
          <SuccessToast
            titulo="¡Listo!"
            descripcion="Tu IMC se actualizó con la nueva medición."
            onClose={() => setToast(false)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function ResultadoImc({
  medicion,
  onActualizar,
  onVerHistorial,
}: {
  medicion: MedicionImc;
  onActualizar: () => void;
  onVerHistorial: () => void;
}) {
  const clasificacion = clasificarImc(calcularImc(medicion.pesoKg, medicion.alturaCm));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-2.5">
        <span className="font-display text-5xl leading-none text-ink">{formatearDecimal(clasificacion.imc)}</span>
        <span
          className="mb-1 rounded-full px-3 py-1 text-xs font-bold text-night"
          style={{ backgroundColor: clasificacion.color }}
        >
          {clasificacion.etiqueta}
        </span>
      </div>

      <BarraImc imc={clasificacion.imc} posicionBarra={clasificacion.posicionBarra} />

      <p className="text-sm text-muted">
        Última medición: {fechaCortaConAnio(medicion.fecha)} · {formatearDecimal(medicion.pesoKg)} kg ·{" "}
        {formatearDecimal(medicion.alturaCm)} cm
      </p>

      <div className="flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={onActualizar}
          className="glow-verde flex min-h-11 flex-1 items-center justify-center rounded-full bg-verde px-4 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5"
        >
          Actualizar datos
        </button>
        <button
          type="button"
          onClick={onVerHistorial}
          className="flex min-h-11 flex-1 items-center justify-center rounded-full border border-surface-high px-4 text-sm font-bold text-ink transition-colors hover:border-verde-light"
        >
          Ver historial
        </button>
      </div>
    </div>
  );
}
