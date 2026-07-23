"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Pencil,
  Trophy,
  User,
  UserCheck,
  UserX,
} from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import { ConstructorRutina } from "@/app/admin/entrenamientos/constructor/ConstructorRutina";
import type { Ejercicio } from "@/app/admin/entrenamientos/constructor/tipos";
import type { AlumnoResumen, EstadoPeriodo } from "@/lib/rutina-admin";
import type { BloquePlanificado, HistorialEjercicio } from "@/lib/rutinas";
import type { Plantilla } from "@/lib/plantillas-admin";
import {
  actualizarAlumnoAction,
  actualizarPeriodoAction,
  cambiarEstadoAlumnoAction,
  eliminarAlumnoAction,
  obtenerAlumnoAction,
} from "../actions";

const DIAS_SEMANA = ["D", "L", "M", "M", "J", "V", "S"];

function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function parsearFecha(fecha: string): Date {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia);
}

const ESTADO_INFO: Record<EstadoPeriodo, { label: string; className: string }> = {
  vencido: { label: "Vencido", className: "bg-danger/15 text-danger" },
  proximo: { label: "Vence pronto", className: "bg-amber-500/15 text-amber-500" },
  activo: { label: "Activo", className: "bg-blue/15 text-blue-light" },
  "sin-periodo": { label: "Sin período", className: "bg-surface-high text-muted" },
};

export function AlumnoDetalle({
  alumnoInicial,
  catalogo,
  recientes,
  masUtilizados,
  entrenados,
  plantillas,
  rutina,
  historial,
}: {
  alumnoInicial: AlumnoResumen;
  catalogo: Ejercicio[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  plantillas: Plantilla[];
  rutina: Record<string, BloquePlanificado[]>;
  historial: HistorialEjercicio[];
}) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();

  const [alumno, setAlumno] = useState(alumnoInicial);
  // Arranca en hoy: siempre hay un día abierto, así el constructor nunca
  // aparece vacío esperando que elijas algo.
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(() => fechaISO(new Date()));
  const [fichaAbierta, setFichaAbierta] = useState(false);

  const id = alumno.id;
  const estado = ESTADO_INFO[alumno.estadoPeriodo];

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 py-5 lg:px-6">
      {dialog}

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">{alumno.nombre}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">{alumno.email}</span>
            <span
              className={`rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${estado.className}`}
            >
              {estado.label}
            </span>
            {!alumno.activo && (
              <span className="rounded-full bg-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                Dado de baja
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setFichaAbierta((v) => !v)}
          aria-expanded={fichaAbierta}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <User className="h-3.5 w-3.5" />
          Ficha del alumno
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${fichaAbierta ? "rotate-180" : ""}`} />
        </button>
      </header>

      {fichaAbierta && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <InfoPersonal
            alumno={alumno}
            onCambio={() => obtenerAlumnoAction(id).then((a) => a && setAlumno(a))}
            onEliminado={() => router.push("/admin/entrenamientos/alumnos")}
            confirm={confirm}
          />
          <Records historial={historial} />
        </div>
      )}

      <ConstructorRutina
        key={fechaSeleccionada}
        alumnoId={id}
        fecha={fechaSeleccionada}
        bloquesIniciales={rutina[fechaSeleccionada] ?? []}
        catalogo={catalogo}
        recientes={recientes}
        masUtilizados={masUtilizados}
        entrenados={entrenados}
        plantillas={plantillas}
        selectorFecha={
          <SelectorSemana
            rutina={rutina}
            fechaSeleccionada={fechaSeleccionada}
            onSeleccionar={setFechaSeleccionada}
          />
        }
      />
    </div>
  );
}

/**
 * Selector de día: tira de 7 días navegable por semana, con un ícono de
 * calendario para saltar a cualquier fecha puntual. Mismo lenguaje visual que
 * el carrusel de `/entrenamientos` (EntrenamientoDashboard.tsx) del lado del
 * alumno, en vez de la grilla de mes completo que antes se comía todo el
 * ancho con celdas gigantes.
 */
function SelectorSemana({
  rutina,
  fechaSeleccionada,
  onSeleccionar,
}: {
  rutina: Record<string, BloquePlanificado[]>;
  fechaSeleccionada: string;
  onSeleccionar: (fecha: string) => void;
}) {
  const hoy = fechaISO(new Date());
  // Ancla de qué semana se muestra: arranca en la fecha seleccionada, pero
  // después vive sola (moverSemana la cambia sin tocar fechaSeleccionada),
  // así "mirar" la semana que viene no fuerza a elegir un día todavía.
  const [ancla, setAncla] = useState(fechaSeleccionada);
  const [pickerAbierto, setPickerAbierto] = useState(false);

  const dias = useMemo(() => {
    const referencia = parsearFecha(ancla);
    const inicio = new Date(referencia);
    inicio.setDate(referencia.getDate() - referencia.getDay());
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(inicio);
      d.setDate(inicio.getDate() + i);
      return d;
    });
  }, [ancla]);

  const rangoLabel = useMemo(() => {
    const primero = dias[0];
    const ultimo = dias[6];
    const mesUltimo = ultimo.toLocaleDateString("es-AR", { month: "short" });
    return primero.getMonth() === ultimo.getMonth()
      ? `${primero.getDate()}–${ultimo.getDate()} ${mesUltimo}`
      : `${primero.getDate()} ${primero.toLocaleDateString("es-AR", { month: "short" })} – ${ultimo.getDate()} ${mesUltimo}`;
  }, [dias]);

  function moverSemana(delta: number) {
    const d = parsearFecha(ancla);
    d.setDate(d.getDate() + delta * 7);
    setAncla(fechaISO(d));
  }

  function elegir(fecha: string) {
    onSeleccionar(fecha);
    setAncla(fecha);
    setPickerAbierto(false);
  }

  return (
    <section className="flex flex-col gap-2 rounded-lg bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => moverSemana(-1)}
          className="rounded-md p-1 text-muted transition-colors hover:bg-surface-high hover:text-blue-light"
          aria-label="Semana anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="relative flex items-center gap-1.5">
          <span className="text-sm font-bold uppercase tracking-wide text-ink">{rangoLabel}</span>
          <button
            type="button"
            onClick={() => setPickerAbierto((v) => !v)}
            aria-label="Ir a una fecha puntual"
            aria-expanded={pickerAbierto}
            className="rounded-md p-1 text-muted transition-colors hover:bg-surface-high hover:text-blue-light"
          >
            <Calendar className="h-3.5 w-3.5" />
          </button>
          {pickerAbierto && (
            <input
              type="date"
              autoFocus
              value={fechaSeleccionada}
              onChange={(e) => e.target.value && elegir(e.target.value)}
              onBlur={() => setPickerAbierto(false)}
              className="hover-field absolute left-1/2 top-full z-10 mt-1.5 -translate-x-1/2 rounded-md bg-surface-high px-2 py-1.5 text-xs text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          )}
        </div>

        <button
          type="button"
          onClick={() => moverSemana(1)}
          className="rounded-md p-1 text-muted transition-colors hover:bg-surface-high hover:text-blue-light"
          aria-label="Semana siguiente"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {dias.map((d) => {
          const fecha = fechaISO(d);
          const esHoy = fecha === hoy;
          const seleccionada = fecha === fechaSeleccionada;
          const tieneRutina = (rutina[fecha] ?? []).some((b) => b.ejercicios.length > 0);
          return (
            <button
              key={fecha}
              type="button"
              onClick={() => elegir(fecha)}
              aria-pressed={seleccionada}
              aria-current={esHoy ? "date" : undefined}
              className={`hover-select flex flex-col items-center gap-0.5 rounded-md p-1.5 text-center transition-colors ${
                seleccionada
                  ? "glow-blue bg-blue text-ink"
                  : `bg-surface-high text-body ${esHoy ? "ring-1 ring-inset ring-blue-light" : ""}`
              }`}
            >
              <span className="text-[0.6rem] font-bold uppercase tracking-wide opacity-70">
                {DIAS_SEMANA[d.getDay()]}
              </span>
              <span className="text-sm font-extrabold">{d.getDate()}</span>
              {tieneRutina && (
                <span className={`h-1 w-1 rounded-full ${seleccionada ? "bg-ink" : "bg-blue-light"}`} />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function InfoPersonal({
  alumno,
  onCambio,
  onEliminado,
  confirm,
}: {
  alumno: AlumnoResumen;
  onCambio: () => void;
  onEliminado: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(alumno.nombre);
  const [email, setEmail] = useState(alumno.email);
  const [inicio, setInicio] = useState(alumno.periodoInicio ?? "");
  const [fin, setFin] = useState(alumno.periodoFin ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [guardadoPeriodo, setGuardadoPeriodo] = useState(false);

  function guardarDatos() {
    const nombreLimpio = nombre.trim();
    const emailLimpio = email.trim();
    if (!nombreLimpio || !emailLimpio) {
      setError("Nombre y email no pueden estar vacíos.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await actualizarAlumnoAction(alumno.id, nombreLimpio, emailLimpio);
      if (res?.ok) {
        setEditando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo guardar.");
      }
    });
  }

  function guardarPeriodo() {
    setError(null);
    setGuardadoPeriodo(false);
    const formData = new FormData();
    formData.set("alumnoId", alumno.id);
    formData.set("periodoInicio", inicio);
    formData.set("periodoFin", fin);
    startTransition(async () => {
      const res = await actualizarPeriodoAction(undefined, formData);
      if (res?.ok) {
        setGuardadoPeriodo(true);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo guardar el período.");
      }
    });
  }

  function cambiarEstado() {
    startTransition(async () => {
      const res = await cambiarEstadoAlumnoAction(alumno.id, !alumno.activo);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo actualizar.");
    });
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar alumno?",
      description: `Se va a borrar la cuenta de "${alumno.nombre}" junto con toda su rutina e historial. No se puede deshacer.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarAlumnoAction(alumno.id);
      if (res?.ok) onEliminado();
      else setError(res?.error ?? "No se pudo eliminar.");
    });
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <User className="h-5 w-5 text-blue-light" />
          Info personal
        </h2>
        {!editando && (
          <button
            onClick={() => setEditando(true)}
            aria-label="Editar datos"
            className="text-muted transition-colors hover:text-blue-light"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-lg bg-surface-high p-3 text-sm text-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {editando ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre"
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            type="email"
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          <button
            onClick={guardarDatos}
            disabled={pending}
            className="shrink-0 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            Guardar
          </button>
        </div>
      ) : (
        <p className="text-sm text-body">
          {alumno.nombre} — {alumno.email}
        </p>
      )}

      <div className="flex flex-col gap-2 border-t border-surface-high pt-4">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">Período de acceso</span>
        <div className="flex gap-2">
          <label className="flex w-full flex-col gap-1">
            <span className="text-xs text-muted">Inicio</span>
            <input
              type="date"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
              className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          </label>
          <label className="flex w-full flex-col gap-1">
            <span className="text-xs text-muted">Fin</span>
            <input
              type="date"
              value={fin}
              onChange={(e) => setFin(e.target.value)}
              className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={guardarPeriodo}
            disabled={pending}
            className="flex items-center justify-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar período"}
          </button>
          {guardadoPeriodo && !pending && <span className="text-xs font-bold text-blue-light">Guardado.</span>}
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-t border-surface-high pt-4">
        <button
          type="button"
          onClick={cambiarEstado}
          disabled={pending}
          className="flex items-center justify-center gap-2 rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
        >
          {alumno.activo ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
          {alumno.activo ? "Dar de baja" : "Reactivar"}
        </button>
        <button
          type="button"
          onClick={eliminar}
          disabled={pending}
          className="flex items-center justify-center gap-2 rounded-full border border-danger/40 px-4 py-2 text-sm font-bold text-danger transition-colors hover:border-danger disabled:opacity-50"
        >
          Eliminar alumno
        </button>
      </div>
    </section>
  );
}

function Records({ historial }: { historial: HistorialEjercicio[] }) {
  const ordenados = useMemo(
    () => historial.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [historial],
  );

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <Trophy className="h-5 w-5 text-blue-light" />
        Récords
      </h2>
      {ordenados.length === 0 ? (
        <p className="text-sm text-muted">Todavía no registró entrenamientos.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ordenados.map((h) => (
            <li
              key={h.ejercicioId}
              className="flex items-center justify-between gap-3 rounded-md bg-surface-high px-4 py-2.5 text-sm"
            >
              <span className="text-ink">{h.nombre}</span>
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-bold text-blue-light">
                <Trophy className="h-3.5 w-3.5" />
                {h.mejorPeso} kg máx
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
