import { Clock, Dumbbell, Gauge, Layers, Timer, Trophy } from "lucide-react";
import { formatearDuracion } from "@/lib/cronometro-sesion";
import type { SesionRegistrada } from "@/lib/rutinas";
import { formatearVolumen, resumenSesion } from "@/lib/progreso";
import { resumenResultado } from "@/lib/bloques-cronometrados";

/**
 * Resumen de un día ya completado: series, kilos movidos, récords, esfuerzo
 * promedio y resultados de AMRAP/EMOM. Lo ven el alumno arriba de su día
 * completado y el profe en el control del día.
 *
 * Sólo muestra lo que hay: sin kilos cargados no aparece el volumen (un "0 kg"
 * sería engañoso) y el esfuerzo es el promedio de lo que el alumno SÍ marcó.
 */
export function ResumenDia({
  sesion,
  acento = "text-blue-light",
  fondo = "bg-blue/15",
}: {
  sesion: SesionRegistrada;
  /** Color de los íconos (clase de texto) y de su recuadro (clase de fondo): celeste en Historial. */
  acento?: string;
  fondo?: string;
}) {
  const resumen = resumenSesion(sesion.ejercicios, new Set(sesion.records));
  const datos: { icono: typeof Dumbbell; valor: string; etiqueta: string }[] = [
    { icono: Layers, valor: String(resumen.series), etiqueta: resumen.series === 1 ? "serie" : "series" },
  ];
  if (resumen.seriesConPeso > 0 && resumen.volumenKg > 0) {
    datos.push({ icono: Dumbbell, valor: formatearVolumen(resumen.volumenKg), etiqueta: "movidos" });
  }
  if (resumen.rpePromedio !== null) {
    datos.push({ icono: Gauge, valor: String(resumen.rpePromedio).replace(".", ","), etiqueta: "esfuerzo prom." });
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg border border-surface-high bg-surface p-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-muted">Resumen del día</h3>
        {/* Sólo si el alumno usó el cronómetro: sin dato no se muestra un "0:00" engañoso. */}
        {sesion.duracionSegundos !== null && (
          <span
            title="Lo que tardó en entrenar"
            className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold tabular-nums text-ink ${fondo}`}
          >
            <Clock className={`h-3.5 w-3.5 ${acento}`} />
            {formatearDuracion(sesion.duracionSegundos)}
          </span>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2">
        {datos.map(({ icono: Icono, valor, etiqueta }) => (
          <div key={etiqueta} className="flex flex-col items-center gap-1 rounded-md bg-surface-high px-2 py-2.5 text-center">
            <span className={`flex h-7 w-7 items-center justify-center rounded-md ${fondo} ${acento}`}>
              <Icono className="h-3.5 w-3.5" />
            </span>
            <span className="font-display text-2xl leading-none text-ink">{valor}</span>
            <span className="text-[0.6875rem] font-semibold text-muted">{etiqueta}</span>
          </div>
        ))}
      </div>

      {resumen.records.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {resumen.records.map((nombre) => (
            <span
              key={nombre}
              className="flex items-center gap-1.5 rounded-full border border-yellow-400/40 bg-yellow-400/10 px-2.5 py-1 text-xs font-bold text-yellow-400"
            >
              <Trophy className="h-3 w-3" />
              Récord en {nombre}
            </span>
          ))}
        </div>
      )}

      {sesion.bloques.length > 0 && (
        <div className="flex flex-col gap-1">
          {sesion.bloques.map((bloque) => (
            <p key={`${bloque.rutinaBloqueId}-${bloque.orden}`} className="flex items-center gap-2 text-sm text-body">
              <Timer className="h-3.5 w-3.5 shrink-0 text-yellow-400" />
              <span className="font-bold text-ink">{bloque.modalidad === "amrap" ? "AMRAP" : "EMOM"}</span>
              {resumenResultado(bloque)}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}
