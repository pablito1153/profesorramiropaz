"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Lightbulb,
  Loader2,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import type { EstadoSugerencia, SugerenciaReceta } from "@/lib/nutricion-sugerencias";
import { rechazarSugerenciaAction } from "./actions";

const TODAS = "todas";
type Filtro = typeof TODAS | EstadoSugerencia;

const CAMPO =
  "hover-field w-full rounded-md bg-surface-high px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light";

export function PanelSugerencias({ sugerenciasIniciales }: { sugerenciasIniciales: SugerenciaReceta[] }) {
  const [sugerencias, setSugerencias] = useState(sugerenciasIniciales);
  const [filtro, setFiltro] = useState<Filtro>("pendiente");
  const [rechazando, setRechazando] = useState<string | null>(null);
  const [notaRechazo, setNotaRechazo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [procesando, empezarTransicion] = useTransition();

  const pendientes = useMemo(() => sugerencias.filter((s) => s.estado === "pendiente").length, [sugerencias]);
  const visibles = useMemo(
    () => (filtro === TODAS ? sugerencias : sugerencias.filter((s) => s.estado === filtro)),
    [sugerencias, filtro],
  );

  function confirmarRechazo(id: string) {
    setError(null);
    empezarTransicion(async () => {
      const resultado = await rechazarSugerenciaAction(id, notaRechazo);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setSugerencias((actuales) =>
        actuales.map((s) => (s.id === id ? { ...s, estado: "rechazada", notaAdmin: notaRechazo.trim() || null } : s)),
      );
      setRechazando(null);
      setNotaRechazo("");
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
        <FiltroChip activo={filtro === "pendiente"} onClick={() => setFiltro("pendiente")}>
          Pendientes {pendientes > 0 && `(${pendientes})`}
        </FiltroChip>
        <FiltroChip activo={filtro === "aceptada"} onClick={() => setFiltro("aceptada")}>
          Aceptadas
        </FiltroChip>
        <FiltroChip activo={filtro === "rechazada"} onClick={() => setFiltro("rechazada")}>
          Rechazadas
        </FiltroChip>
        <FiltroChip activo={filtro === TODAS} onClick={() => setFiltro(TODAS)}>
          Todas
        </FiltroChip>
      </div>

      {error && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
          <span className="flex items-center gap-2"><AlertCircle className="h-4 w-4 shrink-0" />{error}</span>
          <button type="button" onClick={() => setError(null)} aria-label="Cerrar aviso" className="p-1"><X className="h-4 w-4" /></button>
        </div>
      )}

      {visibles.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-surface-high p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-surface-high text-blue-light">
            <Lightbulb className="h-6 w-6" />
          </span>
          <p className="font-extrabold text-ink">No hay sugerencias acá</p>
          <p className="text-sm text-muted">
            {filtro === "pendiente" ? "Ninguna esperando revisión por ahora." : "Probá con otro filtro."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {visibles.map((sugerencia) => (
            <article key={sugerencia.id} className="rounded-lg border border-surface-high bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-extrabold leading-tight text-ink">{sugerencia.nombre}</p>
                  {sugerencia.alumno && (
                    <p className="mt-0.5 text-xs text-muted">
                      {sugerencia.alumno.nombre} · {sugerencia.alumno.email}
                    </p>
                  )}
                </div>
                <Estado estado={sugerencia.estado} />
              </div>

              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-muted">Ingredientes</p>
                  <ul className="mt-1.5 flex flex-col gap-1 text-sm text-body">
                    {sugerencia.ingredientes.map((item, i) => <li key={i}>· {item}</li>)}
                  </ul>
                </div>
                {sugerencia.pasos.length > 0 && (
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-muted">Preparación</p>
                    <ol className="mt-1.5 flex flex-col gap-1 text-sm text-body">
                      {sugerencia.pasos.map((item, i) => <li key={i}>{i + 1}. {item}</li>)}
                    </ol>
                  </div>
                )}
              </div>

              {sugerencia.notaAdmin && (
                <p className="mt-3 rounded-md bg-surface-high px-3 py-2 text-xs text-muted">
                  Tu nota: “{sugerencia.notaAdmin}”
                </p>
              )}

              {sugerencia.estado === "pendiente" && (
                <div className="mt-4 flex flex-col gap-3 border-t border-surface-high pt-3">
                  {rechazando === sugerencia.id ? (
                    <div className="flex flex-col gap-2">
                      <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
                        Nota para el alumno (opcional)
                        <textarea
                          value={notaRechazo}
                          onChange={(e) => setNotaRechazo(e.target.value)}
                          rows={2}
                          placeholder="Ej. Ya tenemos una parecida en la biblioteca."
                          className={`${CAMPO} resize-y normal-case tracking-normal`}
                        />
                      </label>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() => confirmarRechazo(sugerencia.id)}
                          className="flex min-h-9 flex-1 items-center justify-center gap-2 rounded-full bg-danger px-4 text-xs font-bold text-night transition-transform hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-60"
                        >
                          {procesando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <XCircle className="h-3.5 w-3.5" />}
                          Confirmar rechazo
                        </button>
                        <button
                          type="button"
                          onClick={() => { setRechazando(null); setNotaRechazo(""); }}
                          className="min-h-9 rounded-full border border-surface-high px-4 text-xs font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light"
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <Link
                        href={`/admin/nutricion/nueva?sugerencia=${sugerencia.id}`}
                        className="glow-blue flex min-h-10 flex-1 items-center justify-center gap-2 rounded-full bg-blue px-4 text-sm font-bold text-ink transition-transform hover:-translate-y-0.5"
                      >
                        <Sparkles className="h-4 w-4" />
                        Formalizar
                      </Link>
                      <button
                        type="button"
                        onClick={() => setRechazando(sugerencia.id)}
                        className="flex min-h-10 items-center gap-2 rounded-full border border-surface-high px-4 text-sm font-bold text-body transition-colors hover:border-danger hover:text-danger"
                      >
                        <XCircle className="h-4 w-4" />
                        Rechazar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function FiltroChip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`rounded-full border px-3.5 py-2 text-xs font-bold transition-colors ${
        activo ? "border-blue bg-blue text-ink" : "border-surface-high bg-surface text-body hover:border-blue-light hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

function Estado({ estado }: { estado: EstadoSugerencia }) {
  const config = {
    pendiente: { texto: "Pendiente", clase: "bg-surface-high text-muted", Icono: Clock },
    aceptada: { texto: "Aceptada", clase: "bg-emerald-500/15 text-emerald-500", Icono: CheckCircle2 },
    rechazada: { texto: "Rechazada", clase: "bg-danger/10 text-danger", Icono: XCircle },
  }[estado];

  return (
    <span className={`inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${config.clase}`}>
      <config.Icono className="h-3 w-3" />
      {config.texto}
    </span>
  );
}
