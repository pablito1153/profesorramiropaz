"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Dumbbell, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import type { EjercicioPlanificado } from "@/lib/rutinas";
import {
  agregarEjercicioAction,
  editarEjercicioAction,
  eliminarEjercicioAction,
  listarAlumnosAction,
  listarEjerciciosAction,
  obtenerRutinaAction,
} from "./actions";

const DIAS_SEMANA = ["D", "L", "M", "M", "J", "V", "S"];
const NOMBRES_MES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

type Alumno = { id: string; nombre: string; email: string };
type Ejercicio = { id: string; nombre: string };

function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function fechaLegible(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  const texto = d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function CargarRutina() {
  const [alumnos, setAlumnos] = useState<Alumno[] | null>(null);
  const [ejercicios, setEjercicios] = useState<Ejercicio[]>([]);
  const [alumnoId, setAlumnoId] = useState("");
  const [rutina, setRutina] = useState<Record<string, EjercicioPlanificado[]> | null>(null);
  const [cargandoRutina, setCargandoRutina] = useState(false);

  const [mesActual, setMesActual] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null);

  useEffect(() => {
    listarAlumnosAction().then(setAlumnos);
    listarEjerciciosAction().then(setEjercicios);
  }, []);

  useEffect(() => {
    if (!alumnoId) return;
    setCargandoRutina(true);
    obtenerRutinaAction(alumnoId).then((r) => {
      setRutina(r);
      setCargandoRutina(false);
    });
  }, [alumnoId]);

  // Enmascara datos del alumno anterior mientras se deselecciona/cambia,
  // sin necesidad de resetear `rutina` sincrónicamente dentro del efecto.
  const rutinaVisible = alumnoId ? rutina : null;

  function recargarRutina() {
    if (!alumnoId) return;
    obtenerRutinaAction(alumnoId).then(setRutina);
  }

  const hoy = fechaISO(new Date());

  const grilla = useMemo(() => {
    const anio = mesActual.getFullYear();
    const mesIdx = mesActual.getMonth();
    const offset = new Date(anio, mesIdx, 1).getDay();
    const diasEnMes = new Date(anio, mesIdx + 1, 0).getDate();
    const celdas: (string | null)[] = Array(offset).fill(null);
    for (let d = 1; d <= diasEnMes; d++) {
      celdas.push(`${anio}-${String(mesIdx + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`);
    }
    return celdas;
  }, [mesActual]);

  function cambiarMes(delta: number) {
    setMesActual((m) => new Date(m.getFullYear(), m.getMonth() + delta, 1));
  }

  if (!alumnos) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-lg bg-surface p-8 text-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
        Cargando alumnos…
      </div>
    );
  }

  if (alumnos.length === 0) {
    return (
      <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
        Todavía no diste de alta a ningún alumno.
      </div>
    );
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <Dumbbell className="h-5 w-5 text-blue-light" />
        Rutina
      </h2>

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">Alumno</span>
        <select
          value={alumnoId}
          onChange={(e) => {
            setAlumnoId(e.target.value);
            setFechaSeleccionada(null);
          }}
          className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light"
        >
          <option value="">Elegí un alumno…</option>
          {alumnos.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nombre}
            </option>
          ))}
        </select>
      </label>

      {cargandoRutina && (
        <div className="flex items-center gap-2 text-sm text-muted">
          <Loader2 className="h-4 w-4 animate-spin" />
          Cargando rutina…
        </div>
      )}

      {alumnoId && rutinaVisible && !cargandoRutina && (
        <>
          <p className="text-sm text-muted">
            Tocá un día para cargarle ejercicios. Los días con punto azul ya tienen rutina cargada.
          </p>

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
              {NOMBRES_MES[mesActual.getMonth()]} {mesActual.getFullYear()}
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

          <div className="grid grid-cols-7 gap-1.5">
            {DIAS_SEMANA.map((d, i) => (
              <span key={i} className="pb-1 text-center text-xs font-bold uppercase text-muted">
                {d}
              </span>
            ))}
            {grilla.map((fecha, i) => {
              if (!fecha) return <span key={`vacio-${i}`} />;
              const pasado = fecha < hoy;
              const esHoy = fecha === hoy;
              const seleccionado = fecha === fechaSeleccionada;
              const tieneRutina = (rutinaVisible[fecha]?.length ?? 0) > 0;
              const dia = Number(fecha.slice(-2));
              return (
                <button
                  key={fecha}
                  type="button"
                  disabled={pasado}
                  onClick={() => setFechaSeleccionada(fecha)}
                  aria-pressed={seleccionado}
                  aria-current={esHoy ? "date" : undefined}
                  className={`flex aspect-square w-full flex-col items-center justify-center gap-0.5 rounded-md border-2 text-sm font-bold transition-colors ${
                    pasado
                      ? "cursor-not-allowed border-transparent text-surface-high"
                      : seleccionado
                        ? "glow-blue border-transparent bg-blue text-ink"
                        : `hover-select bg-surface-high text-body ${esHoy ? "border-blue-light" : "border-transparent"}`
                  }`}
                >
                  {dia}
                  {tieneRutina && (
                    <span className={`h-1.5 w-1.5 rounded-full ${seleccionado ? "bg-ink" : "bg-blue-light"}`} />
                  )}
                </button>
              );
            })}
          </div>

          {fechaSeleccionada && (
            <EjerciciosDelDia
              key={fechaSeleccionada}
              fecha={fechaSeleccionada}
              alumnoId={alumnoId}
              ejercicios={ejercicios}
              plan={rutinaVisible[fechaSeleccionada] ?? []}
              onCambio={recargarRutina}
            />
          )}
        </>
      )}
    </section>
  );
}

function EjerciciosDelDia({
  fecha,
  alumnoId,
  ejercicios,
  plan,
  onCambio,
}: {
  fecha: string;
  alumnoId: string;
  ejercicios: Ejercicio[];
  plan: EjercicioPlanificado[];
  onCambio: () => void;
}) {
  const [agregando, setAgregando] = useState(false);
  const [ejercicioId, setEjercicioId] = useState("");
  const [series, setSeries] = useState("4");
  const [repeticiones, setRepeticiones] = useState("10");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editSeries, setEditSeries] = useState("");
  const [editRepeticiones, setEditRepeticiones] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  function empezarEdicion(ej: EjercicioPlanificado) {
    setEditandoId(ej.id);
    setEditSeries(String(ej.series));
    setEditRepeticiones(String(ej.repeticiones));
    setEditError(null);
  }

  function guardarEdicion(rutinaEjercicioId: string) {
    const formData = new FormData();
    formData.set("rutinaEjercicioId", rutinaEjercicioId);
    formData.set("series", editSeries);
    formData.set("repeticiones", editRepeticiones);

    startTransition(async () => {
      const res = await editarEjercicioAction(undefined, formData);
      if (res?.ok) {
        setEditandoId(null);
        onCambio();
      } else {
        setEditError(res?.error ?? "No se pudo actualizar.");
      }
    });
  }

  function agregar() {
    if (!ejercicioId) {
      setError("Elegí un ejercicio.");
      return;
    }
    setError(null);

    const formData = new FormData();
    formData.set("alumnoId", alumnoId);
    formData.set("fecha", fecha);
    formData.set("ejercicioId", ejercicioId);
    formData.set("series", series);
    formData.set("repeticiones", repeticiones);

    startTransition(async () => {
      const res = await agregarEjercicioAction(undefined, formData);
      if (res?.ok) {
        setEjercicioId("");
        setAgregando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo agregar.");
      }
    });
  }

  function eliminar(rutinaEjercicioId: string) {
    const formData = new FormData();
    formData.set("rutinaEjercicioId", rutinaEjercicioId);
    startTransition(async () => {
      await eliminarEjercicioAction(undefined, formData);
      onCambio();
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-md bg-surface-high p-4">
      <h3 className="font-bold text-ink">{fechaLegible(fecha)}</h3>

      {plan.length === 0 && !agregando && <p className="text-sm text-muted">Sin ejercicios cargados.</p>}

      {plan.map((ej) =>
        editandoId === ej.id ? (
          <div key={ej.id} className="flex flex-col gap-2 rounded-md bg-surface p-3 text-sm">
            <span className="text-ink">{ej.nombre}</span>
            <div className="flex gap-2">
              <label className="flex w-full flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">Series</span>
                <input
                  type="number"
                  min="1"
                  value={editSeries}
                  onChange={(e) => setEditSeries(e.target.value)}
                  className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                />
              </label>
              <label className="flex w-full flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">Repeticiones</span>
                <input
                  type="number"
                  min="1"
                  value={editRepeticiones}
                  onChange={(e) => setEditRepeticiones(e.target.value)}
                  className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                />
              </label>
            </div>
            {editError && <p className="text-xs text-danger">{editError}</p>}
            <div className="flex gap-2">
              <button
                onClick={() => guardarEdicion(ej.id)}
                disabled={pending}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-2 text-sm font-extrabold text-ink disabled:opacity-70"
              >
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar"}
              </button>
              <button
                onClick={() => setEditandoId(null)}
                className="rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div
            key={ej.id}
            className="flex items-center justify-between gap-3 rounded-md bg-surface px-3 py-2 text-sm"
          >
            <span className="text-ink">
              {ej.nombre} <span className="text-muted">— {ej.series}x{ej.repeticiones}</span>
            </span>
            <div className="flex items-center gap-3">
              <button
                onClick={() => empezarEdicion(ej)}
                disabled={pending}
                aria-label={`Editar ${ej.nombre}`}
                className="text-muted transition-colors hover:text-blue-light disabled:opacity-50"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={() => eliminar(ej.id)}
                disabled={pending}
                aria-label={`Eliminar ${ej.nombre}`}
                className="text-muted transition-colors hover:text-danger disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ),
      )}

      {agregando ? (
        <div className="flex flex-col gap-2 rounded-md bg-surface p-3">
          <select
            value={ejercicioId}
            onChange={(e) => setEjercicioId(e.target.value)}
            className="hover-field rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          >
            <option value="">Elegí un ejercicio…</option>
            {ejercicios.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">Series</span>
              <input
                type="number"
                min="1"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            </label>
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">Repeticiones</span>
              <input
                type="number"
                min="1"
                value={repeticiones}
                onChange={(e) => setRepeticiones(e.target.value)}
                className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            </label>
          </div>
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={agregar}
              disabled={pending}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-2 text-sm font-extrabold text-ink disabled:opacity-70"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Agregar"}
            </button>
            <button
              onClick={() => {
                setAgregando(false);
                setError(null);
              }}
              className="rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setAgregando(true)}
          className="flex items-center justify-center gap-1.5 rounded-full border border-dashed border-surface-high py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar ejercicio
        </button>
      )}
    </div>
  );
}
