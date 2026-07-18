"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  History,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  Trash2,
  UserX,
  Users,
} from "lucide-react";
import { isDemo } from "@/lib/supabase";
import {
  crearTurnosParaDias,
  DIAS_SEMANA,
  eliminarTurnosDia,
  fechaLegible,
  getTurnosAdmin,
  getTurnosPorRango,
  hoyISO,
  liberarTurno,
  partesFecha,
  type Turno,
} from "@/lib/turnos";
import { HelpButton } from "@/components/HelpButton";
import { useConfirm } from "@/components/useConfirm";

const PIN = process.env.NEXT_PUBLIC_ADMIN_PIN ?? "1234";
const LIMITE_RESERVADOS = 5;

/** "YYYY-MM-DD" en horario local, para inputs type="date". */
function fechaAISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

const WHATSAPP_ICON_PATHS = [
  "M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347z",
  "M12.004 2c-5.514 0-9.997 4.483-9.997 9.997 0 1.762.462 3.484 1.34 5.002L2 22l5.11-1.34a9.96 9.96 0 0 0 4.894 1.281h.004c5.514 0 9.997-4.483 9.997-9.997C21.998 6.483 17.518 2 12.004 2zm5.858 15.855a8.28 8.28 0 0 1-5.858 2.428h-.003a8.29 8.29 0 0 1-4.223-1.156l-.303-.18-3.03.795.808-2.954-.198-.305a8.264 8.264 0 0 1-1.267-4.408c0-4.582 3.73-8.312 8.316-8.312a8.26 8.26 0 0 1 5.877 2.436 8.26 8.26 0 0 1 2.435 5.876 8.29 8.29 0 0 1-2.554 5.78z",
];

function WhatsappIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="currentColor"
      aria-hidden="true"
    >
      {WHATSAPP_ICON_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Fila de un turno reservado: datos del paciente + WhatsApp + liberar. */
function ReservaItem({
  turno,
  onLiberar,
  liberando,
}: {
  turno: Turno;
  onLiberar: (t: Turno) => void;
  liberando: boolean;
}) {
  return (
    <li className="flex items-center justify-between gap-4 rounded-lg bg-surface p-4">
      <div className="flex flex-col">
        <span className="font-bold text-ink">{turno.paciente_nombre}</span>
        <span className="text-sm text-muted">{turno.paciente_telefono}</span>
        {turno.paciente_email && (
          <span className="text-sm text-muted">{turno.paciente_email}</span>
        )}
      </div>
      <div className="flex items-center gap-4">
        <div className="text-right">
          <span className="block font-bold text-blue-light">
            {fechaLegible(turno.fecha)}
          </span>
          <span className="text-sm text-muted">{turno.hora} hs</span>
        </div>
        {turno.paciente_telefono && (
          <a
            href={`https://wa.me/549${turno.paciente_telefono}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Abrir WhatsApp con ${turno.paciente_nombre}`}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#25d366] text-night transition-transform hover:scale-110"
          >
            <WhatsappIcon className="h-4 w-4" />
          </a>
        )}
        <button
          type="button"
          onClick={() => onLiberar(turno)}
          disabled={liberando}
          aria-label={`Liberar turno de ${turno.paciente_nombre}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-surface-high text-danger transition-colors hover:bg-danger hover:text-night disabled:opacity-60"
        >
          {liberando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <UserX className="h-4 w-4" />
          )}
        </button>
      </div>
    </li>
  );
}

/** Fila de historial: de solo lectura, cubre cualquier estado (no solo reservado). */
/** Fila de historial: solo turnos reservados (los disponibles no interesan acá). */
function HistorialItem({ turno }: { turno: Turno }) {
  return (
    <li className="flex items-center justify-between gap-4 rounded-lg bg-surface p-4">
      <div className="flex flex-col">
        <span className="font-bold text-ink">{turno.paciente_nombre}</span>
        <span className="text-sm text-muted">{turno.paciente_telefono}</span>
      </div>
      <div className="text-right">
        <span className="block font-bold text-blue-light">
          {fechaLegible(turno.fecha)}
        </span>
        <span className="text-sm text-muted">{turno.hora} hs</span>
      </div>
    </li>
  );
}

export default function AdminTurnosPage() {
  const [autorizado, setAutorizado] = useState(false);

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-8 sm:py-12 lg:max-w-5xl">
      {autorizado ? <Panel /> : <PuertaPin onOk={() => setAutorizado(true)} />}
    </main>
  );
}

/**
 * Candado visual del MVP: NO es seguridad real (el PIN viaja al navegador).
 * Reemplazar por Supabase Auth antes de lanzar (ver SUPABASE_SETUP.md).
 */
function PuertaPin({ onOk }: { onOk: () => void }) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState(false);

  function verificar() {
    if (pin === PIN) onOk();
    else setError(true);
  }

  return (
    <div className="mx-auto flex max-w-sm flex-col items-center gap-5 pt-16 text-center">
      <div className="glow-blue flex h-14 w-14 items-center justify-center rounded-lg bg-blue text-ink">
        <Lock className="h-6 w-6" />
      </div>
      <div>
        <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">
          Panel de turnos
        </h1>
        <p className="mt-2 text-body">Ingresá el PIN de administrador.</p>
      </div>
      <input
        type="password"
        inputMode="numeric"
        value={pin}
        onChange={(e) => {
          setPin(e.target.value);
          setError(false);
        }}
        onKeyDown={(e) => e.key === "Enter" && verificar()}
        placeholder="••••"
        className={`w-full rounded-md bg-surface px-4 py-3.5 text-center text-2xl tracking-[0.5em] text-ink outline-none transition-shadow focus:ring-2 ${
          error ? "ring-2 ring-danger" : "hover-field focus:ring-blue-light"
        }`}
      />
      {error && <p className="text-sm text-danger">PIN incorrecto.</p>}
      <button
        onClick={verificar}
        className="glow-blue w-full rounded-full bg-blue py-3.5 font-extrabold text-ink transition-transform hover:-translate-y-0.5"
      >
        Entrar
      </button>
    </div>
  );
}

function Panel() {
  const { confirm, dialog } = useConfirm();
  const [turnos, setTurnos] = useState<Turno[]>([]);
  const [cargando, setCargando] = useState(true);

  // Calendario de días de atención
  const [mesActual, setMesActual] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [diasSeleccionados, setDiasSeleccionados] = useState<Set<string>>(
    new Set(),
  );
  const [horaInicio, setHoraInicio] = useState("14:00");
  const [horaFin, setHoraFin] = useState("17:00");
  const [duracion, setDuracion] = useState(30);
  const [generando, setGenerando] = useState(false);
  const [quitando, setQuitando] = useState<string | null>(null);
  const [liberando, setLiberando] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);

  // Buscador de la lista de reservados
  const [busqueda, setBusqueda] = useState("");

  // Historial (rango de fechas, pasado o futuro)
  const [historialDesde, setHistorialDesde] = useState(() =>
    fechaAISO(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)),
  );
  const [historialHasta, setHistorialHasta] = useState(() => hoyISO());
  const [historialResultados, setHistorialResultados] = useState<Turno[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [errorHistorial, setErrorHistorial] = useState<string | null>(null);
  const [historialBuscado, setHistorialBuscado] = useState(false);

  async function cargar() {
    setCargando(true);
    try {
      setTurnos(await getTurnosAdmin());
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    cargar();
  }, []);

  const reservados = useMemo(
    () => turnos.filter((t) => t.estado === "reservado"),
    [turnos],
  );
  const disponibles = useMemo(
    () => turnos.filter((t) => t.estado === "disponible").length,
    [turnos],
  );

  // Sin búsqueda, solo los próximos 5 (los más cercanos ya vienen primero,
  // ordenados por fecha/hora); para ver más, buscar por nombre/teléfono o
  // consultar el historial con un rango de fechas.
  const reservadosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return reservados.slice(0, LIMITE_RESERVADOS);
    return reservados.filter(
      (t) =>
        t.paciente_nombre?.toLowerCase().includes(q) ||
        t.paciente_telefono?.includes(q),
    );
  }, [reservados, busqueda]);

  async function buscarHistorial(
    desde = historialDesde,
    hasta = historialHasta,
  ) {
    setCargandoHistorial(true);
    setErrorHistorial(null);
    try {
      const resultados = await getTurnosPorRango(desde, hasta);
      setHistorialResultados(
        resultados.filter((t) => t.estado === "reservado"),
      );
      setHistorialBuscado(true);
    } catch {
      setErrorHistorial("No pudimos cargar el historial. Probá de nuevo.");
    } finally {
      setCargandoHistorial(false);
    }
  }

  function ultimosTreintaDias() {
    const hastaDate = new Date();
    const desdeDate = new Date(hastaDate);
    desdeDate.setDate(desdeDate.getDate() - 30);
    const desde = fechaAISO(desdeDate);
    const hasta = fechaAISO(hastaDate);
    setHistorialDesde(desde);
    setHistorialHasta(hasta);
    buscarHistorial(desde, hasta);
  }

  // Días (fecha ISO) que ya tienen al menos un turno cargado
  const diasConTurnos = useMemo(
    () => new Set(turnos.map((t) => t.fecha)),
    [turnos],
  );

  const hoy = hoyISO();

  // Grilla del mes mostrado: null = celda de relleno, string = fecha ISO
  const grilla = useMemo(() => {
    const anio = mesActual.getFullYear();
    const mesIdx = mesActual.getMonth();
    const offset = new Date(anio, mesIdx, 1).getDay();
    const diasEnMes = new Date(anio, mesIdx + 1, 0).getDate();
    const celdas: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= diasEnMes; d++) {
      celdas.push(
        `${anio}-${String(mesIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
      );
    }
    return celdas;
  }, [mesActual]);

  const nombreMes = `${
    partesFecha(
      `${mesActual.getFullYear()}-${String(mesActual.getMonth() + 1).padStart(2, "0")}-01`,
    ).mes
  } ${mesActual.getFullYear()}`;

  function cambiarMes(delta: number) {
    setMesActual((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  function toggleDia(fecha: string) {
    if (fecha < hoy) return;
    setDiasSeleccionados((prev) => {
      const next = new Set(prev);
      if (next.has(fecha)) next.delete(fecha);
      else next.add(fecha);
      return next;
    });
  }

  async function generarBloque() {
    if (diasSeleccionados.size === 0) return;
    setGenerando(true);
    setMensaje(null);
    try {
      const fechas = [...diasSeleccionados].sort();
      const creados = await crearTurnosParaDias(
        fechas,
        horaInicio,
        horaFin,
        duracion,
      );
      setMensaje(
        creados > 0
          ? `Se crearon ${creados} turnos en ${fechas.length} día${fechas.length > 1 ? "s" : ""}.`
          : "No se creó ningún turno (revisá el rango o ya existían).",
      );
      setDiasSeleccionados(new Set());
      await cargar();
    } catch {
      setMensaje("Error al crear los turnos. Probá de nuevo.");
    } finally {
      setGenerando(false);
    }
  }

  async function quitarDia(fecha: string) {
    const ok = await confirm({
      title: "¿Quitar turnos?",
      description: `Se van a borrar los turnos disponibles del ${fechaLegible(fecha)}.`,
      confirmLabel: "Quitar",
    });
    if (!ok) return;
    setQuitando(fecha);
    try {
      await eliminarTurnosDia(fecha);
      await cargar();
    } catch {
      setMensaje("Error al quitar los turnos de ese día.");
    } finally {
      setQuitando(null);
    }
  }

  async function liberarReserva(t: Turno) {
    const ok = await confirm({
      title: "Cancelar turno",
      description: `Se liberará el turno de ${t.paciente_nombre} (${t.paciente_telefono}), del ${fechaLegible(t.fecha)} a las ${t.hora} hs.`,
      confirmLabel: "Liberar",
    });
    if (!ok) return;
    setLiberando(t.id);
    try {
      await liberarTurno(t.id);
      await cargar();
    } catch {
      setMensaje("Error al liberar el turno.");
    } finally {
      setLiberando(null);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {dialog}
      <HelpButton
        titulo="Cómo usar el panel"
        pasos={[
          "Tocá los días en el calendario en los que vas a atender.",
          "Elegí el horario (desde/hasta) y la duración de cada turno.",
          'Apretá "Generar turnos". Esos horarios aparecen para que la gente los reserve.',
          "El punto verde en un día indica que ya tiene turnos cargados; el tacho rojo te deja borrar los que sigan disponibles.",
          'En "Turnos reservados" ves quién se anotó, le escribís por WhatsApp o buscás por nombre/teléfono si la lista es larga.',
          'En "Historial" consultás cualquier fecha pasada o futura: un día puntual, un rango, o "Últimos 30 días".',
        ]}
      />

      <header className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
            Antropometrías
          </p>
          <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">
            Turnos
          </h1>
          {isDemo && (
            <p className="mt-1 text-sm text-muted">Modo demo (sin Supabase).</p>
          )}
        </div>
        <button
          onClick={cargar}
          className="flex items-center gap-2 rounded-full bg-surface px-4 py-2.5 text-sm font-bold text-body transition-colors hover:text-blue-light"
        >
          <RefreshCw className={`h-4 w-4 ${cargando ? "animate-spin" : ""}`} />
          Actualizar
        </button>
      </header>

      {/* Resumen */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">
            Reservados
          </p>
          <p className="font-display text-4xl text-ink">{reservados.length}</p>
        </div>
        <div className="rounded-lg bg-surface p-5">
          <p className="text-xs font-bold uppercase tracking-wide text-muted">
            Disponibles
          </p>
          <p className="font-display text-4xl text-blue">{disponibles}</p>
        </div>
      </div>

      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        {/* Días de atención */}
        <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
            <CalendarPlus className="h-5 w-5 text-blue-light" />
            Días de atención
          </h2>
          <p className="text-sm text-muted">
            Tocá los días en los que vas a atender, elegí el horario y generá
            los turnos. Los días con punto azul ya tienen turnos cargados.
          </p>

          {/* Navegación de mes */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => cambiarMes(-1)}
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface-high hover:text-blue-light"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <span className="font-bold uppercase tracking-wide text-ink">
              {nombreMes}
            </span>
            <button
              type="button"
              onClick={() => cambiarMes(1)}
              className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface-high hover:text-blue-light"
              aria-label="Mes siguiente"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Grilla del calendario */}
          <div className="grid grid-cols-7 gap-1.5">
            {DIAS_SEMANA.map((d) => (
              <span
                key={d}
                className="pb-1 text-center text-xs font-bold uppercase text-muted"
              >
                {d}
              </span>
            ))}
            {grilla.map((fecha, i) => {
              if (!fecha) return <span key={`vacio-${i}`} />;
              const pasado = fecha < hoy;
              const esHoy = fecha === hoy;
              const seleccionado = diasSeleccionados.has(fecha);
              const tieneTurnos = diasConTurnos.has(fecha);
              const dia = Number(fecha.slice(-2));
              return (
                <div key={fecha} className="relative">
                  <button
                    type="button"
                    disabled={pasado}
                    onClick={() => toggleDia(fecha)}
                    aria-pressed={seleccionado}
                    aria-current={esHoy ? "date" : undefined}
                    className={`flex aspect-square w-full flex-col items-center justify-center gap-0.5 rounded-md border-2 text-sm font-bold transition-colors ${
                      pasado
                        ? "border-transparent cursor-not-allowed text-surface-high"
                        : seleccionado
                          ? "glow-blue border-transparent bg-blue text-ink"
                          : `hover-select bg-surface-high text-body ${esHoy ? "border-blue-light" : "border-transparent"}`
                    }`}
                  >
                    {dia}
                    {tieneTurnos && (
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          seleccionado ? "bg-ink" : "bg-blue-light"
                        }`}
                      />
                    )}
                  </button>
                  {tieneTurnos && !pasado && (
                    <button
                      type="button"
                      onClick={() => quitarDia(fecha)}
                      disabled={quitando === fecha}
                      aria-label={`Quitar turnos del ${fecha}`}
                      className="absolute -right-2 -top-2 flex h-6 w-6 items-center justify-center rounded-full bg-danger text-night transition-transform hover:scale-110"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Horario a aplicar */}
          <div className="grid grid-cols-3 gap-3 border-t border-surface-high pt-4">
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">
                Desde
              </span>
              <input
                type="time"
                value={horaInicio}
                onChange={(e) => setHoraInicio(e.target.value)}
                className="hover-field rounded-md bg-surface-high px-3 py-2.5 text-ink outline-none focus:ring-2 focus:ring-blue-light [color-scheme:dark]"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">
                Hasta
              </span>
              <input
                type="time"
                value={horaFin}
                onChange={(e) => setHoraFin(e.target.value)}
                className="hover-field rounded-md bg-surface-high px-3 py-2.5 text-ink outline-none focus:ring-2 focus:ring-blue-light [color-scheme:dark]"
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">
                Duración
              </span>
              <select
                value={duracion}
                onChange={(e) => setDuracion(Number(e.target.value))}
                className="hover-field rounded-md bg-surface-high px-3 py-2.5 text-ink outline-none focus:ring-2 focus:ring-blue-light [color-scheme:dark]"
              >
                <option value={15}>15 min</option>
                <option value={20}>20 min</option>
                <option value={30}>30 min</option>
                <option value={60}>60 min</option>
              </select>
            </label>
          </div>

          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={generarBloque}
            disabled={generando || diasSeleccionados.size === 0}
            className="flex items-center justify-center gap-2 rounded-full bg-blue py-3 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:bg-surface-high disabled:text-muted enabled:glow-blue enabled:hover:-translate-y-0.5"
          >
            {generando ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <CalendarPlus className="h-5 w-5" />
            )}
            {diasSeleccionados.size > 0
              ? `Generar turnos para ${diasSeleccionados.size} día${diasSeleccionados.size > 1 ? "s" : ""}`
              : "Elegí al menos un día"}
          </motion.button>
          {mensaje && (
            <p className="flex items-center gap-2 rounded-md bg-surface-high px-4 py-3 text-sm text-body">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-blue-light" />
              {mensaje}
            </p>
          )}
        </section>

        {/* Lista de reservados */}
        <section className="flex flex-col gap-4">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
            <Users className="h-5 w-5 text-blue-light" />
            Turnos reservados
          </h2>

          {reservados.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre o teléfono"
                className="hover-field w-full rounded-md bg-surface-high py-2.5 pl-10 pr-4 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
              />
            </div>
          )}

          {cargando ? (
            <div className="flex items-center justify-center gap-3 py-12 text-muted">
              <Loader2 className="h-5 w-5 animate-spin text-blue-light" />
              Cargando…
            </div>
          ) : reservados.length === 0 ? (
            <div className="rounded-lg bg-surface p-8 text-center text-muted">
              Todavía no hay turnos reservados.
            </div>
          ) : reservadosFiltrados.length === 0 ? (
            <div className="rounded-lg bg-surface p-8 text-center text-muted">
              Ningún reservado coincide con “{busqueda}”.
            </div>
          ) : (
            <>
              <ul className="flex flex-col gap-2">
                {reservadosFiltrados.map((t) => (
                  <ReservaItem
                    key={t.id}
                    turno={t}
                    onLiberar={liberarReserva}
                    liberando={liberando === t.id}
                  />
                ))}
              </ul>
              {!busqueda && reservados.length > LIMITE_RESERVADOS && (
                <p className="text-center text-xs text-muted">
                  Mostrando los próximos {LIMITE_RESERVADOS} de{" "}
                  {reservados.length}. Buscá por nombre/teléfono acá arriba, o
                  consultá un rango de fechas en el historial.
                </p>
              )}
            </>
          )}
        </section>
      </div>

      {/* Historial */}
      <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <History className="h-5 w-5 text-blue-light" />
          Historial
        </h2>
        <p className="text-sm text-muted">
          Consultá turnos de cualquier fecha, pasada o futura. Para un día
          puntual, poné la misma fecha en desde y hasta.
        </p>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">
              Desde
            </span>
            <input
              type="date"
              value={historialDesde}
              onChange={(e) => setHistorialDesde(e.target.value)}
              className="hover-field rounded-md bg-surface-high px-3 py-2.5 text-ink outline-none focus:ring-2 focus:ring-blue-light [color-scheme:dark]"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">
              Hasta
            </span>
            <input
              type="date"
              value={historialHasta}
              onChange={(e) => setHistorialHasta(e.target.value)}
              className="hover-field rounded-md bg-surface-high px-3 py-2.5 text-ink outline-none focus:ring-2 focus:ring-blue-light [color-scheme:dark]"
            />
          </label>
        </div>

        <div className="flex gap-3">
          <button
            type="button"
            onClick={ultimosTreintaDias}
            className="hover-field flex-1 rounded-full bg-surface-high py-2.5 text-sm font-bold text-body transition-colors hover:text-blue-light"
          >
            Últimos 30 días
          </button>
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={() => buscarHistorial()}
            disabled={cargandoHistorial || !historialDesde || !historialHasta}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-2.5 text-sm font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:bg-surface-high disabled:text-muted enabled:glow-blue"
          >
            {cargandoHistorial ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Search className="h-4 w-4" />
            )}
            Buscar
          </motion.button>
        </div>

        {errorHistorial && (
          <div className="flex items-center gap-3 rounded-md bg-surface-high p-4 text-sm text-danger">
            <AlertCircle className="h-5 w-5 shrink-0" />
            {errorHistorial}
          </div>
        )}

        {historialBuscado &&
          !cargandoHistorial &&
          (historialResultados.length === 0 ? (
            <div className="rounded-md bg-surface-high p-6 text-center text-sm text-muted">
              No hay turnos reservados en ese rango.
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {historialResultados.map((t) => (
                <HistorialItem key={t.id} turno={t} />
              ))}
            </ul>
          ))}
      </section>
    </div>
  );
}
