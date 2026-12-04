"use client";

import { useState } from "react";
import { AlertCircle, Download, FileText, Loader2, Mail, Trash2, Upload } from "lucide-react";
import type { ResultadoAntropometria } from "@/lib/antropometria";
import type { useConfirm } from "@/components/useConfirm";

type AccionResultado = { ok: true } | { ok: false; error: string } | undefined;

/**
 * Lista de resultados de antropometría (subir PDF, mandarlo por mail,
 * borrarlo). Genérica respecto de a quién pertenecen: AlumnoDetalle la usa
 * para un alumno de entrenamiento (alumno_id) y el panel de antropometrías
 * la usa para un cliente suelto (cliente_id) — cada caller pasa sus propias
 * server actions ya cerradas sobre el id correspondiente.
 */
export function AntropometriaResultados({
  resultados,
  confirm,
  onSubir,
  onEnviar,
  onEliminar,
  onCambio,
  sinMail = false,
  onDescargar,
}: {
  resultados: ResultadoAntropometria[];
  confirm: ReturnType<typeof useConfirm>["confirm"];
  onSubir: (archivo: File) => Promise<AccionResultado>;
  onEnviar: (id: string) => Promise<AccionResultado>;
  onEliminar: (id: string) => Promise<AccionResultado>;
  onCambio: () => void;
  /** El destinatario no tiene mail: el envío queda apagado y conviene ofrecer `onDescargar`. */
  sinMail?: boolean;
  /** Link temporal para bajar el PDF y mandarlo a mano (ej. por WhatsApp). */
  onDescargar?: (id: string) => Promise<string | null>;
}) {
  const [descargandoId, setDescargandoId] = useState<string | null>(null);

  async function descargar(id: string) {
    if (!onDescargar) return;
    setDescargandoId(id);
    setError(null);
    const url = await onDescargar(id);
    setDescargandoId(null);
    if (url) window.location.assign(url);
    else setError("No se pudo descargar el archivo.");
  }

  const [subiendo, setSubiendo] = useState(false);
  const [enviandoId, setEnviandoId] = useState<string | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [enviadoId, setEnviadoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function subir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    if (archivo.type !== "application/pdf" && !archivo.name.toLowerCase().endsWith(".pdf")) {
      setError("Solo se pueden subir archivos PDF.");
      return;
    }
    setError(null);
    setSubiendo(true);
    const res = await onSubir(archivo);
    setSubiendo(false);
    if (res?.ok) onCambio();
    else setError(res?.error ?? "No se pudo subir el archivo.");
  }

  async function enviar(id: string) {
    setEnviandoId(id);
    setError(null);
    setEnviadoId(null);
    const res = await onEnviar(id);
    setEnviandoId(null);
    if (res?.ok) setEnviadoId(id);
    else setError(res?.error ?? "No se pudo enviar el mail.");
  }

  async function eliminar(id: string) {
    const ok = await confirm({
      title: "¿Eliminar archivo?",
      description: "Se va a borrar este resultado de antropometría. No se puede deshacer.",
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    setEliminandoId(id);
    const res = await onEliminar(id);
    setEliminandoId(null);
    if (res?.ok) onCambio();
    else setError(res?.error ?? "No se pudo eliminar.");
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-muted">
          <FileText className="h-4 w-4 text-blue-light" />
          Resultados
        </h3>
        <label className="flex cursor-pointer items-center gap-1.5 rounded-full bg-blue px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-ink transition-opacity has-[:disabled]:opacity-70">
          {subiendo ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
          Subir PDF
          <input type="file" accept="application/pdf" onChange={subir} disabled={subiendo} className="hidden" />
        </label>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-lg bg-surface-high p-3 text-sm text-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {resultados.length === 0 ? (
        <p className="text-sm text-muted">Todavía no se cargó ningún resultado.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {resultados.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-surface-high px-4 py-3 text-sm"
            >
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-ink">{r.nombreArchivo}</span>
                <span className="text-xs text-muted">
                  {new Date(r.creadoEn).toLocaleDateString("es-AR")}
                  {r.enviadoEn && ` · enviado el ${new Date(r.enviadoEn).toLocaleDateString("es-AR")}`}
                </span>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-3">
                {onDescargar && (
                  <button
                    type="button"
                    onClick={() => descargar(r.id)}
                    disabled={descargandoId === r.id}
                    className="flex items-center gap-1.5 rounded-full border border-blue-light px-3 py-1.5 text-xs font-bold text-blue-light transition-colors hover:bg-blue hover:text-ink disabled:opacity-50"
                  >
                    {descargandoId === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                    Descargar PDF
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => enviar(r.id)}
                  disabled={enviandoId === r.id || sinMail}
                  title={sinMail ? "Sin mail cargado" : undefined}
                  className="flex items-center gap-1.5 rounded-full border border-blue-light px-3 py-1.5 text-xs font-bold text-blue-light transition-colors hover:bg-blue hover:text-ink disabled:opacity-50"
                >
                  {enviandoId === r.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Mail className="h-3.5 w-3.5" />
                  )}
                  {sinMail ? "Sin mail cargado" : enviadoId === r.id ? "Enviado" : "Enviar por mail"}
                </button>
                <button
                  type="button"
                  onClick={() => eliminar(r.id)}
                  disabled={eliminandoId === r.id}
                  aria-label="Eliminar"
                  className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
