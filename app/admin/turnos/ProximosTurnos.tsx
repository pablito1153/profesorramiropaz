"use client";

import { CalendarPlus } from "lucide-react";
import { agruparProximos, type Ahora } from "@/lib/agenda-antropometria";
import type { Turno } from "@/lib/turnos";
import { FilaTurno, type AccionesTurno } from "./FilaTurno";
import { BOTON_SECUNDARIO } from "./piezas";

/** Lo primero que se lee: quiénes vienen, agrupados por día, y a quién le falta el recordatorio. */
export function ProximosTurnos({
  turnos,
  ahora,
  acciones,
  onCargarHorarios,
}: {
  turnos: Turno[];
  ahora: Ahora;
  acciones: AccionesTurno;
  onCargarHorarios: () => void;
}) {
  const grupos = agruparProximos(turnos, ahora);
  const faltan = grupos.flatMap((g) => g.turnos).filter((t) => !t.recordatorioEnviadoEn).length;

  return (
    <section aria-labelledby="titulo-proximos" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="titulo-proximos" className="text-lg font-extrabold text-ink">
          Próximos turnos
        </h2>
        {faltan > 0 && (
          <p className="text-sm font-bold text-blue-light">
            {faltan === 1 ? "Falta 1 recordatorio" : `Faltan ${faltan} recordatorios`}
          </p>
        )}
      </div>

      {grupos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-surface-high px-4 py-10 text-center">
          <p className="font-bold text-ink">No hay pacientes anotados.</p>
          <p className="max-w-xs text-sm text-body">Cargá los horarios del día que vas a atender y tocá uno libre para anotar a alguien.</p>
          <button type="button" onClick={onCargarHorarios} className={BOTON_SECUNDARIO}>
            <CalendarPlus className="h-4 w-4" />
            Cargar horarios
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {grupos.map((g) => (
            <div key={g.fecha} className="flex flex-col gap-2">
              <h3 className="flex items-baseline gap-2 text-sm font-bold text-body">
                {g.etiqueta}
                <span className="font-normal tabular-nums text-muted">
                  · {g.turnos.length} {g.turnos.length === 1 ? "paciente" : "pacientes"}
                </span>
              </h3>
              <ul className="flex flex-col gap-2">
                {g.turnos.map((t) => (
                  <FilaTurno key={t.id} turno={t} modificable acciones={acciones} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
