"use client";

import { useState } from "react";
import { CalendarPlus, Loader2, Plus, Trash2, UserPlus } from "lucide-react";
import { diaLargo } from "@/lib/fecha";
import { esModificable, siguienteMediaHora, type Ahora } from "@/lib/agenda-antropometria";
import type { Turno } from "@/lib/turnos";
import { FilaTurno, type AccionesTurno } from "./FilaTurno";
import { ANILLO, BOTON_ICONO, BOTON_SECUNDARIO, SelectorHora } from "./piezas";

/**
 * Los horarios de un día, en orden. Un horario libre se toca para anotar a
 * alguien; uno con paciente es la misma fila que en "Próximos". Abajo, lo que
 * cambia la grilla del día: un horario suelto o quitar los libres.
 */
export function DetalleDia({
  fecha,
  turnos,
  ahora,
  acciones,
  onAnotar,
  onQuitarHorario,
  onAgregarHorario,
  onQuitarLibres,
  onCargarHorarios,
}: {
  fecha: string;
  turnos: Turno[];
  ahora: Ahora;
  acciones: AccionesTurno;
  onAnotar: (t: Turno) => void;
  onQuitarHorario: (t: Turno) => Promise<void>;
  onAgregarHorario: (fecha: string, hora: string) => Promise<boolean>;
  onQuitarLibres: (fecha: string) => Promise<void>;
  onCargarHorarios: (fecha: string) => void;
}) {
  // Lo que Rami eligió para el horario suelto, atado al día: al cambiar de día
  // (o después de agregar) vuelve a proponer la media hora que sigue al último.
  const [elegida, setElegida] = useState<{ fecha: string; hora: string } | null>(null);
  const hora = elegida?.fecha === fecha ? elegida.hora : siguienteMediaHora(turnos.map((t) => t.hora));
  const [agregando, setAgregando] = useState(false);
  const [quitandoId, setQuitandoId] = useState<string | null>(null);
  const [quitandoLibres, setQuitandoLibres] = useState(false);

  const diaPasado = fecha < ahora.fecha;
  const libres = turnos.filter((t) => t.estado === "disponible");
  const libresModificables = libres.filter((t) => esModificable(t, ahora));
  const reservados = turnos.length - libres.length;

  async function agregar(e: React.FormEvent) {
    e.preventDefault();
    setAgregando(true);
    const ok = await onAgregarHorario(fecha, hora);
    setAgregando(false);
    if (ok) setElegida(null);
  }

  return (
    <section aria-labelledby="titulo-dia" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="titulo-dia" className="text-lg font-extrabold text-ink">
          {diaLargo(fecha)}
        </h2>
        {turnos.length > 0 && (
          <p className="text-sm tabular-nums text-muted">
            {reservados} {reservados === 1 ? "paciente" : "pacientes"} · {libres.length} {libres.length === 1 ? "libre" : "libres"}
          </p>
        )}
      </div>

      {turnos.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-surface-high px-4 py-8 text-center">
          <p className="text-body">{diaPasado ? "Ese día no hubo turnos." : "Todavía no hay horarios este día."}</p>
          {!diaPasado && (
            <button type="button" onClick={() => onCargarHorarios(fecha)} className={BOTON_SECUNDARIO}>
              <CalendarPlus className="h-4 w-4" />
              Cargar horarios este día
            </button>
          )}
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {turnos.map((t) => {
            const modificable = esModificable(t, ahora);
            if (t.estado === "reservado") {
              return <FilaTurno key={t.id} turno={t} modificable={modificable} acciones={acciones} />;
            }
            return (
              <li key={t.id} className="flex items-center gap-3.5 rounded-lg border border-surface-high px-3.5 py-2.5 sm:px-4">
                <span className={`w-14 shrink-0 text-xl font-extrabold tabular-nums ${modificable ? "text-body" : "text-muted"}`}>
                  {t.hora}
                </span>
                <span className="flex-1 text-sm text-muted">{modificable ? "Libre" : "Libre · ya pasó"}</span>
                {modificable && (
                  <>
                    <button type="button" onClick={() => onAnotar(t)} className={BOTON_SECUNDARIO}>
                      <UserPlus className="h-4 w-4" />
                      Anotar
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        setQuitandoId(t.id);
                        await onQuitarHorario(t);
                        setQuitandoId(null);
                      }}
                      disabled={quitandoId === t.id}
                      aria-label={`Quitar el horario de las ${t.hora}`}
                      className={`${BOTON_ICONO} bg-transparent text-muted hover:text-danger`}
                    >
                      {quitandoId === t.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                    </button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {!diaPasado && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <form onSubmit={agregar} className="flex flex-wrap items-end gap-2">
            <div className="w-44">
              <SelectorHora
                etiqueta="Horario suelto"
                valor={hora}
                onCambio={(h) => setElegida({ fecha, hora: h })}
                fondo="bg-surface-high"
              />
            </div>
            <button type="submit" disabled={agregando} className={`${BOTON_SECUNDARIO} min-h-11`}>
              {agregando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Agregar horario
            </button>
          </form>
          {libresModificables.length > 0 && (
            <button
              type="button"
              onClick={async () => {
                setQuitandoLibres(true);
                await onQuitarLibres(fecha);
                setQuitandoLibres(false);
              }}
              disabled={quitandoLibres}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm font-bold text-muted transition-colors hover:text-danger disabled:opacity-50 ${ANILLO}`}
            >
              {quitandoLibres ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Quitar libres del día
            </button>
          )}
        </div>
      )}
    </section>
  );
}
