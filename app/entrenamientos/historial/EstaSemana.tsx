import { ActividadesFijas } from "@/components/actividades/ActividadesFijas";
import { BotonRegistrarActividad } from "@/components/actividades/BotonRegistrarActividad";
import { Cifras } from "@/components/ritmo/Cifras";
import { formatearDuracion, type ActividadFija } from "@/lib/actividades-extra";
import { fechaCorta } from "@/lib/fecha";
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
    <section className="flex flex-col gap-5 rounded-2xl bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-3xl uppercase leading-none text-ink">Esta semana</h2>
        <span className="text-xs font-bold text-muted">
          {fechaCorta(resumen.desde)} al {fechaCorta(resumen.hasta)}
        </span>
      </div>

      <Cifras datos={cifras} enColumnas />

      <BotonRegistrarActividad hoyISO={hoyISO} variante="principal" />
      <ActividadesFijas fijas={fijas} hoyISO={hoyISO} />
    </section>
  );
}
