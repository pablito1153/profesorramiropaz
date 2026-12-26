import { ExternalLink } from "lucide-react";
import type { ResultadoAntropometriaConsultable } from "@/lib/antropometria";

function fechaLegible(fecha: string): string {
  return new Date(fecha).toLocaleDateString("es-AR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "America/Argentina/Buenos_Aires",
  });
}

export function UltimaAntropometria({ resultado }: { resultado: ResultadoAntropometriaConsultable | null }) {
  return (
    <section
      className="flex flex-col gap-4"
    >
      <h2 className="font-display text-3xl uppercase leading-none text-ink lg:text-4xl">Última antropometría</h2>

      {resultado ? (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="truncate font-bold text-ink">{resultado.nombreArchivo}</p>
            <p className="mt-1 text-sm text-muted">Cargada el {fechaLegible(resultado.creadoEn)}</p>
          </div>

          {resultado.url ? (
            <a
              href={resultado.url}
              target="_blank"
              rel="noreferrer"
              className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-celeste px-4 py-2.5 text-sm font-bold text-ink transition-opacity hover:opacity-90"
            >
              Ver antropometría
              <ExternalLink className="h-4 w-4" />
            </a>
          ) : (
            <p className="text-sm text-muted">El archivo no está disponible en este momento.</p>
          )}
        </div>
      ) : (
        <div className="text-base leading-relaxed text-muted">
          Todavía no tenés una antropometría cargada. Cuando el profesor te asigne un resultado, va a aparecer acá.
        </div>
      )}
    </section>
  );
}
