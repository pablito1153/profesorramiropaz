"use client";

import { useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { horariosDelBloque, type ResumenDia } from "@/lib/agenda-antropometria";
import { CalendarioTurnos } from "./CalendarioTurnos";
import { ANILLO, BOTON_PRIMARIO, CAMPO, TituloHoja } from "./piezas";

const DURACIONES = [15, 20, 30, 45, 60];

/**
 * "Tal día tengo tal horario, cada turno dura tanto": días (varios a la vez),
 * desde, hasta y duración, con la lista de horarios que van a salir antes de
 * crearlos. Los que ya existían se saltean.
 */
export function HojaCargarHorarios({
  abierto,
  onCerrar,
  hoy,
  resumen,
  diasIniciales,
  onCrear,
  onCambiarMesVisible,
}: {
  abierto: boolean;
  onCerrar: () => void;
  hoy: string;
  resumen: Map<string, ResumenDia>;
  diasIniciales: string[];
  onCrear: (fechas: string[], desde: string, hasta: string, duracion: number) => Promise<boolean>;
  /** Para pedir los horarios del mes que se está mirando y marcar los días que ya tienen. */
  onCambiarMesVisible: (anio: number, mes: number) => void;
}) {
  return (
    <HojaInferior abierto={abierto} etiqueta="Cargar horarios" onCerrar={onCerrar}>
      {abierto && (
        <Formulario
          hoy={hoy}
          resumen={resumen}
          diasIniciales={diasIniciales}
          onCrear={onCrear}
          onCerrar={onCerrar}
          onCambiarMesVisible={onCambiarMesVisible}
        />
      )}
    </HojaInferior>
  );
}

function Formulario({
  hoy,
  resumen,
  diasIniciales,
  onCrear,
  onCerrar,
  onCambiarMesVisible,
}: {
  hoy: string;
  resumen: Map<string, ResumenDia>;
  diasIniciales: string[];
  onCrear: (fechas: string[], desde: string, hasta: string, duracion: number) => Promise<boolean>;
  onCerrar: () => void;
  onCambiarMesVisible: (anio: number, mes: number) => void;
}) {
  const inicio = (diasIniciales[0] ?? hoy).split("-").map(Number);
  const [anio, setAnio] = useState(inicio[0]);
  const [mes, setMes] = useState(inicio[1]);
  const [dias, setDias] = useState(() => new Set(diasIniciales.filter((d) => d >= hoy)));
  const [desde, setDesde] = useState("14:00");
  const [hasta, setHasta] = useState("17:00");
  const [duracion, setDuracion] = useState(30);
  const [creando, setCreando] = useState(false);

  const horarios = useMemo(() => horariosDelBloque(desde, hasta, duracion), [desde, hasta, duracion]);
  const diasOrdenados = [...dias].sort();
  const total = horarios.length * dias.size;

  function cambiarMes(delta: -1 | 1) {
    const d = new Date(anio, mes - 1 + delta, 1);
    setAnio(d.getFullYear());
    setMes(d.getMonth() + 1);
    onCambiarMesVisible(d.getFullYear(), d.getMonth() + 1);
  }

  function tocarDia(fecha: string) {
    setDias((prev) => {
      const next = new Set(prev);
      if (next.has(fecha)) next.delete(fecha);
      else next.add(fecha);
      return next;
    });
  }

  async function crear() {
    setCreando(true);
    const ok = await onCrear(diasOrdenados, desde, hasta, duracion);
    setCreando(false);
    if (ok) onCerrar();
  }

  return (
    <div className="flex flex-col gap-5">
      <TituloHoja titulo="Cargar horarios" detalle="Elegí los días en que atendés, el horario y cuánto dura cada turno." />

      <CalendarioTurnos
        anio={anio}
        mes={mes}
        hoy={hoy}
        resumen={resumen}
        seleccion={dias}
        onTocarDia={tocarDia}
        onCambiarMes={cambiarMes}
        deshabilitarPasados
        multiple
      />

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold text-muted">Desde</span>
          <input type="time" value={desde} onChange={(e) => setDesde(e.target.value)} className={`${CAMPO} [color-scheme:dark]`} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-xs font-bold text-muted">Hasta</span>
          <input type="time" value={hasta} onChange={(e) => setHasta(e.target.value)} className={`${CAMPO} [color-scheme:dark]`} />
        </label>
      </div>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-xs font-bold text-muted">Cada turno dura</legend>
        <div className="grid grid-cols-5 gap-1.5">
          {DURACIONES.map((min) => (
            <button
              key={min}
              type="button"
              aria-pressed={duracion === min}
              onClick={() => setDuracion(min)}
              className={`min-h-11 rounded-md text-sm font-bold tabular-nums transition-colors ${ANILLO} ${
                duracion === min ? "bg-ink text-night" : "bg-surface text-body hover:text-ink"
              }`}
            >
              {min}′
            </button>
          ))}
        </div>
      </fieldset>

      <div className="flex flex-col gap-2 rounded-lg bg-surface p-4" aria-live="polite">
        {horarios.length === 0 ? (
          <p className="text-sm text-body">Con ese horario no entra ningún turno. Revisá desde y hasta.</p>
        ) : (
          <>
            <p className="text-sm text-body">
              <strong className="font-extrabold text-ink">{horarios.length} turnos por día</strong>
              {dias.size > 1 && ` · ${total} en total`}
            </p>
            <p className="text-sm tabular-nums leading-relaxed text-muted">{horarios.join(" · ")}</p>
          </>
        )}
      </div>

      <button type="button" onClick={crear} disabled={creando || dias.size === 0 || horarios.length === 0} className={BOTON_PRIMARIO}>
        {creando && <Loader2 className="h-4 w-4 animate-spin" />}
        {dias.size === 0 ? "Elegí al menos un día" : `Crear horarios en ${dias.size} ${dias.size === 1 ? "día" : "días"}`}
      </button>
    </div>
  );
}
