"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Pill, Plus, Trash2 } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { vibrar } from "@/lib/haptics";
import type { SuplementoDisponible, SuplementoRutina } from "@/lib/suplementos-alumno";
import { agregarSuplementoAction, quitarSuplementoAction } from "./suplementos-actions";

/**
 * Los suplementos que el alumno toma todos los días, debajo de las comidas del
 * día. No se cargan día por día: la rutina se arma una sola vez (en la hoja) y
 * aparece igual en cualquier día que se mire, como recordatorio.
 */
export function SuplementosDelDia({
  disponibles,
  rutina,
  onCambioRutina,
}: {
  disponibles: SuplementoDisponible[];
  rutina: SuplementoRutina[];
  onCambioRutina: (rutina: SuplementoRutina[]) => void;
}) {
  const [abierta, setAbierta] = useState(false);
  const [eligiendo, setEligiendo] = useState<SuplementoDisponible | null>(null);
  const [nota, setNota] = useState("");
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const porTip = new Map(disponibles.map((s) => [s.tipId, s]));
  const enRutina = new Map(rutina.map((s) => [s.tipId, s]));

  // Agrupados por familia, respetando el orden en que vienen (ya es el de las fichas).
  const familias = [...new Set(disponibles.map((s) => s.familia))];

  function cerrar() {
    setAbierta(false);
    setEligiendo(null);
    setNota("");
    setError(null);
  }

  async function agregar() {
    if (!eligiendo) return;
    setTrabajando(true);
    setError(null);
    const res = await agregarSuplementoAction(eligiendo.tipId, nota);
    setTrabajando(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    vibrar();
    onCambioRutina([...rutina, res.suplemento]);
    setEligiendo(null);
    setNota("");
  }

  async function quitar(suplemento: SuplementoRutina) {
    setTrabajando(true);
    setError(null);
    const res = await quitarSuplementoAction(suplemento.id);
    setTrabajando(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    onCambioRutina(rutina.filter((s) => s.id !== suplemento.id));
  }

  return (
    <section aria-label="Suplementos del día" className="fondo-detalle-comidas flex flex-col gap-3 rounded-lg p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-verde-light">
          <Pill className="h-4 w-4" aria-hidden="true" />
          Suplementos
        </h2>
        {rutina.length > 0 && (
          <button
            type="button"
            onClick={() => setAbierta(true)}
            className="rounded-md px-2 py-1 text-xs font-bold text-body outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-verde-light"
          >
            Editar
          </button>
        )}
      </div>

      {rutina.length === 0 ? (
        <button
          type="button"
          onClick={() => setAbierta(true)}
          className="flex items-center gap-3 rounded-xl border border-dashed border-surface-high px-3 py-3 text-left text-sm font-bold text-body outline-none transition-colors hover:border-verde/60 focus-visible:ring-2 focus-visible:ring-verde-light"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-verde/40 text-verde-light">
            <Plus className="h-4 w-4" />
          </span>
          Armá tu rutina de suplementos
        </button>
      ) : (
        <ul className="flex flex-wrap gap-2">
          {rutina.map((suplemento) => {
            const ficha = porTip.get(suplemento.tipId);
            if (!ficha) return null;
            const contenido = (
              <>
                <span className="font-bold text-ink">{ficha.titulo}</span>
                {suplemento.nota && <span className="text-muted"> · {suplemento.nota}</span>}
              </>
            );
            const clase =
              "block rounded-full border border-verde/30 bg-verde/10 px-3 py-1.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light";
            return (
              <li key={suplemento.id}>
                {ficha.slug ? (
                  <Link prefetch={false} href={`/nutricion/suplementacion/${ficha.slug}`} className={`${clase} hover:border-verde/60`}>
                    {contenido}
                  </Link>
                ) : (
                  <span className={clase}>{contenido}</span>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <HojaInferior abierto={abierta} etiqueta="Mi rutina de suplementos" onCerrar={cerrar}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1 pr-10">
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Todos los días</p>
            <p className="text-lg font-extrabold leading-tight text-ink">Mi rutina de suplementos</p>
            <p className="text-sm text-body">
              Es un recordatorio tuyo: aparece en todos los días de Mis comidas. Ante cualquier duda, consultalo con un
              profesional.
            </p>
          </div>

          {error && <p className="rounded-lg bg-surface p-3 text-sm text-danger">{error}</p>}

          {disponibles.length === 0 && <p className="text-sm text-muted">Todavía no hay suplementos para elegir.</p>}

          {familias.map((familia) => (
            <div key={familia} className="flex flex-col gap-2">
              <p className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-muted">{familia}</p>
              <ul className="flex flex-col gap-1.5">
                {disponibles
                  .filter((s) => s.familia === familia)
                  .map((s) => {
                    const actual = enRutina.get(s.tipId);
                    return (
                      <li key={s.tipId}>
                        {actual ? (
                          <div className="flex items-center gap-3 rounded-lg bg-verde/10 px-4 py-3 text-sm">
                            <Check className="h-4 w-4 shrink-0 text-verde-light" aria-hidden="true" />
                            <span className="min-w-0 flex-1 font-bold text-ink">
                              {s.titulo}
                              {actual.nota && <span className="font-normal text-muted"> · {actual.nota}</span>}
                            </span>
                            <button
                              type="button"
                              onClick={() => quitar(actual)}
                              disabled={trabajando}
                              aria-label={`Quitar ${s.titulo} de mi rutina`}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-danger outline-none transition-colors hover:bg-night focus-visible:ring-2 focus-visible:ring-verde-light"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        ) : eligiendo?.tipId === s.tipId ? (
                          // La nota se pide justo donde se tocó el suplemento, no arriba de la hoja.
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void agregar();
                            }}
                            className="flex flex-col gap-3 rounded-xl border border-verde/40 bg-surface p-3"
                          >
                            <p className="font-extrabold text-ink">{s.titulo}</p>
                            <label className="flex flex-col gap-1.5 text-xs font-bold text-body">
                              Nota (opcional)
                              <input
                                type="text"
                                value={nota}
                                onChange={(e) => setNota(e.target.value)}
                                maxLength={60}
                                autoFocus
                                placeholder="Ej: 5 g con el desayuno"
                                className="rounded-lg bg-night px-3 py-2.5 text-sm font-normal text-ink outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-verde-light"
                              />
                            </label>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEligiendo(null);
                                  setNota("");
                                }}
                                disabled={trabajando}
                                className="flex-1 rounded-lg bg-night py-2.5 text-sm font-bold text-body outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-verde-light"
                              >
                                Cancelar
                              </button>
                              <button
                                type="submit"
                                disabled={trabajando}
                                className="flex-1 rounded-lg bg-verde py-2.5 text-sm font-bold text-ink outline-none transition-colors hover:bg-verde/85 focus-visible:ring-2 focus-visible:ring-verde-light disabled:opacity-60"
                              >
                                Listo
                              </button>
                            </div>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setError(null);
                              setNota("");
                              setEligiendo(s);
                            }}
                            className="flex w-full items-center gap-3 rounded-lg bg-surface px-4 py-3 text-left text-sm font-bold text-ink outline-none transition-colors hover:bg-night focus-visible:ring-2 focus-visible:ring-verde-light"
                          >
                            <Plus className="h-4 w-4 shrink-0 text-verde-light" aria-hidden="true" />
                            {s.titulo}
                          </button>
                        )}
                      </li>
                    );
                  })}
              </ul>
            </div>
          ))}
        </div>
      </HojaInferior>
    </section>
  );
}
