import { CalendarDays } from "lucide-react";
import { ActividadesFijas } from "@/components/actividades/ActividadesFijas";
import { BotonRegistrarActividad } from "@/components/actividades/BotonRegistrarActividad";
import { formatearDuracion, type ActividadFija } from "@/lib/actividades-extra";
import { fechaCorta } from "@/lib/fecha";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import type { ResumenSemana } from "@/lib/resumen-semanal";

/**
 * Resumen de lunes a domingo: rutinas del profe completadas y actividad extra
 * declarada por el alumno, con el botón para registrar una y, debajo, las
 * actividades fijas que se anotan solas. Va primero en Historial porque es lo
 * que el alumno toca día a día.
 */
export function EstaSemana({
  resumen,
  fijas,
  hoyISO,
}: {
  resumen: ResumenSemana;
  fijas: ActividadFija[];
  hoyISO: string;
}) {
  const cifras = [
    { valor: String(resumen.entrenamientos), etiqueta: resumen.entrenamientos === 1 ? "Día entrenado" : "Días entrenados", clase: "text-emerald-400" },
    { valor: String(resumen.actividades), etiqueta: resumen.actividades === 1 ? "Actividad extra" : "Actividades extra", clase: "text-ambar-light" },
    {
      valor: resumen.minutosActividad > 0 ? formatearDuracion(resumen.minutosActividad) : "—",
      etiqueta: "Tiempo extra",
      clase: "text-ambar-light",
    },
  ];

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5" style={estiloGradienteTarjeta(0, 1, RGB_CELESTE)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <CalendarDays className="h-5 w-5 text-celeste-light" />
          Esta semana
        </h2>
        <span className="text-xs font-bold text-muted">
          {fechaCorta(resumen.desde)} al {fechaCorta(resumen.hasta)}
        </span>
      </div>

      <dl className="grid grid-cols-3 gap-2">
        {cifras.map((c) => (
          // `dt` antes que `dd` en el DOM (así se asocian) y dado vuelta en pantalla: la cifra arriba.
          <div key={c.etiqueta} className="flex flex-col-reverse justify-end gap-1 rounded-lg bg-surface-high/60 px-3 py-3">
            <dt className="text-[0.6875rem] font-bold uppercase leading-tight tracking-wide text-muted [overflow-wrap:anywhere]">{c.etiqueta}</dt>
            <dd className={`font-display text-3xl leading-none tabular-nums ${c.clase}`}>{c.valor}</dd>
          </div>
        ))}
      </dl>

      <BotonRegistrarActividad hoyISO={hoyISO} variante="principal" />
      <ActividadesFijas fijas={fijas} hoyISO={hoyISO} />
    </section>
  );
}
