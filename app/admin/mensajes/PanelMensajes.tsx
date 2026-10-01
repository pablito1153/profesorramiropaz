"use client";

import { useMemo, useState, useTransition } from "react";
import { AnimatePresence } from "framer-motion";
import { AlertCircle, Bug, CheckCircle2, Clock, Eye, Inbox, Lightbulb, X, XCircle } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SuccessToast } from "@/components/SuccessToast";
import { fechaCortaConAnio, fechaISODesdeTimestamp } from "@/lib/fecha";
import {
  ESTADOS_POR_TIPO,
  ETIQUETA_ESTADO,
  ETIQUETA_TIPO,
  atrapar,
  type EstadoMensaje,
  type TipoMensaje,
} from "@/lib/mensajes-alumnos";
import type { MensajeAlumno } from "@/lib/mensajes-alumnos-datos";
import { cambiarEstadoMensajeAction } from "./actions";

const TODOS = "todos";
type FiltroTipo = typeof TODOS | TipoMensaje;

const CHIPS_ESTADO: { estado: EstadoMensaje; etiqueta: string }[] = [
  { estado: "nuevo", etiqueta: "Nuevos" },
  { estado: "leido", etiqueta: "Leídos" },
  { estado: "aprobado", etiqueta: "Aprobados" },
  { estado: "resuelto", etiqueta: "Resueltos" },
  { estado: "descartado", etiqueta: "Descartados" },
];

const CHIPS_TIPO: { valor: FiltroTipo; etiqueta: string }[] = [
  { valor: TODOS, etiqueta: "Todos" },
  { valor: "sugerencia", etiqueta: "Sugerencias" },
  { valor: "bug", etiqueta: "Bugs" },
];

const ESTILO_ESTADO: Record<EstadoMensaje, { clase: string; Icono: LucideIcon }> = {
  nuevo: { clase: "bg-blue/15 text-blue-light", Icono: Clock },
  leido: { clase: "bg-surface-high text-muted", Icono: Eye },
  aprobado: { clase: "bg-emerald-500/15 text-emerald-500", Icono: CheckCircle2 },
  resuelto: { clase: "bg-emerald-500/15 text-emerald-500", Icono: CheckCircle2 },
  descartado: { clase: "bg-danger/10 text-danger", Icono: XCircle },
};

type Aviso = { titulo: string; descripcion: string };

/**
 * Bandeja de los mensajes de los alumnos. Se filtra en el cliente (son pocos y
 * llegan todos de una): por estado, con un contador en cada chip, y por tipo.
 * Cada tarjeta muestra los botones de los estados que valen para su tipo
 * (una sugerencia se aprueba, un bug se resuelve); el estado actual queda
 * marcado y se puede cambiar por cualquiera de los otros, incluido "Nuevo".
 */
export function PanelMensajes({ mensajesIniciales }: { mensajesIniciales: MensajeAlumno[] }) {
  const [mensajes, setMensajes] = useState(mensajesIniciales);
  const [filtroEstado, setFiltroEstado] = useState<EstadoMensaje>("nuevo");
  const [filtroTipo, setFiltroTipo] = useState<FiltroTipo>(TODOS);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [procesando, empezarTransicion] = useTransition();

  const delTipo = useMemo(
    () => (filtroTipo === TODOS ? mensajes : mensajes.filter((m) => m.tipo === filtroTipo)),
    [mensajes, filtroTipo],
  );
  const cantidadPorEstado = useMemo(() => {
    const cuentas = new Map<EstadoMensaje, number>();
    for (const m of delTipo) cuentas.set(m.estado, (cuentas.get(m.estado) ?? 0) + 1);
    return cuentas;
  }, [delTipo]);
  const visibles = useMemo(() => delTipo.filter((m) => m.estado === filtroEstado), [delTipo, filtroEstado]);

  function cambiar(mensaje: MensajeAlumno, estado: EstadoMensaje) {
    if (estado === mensaje.estado || procesando) return;
    setError(null);
    setProcesandoId(mensaje.id);
    empezarTransicion(async () => {
      const resultado = await atrapar(
        () => cambiarEstadoMensajeAction(mensaje.id, estado),
        "No se pudo cambiar el estado. Probá de nuevo.",
      );
      setProcesandoId(null);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setMensajes((actuales) => actuales.map((m) => (m.id === mensaje.id ? { ...m, estado } : m)));
      setAviso({
        titulo: "Estado actualizado",
        descripcion: `${ETIQUETA_ESTADO[estado]} · ${mensaje.alumno?.nombre ?? "Alumno"}`,
      });
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
          {CHIPS_ESTADO.map(({ estado, etiqueta }) => {
            const cantidad = cantidadPorEstado.get(estado) ?? 0;
            return (
              <FiltroChip key={estado} activo={filtroEstado === estado} onClick={() => setFiltroEstado(estado)}>
                {etiqueta} {cantidad > 0 && `(${cantidad})`}
              </FiltroChip>
            );
          })}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por tipo">
          {CHIPS_TIPO.map(({ valor, etiqueta }) => (
            <FiltroChip key={valor} activo={filtroTipo === valor} onClick={() => setFiltroTipo(valor)} chico>
              {etiqueta}
            </FiltroChip>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {error}
          </span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso" className="p-1">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {visibles.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-surface-high p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface-high text-blue-light">
            <Inbox className="h-6 w-6" />
          </span>
          <p className="font-extrabold text-ink">No hay mensajes acá</p>
          <p className="text-sm text-muted">
            {filtroEstado === "nuevo" ? "No hay nada nuevo por ahora." : "Probá con otro estado o con otro tipo."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibles.map((mensaje) => (
            <TarjetaMensaje
              key={mensaje.id}
              mensaje={mensaje}
              ocupado={procesandoId === mensaje.id}
              deshabilitado={procesando}
              onCambiar={(estado) => cambiar(mensaje, estado)}
            />
          ))}
        </div>
      )}

      <AnimatePresence>
        {aviso && <SuccessToast titulo={aviso.titulo} descripcion={aviso.descripcion} onClose={() => setAviso(null)} />}
      </AnimatePresence>
    </div>
  );
}

function TarjetaMensaje({
  mensaje,
  ocupado,
  deshabilitado,
  onCambiar,
}: {
  mensaje: MensajeAlumno;
  ocupado: boolean;
  deshabilitado: boolean;
  onCambiar: (estado: EstadoMensaje) => void;
}) {
  const TipoIcono = mensaje.tipo === "bug" ? Bug : Lightbulb;
  const { clase, Icono } = ESTILO_ESTADO[mensaje.estado];
  const contexto = [mensaje.versionApp && `Versión ${mensaje.versionApp}`, mensaje.pantalla].filter(Boolean).join(" · ");

  return (
    <article className="rounded-lg border border-surface-high bg-surface p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-blue/15 text-blue-light">
            <TipoIcono className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-blue-light">
              {ETIQUETA_TIPO[mensaje.tipo]}
            </p>
            <p className="font-extrabold leading-tight text-ink">{mensaje.alumno?.nombre ?? "Alumno"}</p>
            <p className="mt-0.5 break-all text-xs text-muted">
              {mensaje.alumno?.email} · {fechaCortaConAnio(fechaISODesdeTimestamp(mensaje.creadoEn))}
            </p>
          </div>
        </div>
        <span
          className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${clase}`}
        >
          <Icono className="h-3 w-3" />
          {ETIQUETA_ESTADO[mensaje.estado]}
        </span>
      </div>

      {/* Texto del alumno: se muestra tal cual, nunca como HTML. */}
      <p className="mt-3 whitespace-pre-line break-words text-sm text-body">{mensaje.mensaje}</p>

      {(contexto || mensaje.dispositivo) && (
        <div className="mt-3 flex flex-col gap-0.5 text-xs text-muted">
          {contexto && <p>{contexto}</p>}
          {mensaje.dispositivo && (
            <p className="line-clamp-1 break-all" title={mensaje.dispositivo}>
              {mensaje.dispositivo}
            </p>
          )}
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2 border-t border-surface-high pt-3" role="group" aria-label="Cambiar estado">
        {ESTADOS_POR_TIPO[mensaje.tipo].map((estado) => (
          <button
            key={estado}
            type="button"
            aria-pressed={mensaje.estado === estado}
            disabled={deshabilitado || mensaje.estado === estado}
            onClick={() => onCambiar(estado)}
            className={`min-h-9 rounded-full border px-3.5 text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-light disabled:pointer-events-none ${
              mensaje.estado === estado
                ? "border-blue bg-blue text-ink"
                : "border-surface-high text-body hover:border-blue-light hover:text-ink disabled:opacity-60"
            } ${ocupado ? "animate-pulse" : ""}`}
          >
            {ETIQUETA_ESTADO[estado]}
          </button>
        ))}
      </div>
    </article>
  );
}

function FiltroChip({
  activo,
  onClick,
  chico = false,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  chico?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`rounded-full border font-bold transition-colors ${chico ? "px-3 py-1.5 text-[0.6875rem]" : "px-3.5 py-2 text-xs"} ${
        activo ? "border-blue bg-blue text-ink" : "border-surface-high bg-surface text-body hover:border-blue-light hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
