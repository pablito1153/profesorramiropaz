"use client";

import { useId, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { ArrowRight, ChevronDown, GlassWater, Info, Scale } from "lucide-react";
import Link from "next/link";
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
  OBJETIVO_SUGERIDO_POR_CATEGORIA,
} from "@/lib/imc";
import { fechaCortaConAnio } from "@/lib/fecha";
import type { MedicionImc } from "@/lib/nutricion-imc";
import type { ObjetivoNutricion } from "@/lib/nutricion";

/**
 * Card de seguimiento de IMC de la pestaña "Contenido" de Nutrición.
 * `medicionInicial` llega del Server Component de la página (última
 * medición del alumno, o null si todavía no cargó ninguna); a partir de ahí
 * la card se actualiza sola con lo que devuelve el formulario, sin refresh.
 * `objetivos` es el catálogo completo (los mismos 4 de siempre) — sirve para
 * armar el link "Te recomendamos" según la categoría del resultado.
 */
export function ModuloImc({
  medicionInicial,
  objetivos,
}: {
  medicionInicial: MedicionImc | null;
  objetivos: ObjetivoNutricion[];
}) {
  const [medicion, setMedicion] = useState(medicionInicial);
  const [formularioAbierto, setFormularioAbierto] = useState(false);
  const [historialAbierto, setHistorialAbierto] = useState(false);
  const [infoAbierto, setInfoAbierto] = useState(false);
  const [toast, setToast] = useState(false);
  // Arranca abierto; el alumno lo puede plegar para ganar lugar en la pantalla.
  const [abierto, setAbierto] = useState(true);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);

  function alGuardar(nueva: MedicionImc) {
    setMedicion(nueva);
    setToast(true);
  }

  return (
    <section className="relative rounded-lg border border-surface-high bg-surface p-5">
      {/* Brillo verde de fondo, el mismo que "Tips generales". Sin overflow-hidden
          en la sección para no recortar las hojas inferiores que viven adentro. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[radial-gradient(circle_at_0%_0%,rgb(63_107_76_/_32%),transparent_55%)]"
      />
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
              <span className="block text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Seguimiento</span>
              <span className="mt-1 block text-lg font-extrabold text-ink">Índice de masa corporal (IMC)</span>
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
            objetivos={objetivos}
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
  objetivos,
  onActualizar,
  onVerHistorial,
}: {
  medicion: MedicionImc;
  objetivos: ObjetivoNutricion[];
  onActualizar: () => void;
  onVerHistorial: () => void;
}) {
  const clasificacion = clasificarImc(calcularImc(medicion.pesoKg, medicion.alturaCm));
  const objetivoSugerido = objetivos.find(
    (o) => o.slug === OBJETIVO_SUGERIDO_POR_CATEGORIA[clasificacion.categoria],
  );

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

      <p className="text-sm text-body">{clasificacion.explicacion}</p>

      <BarraImc imc={clasificacion.imc} posicionBarra={clasificacion.posicionBarra} />

      <div className="flex items-center gap-3 rounded-lg bg-surface-high px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-celeste-light/10 text-celeste-light">
          <GlassWater className="h-5 w-5" />
        </span>
        <p className="text-sm text-body">
          Se recomienda tomar{" "}
          <span className="font-bold text-ink">
            {formatearDecimal(mlAguaRecomendados(medicion.pesoKg) / 1000)} litros de agua
          </span>{" "}
          por día
          {/* Aclaración de la nutricionista: la fórmula (35 ml × kg) es una referencia, no una indicación. */}
          <span className="mt-0.5 block text-xs text-muted">Es una cantidad orientativa (35 ml por kg de peso).</span>
        </p>
      </div>

      {objetivoSugerido && (
        <Link
          prefetch={false}
          href={`/nutricion/objetivos/${objetivoSugerido.slug}`}
          className="group flex items-center justify-between gap-3 rounded-lg border border-ambar-light/40 bg-ambar-light/10 px-4 py-3 outline-none transition-colors hover:border-ambar-light focus-visible:ring-2 focus-visible:ring-ambar-light"
        >
          <span className="text-sm">
            <span className="block text-xs font-bold uppercase tracking-wide text-ambar-light">Podés explorar</span>
            <span className="font-bold text-ink">Recetas para {objetivoSugerido.nombre.toLowerCase()}</span>
          </span>
          <ArrowRight className="h-4 w-4 shrink-0 text-ambar-light transition-transform group-hover:translate-x-0.5" />
        </Link>
      )}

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
