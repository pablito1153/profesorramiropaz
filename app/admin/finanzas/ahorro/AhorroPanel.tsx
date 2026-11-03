"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, Trash2 } from "lucide-react";
import { eliminarAhorroAction, guardarAhorroAction } from "../actions";
import { claveMes, MESES } from "@/lib/fecha";
import { formatearPesos } from "@/lib/formato";

type Ahorro = { mes: string; monto: number; nota: string | null };
type ResumenAhorros = { total: number; meses: number; promedio: number | null; mejor: Ahorro | null };

const claseCampo =
  "hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light";

function nombreMes(clave: string): string {
  const [anio, mes] = clave.split("-").map(Number);
  return `${MESES[mes - 1]} ${anio}`;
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

/**
 * La pestaña Ahorro: arriba se anota lo que sobró en el mes elegido; abajo,
 * el seguimiento de todos los meses anotados. El número lo escribe el profe;
 * la cuenta de la app queda al lado sólo como referencia.
 */
export function AhorroPanel({
  anio,
  mes,
  anotado,
  ahorros,
  resumen,
  cuentaApp,
}: {
  anio: number;
  mes: number;
  anotado: Ahorro | null;
  ahorros: Ahorro[];
  resumen: ResumenAhorros;
  cuentaApp: number | null;
}) {
  const [monto, setMonto] = useState(anotado ? String(anotado.monto) : "");
  const [nota, setNota] = useState(anotado?.nota ?? "");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const nombre = `${MESES[mes - 1]} ${anio}`;
  const clave = claveMes(anio, mes);

  function guardar() {
    if (pending) return;
    setError(null);
    setAviso(null);
    const formData = new FormData();
    formData.set("monto", monto);
    formData.set("nota", nota);
    startTransition(async () => {
      const res = await guardarAhorroAction(anio, mes, formData);
      if (res?.ok) setAviso("Guardado.");
      else setError(res?.error ?? "No se pudo guardar.");
    });
  }

  function borrar() {
    setError(null);
    setAviso(null);
    startTransition(async () => {
      const res = await eliminarAhorroAction(anio, mes);
      if (res?.ok) {
        setMonto("");
        setNota("");
        setAviso("Se borró lo anotado.");
      } else setError(res?.error ?? "No se pudo borrar.");
    });
  }

  return (
    <div className="flex flex-col gap-8">
      <section
        aria-labelledby="titulo-anotar"
        // Mismo brillo de marca que la tarjeta "Cuánto queda" del Resumen.
        className="flex flex-col gap-4 rounded-lg border border-surface-high bg-surface bg-[radial-gradient(circle_at_0%_0%,rgb(201_23_37_/_20%),transparent_55%)] p-5 sm:p-6"
      >
        <div className="flex flex-col gap-1">
          <h2 id="titulo-anotar" className="text-lg font-bold text-ink">
            ¿Cuánto sobró en {nombre}?
          </h2>
          {cuentaApp !== null && (
            <p className="text-xs text-muted">
              De referencia: lo cobrado menos lo gastado en la app da {formatearPesos(cuentaApp)}.
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Sobró</span>
            <input
              inputMode="numeric"
              placeholder="Ej: 200000"
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && guardar()}
              className={`${claseCampo} font-display text-xl tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-muted">Nota (opcional)</span>
            <input
              maxLength={120}
              placeholder="Ej: pagué el seguro del auto"
              value={nota}
              onChange={(e) => setNota(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && guardar()}
              className={claseCampo}
            />
          </label>
        </div>
        <p className="text-xs text-muted">Si faltó plata, poné el número con un menos adelante (ej: -50000).</p>

        {error && (
          <p role="alert" className="flex items-start gap-1.5 text-xs text-danger">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}
        {aviso && !pending && (
          <p className="flex items-center gap-1.5 text-xs font-bold text-blue-light">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {aviso}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={guardar}
            disabled={pending}
            className="flex min-w-32 items-center justify-center gap-2 rounded-full bg-blue px-5 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : anotado ? "Guardar cambios" : "Guardar"}
          </button>
          {anotado && (
            <button
              type="button"
              onClick={borrar}
              disabled={pending}
              className="flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-muted transition-colors hover:text-danger disabled:opacity-70"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Borrar
            </button>
          )}
        </div>
      </section>

      <section aria-labelledby="titulo-seguimiento" className="flex flex-col gap-3">
        <h2 id="titulo-seguimiento" className="text-lg font-bold text-ink">
          Seguimiento
        </h2>
        {resumen.meses === 0 ? (
          <p className="rounded-lg bg-surface p-5 text-sm text-muted">Todavía no anotaste ningún mes.</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Tarjeta
                etiqueta="Total ahorrado"
                valor={formatearPesos(resumen.total)}
                detalle={`${resumen.meses} ${resumen.meses === 1 ? "mes anotado" : "meses anotados"}`}
                negativo={resumen.total < 0}
              />
              <Tarjeta
                etiqueta="Promedio por mes"
                valor={formatearPesos(resumen.promedio)}
                negativo={(resumen.promedio ?? 0) < 0}
              />
              {resumen.mejor && (
                <Tarjeta etiqueta="Mejor mes" valor={formatearPesos(resumen.mejor.monto)} detalle={nombreMes(resumen.mejor.mes)} />
              )}
            </div>
            <ul className="flex flex-col divide-y divide-surface-high overflow-hidden rounded-lg bg-surface">
              {ahorros.map((a) => (
                <li key={a.mes}>
                  <Link
                    href={`/admin/finanzas/ahorro?mes=${a.mes}`}
                    prefetch={false}
                    aria-current={a.mes === clave ? "true" : undefined}
                    className={`flex items-baseline justify-between gap-4 px-4 py-3 transition-colors hover:bg-surface-high ${
                      a.mes === clave ? "bg-blue/10" : ""
                    }`}
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm font-bold text-ink">{nombreMes(a.mes)}</span>
                      {a.nota && <span className="truncate text-xs text-muted">{a.nota}</span>}
                    </span>
                    <span
                      className={`shrink-0 font-display text-xl tabular-nums ${a.monto < 0 ? "text-danger" : "text-blue-light"}`}
                    >
                      {formatearPesos(a.monto)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
