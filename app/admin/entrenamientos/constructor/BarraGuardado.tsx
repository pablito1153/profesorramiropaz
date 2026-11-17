"use client";

import { AlertCircle, Check, CloudOff, HardDriveDownload, Loader2, RotateCcw, Wifi } from "lucide-react";
import type { EstadoCopiaLocal } from "./useBorradorLocal";

/**
 * Estado de guardado de un editor de bloques: avisa si hay cambios pendientes
 * y ofrece descartarlos o confirmarlos. El submit viaja por `form={formId}` en
 * vez de un handler, así el editor que la use guarda con un `<form action>` y
 * `useActionState` como el resto del panel.
 *
 * Los estados, de más a menos urgente: sin conexión, guardando, error al
 * guardar, borrador local (cambios sólo en este dispositivo), guardado.
 * Las props de conexión/copia son opcionales: sin ellas se comporta como antes.
 */
export function BarraGuardado({
  hayCambios,
  guardando,
  error,
  onDescartar,
  formId,
  enLinea = true,
  conexionRecuperada = false,
  copiaLocal,
}: {
  hayCambios: boolean;
  guardando: boolean;
  error: string | null;
  onDescartar: () => void;
  formId: string;
  /** false: el navegador no tiene red; no se puede sincronizar. */
  enLinea?: boolean;
  /** Recién volvió internet (se muestra unos segundos). */
  conexionRecuperada?: boolean;
  /** Si los cambios están copiados en este dispositivo. */
  copiaLocal?: EstadoCopiaLocal;
}) {
  const copiaOk = copiaLocal === "guardada";
  const copiaFalla = copiaLocal === "no-se-pudo";
  const sinConexion = !enLinea;

  let tono = "border-surface-high bg-surface";
  if (sinConexion || error) tono = "border-danger/40 bg-danger/5";
  else if (hayCambios) tono = "border-amber-500/40 bg-amber-500/5";

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors ${tono}`}>
      <div className="flex min-w-0 flex-col gap-1" role="status" aria-live="polite">
        {sinConexion ? (
          <>
            <span className="flex items-center gap-2 text-sm font-bold text-danger">
              <CloudOff className="h-4 w-4" />
              Sin conexión a internet
            </span>
            <span className="text-xs text-muted">
              {copiaFalla
                ? "No pudimos conservar tus cambios en este dispositivo: no cierres ni recargues esta página."
                : "Tus cambios se están conservando en este dispositivo. Podrás guardarlos cuando recuperes la conexión."}
            </span>
          </>
        ) : guardando ? (
          <span className="flex items-center gap-2 text-sm font-bold text-muted">
            <Loader2 className="h-4 w-4 animate-spin" />
            Guardando…
          </span>
        ) : error ? (
          <>
            <span className="flex items-center gap-2 text-sm font-bold text-danger">
              <AlertCircle className="h-4 w-4" />
              Error al guardar
            </span>
            <span className="text-xs text-muted">
              {error}
              {copiaOk && " Tu borrador sigue en este dispositivo."}
            </span>
          </>
        ) : hayCambios ? (
          copiaOk ? (
            <>
              <span className="flex items-center gap-2 text-sm font-bold text-amber-500">
                <HardDriveDownload className="h-4 w-4" />
                Borrador local
              </span>
              <span className="text-xs text-muted">
                Conservado en este dispositivo, todavía sin guardar en el servidor.
              </span>
            </>
          ) : (
            <span className="flex items-center gap-2 text-sm font-bold text-amber-500">
              <span className="h-2 w-2 rounded-full bg-amber-500" />
              {copiaFalla ? "Cambios sin guardar (no se pudo hacer copia en este dispositivo)" : "Cambios sin guardar"}
            </span>
          )
        ) : (
          <span className="flex items-center gap-2 text-sm font-bold text-muted">
            <Check className="h-4 w-4" />
            Cambios guardados
          </span>
        )}
        {conexionRecuperada && enLinea && (
          <span className="flex items-center gap-1.5 text-xs font-bold text-blue-light">
            <Wifi className="h-3.5 w-3.5" />
            Conexión recuperada{hayCambios ? ": ya podés guardar." : "."}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={onDescartar}
          disabled={!hayCambios || guardando}
          className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-danger hover:text-danger disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Descartar
        </button>
        <button
          type="submit"
          form={formId}
          disabled={!hayCambios || guardando || sinConexion}
          title={sinConexion ? "Se habilita cuando vuelva la conexión." : undefined}
          className="flex items-center gap-2 rounded-full bg-blue px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-ink transition-opacity disabled:opacity-40"
        >
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Confirmar cambios
        </button>
      </div>
    </div>
  );
}
