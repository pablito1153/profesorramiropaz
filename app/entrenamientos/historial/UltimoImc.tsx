import Link from "next/link";
import { ArrowRight, Scale } from "lucide-react";
import type { MedicionImc } from "@/lib/nutricion-imc";
import { calcularImc, clasificarImc, formatearDecimal } from "@/lib/imc";
import { fechaCorta } from "@/lib/fecha";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";

/**
 * El último IMC, para que el progreso del cuerpo se vea en Historial junto a
 * la antropometría y las fotos (la medición y su historial completo viven en
 * Nutrición). Sólo informa el valor y su rango, sin indicaciones: ver el
 * criterio de tono en temas de salud.
 */
export function UltimoImc({ medicion }: { medicion: MedicionImc | null }) {
  if (!medicion) return null;
  const clasificacion = clasificarImc(calcularImc(medicion.pesoKg, medicion.alturaCm));

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5" style={estiloGradienteTarjeta(2, 3, RGB_CELESTE)}>
      <div className="flex items-center gap-2">
        <Scale className="h-5 w-5 text-celeste-light" />
        <h2 className="text-lg font-bold text-ink">Tu IMC</h2>
      </div>
      <div className="flex items-center justify-between gap-4 rounded-lg bg-surface-high p-4">
        <div className="flex items-end gap-2.5">
          <span className="font-display text-5xl leading-none text-ink">{formatearDecimal(clasificacion.imc)}</span>
          <span className="mb-1 flex flex-col">
            <span
              className="w-fit rounded-full px-2.5 py-0.5 text-xs font-bold text-night"
              style={{ backgroundColor: clasificacion.color }}
            >
              {clasificacion.etiqueta}
            </span>
            <span className="mt-1 text-xs text-muted">
              {fechaCorta(medicion.fecha)} · {formatearDecimal(medicion.pesoKg)} kg
            </span>
          </span>
        </div>
        <Link
          prefetch={false}
          href="/nutricion"
          className="flex shrink-0 items-center gap-1 text-sm font-bold text-celeste-light transition-colors hover:text-ink"
        >
          Historial
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
