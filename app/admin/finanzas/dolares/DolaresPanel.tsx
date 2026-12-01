"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import type { CompraUsdGuardada } from "@/lib/finanzas";
import { NOTA_USD_MAX, formatearUsd, parsearDecimal, pesosDeCompra, resumirInversionUsd } from "@/lib/finanzas-dolares";
import { fechaCorta } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";
import { useConfirm } from "@/components/useConfirm";
import { actualizarCompraUsdAction, eliminarCompraUsdAction, registrarCompraUsdAction } from "../actions";
import {
  claseCampo,
  claseCelda,
  claseEncabezado,
  claseFila,
  claseFilaNueva,
  claseFilaTotal,
  FilaAviso,
  Planilla,
  teclasDeCelda,
  useBorradorFila,
} from "../planilla";

const COLUMNAS = 6;
/** Dónde se recuerda la cotización de hoy que escribió el profe (queda en este navegador). */
const CLAVE_COTIZACION_HOY = "finanzas-cotizacion-usd-hoy";

const EVENTO_COTIZACION = "finanzas-cotizacion-usd-cambio";

function suscribirCotizacion(avisar: () => void) {
  window.addEventListener("storage", avisar);
  window.addEventListener(EVENTO_COTIZACION, avisar);
  return () => {
    window.removeEventListener("storage", avisar);
    window.removeEventListener(EVENTO_COTIZACION, avisar);
  };
}

function leerCotizacion(): string {
  return window.localStorage.getItem(CLAVE_COTIZACION_HOY) ?? "";
}

type Valores = { fecha: string; usd: string; cotizacion: string; nota: string };

function valoresAFormData(v: Valores): FormData {
  const formData = new FormData();
  formData.set("fecha", v.fecha);
  formData.set("usd", v.usd);
  formData.set("cotizacion", v.cotizacion);
  formData.set("nota", v.nota);
  return formData;
}

function valoresDe(compra: CompraUsdGuardada): Valores {
  return { fecha: compra.fecha, usd: String(compra.usd), cotizacion: String(compra.cotizacion), nota: compra.nota ?? "" };
}

function Tarjeta({
  etiqueta,
  valor,
  detalle,
  negativo = false,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
  negativo?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-surface p-4">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{etiqueta}</span>
      <span className={`font-display text-2xl tabular-nums ${negativo ? "text-danger" : "text-ink"}`}>{valor}</span>
      {detalle && <span className="text-xs text-muted">{detalle}</span>}
    </div>
  );
}

/** Un campo de número en la celda: texto a la derecha, se guarda al salir. */
function CeldaNumero({
  valor,
  onChange,
  onConfirmar,
  onCancelar,
  ariaLabel,
  placeholder,
}: {
  valor: string;
  onChange: (valor: string) => void;
  onConfirmar?: () => void;
  onCancelar?: () => void;
  ariaLabel: string;
  placeholder?: string;
}) {
  return (
    <input
      type="text"
      inputMode="decimal"
      value={valor}
      placeholder={placeholder}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onConfirmar}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onCancelar?.();
      }}
      className={`${claseCampo} text-right tabular-nums`}
    />
  );
}

/** Los pesos que costó la compra, calculados con lo que está escrito en la fila. */
function pesosEscritos(v: Valores): string {
  const usd = parsearDecimal(v.usd);
  const cotizacion = parsearDecimal(v.cotizacion);
  return usd !== null && cotizacion !== null ? formatearPesos(pesosDeCompra({ usd, cotizacion })) : "—";
}

function FilaCompra({ compra, confirm }: { compra: CompraUsdGuardada; confirm: ReturnType<typeof useConfirm>["confirm"] }) {
  const guardado = valoresDe(compra);
  const { borrador, setBorrador, sinCambios, deshacer } = useBorradorFila(guardado);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nombre = `${formatearUsd(compra.usd)} del ${fechaCorta(compra.fecha)}`;

  function guardar() {
    if (sinCambios) return;
    setError(null);
    startTransition(async () => {
      const res = await actualizarCompraUsdAction(compra.id, valoresAFormData(borrador));
      if (!res?.ok) setError(res?.error ?? "No se pudo guardar la compra.");
    });
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar compra?",
      description: `Se borra la compra de ${nombre} a $${compra.cotizacion.toLocaleString("es-AR")} por dólar. No se puede deshacer.`,
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await eliminarCompraUsdAction(compra.id);
      if (!res?.ok) setError(res?.error ?? "No se pudo eliminar la compra.");
    });
  }

  return (
    <>
      <tr className={claseFila}>
        <td className={claseCelda}>
          <input
            type="date"
            value={borrador.fecha}
            onChange={(e) => setBorrador((v) => ({ ...v, fecha: e.target.value }))}
            onBlur={guardar}
            onKeyDown={teclasDeCelda(() => setBorrador((v) => ({ ...v, fecha: guardado.fecha })))}
            aria-label={`Fecha de la compra de ${nombre}`}
            className={`${claseCampo} tabular-nums`}
          />
        </td>
        <td className={claseCelda}>
          <CeldaNumero
            valor={borrador.usd}
            onChange={(usd) => setBorrador((v) => ({ ...v, usd }))}
            onConfirmar={guardar}
            onCancelar={() => setBorrador((v) => ({ ...v, usd: guardado.usd }))}
            ariaLabel={`Dólares de la compra de ${nombre}`}
          />
        </td>
        <td className={claseCelda}>
          <CeldaNumero
            valor={borrador.cotizacion}
            onChange={(cotizacion) => setBorrador((v) => ({ ...v, cotizacion }))}
            onConfirmar={guardar}
            onCancelar={() => setBorrador((v) => ({ ...v, cotizacion: guardado.cotizacion }))}
            ariaLabel={`Cotización de la compra de ${nombre}`}
          />
        </td>
        <td className={`${claseCelda} px-2 py-1.5 text-right text-sm tabular-nums text-ink`}>{pesosEscritos(borrador)}</td>
        <td className={claseCelda}>
          <input
            type="text"
            value={borrador.nota}
            maxLength={NOTA_USD_MAX}
            onChange={(e) => setBorrador((v) => ({ ...v, nota: e.target.value }))}
            onBlur={guardar}
            onKeyDown={teclasDeCelda(() => setBorrador((v) => ({ ...v, nota: guardado.nota })))}
            placeholder="—"
            aria-label={`Nota de la compra de ${nombre}`}
            className={claseCampo}
          />
        </td>
        <td className={`${claseCelda} w-10 text-center`}>
          {pending ? (
            <Loader2 className="mx-auto h-4 w-4 animate-spin text-muted" />
          ) : (
            <button
              type="button"
              onClick={eliminar}
              aria-label={`Eliminar la compra de ${nombre}`}
              className="p-1.5 text-muted transition-colors hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </td>
      </tr>
      {error && (
        <FilaAviso
          columnas={COLUMNAS}
          mensaje={error}
          onDeshacer={
            sinCambios
              ? undefined
              : () => {
                  deshacer();
                  setError(null);
                }
          }
        />
      )}
    </>
  );
}

/** La última fila: cargar una compra sin salir de la planilla. La fecha se queda para cargar la siguiente. */
function FilaNuevaCompra({ fechaPorDefecto }: { fechaPorDefecto: string }) {
  const [valores, setValores] = useState<Valores>({ fecha: fechaPorDefecto, usd: "", cotizacion: "", nota: "" });
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (cambios: Partial<Valores>) => setValores((v) => ({ ...v, ...cambios }));
  const completa = valores.usd.trim() !== "" && valores.cotizacion.trim() !== "";

  function crear() {
    if (!completa || pending) return;
    setError(null);
    startTransition(async () => {
      const res = await registrarCompraUsdAction(undefined, valoresAFormData(valores));
      if (res?.ok) set({ usd: "", nota: "" });
      else setError(res?.error ?? "No se pudo registrar la compra.");
    });
  }

  const alEnter = (e: React.KeyboardEvent<HTMLInputElement>) => e.key === "Enter" && crear();

  return (
    <>
      <tr className={claseFilaNueva}>
        <td className={claseCelda}>
          <input
            type="date"
            value={valores.fecha}
            onChange={(e) => set({ fecha: e.target.value })}
            onKeyDown={alEnter}
            aria-label="Fecha de la compra nueva"
            className={`${claseCampo} tabular-nums`}
          />
        </td>
        <td className={claseCelda}>
          <input
            type="text"
            inputMode="decimal"
            value={valores.usd}
            onChange={(e) => set({ usd: e.target.value })}
            onKeyDown={alEnter}
            placeholder="Dólares"
            aria-label="Dólares de la compra nueva"
            className={`${claseCampo} text-right tabular-nums`}
          />
        </td>
        <td className={claseCelda}>
          <input
            type="text"
            inputMode="decimal"
            value={valores.cotizacion}
            onChange={(e) => set({ cotizacion: e.target.value })}
            onKeyDown={alEnter}
            placeholder="Cotización"
            aria-label="Cotización de la compra nueva"
            className={`${claseCampo} text-right tabular-nums`}
          />
        </td>
        <td className={`${claseCelda} px-2 py-1.5 text-right text-sm tabular-nums text-muted`}>{pesosEscritos(valores)}</td>
        <td className={claseCelda}>
          <input
            type="text"
            value={valores.nota}
            maxLength={NOTA_USD_MAX}
            onChange={(e) => set({ nota: e.target.value })}
            onKeyDown={alEnter}
            placeholder="Nota (opcional)"
            aria-label="Nota de la compra nueva"
            className={claseCampo}
          />
        </td>
        <td className={`${claseCelda} text-center`}>
          <button
            type="button"
            onClick={crear}
            disabled={pending || !completa}
            aria-label="Agregar compra de dólares"
            className="p-1.5 text-blue-light transition-opacity disabled:opacity-30"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </button>
        </td>
      </tr>
      {error && <FilaAviso columnas={COLUMNAS} mensaje={error} />}
    </>
  );
}

export function DolaresPanel({ compras, fechaPorDefecto }: { compras: CompraUsdGuardada[]; fechaPorDefecto: string }) {
  const { confirm, dialog } = useConfirm();
  // La cotización de hoy se recuerda en este navegador. En el servidor (y en la primera pintura) es "", así el HTML coincide.
  const cotizacionTexto = useSyncExternalStore(suscribirCotizacion, leerCotizacion, () => "");

  function cambiarCotizacion(texto: string) {
    window.localStorage.setItem(CLAVE_COTIZACION_HOY, texto);
    window.dispatchEvent(new Event(EVENTO_COTIZACION));
  }

  const cotizacionHoy = parsearDecimal(cotizacionTexto);
  const resumen = resumirInversionUsd(compras, cotizacionHoy);
  const perdida = (resumen.resultadoPesos ?? 0) < 0;

  return (
    <>
      <section
        aria-labelledby="titulo-inversion"
        className="flex flex-col gap-5 rounded-lg border border-surface-high bg-surface bg-[radial-gradient(circle_at_0%_0%,rgb(201_23_37_/_20%),transparent_55%)] p-5 sm:p-6"
      >
        <h2 id="titulo-inversion" className="text-lg font-bold text-ink">
          Tu inversión en dólares
        </h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <Tarjeta
            etiqueta="Dólares acumulados"
            valor={formatearUsd(resumen.totalUsd)}
            detalle={`${resumen.compras} ${resumen.compras === 1 ? "compra" : "compras"}`}
          />
          <Tarjeta etiqueta="Pesos invertidos" valor={formatearPesos(resumen.invertidoPesos)} />
          <Tarjeta
            etiqueta="Cotización promedio"
            valor={resumen.cotizacionPromedio === null ? "—" : formatearPesos(Math.round(resumen.cotizacionPromedio))}
            detalle="Lo que te costó en promedio cada dólar"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] sm:items-end">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Cotización de hoy ($ por dólar)</span>
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ej: 1450"
              value={cotizacionTexto}
              onChange={(e) => cambiarCotizacion(e.target.value)}
              className="hover-field w-full rounded-md bg-surface-high px-3 py-2 font-display text-xl tabular-nums text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          </label>
          {resumen.valorHoyPesos !== null && resumen.resultadoPesos !== null ? (
            <p className="text-sm text-body">
              Hoy tus dólares valen <strong className="text-ink">{formatearPesos(resumen.valorHoyPesos)}</strong>:{" "}
              <strong className={perdida ? "text-danger" : "text-blue-light"}>
                {perdida ? "perdés " : "ganás "}
                {formatearPesos(Math.abs(resumen.resultadoPesos))}
                {resumen.resultadoPorcentaje !== null && ` (${resumen.resultadoPorcentaje > 0 ? "+" : ""}${resumen.resultadoPorcentaje}%)`}
              </strong>{" "}
              contra lo que pagaste.
            </p>
          ) : (
            <p className="text-xs text-muted">
              {compras.length === 0
                ? "Cargá tu primera compra abajo."
                : cotizacionTexto.trim() !== "" && cotizacionHoy === null
                  ? "No entiendo esa cotización: escribí sólo el número."
                  : "Escribí la cotización de hoy para ver cuánto ganás o perdés. Se recuerda en este navegador."}
            </p>
          )}
        </div>
      </section>

      <Planilla anchoMinimo="44rem">
        <thead>
          <tr>
            <th className={`${claseEncabezado} w-40`}>Fecha</th>
            <th className={`${claseEncabezado} w-32 text-right`}>Dólares</th>
            <th className={`${claseEncabezado} w-36 text-right`}>Cotización</th>
            <th className={`${claseEncabezado} w-36 text-right`}>Pesos</th>
            <th className={claseEncabezado}>Nota</th>
            <th className={`${claseEncabezado} w-10`} aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          {compras.map((c) => (
            <FilaCompra key={c.id} compra={c} confirm={confirm} />
          ))}
          {compras.length === 0 && (
            <tr className="border-b border-surface-high">
              <td colSpan={COLUMNAS} className="px-3 py-4 text-center text-sm text-muted">
                Todavía no cargaste compras de dólares. Cargá la primera en la fila de abajo.
              </td>
            </tr>
          )}
          <FilaNuevaCompra key={fechaPorDefecto} fechaPorDefecto={fechaPorDefecto} />
        </tbody>
        <tfoot>
          <tr className={claseFilaTotal}>
            <td className="px-2 py-2">Total</td>
            <td className="px-2 py-2 text-right tabular-nums">{formatearUsd(resumen.totalUsd)}</td>
            <td />
            <td className="px-2 py-2 text-right tabular-nums">{formatearPesos(resumen.invertidoPesos)}</td>
            <td colSpan={2} />
          </tr>
        </tfoot>
      </Planilla>
      {dialog}
    </>
  );
}
