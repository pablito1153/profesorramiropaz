"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Dumbbell, Loader2 } from "lucide-react";
import type { BloquePlanificado } from "@/lib/rutinas";
import type { Plantilla } from "@/lib/plantillas-admin";
import { listarAlumnosAction, listarEjerciciosAction, listarPlantillasAction, obtenerRutinaAction } from "./actions";
import { EjerciciosDelDia } from "./EjerciciosDelDia";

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
type Ejercicio = { id: string; nombre: string; categoria: string | null; favorito: boolean };

function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function CargarRutina() {
  const [alumnos, setAlumnos] = useState<Alumno[] | null>(null);
  const [ejercicios, setEjercicios] = useState<Ejercicio[]>([]);
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [alumnoId, setAlumnoId] = useState("");
  const [rutina, setRutina] = useState<Record<string, BloquePlanificado[]> | null>(null);
  const [cargandoRutina, setCargandoRutina] = useState(false);

  const [mesActual, setMesActual] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null);

  useEffect(() => {
    listarAlumnosAction().then(setAlumnos);
    listarEjerciciosAction().then(setEjercicios);
    listarPlantillasAction().then(setPlantillas);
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
            Tocá un día para cargarle bloques y ejercicios. Los días con punto azul ya tienen rutina cargada.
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
              const tieneRutina = (rutinaVisible[fecha] ?? []).some((b) => b.ejercicios.length > 0);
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
              plantillas={plantillas}
              bloques={rutinaVisible[fechaSeleccionada] ?? []}
              onCambio={recargarRutina}
            />
          )}
        </>
      )}
    </section>
  );
}
