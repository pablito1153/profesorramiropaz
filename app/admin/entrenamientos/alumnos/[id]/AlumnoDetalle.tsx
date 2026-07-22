"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Loader2,
  LogOut,
  Pencil,
  Trophy,
  User,
  UserCheck,
  UserX,
} from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import { logout } from "@/app/admin/login/actions";
import { EjerciciosDelDia } from "@/app/admin/entrenamientos/EjerciciosDelDia";
import {
  listarEjerciciosAction,
  listarEjerciciosEntrenadosAction,
  listarEjerciciosMasUtilizadosAction,
  listarEjerciciosRecientesAction,
  listarPlantillasAction,
  obtenerRutinaAction,
} from "@/app/admin/entrenamientos/actions";
import type { AlumnoResumen, EstadoPeriodo } from "@/lib/rutina-admin";
import type { BloquePlanificado, HistorialEjercicio } from "@/lib/rutinas";
import type { Plantilla } from "@/lib/plantillas-admin";
import {
  actualizarAlumnoAction,
  actualizarPeriodoAction,
  cambiarEstadoAlumnoAction,
  eliminarAlumnoAction,
  obtenerAlumnoAction,
  obtenerHistorialEjerciciosAction,
} from "../actions";

type Ejercicio = { id: string; nombre: string; categoria: string | null; favorito: boolean };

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

function fechaISO(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const ESTADO_INFO: Record<EstadoPeriodo, { label: string; className: string }> = {
  vencido: { label: "Vencido", className: "bg-danger/15 text-danger" },
  proximo: { label: "Vence pronto", className: "bg-amber-500/15 text-amber-500" },
  activo: { label: "Activo", className: "bg-blue/15 text-blue-light" },
  "sin-periodo": { label: "Sin período", className: "bg-surface-high text-muted" },
};

export function AlumnoDetalle({ alumnoInicial }: { alumnoInicial: AlumnoResumen }) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();

  const [alumno, setAlumno] = useState(alumnoInicial);
  const [ejercicios, setEjercicios] = useState<Ejercicio[]>([]);
  const [plantillas, setPlantillas] = useState<Plantilla[]>([]);
  const [recientes, setRecientes] = useState<Ejercicio[]>([]);
  const [masUtilizados, setMasUtilizados] = useState<Ejercicio[]>([]);
  const [entrenados, setEntrenados] = useState<Ejercicio[]>([]);
  const [rutina, setRutina] = useState<Record<string, BloquePlanificado[]> | null>(null);
  const [historial, setHistorial] = useState<HistorialEjercicio[] | null>(null);
  const [mesActual, setMesActual] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string | null>(null);

  const id = alumno.id;

  useEffect(() => {
    listarEjerciciosAction().then(setEjercicios);
    listarPlantillasAction().then(setPlantillas);
    listarEjerciciosRecientesAction().then(setRecientes);
    listarEjerciciosMasUtilizadosAction().then(setMasUtilizados);
    listarEjerciciosEntrenadosAction(id).then(setEntrenados);
    obtenerRutinaAction(id).then(setRutina);
    obtenerHistorialEjerciciosAction(id).then(setHistorial);
  }, [id]);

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

  function recargarRutina() {
    obtenerRutinaAction(id).then(setRutina);
    listarEjerciciosRecientesAction().then(setRecientes);
    listarEjerciciosMasUtilizadosAction().then(setMasUtilizados);
    listarEjerciciosEntrenadosAction(id).then(setEntrenados);
  }

  const estado = ESTADO_INFO[alumno.estadoPeriodo];

  return (
    <div className="flex flex-col gap-8">
      {dialog}

      <header className="flex flex-col gap-2">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">Admin</p>
            <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">{alumno.nombre}</h1>
          </div>
          <form action={logout}>
            <button
              type="submit"
              className="flex shrink-0 items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
            >
              <LogOut className="h-3.5 w-3.5" />
              Salir
            </button>
          </form>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm text-muted">{alumno.email}</span>
          <span className={`rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${estado.className}`}>
            {estado.label}
          </span>
          {!alumno.activo && (
            <span className="rounded-full bg-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
              Dado de baja
            </span>
          )}
        </div>
      </header>

      <div className="flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6">
        <div className="flex flex-col gap-8">
          <InfoPersonal
            alumno={alumno}
            onCambio={() => obtenerAlumnoAction(id).then((a) => a && setAlumno(a))}
            onEliminado={() => router.push("/admin/entrenamientos/alumnos")}
            confirm={confirm}
          />

          <Records historial={historial} />
        </div>

        <div className="flex flex-col gap-8">
          <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
              <Dumbbell className="h-5 w-5 text-blue-light" />
              Rutina
            </h2>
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
                const tieneRutina = (rutina?.[fecha] ?? []).some((b) => b.ejercicios.length > 0);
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

            {fechaSeleccionada && rutina && (
              <div className="border-t border-surface-high pt-4">
                <EjerciciosDelDia
                  key={fechaSeleccionada}
                  fecha={fechaSeleccionada}
                  alumnoId={id}
                  ejercicios={ejercicios}
                  recientes={recientes}
                  masUtilizados={masUtilizados}
                  entrenados={entrenados}
                  plantillas={plantillas}
                  bloques={rutina[fechaSeleccionada] ?? []}
                  onCambio={recargarRutina}
                />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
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

function Records({ historial }: { historial: HistorialEjercicio[] | null }) {
  const ordenados = useMemo(
    () => (historial ?? []).slice().sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [historial],
  );

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <Trophy className="h-5 w-5 text-blue-light" />
        Récords
      </h2>
      {!historial ? (
        <div className="flex items-center justify-center gap-3 p-8 text-muted">
          <Loader2 className="h-5 w-5 animate-spin" />
          Cargando…
        </div>
      ) : ordenados.length === 0 ? (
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
