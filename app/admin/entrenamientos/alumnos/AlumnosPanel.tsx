"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useActionState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Copy,
  Loader2,
  Pencil,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import type { EstadoPeriodo } from "@/lib/rutina-admin";
import {
  actualizarAlumnoAction,
  actualizarPeriodoAction,
  cambiarEstadoAlumnoAction,
  crearAlumnoAction,
  eliminarAlumnoAction,
  listarAlumnosAction,
  type CrearAlumnoState,
} from "./actions";

type Alumno = {
  id: string;
  nombre: string;
  email: string;
  activo: boolean;
  periodoInicio: string | null;
  periodoFin: string | null;
  estadoPeriodo: EstadoPeriodo;
};

const ESTADO_INFO: Record<EstadoPeriodo, { label: string; className: string }> = {
  vencido: { label: "Vencido", className: "bg-danger/15 text-danger" },
  proximo: { label: "Vence pronto", className: "bg-amber-500/15 text-amber-500" },
  activo: { label: "Activo", className: "bg-blue/15 text-blue-light" },
  "sin-periodo": { label: "Sin período", className: "bg-surface-high text-muted" },
};

const ORDEN_ESTADO: Record<EstadoPeriodo, number> = { vencido: 0, proximo: 1, activo: 2, "sin-periodo": 3 };

export function AlumnosPanel() {
  const { confirm, dialog } = useConfirm();
  const [alumnos, setAlumnos] = useState<Alumno[] | null>(null);
  const [expandidoId, setExpandidoId] = useState<string | null>(null);
  const [verDadosDeBaja, setVerDadosDeBaja] = useState(false);

  function recargar() {
    listarAlumnosAction().then(setAlumnos);
  }

  useEffect(() => {
    recargar();
  }, []);

  const { activos, inactivos } = useMemo(() => {
    const lista = alumnos ?? [];
    const activos = lista
      .filter((a) => a.activo)
      .sort((a, b) => ORDEN_ESTADO[a.estadoPeriodo] - ORDEN_ESTADO[b.estadoPeriodo] || a.nombre.localeCompare(b.nombre));
    const inactivos = lista.filter((a) => !a.activo).sort((a, b) => a.nombre.localeCompare(b.nombre));
    return { activos, inactivos };
  }, [alumnos]);

  const [state, action, pending] = useActionState<CrearAlumnoState, FormData>(
    async (prevState, formData) => {
      const res = await crearAlumnoAction(prevState, formData);
      if (res?.ok) recargar();
      return res;
    },
    undefined,
  );
  const [copiado, setCopiado] = useState(false);

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch {
      // Sin permiso de portapapeles: no pasa nada, la contraseña sigue visible.
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {dialog}

      <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <UserPlus className="h-5 w-5 text-blue-light" />
          Nuevo alumno
        </h2>

        <form action={action} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Nombre</span>
            <input
              type="text"
              name="nombre"
              placeholder="Nombre y apellido"
              required
              className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Email</span>
            <input
              type="email"
              name="email"
              placeholder="alumno@email.com"
              required
              className="hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
            />
          </label>

          {state?.ok === false && (
            <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
              <AlertCircle className="h-5 w-5 shrink-0" />
              {state.error}
            </div>
          )}

          <button
            type="submit"
            disabled={pending}
            className="flex items-center justify-center gap-2 rounded-full bg-blue py-3.5 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5"
          >
            {pending ? <Loader2 className="h-5 w-5 animate-spin" /> : <UserPlus className="h-5 w-5" />}
            Crear acceso
          </button>
        </form>

        {state?.ok === true && (
          <div className="flex flex-col gap-3 rounded-lg bg-surface-high p-4">
            <div className="flex items-center gap-2 text-ink">
              <CheckCircle2 className="h-5 w-5 text-blue-light" />
              <span className="font-bold">Cuenta creada para {state.nombre}</span>
            </div>
            <p className="text-sm text-muted">
              Le mandamos las credenciales por mail. Si no le llega, pasáselas vos:
            </p>
            <div className="flex flex-col gap-2 rounded-md bg-surface p-3 text-sm">
              <span className="text-ink">
                <span className="text-muted">Email:</span> {state.email}
              </span>
              <span className="text-ink">
                <span className="text-muted">Contraseña:</span>{" "}
                <span className="font-bold tracking-wide">{state.password}</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => copiar(`Email: ${state.email}\nContraseña: ${state.password}`)}
              className="flex items-center justify-center gap-2 rounded-full border border-blue-light bg-transparent py-2.5 text-sm font-bold text-ink transition-colors hover:bg-blue"
            >
              <Copy className="h-4 w-4" />
              {copiado ? "Copiado" : "Copiar credenciales"}
            </button>
          </div>
        )}
      </section>

      <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <Users className="h-5 w-5 text-blue-light" />
          Alumnos
        </h2>

        {!alumnos ? (
          <div className="flex items-center justify-center gap-3 p-8 text-muted">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando…
          </div>
        ) : activos.length === 0 ? (
          <p className="text-sm text-muted">Todavía no diste de alta a ningún alumno.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {activos.map((a) => (
              <FilaAlumno
                key={a.id}
                alumno={a}
                expandido={expandidoId === a.id}
                onToggle={() => setExpandidoId(expandidoId === a.id ? null : a.id)}
                onCambio={recargar}
                confirm={confirm}
              />
            ))}
          </ul>
        )}
      </section>

      {inactivos.length > 0 && (
        <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
          <button
            type="button"
            onClick={() => setVerDadosDeBaja((v) => !v)}
            className="flex items-center justify-between gap-2 text-left"
          >
            <span className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted">
              <UserX className="h-4 w-4" />
              Dados de baja ({inactivos.length})
            </span>
            <ChevronDown className={`h-4 w-4 text-muted transition-transform ${verDadosDeBaja ? "rotate-180" : ""}`} />
          </button>

          {verDadosDeBaja && (
            <ul className="flex flex-col gap-2">
              {inactivos.map((a) => (
                <FilaAlumno
                  key={a.id}
                  alumno={a}
                  expandido={expandidoId === a.id}
                  onToggle={() => setExpandidoId(expandidoId === a.id ? null : a.id)}
                  onCambio={recargar}
                  confirm={confirm}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function FilaAlumno({
  alumno,
  expandido,
  onToggle,
  onCambio,
  confirm,
}: {
  alumno: Alumno;
  expandido: boolean;
  onToggle: () => void;
  onCambio: () => void;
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

  const estado = ESTADO_INFO[alumno.estadoPeriodo];

  function guardarDatos() {
    const nombreLimpio = nombre.trim();
    const emailLimpio = email.trim();
    if (!nombreLimpio || !emailLimpio) {
      setError("Nombre y email no pueden estar vacíos.");
      return;
    }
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
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo eliminar.");
    });
  }

  return (
    <li className="flex flex-col gap-3 rounded-md bg-surface-high p-4">
      <div className="flex items-center justify-between gap-3">
        {editando ? (
          <div className="flex w-full flex-col gap-2 sm:flex-row">
            <input
              autoFocus
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Nombre"
              className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              type="email"
              className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          </div>
        ) : (
          <button onClick={onToggle} className="flex flex-1 flex-wrap items-center gap-2 text-left">
            <span className="font-bold text-ink">{alumno.nombre}</span>
            <span className="text-xs font-normal text-muted">{alumno.email}</span>
            <span className={`rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${estado.className}`}>
              {estado.label}
            </span>
            {!alumno.activo && (
              <span className="rounded-full bg-surface px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                Dado de baja
              </span>
            )}
          </button>
        )}
        <div className="flex shrink-0 items-center gap-3">
          {editando ? (
            <button
              onClick={guardarDatos}
              disabled={pending}
              className="text-xs font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
            >
              Guardar
            </button>
          ) : (
            <button
              onClick={() => setEditando(true)}
              aria-label={`Editar ${alumno.nombre}`}
              className="text-muted transition-colors hover:text-blue-light"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar ${alumno.nombre}`}
            className="text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {expandido && (
        <div className="flex flex-col gap-3 border-t border-surface pt-3">
          {error && <p className="text-xs text-danger">{error}</p>}

          <div className="flex flex-col gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Período de acceso</span>
            <div className="flex gap-2">
              <label className="flex w-full flex-col gap-1">
                <span className="text-xs text-muted">Inicio</span>
                <input
                  type="date"
                  value={inicio}
                  onChange={(e) => setInicio(e.target.value)}
                  className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                />
              </label>
              <label className="flex w-full flex-col gap-1">
                <span className="text-xs text-muted">Fin</span>
                <input
                  type="date"
                  value={fin}
                  onChange={(e) => setFin(e.target.value)}
                  className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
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

          <button
            type="button"
            onClick={cambiarEstado}
            disabled={pending}
            className="flex items-center justify-center gap-2 rounded-full border border-surface px-4 py-2 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
          >
            {alumno.activo ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
            {alumno.activo ? "Dar de baja" : "Reactivar"}
          </button>
        </div>
      )}
    </li>
  );
}
