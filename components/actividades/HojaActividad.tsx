"use client";

import { useState, useTransition } from "react";
import {
  Activity,
  AlertCircle,
  Bike,
  Dumbbell,
  Footprints,
  Goal,
  Loader2,
  PersonStanding,
  Repeat,
  Trash2,
  Trophy,
  Volleyball,
  WavesLadder,
  type LucideIcon,
} from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { CaraRpe } from "@/components/CaraRpe";
import { useConfirm } from "@/components/useConfirm";
import {
  DIAS_SEMANA,
  DURACIONES_RAPIDAS,
  DURACION_POR_DEFECTO,
  INTENSIDADES,
  INTENSIDAD_POR_DEFECTO,
  MAX_DIAS_ATRAS_ACTIVIDAD,
  MAX_NOMBRE_ACTIVIDAD,
  MAX_NOTAS_ACTIVIDAD,
  TIPOS_ACTIVIDAD,
  diaDeLaSemana,
  formatearDuracion,
  minutosPersonalizados,
  nombreActividad,
  type ActividadExtra,
  type ActividadFija,
} from "@/lib/actividades-extra";
import {
  borrarActividadAction,
  borrarActividadFijaAction,
  guardarActividadAction,
  guardarActividadFijaAction,
} from "@/app/entrenamientos/historial/actividades-actions";

/** Ícono de cada actividad del catálogo; lo que no esté acá (actividades nuevas) usa `Activity`. */
const ICONOS: Record<string, LucideIcon> = {
  rugby: Trophy,
  padel: Volleyball,
  futbol: Goal,
  running: Footprints,
  ciclismo: Bike,
  natacion: WavesLadder,
  caminata: PersonStanding,
  gimnasio: Dumbbell,
  otro: Activity,
};

export function iconoActividad(tipo: string): LucideIcon {
  return ICONOS[tipo] ?? Activity;
}

/** El ícono de la actividad como componente, para listas que lo eligen por fila. */
export function IconoActividad({ tipo, className }: { tipo: string; className?: string }) {
  const Icono = ICONOS[tipo] ?? Activity;
  return <Icono className={className} />;
}

/** Pastilla elegible (actividad, fecha, duración): el ámbar marca el registro de actividad extra en toda la app. */
function clasePastilla(activa: boolean) {
  return `flex min-h-11 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ambar-light ${
    activa ? "border-ambar-light bg-ambar-light/15 text-ink" : "border-transparent bg-surface text-body hover:text-ink"
  }`;
}

const ROTULO = "text-xs font-bold uppercase tracking-wide text-muted";

function sumarDias(fechaISO: string, dias: number): string {
  const [anio, mes, dia] = fechaISO.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia + dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Hoja para registrar (o editar) una actividad extra. Pensada para cargarse
 * en segundos: elegida la actividad, todo lo demás ya tiene un valor por
 * defecto (hoy, 1 h, moderada) y alcanza con "Guardar". El formulario se
 * monta recién al abrir, así cada apertura arranca limpia.
 *
 * Una actividad nueva de hoy puede marcarse "Se repite cada semana": en vez
 * de la fecha se eligen los días y se guarda como actividad fija, que la base
 * anota sola cada uno de esos días. Con `fija` la hoja edita una que ya existe.
 */
export function HojaActividad({
  abierto,
  onCerrar,
  hoyISO,
  actividad,
  fija = null,
  fechaInicial,
}: {
  abierto: boolean;
  onCerrar: () => void;
  hoyISO: string;
  /** null = actividad nueva. */
  actividad: ActividadExtra | null;
  /** Una actividad fija para editar (y `actividad` en null). */
  fija?: ActividadFija | null;
  /** Para una actividad nueva: el día ya elegido (ej. desde el calendario de Historial). Sin esto, hoy. */
  fechaInicial?: string;
}) {
  // La confirmación de borrar se dibuja afuera de la hoja: la hoja se anima
  // con `transform`, y un `fixed` adentro quedaría encerrado en ella en vez de
  // cubrir la pantalla.
  const { confirm, dialog } = useConfirm();
  return (
    <>
      <HojaInferior
        abierto={abierto}
        etiqueta={fija ? "Editar actividad fija" : actividad ? "Editar actividad" : "Registrar actividad"}
        onCerrar={onCerrar}
      >
        {abierto && (
          <Formulario
            key={fija?.id ?? actividad?.id ?? `nueva-${fechaInicial ?? hoyISO}`}
            hoyISO={hoyISO}
            actividad={actividad}
            fija={fija}
            fechaInicial={fechaInicial}
            onListo={onCerrar}
            confirm={confirm}
          />
        )}
      </HojaInferior>
      {dialog}
    </>
  );
}

function Formulario({
  hoyISO,
  actividad,
  fija,
  fechaInicial,
  onListo,
  confirm,
}: {
  hoyISO: string;
  actividad: ActividadExtra | null;
  fija: ActividadFija | null;
  fechaInicial?: string;
  onListo: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const ayerISO = sumarDias(hoyISO, -1);
  const minimoISO = sumarDias(hoyISO, -MAX_DIAS_ATRAS_ACTIVIDAD);
  const base = fija ?? actividad;
  const duracionInicial = base?.duracionMinutos ?? DURACION_POR_DEFECTO;
  const duracionEsRapida = DURACIONES_RAPIDAS.includes(duracionInicial);
  const fechaDeArranque = actividad?.fecha ?? fechaInicial ?? hoyISO;
  // Repetir sólo se ofrece al cargar algo nuevo de hoy: desde un día pasado
  // del calendario se está completando ese día, no armando una costumbre.
  const puedeRepetir = !actividad && !fija && fechaDeArranque === hoyISO;

  const [tipo, setTipo] = useState<string | null>(base?.tipo ?? null);
  const [nombre, setNombre] = useState(base?.nombre ?? "");
  const [repite, setRepite] = useState(fija !== null);
  const [dias, setDias] = useState<number[]>(fija?.diasSemana ?? [diaDeLaSemana(hoyISO)]);
  const [fecha, setFecha] = useState(fechaDeArranque);
  const [otraFecha, setOtraFecha] = useState(fechaDeArranque !== hoyISO && fechaDeArranque !== ayerISO);
  const [duracion, setDuracion] = useState(duracionInicial);
  const [otraDuracion, setOtraDuracion] = useState(!duracionEsRapida);
  const [horas, setHoras] = useState(duracionEsRapida ? "" : String(Math.floor(duracionInicial / 60)));
  const [minutos, setMinutos] = useState(duracionEsRapida ? "" : String(duracionInicial % 60));
  const [intensidad, setIntensidad] = useState(base?.intensidad ?? INTENSIDAD_POR_DEFECTO);
  const [notas, setNotas] = useState(actividad?.notas ?? "");
  const [notasAbiertas, setNotasAbiertas] = useState(Boolean(actividad?.notas));
  const [error, setError] = useState<string | null>(null);
  const [guardando, startTransition] = useTransition();

  // null = duración "Otra" mal escrita: se manda vacía y el servidor avisa, en vez de guardar otro número.
  const minutosTotales = otraDuracion ? minutosPersonalizados(horas, minutos) : duracion;

  function alternarDia(valor: number) {
    setDias((actuales) =>
      actuales.includes(valor) ? actuales.filter((d) => d !== valor) : [...actuales, valor].sort((a, b) => a - b),
    );
  }

  function guardar() {
    if (!tipo) return;
    const formData = new FormData();
    formData.set("tipo", tipo);
    formData.set("nombre", nombre);
    formData.set("duracion", minutosTotales === null ? "" : String(minutosTotales));
    formData.set("intensidad", String(intensidad));
    if (repite) {
      if (fija) formData.set("id", fija.id);
      formData.set("dias", dias.join(","));
    } else {
      if (actividad) formData.set("id", actividad.id);
      formData.set("fecha", fecha);
      formData.set("notas", notas);
    }
    setError(null);
    startTransition(async () => {
      const res = repite ? await guardarActividadFijaAction(formData) : await guardarActividadAction(formData);
      if (res.ok) onListo();
      else setError(res.error);
    });
  }

  async function borrar() {
    if (fija) {
      const ok = await confirm({
        title: `¿Dejar de repetir ${nombreActividad(fija.tipo, fija.nombre)}?`,
        description: "No se va a anotar más. Lo que ya se anotó queda en tu historial.",
        confirmLabel: "Dejar de repetir",
        danger: true,
      });
      if (!ok) return;
      setError(null);
      startTransition(async () => {
        const res = await borrarActividadFijaAction(fija.id);
        if (res.ok) onListo();
        else setError(res.error);
      });
      return;
    }
    if (!actividad) return;
    const ok = await confirm({
      title: "¿Borrar esta actividad?",
      description: actividad.actividadFijaId
        ? "Se va de tu historial y del de tu profe. Ese día no se vuelve a anotar; los demás siguen igual."
        : "Se va de tu historial y del de tu profe.",
      confirmLabel: "Borrar",
      danger: true,
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await borrarActividadAction(actividad.id);
      if (res.ok) onListo();
      else setError(res.error);
    });
  }

  const textoBoton = !tipo
    ? "Elegí una actividad"
    : repite && dias.length === 0
      ? "Elegí los días"
      : actividad || fija
        ? "Guardar cambios"
        : repite
          ? "Guardar actividad fija"
          : "Guardar";

  return (
    <div className="flex flex-col gap-5">
      <div className="pr-10">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-ambar-light">
          {repite ? "Actividad fija" : "Actividad extra"}
        </p>
        <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
          {fija ? "Editar actividad fija" : actividad ? "Editar actividad" : repite ? "¿Qué hacés cada semana?" : "¿Qué hiciste?"}
        </h2>
        {actividad?.actividadFijaId && (
          <p className="mt-2 flex items-start gap-1.5 text-xs text-muted">
            <Repeat className="mt-px h-3.5 w-3.5 shrink-0 text-ambar-light" aria-hidden="true" />
            Se anotó sola porque la hacés todas las semanas. Si ese día no fuiste, borrala.
          </p>
        )}
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${ROTULO} mb-2`}>Actividad</legend>
        <div className="grid grid-cols-3 gap-2">
          {TIPOS_ACTIVIDAD.map((t) => {
            const Icono = iconoActividad(t.codigo);
            return (
              <button
                key={t.codigo}
                type="button"
                aria-pressed={tipo === t.codigo}
                onClick={() => setTipo(t.codigo)}
                className={`${clasePastilla(tipo === t.codigo)} flex-col gap-1 py-2.5 text-xs leading-tight`}
              >
                <Icono className={`h-5 w-5 ${tipo === t.codigo ? "text-ambar-light" : "text-muted"}`} />
                {t.etiqueta}
              </button>
            );
          })}
        </div>
        {tipo === "otro" && (
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={MAX_NOMBRE_ACTIVIDAD}
            placeholder="Ej: escalada, hockey, yoga"
            aria-label="Nombre de la actividad"
            autoFocus
            className="rounded-md bg-surface px-4 py-3 text-base text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-ambar-light"
          />
        )}
      </fieldset>

      {puedeRepetir && (
        <button
          type="button"
          role="switch"
          aria-checked={repite}
          onClick={() => setRepite((v) => !v)}
          className="flex min-h-12 items-center gap-3 rounded-lg bg-surface px-3 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ambar-light"
        >
          <Repeat className={`h-5 w-5 shrink-0 ${repite ? "text-ambar-light" : "text-muted"}`} aria-hidden="true" />
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-bold text-ink">Se repite cada semana</span>
            <span className="text-xs text-muted">Se anota sola en tu historial los días que elijas.</span>
          </span>
          {/* Mismo dibujo que el interruptor de "Compartir con mi profe", en ámbar. */}
          <span
            aria-hidden="true"
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors ${
              repite ? "bg-ambar-light" : "bg-surface-high ring-1 ring-inset ring-muted/40"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-ink shadow transition-transform duration-200 ${
                repite ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </span>
        </button>
      )}

      {repite ? (
        <fieldset className="flex flex-col gap-2">
          <legend className={`${ROTULO} mb-2`}>Qué días</legend>
          <div className="grid grid-cols-7 gap-1.5">
            {DIAS_SEMANA.map((d) => (
              <button
                key={d.valor}
                type="button"
                aria-pressed={dias.includes(d.valor)}
                aria-label={d.largo}
                onClick={() => alternarDia(d.valor)}
                className={`${clasePastilla(dias.includes(d.valor))} px-0`}
              >
                {d.inicial}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">
            {fija
              ? "Los cambios valen desde mañana. Lo que ya se anotó queda como está."
              : "Empieza hoy. Si un día no vas, la borrás de ese día y listo."}
          </p>
        </fieldset>
      ) : (
        <fieldset className="flex flex-col gap-2">
          <legend className={`${ROTULO} mb-2`}>Cuándo</legend>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              aria-pressed={!otraFecha && fecha === hoyISO}
              onClick={() => {
                setOtraFecha(false);
                setFecha(hoyISO);
              }}
              className={clasePastilla(!otraFecha && fecha === hoyISO)}
            >
              Hoy
            </button>
            <button
              type="button"
              aria-pressed={!otraFecha && fecha === ayerISO}
              onClick={() => {
                setOtraFecha(false);
                setFecha(ayerISO);
              }}
              className={clasePastilla(!otraFecha && fecha === ayerISO)}
            >
              Ayer
            </button>
            <button type="button" aria-pressed={otraFecha} onClick={() => setOtraFecha(true)} className={clasePastilla(otraFecha)}>
              Otra fecha
            </button>
          </div>
          {otraFecha && (
            <input
              type="date"
              value={fecha}
              min={minimoISO}
              max={hoyISO}
              onChange={(e) => e.target.value && setFecha(e.target.value)}
              aria-label="Fecha de la actividad"
              className="rounded-md bg-surface px-4 py-3 text-base text-ink outline-none [color-scheme:dark] focus:ring-2 focus:ring-ambar-light"
            />
          )}
        </fieldset>
      )}

      <fieldset className="flex flex-col gap-2">
        <legend className={`${ROTULO} mb-2`}>Duración</legend>
        <div className="grid grid-cols-3 gap-2">
          {DURACIONES_RAPIDAS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={!otraDuracion && duracion === m}
              onClick={() => {
                setOtraDuracion(false);
                setDuracion(m);
              }}
              className={clasePastilla(!otraDuracion && duracion === m)}
            >
              {formatearDuracion(m)}
            </button>
          ))}
          <button type="button" aria-pressed={otraDuracion} onClick={() => setOtraDuracion(true)} className={clasePastilla(otraDuracion)}>
            Otra
          </button>
        </div>
        {otraDuracion && (
          <div className="flex items-center gap-2">
            <label className="flex flex-1 items-center gap-2 rounded-md bg-surface px-3 py-2 focus-within:ring-2 focus-within:ring-ambar-light">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={24}
                value={horas}
                onChange={(e) => setHoras(e.target.value)}
                placeholder="0"
                aria-label="Horas"
                className="w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
              />
              <span className="text-sm text-muted">h</span>
            </label>
            <label className="flex flex-1 items-center gap-2 rounded-md bg-surface px-3 py-2 focus-within:ring-2 focus-within:ring-ambar-light">
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={59}
                value={minutos}
                onChange={(e) => setMinutos(e.target.value)}
                placeholder="0"
                aria-label="Minutos"
                className="w-full bg-transparent text-base text-ink outline-none placeholder:text-muted"
              />
              <span className="text-sm text-muted">min</span>
            </label>
          </div>
        )}
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className={`${ROTULO} mb-2`}>{repite ? "¿Qué tan intensa es?" : "¿Qué tan intensa fue?"}</legend>
        <div className="grid grid-cols-4 gap-2">
          {INTENSIDADES.map((i) => (
            <button
              key={i.valor}
              type="button"
              aria-pressed={intensidad === i.valor}
              onClick={() => setIntensidad(i.valor)}
              className={`${clasePastilla(intensidad === i.valor)} flex-col gap-1.5 px-1 py-2.5 text-xs leading-tight`}
            >
              <CaraRpe valor={i.rpe} className="h-7 w-7" />
              {i.etiqueta}
            </button>
          ))}
        </div>
      </fieldset>

      {repite ? null : notasAbiertas ? (
        <label className="flex flex-col gap-2">
          <span className={ROTULO}>Nota (opcional)</span>
          <textarea
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            maxLength={MAX_NOTAS_ACTIVIDAD}
            rows={2}
            placeholder="Ej: partido con amigos"
            className="resize-none rounded-md bg-surface px-4 py-3 text-base text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-ambar-light"
          />
        </label>
      ) : (
        <button
          type="button"
          onClick={() => setNotasAbiertas(true)}
          className="self-start text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-ambar-light"
        >
          + Agregar una nota
        </button>
      )}

      {error && (
        <p className="flex items-center gap-2 rounded-lg bg-surface p-3 text-sm text-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </p>
      )}

      <div className="flex items-center gap-3">
        {(actividad || fija) && (
          <button
            type="button"
            onClick={borrar}
            disabled={guardando}
            aria-label={fija ? "Dejar de repetir" : "Borrar actividad"}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-surface text-muted transition-colors hover:border-danger hover:text-danger disabled:opacity-60"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          onClick={guardar}
          disabled={!tipo || (repite && dias.length === 0) || guardando}
          className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-ambar-light font-extrabold text-night shadow-[0_10px_28px_-12px_rgb(245_185_66_/_70%)] transition-[transform,opacity] disabled:cursor-not-allowed disabled:opacity-50 enabled:hover:-translate-y-0.5 enabled:active:scale-[0.98]"
        >
          {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
          {textoBoton}
        </button>
      </div>

    </div>
  );
}
