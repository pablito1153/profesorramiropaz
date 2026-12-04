"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { diaLargo, fechaISO } from "@/lib/fecha";
import { esModificable, type Ahora } from "@/lib/agenda-antropometria";
import type { Turno } from "@/lib/turnos";
import { getTurnosPorRangoAction } from "./actions";
import { ANILLO, diaEnFrase, TituloHoja } from "./piezas";

const DIAS_ADELANTE = 60;

/** Elegir otro horario libre para un turno. El cobro, si había, viaja con él. */
export function HojaMoverTurno({
  turno,
  ahora,
  onCerrar,
  onMover,
}: {
  turno: Turno | null;
  ahora: Ahora;
  onCerrar: () => void;
  onMover: (destino: Turno) => Promise<boolean>;
}) {
  return (
    <HojaInferior abierto={turno !== null} etiqueta="Mover turno" onCerrar={onCerrar}>
      {turno && <Contenido turno={turno} ahora={ahora} onMover={onMover} />}
    </HojaInferior>
  );
}

function Contenido({ turno, ahora, onMover }: { turno: Turno; ahora: Ahora; onMover: (destino: Turno) => Promise<boolean> }) {
  const [libres, setLibres] = useState<Turno[] | null>(null);
  const [moviendoId, setMoviendoId] = useState<string | null>(null);

  useEffect(() => {
    const [anio, mes, dia] = ahora.fecha.split("-").map(Number);
    const hasta = fechaISO(new Date(anio, mes - 1, dia + DIAS_ADELANTE));
    getTurnosPorRangoAction(ahora.fecha, hasta).then((turnos) =>
      setLibres(turnos.filter((t) => t.estado === "disponible" && esModificable(t, ahora))),
    );
  }, [ahora]);

  const porDia = new Map<string, Turno[]>();
  for (const t of libres ?? []) porDia.set(t.fecha, [...(porDia.get(t.fecha) ?? []), t]);

  return (
    <div className="flex flex-col gap-5">
      <TituloHoja
        titulo="Mover turno"
        detalle={`${turno.cliente?.nombre ?? ""} · hoy está el ${diaEnFrase(turno.fecha)} a las ${turno.hora}`}
      />
      {libres === null ? (
        <div className="flex items-center justify-center gap-2 py-8 text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Buscando horarios libres…
        </div>
      ) : libres.length === 0 ? (
        <p className="rounded-lg bg-surface p-4 text-sm text-body">
          No hay horarios libres en los próximos {DIAS_ADELANTE} días. Cargá horarios primero y después movelo.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          {[...porDia.entries()].map(([fecha, turnos]) => (
            <div key={fecha} className="flex flex-col gap-2">
              <h3 className="text-sm font-bold text-body">{diaLargo(fecha)}</h3>
              <div className="flex flex-wrap gap-2">
                {turnos.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    disabled={moviendoId !== null}
                    onClick={async () => {
                      setMoviendoId(t.id);
                      await onMover(t);
                      setMoviendoId(null);
                    }}
                    className={`inline-flex min-h-11 min-w-[4.5rem] items-center justify-center gap-1.5 rounded-md bg-surface px-3 text-sm font-bold tabular-nums text-ink transition-colors hover:bg-blue disabled:opacity-60 ${ANILLO}`}
                  >
                    {moviendoId === t.id && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    {t.hora}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
