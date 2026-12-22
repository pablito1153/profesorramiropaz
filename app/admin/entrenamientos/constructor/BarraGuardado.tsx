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
  titulo,
  hayCambios,
  guardando,
  error,
  onDescartar,
  formId,
  enLinea = true,
  conexionRecuperada = false,
  copiaLocal,
}: {
  /** Qué se está editando ("Semana 3 · Día 2"): la barra queda fija arriba y así siempre se sabe dónde se está. */
  titulo?: React.ReactNode;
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

  let tono = "border-surface-high";
  if (sinConexion || error) tono = "border-danger/60";
  else if (hayCambios) tono = "border-amber-500/60";

  return (
    <div className={`sticky top-2 z-30 flex items-center gap-x-4 gap-y-2 rounded-lg border bg-surface px-3 py-2 shadow-lg shadow-night transition-colors lg:px-4 ${tono}`}>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 lg:flex-row lg:items-center lg:gap-4">
        {titulo && (
          // El truncado va en el span: globals.css le pone `text-wrap: balance` a los h3 y eso lo anula.
          <h3 className="flex min-w-0 text-sm lg:shrink-0 font-bold text-ink lg:text-base">
            <span className="truncate">{titulo}</span>
          </h3>
        )}
        <div className="flex min-w-0 flex-col gap-0.5" role="status" aria-live="polite">
          {sinConexion ? (
            <>
              <span className="flex items-center gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm text-danger">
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
            <span className="flex items-center gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" />
              Guardando…
            </span>
          ) : error ? (
            <>
              <span className="flex items-center gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm text-danger">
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
                <span className="flex items-center gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm text-amber-500">
                  <HardDriveDownload className="h-4 w-4" />
                  <span className="xl:hidden">Sin guardar</span>
                  <span className="hidden xl:inline">Borrador local</span>
                </span>
                <span className="hidden text-xs text-muted xl:block">
                  Conservado en este dispositivo, todavía sin guardar en el servidor.
                </span>
              </>
            ) : (
              <span className="flex items-center gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm text-amber-500">
                <span className="h-2 w-2 rounded-full bg-amber-500" />
                {copiaFalla ? "Cambios sin guardar (no se pudo hacer copia en este dispositivo)" : "Cambios sin guardar"}
              </span>
            )
          ) : (
            <span className="flex items-center gap-1.5 text-xs font-bold sm:gap-2 sm:text-sm text-muted">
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
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={onDescartar}
          disabled={!hayCambios || guardando}
          className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-danger hover:text-danger disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span className="sr-only sm:not-sr-only">Descartar</span>
        </button>
        <button
          type="submit"
          form={formId}
          disabled={!hayCambios || guardando || sinConexion}
          title={sinConexion ? "Se habilita cuando vuelva la conexión." : undefined}
          className="flex items-center gap-2 rounded-full bg-blue px-4 py-2 text-xs font-extrabold uppercase tracking-wide text-ink transition-opacity disabled:opacity-40"
        >
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="hidden h-4 w-4 sm:block" />}
          <span>
            Confirmar<span className="sr-only sm:not-sr-only"> cambios</span>
          </span>
        </button>
      </div>
    </div>
  );
}
