"use client";

import { useId, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ChevronDown, GlassWater, Info, Scale } from "lucide-react";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { SuccessToast } from "@/components/SuccessToast";
import { BarraImc } from "@/components/nutricion/BarraImc";
import { FormularioMedicionImc } from "@/components/nutricion/FormularioMedicionImc";
import { HistorialImc } from "@/components/nutricion/HistorialImc";
import { ModalInfoImc } from "@/components/nutricion/ModalInfoImc";
import {
  calcularImc,
  clasificarImc,
  formatearDecimal,
  mlAguaRecomendados,
} from "@/lib/imc";
import { fechaCortaConAnio } from "@/lib/fecha";
import type { MedicionImc } from "@/lib/nutricion-imc";

/**
 * Card de seguimiento de IMC de la pestaña "Contenido" de Nutrición.
 * `medicionInicial` llega del Server Component de la página (última
 * medición del alumno, o null si todavía no cargó ninguna); a partir de ahí
 * la card se actualiza sola con lo que devuelve el formulario, sin refresh.
 * Con `alMedir` avisa de la medición nueva, para que la página acomode las
 * recetas que recomienda.
 */
export function ModuloImc({
  medicionInicial,
  alMedir,
}: {
  medicionInicial: MedicionImc | null;
  alMedir?: (medicion: MedicionImc) => void;
}) {
  const [medicion, setMedicion] = useState(medicionInicial);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const [infoAbierto, setInfoAbierto] = useState(false);
  const [toast, setToast] = useState(false);
  // Con el IMC ya cargado arranca plegado y se lee en el encabezado: el lugar es de las recetas.
  const [abierto, setAbierto] = useState(medicionInicial === null);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);
  const resumen = medicion && clasificarImc(calcularImc(medicion.pesoKg, medicion.alturaCm));

  function alGuardar(nueva: MedicionImc) {
    setMedicion(nueva);
    alMedir?.(nueva);
    setToast(true);
  }

  return (
    <section className="panel">
      <div className="relative flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => setAbierto((v) => !v)}
            aria-expanded={abierto}
            aria-controls={contenidoId}
            className="group flex min-w-0 flex-1 items-start justify-between gap-3 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
          >
            <span>
              <span className="block font-display text-3xl leading-none text-ink">Tu IMC</span>
              <span className="mt-1.5 block text-base text-body">
                {resumen && !abierto ? `${formatearDecimal(resumen.imc)} · ${resumen.etiqueta}` : "Índice de masa corporal"}
              </span>
            </span>
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-high/80 text-muted transition-colors group-hover:text-ink">
              <ChevronDown className={`h-5 w-5 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
            </span>
          </button>
          <button
            type="button"
            onClick={() => setInfoAbierto(true)}
            aria-label="Sobre el IMC"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-surface-high text-muted transition-colors hover:text-verde-light"
          >
            <Info className="h-4 w-4" />
          </button>
        </div>

        {/* Cerrado se oculta, no se desmonta. Los modales y el toast quedan afuera para que sigan apareciendo. */}
        <div ref={contenidoRef} id={contenidoId} hidden={!abierto} className="overflow-hidden">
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
              Cargá tu peso y tu altura: calculamos tu IMC y te mostramos recetas que van con él.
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
        </div>

        <FormularioMedicionImc
          abierto={formularioAbierto}
          ultimaMedicion={medicion}
          onCerrar={() => setFormularioAbierto(false)}
          onGuardado={alGuardar}
        />
        <HistorialImc abierto={historialAbierto} onCerrar={() => setHistorialAbierto(false)} />
        <ModalInfoImc abierto={infoAbierto} onCerrar={() => setInfoAbierto(false)} />

        <AnimatePresence>
          {toast && (
            <SuccessToast
              titulo="¡Listo!"
              descripcion="Tu IMC se actualizó con la nueva medición."
              onClose={() => setToast(false)}
            />
          )}
        </AnimatePresence>
      </div>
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
        <span className="font-display text-7xl leading-none text-ink">{formatearDecimal(clasificacion.imc)}</span>
        <span
          className="mb-1.5 rounded-[8px] px-3 py-1 text-base font-bold text-night"
          style={{ backgroundColor: clasificacion.color }}
        >
          {clasificacion.etiqueta}
        </span>
      </div>

      <p className="text-base text-body">{clasificacion.explicacion}</p>

      <BarraImc imc={clasificacion.imc} posicionBarra={clasificacion.posicionBarra} />

      <div className="flex items-center gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-celeste-light/10 text-celeste-light">
          <GlassWater className="h-5 w-5" />
        </span>
        <p className="text-base text-body">
          Se recomienda tomar{" "}
          <span className="font-bold text-ink">
            {formatearDecimal(mlAguaRecomendados(medicion.pesoKg) / 1000)} litros de agua
          </span>{" "}
          por día
          {/* Aclaración de la nutricionista: la fórmula (35 ml × kg) es una referencia, no una indicación. */}
          <span className="mt-0.5 block text-xs text-muted">Es una cantidad orientativa (35 ml por kg de peso).</span>
        </p>
      </div>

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
