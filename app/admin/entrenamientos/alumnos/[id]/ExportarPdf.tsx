"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, Download, Eye, FileDown, Loader2, X } from "lucide-react";
import type { DiaAdmin } from "@/lib/rutina-admin";
import { descargarBlob, pedirPdf, type PdfGenerado } from "@/lib/exportar-rutina/cliente";
import { alternarSemana, diasParaExportar, semanaInicial, semanasDe } from "@/lib/exportar-rutina/seleccion";
import { MAX_TEXTO_MATERIALES, opcionesPorDefecto, type Alcance, type Estilo, type OpcionesExport, type PedidoExport } from "@/lib/exportar-rutina/tipos";
import { VistaPreviaPdf } from "./VistaPreviaPdf";

const ALCANCES: { valor: Alcance; etiqueta: string }[] = [
  { valor: "dia", etiqueta: "Un día" },
  { valor: "semana", etiqueta: "Una semana" },
  { valor: "periodo", etiqueta: "Período completo" },
  { valor: "personalizado", etiqueta: "Elegir días" },
];

const ESTILOS: { valor: Estilo; titulo: string; texto: string }[] = [
  { valor: "lectura-facil", titulo: "Lectura fácil", texto: "Letra grande, contraste alto y mucho espacio. Pensado para imprimir y para personas mayores." },
  { valor: "profesional", titulo: "Profesional", texto: "Compacto y sobrio, con varios ejercicios por página. Cómodo para leer en el celular." },
];

const OPCIONES: { clave: Exclude<keyof OpcionesExport, "estilo">; titulo: string; texto: string }[] = [
  { clave: "portada", titulo: "Portada", texto: "Una página de presentación con el nombre del alumno y el mensaje del período." },
  { clave: "fotos", titulo: "Fotos de los ejercicios", texto: "Sólo aparecen en los ejercicios que tienen una foto cargada." },
  { clave: "qr", titulo: "Código QR al video", texto: "Para ver el video del ejercicio escaneándolo con el celular." },
  { clave: "anotar", titulo: "Espacios para anotar", texto: "Casilleros para escribir kilos y repeticiones, y un registro al final de cada día." },
];

const CLAVE_MATERIALES = (alumnoId: string) => `exportar-materiales:${alumnoId}`;

function leerMateriales(alumnoId: string): string {
  try {
    return window.localStorage.getItem(CLAVE_MATERIALES(alumnoId)) ?? "";
  } catch {
    return "";
  }
}

function guardarMateriales(alumnoId: string, texto: string): void {
  try {
    if (texto.trim()) window.localStorage.setItem(CLAVE_MATERIALES(alumnoId), texto);
    else window.localStorage.removeItem(CLAVE_MATERIALES(alumnoId));
  } catch {
    /* sin almacenamiento (ventana privada): sólo no se recuerda */
  }
}

function Interruptor({ activo, onCambio, titulo, texto }: { activo: boolean; onCambio: () => void; titulo: string; texto: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={activo}
      onClick={onCambio}
      className="flex w-full items-start gap-3 rounded-lg bg-surface-high p-3 text-left transition-colors hover:bg-surface-high/80"
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${activo ? "bg-blue" : "bg-night"}`}
      >
        <span className={`h-5 w-5 rounded-full bg-ink transition-transform ${activo ? "translate-x-5" : "translate-x-0"}`} />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-ink">{titulo}</span>
        <span className="block text-xs text-muted">{texto}</span>
      </span>
    </button>
  );
}

export function ExportarPdf({
  alumnoId,
  dias,
  diaActualId,
  periodoArchivadoId,
  numeroPeriodo,
  deshabilitado,
  motivo,
}: {
  alumnoId: string;
  /** Los días del período que se está mirando. */
  dias: DiaAdmin[];
  diaActualId: string | null;
  /** null = período vigente. */
  periodoArchivadoId: string | null;
  numeroPeriodo: number | null;
  deshabilitado: boolean;
  motivo?: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [vista, setVista] = useState<"config" | "previa">("config");
  const [alcance, setAlcance] = useState<Alcance>("semana");
  const [semana, setSemana] = useState<number | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [estilo, setEstilo] = useState<Estilo>("lectura-facil");
  // Sólo lo que el admin tocó: el resto sigue los valores por defecto del estilo y la cantidad de días.
  const [cambios, setCambios] = useState<Partial<Omit<OpcionesExport, "estilo">>>({});
  const [materiales, setMateriales] = useState("");
  const [trabajando, setTrabajando] = useState<"previa" | "descarga" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cache, setCache] = useState<{ clave: string; pdf: PdfGenerado } | null>(null);
  const aborto = useRef<AbortController | null>(null);
  const botonCerrar = useRef<HTMLButtonElement>(null);

  const semanas = useMemo(() => semanasDe(dias), [dias]);
  const diaIds = useMemo(
    () => diasParaExportar({ alcance, dias, diaActualId, semana, marcados }),
    [alcance, dias, diaActualId, semana, marcados],
  );
  const opciones: OpcionesExport = useMemo(
    () => ({ ...opcionesPorDefecto(estilo, diaIds.length), ...cambios, estilo }),
    [estilo, diaIds.length, cambios],
  );
  const pedido: PedidoExport = { alumnoId, periodoArchivadoId, diaIds, alcance, opciones, materiales };
  const clave = JSON.stringify(pedido);

  function abrir() {
    // Cada vez que se abre arranca en lo que el admin está mirando.
    setSemana(semanaInicial(dias, diaActualId));
    setAlcance(diaActualId ? "dia" : "semana");
    setMarcados(new Set());
    setCambios({});
    // Los materiales de un alumno suelen repetirse de una exportación a la siguiente: se recuerdan en este navegador.
    setMateriales(leerMateriales(alumnoId));
    setError(null);
    setVista("config");
    setAbierto(true);
  }

  function cerrar() {
    aborto.current?.abort();
    setTrabajando(null);
    setAbierto(false);
  }

  useEffect(() => {
    if (!abierto) return;
    botonCerrar.current?.focus();
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && cerrar();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto]);

  async function obtener(para: "previa" | "descarga"): Promise<PdfGenerado | null> {
    setError(null);
    if (cache?.clave === clave) return cache.pdf;
    setTrabajando(para);
    aborto.current?.abort();
    aborto.current = new AbortController();
    try {
      const pdf = await pedirPdf(pedido, aborto.current.signal);
      setCache({ clave, pdf });
      return pdf;
    } catch (e) {
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        setError(e instanceof Error ? e.message : "No pudimos generar el PDF.");
      }
      return null;
    } finally {
      setTrabajando(null);
    }
  }

  async function verPrevia() {
    if (await obtener("previa")) setVista("previa");
  }
  async function descargar() {
    const pdf = await obtener("descarga");
    if (pdf) descargarBlob(pdf.blob, pdf.nombre);
  }

  const sinDias = diaIds.length === 0;
  const ocupado = trabajando !== null;
  const etiquetaPeriodo = numeroPeriodo !== null ? `Período ${numeroPeriodo} (archivado)` : "Período actual";

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        disabled={deshabilitado || dias.length === 0}
        title={deshabilitado ? motivo : dias.length === 0 ? "Todavía no hay días para exportar." : undefined}
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
      >
        <FileDown className="h-3.5 w-3.5" />
        Exportar PDF
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Exportar rutina a PDF"
          className="fixed inset-0 z-[70] flex items-end justify-center bg-night/90 sm:items-center sm:p-4"
          onClick={cerrar}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative flex max-h-[92vh] w-full flex-col rounded-t-2xl bg-surface sm:max-h-[88vh] sm:w-[min(94vw,40rem)] sm:rounded-2xl"
          >
            <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3 pt-5">
              <div className="min-w-0">
                <p className="text-[0.65rem] font-bold uppercase tracking-[0.18em] text-blue-light">{etiquetaPeriodo}</p>
                <h2 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">
                  {vista === "previa" ? "Vista previa" : "Exportar a PDF"}
                </h2>
              </div>
              <button
                ref={botonCerrar}
                type="button"
                onClick={cerrar}
                aria-label="Cerrar"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink transition-colors hover:text-blue-light"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto scroll-blue px-5 pb-4">
              {vista === "previa" && cache?.clave === clave ? (
                <VistaPreviaPdf blob={cache.pdf.blob} />
              ) : (
                <div className="flex flex-col gap-6">
                  <section aria-labelledby="exp-que" className="flex flex-col gap-3">
                    <h3 id="exp-que" className="text-sm font-bold text-ink">
                      ¿Qué querés exportar?
                    </h3>
                    <div role="radiogroup" aria-labelledby="exp-que" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {ALCANCES.map((a) => {
                        const bloqueado = a.valor === "dia" && !diaActualId;
                        return (
                          <button
                            key={a.valor}
                            type="button"
                            role="radio"
                            aria-checked={alcance === a.valor}
                            disabled={bloqueado}
                            onClick={() => setAlcance(a.valor)}
                            className={`rounded-lg px-3 py-2.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                              alcance === a.valor ? "bg-blue text-ink" : "bg-surface-high text-body hover:text-ink"
                            }`}
                          >
                            {a.etiqueta}
                          </button>
                        );
                      })}
                    </div>

                    {alcance === "dia" && (
                      <p className="rounded-lg bg-surface-high px-3 py-2.5 text-sm text-body">
                        {(() => {
                          const d = dias.find((x) => x.id === diaActualId);
                          return d ? (
                            <>
                              Semana {d.numeroSemana} · Día {d.numeroDia}
                              {d.nombre ? <span className="text-muted"> — {d.nombre}</span> : null}
                            </>
                          ) : (
                            "Abrí un día en la ficha para exportarlo."
                          );
                        })()}
                      </p>
                    )}

                    {alcance === "semana" && (
                      <label className="flex items-center gap-3 text-sm text-body">
                        Semana
                        <select
                          value={semana ?? ""}
                          onChange={(e) => setSemana(Number(e.target.value))}
                          className="rounded-lg bg-surface-high px-3 py-2 text-ink"
                        >
                          {semanas.map((s) => (
                            <option key={s} value={s}>
                              Semana {s}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {alcance === "personalizado" && (
                      <div className="flex max-h-56 flex-col gap-3 overflow-y-auto rounded-lg bg-surface-high p-3 scroll-blue">
                        {semanas.map((s) => {
                          const delaSemana = dias.filter((d) => d.numeroSemana === s);
                          const todos = delaSemana.every((d) => marcados.has(d.id));
                          return (
                            <fieldset key={s} className="flex flex-col gap-1.5">
                              <label className="flex items-center gap-2 text-sm font-bold text-ink">
                                <input
                                  type="checkbox"
                                  checked={todos}
                                  onChange={() => setMarcados(alternarSemana(dias, s, marcados))}
                                  className="h-4 w-4 accent-[#c91725]"
                                />
                                Semana {s} completa
                              </label>
                              <div className="flex flex-wrap gap-x-4 gap-y-1.5 pl-6">
                                {delaSemana.map((d) => (
                                  <label key={d.id} className="flex items-center gap-1.5 text-sm text-body">
                                    <input
                                      type="checkbox"
                                      checked={marcados.has(d.id)}
                                      onChange={() => {
                                        const n = new Set(marcados);
                                        if (n.has(d.id)) n.delete(d.id);
                                        else n.add(d.id);
                                        setMarcados(n);
                                      }}
                                      className="h-4 w-4 accent-[#c91725]"
                                    />
                                    Día {d.numeroDia}
                                  </label>
                                ))}
                              </div>
                            </fieldset>
                          );
                        })}
                      </div>
                    )}

                    <p className="text-xs text-muted" aria-live="polite">
                      {sinDias
                        ? "Elegí al menos un día."
                        : `${diaIds.length} ${diaIds.length === 1 ? "día seleccionado" : "días seleccionados"}.`}
                    </p>
                  </section>

                  <section aria-labelledby="exp-estilo" className="flex flex-col gap-3">
                    <h3 id="exp-estilo" className="text-sm font-bold text-ink">
                      Estilo
                    </h3>
                    <div role="radiogroup" aria-labelledby="exp-estilo" className="grid gap-2 sm:grid-cols-2">
                      {ESTILOS.map((e) => (
                        <button
                          key={e.valor}
                          type="button"
                          role="radio"
                          aria-checked={estilo === e.valor}
                          onClick={() => setEstilo(e.valor)}
                          className={`flex flex-col gap-1 rounded-lg border-2 p-3 text-left transition-colors ${
                            estilo === e.valor ? "border-blue-light bg-surface-high" : "border-transparent bg-surface-high/60 hover:bg-surface-high"
                          }`}
                        >
                          <span className={`font-display uppercase leading-none tracking-wide text-ink ${e.valor === "lectura-facil" ? "text-3xl" : "text-xl"}`}>
                            {e.titulo}
                          </span>
                          <span className="text-xs text-muted">{e.texto}</span>
                        </button>
                      ))}
                    </div>
                  </section>

                  <section aria-labelledby="exp-opc" className="flex flex-col gap-2">
                    <h3 id="exp-opc" className="text-sm font-bold text-ink">
                      Qué incluir
                    </h3>
                    {OPCIONES.map((o) => (
                      <Interruptor
                        key={o.clave}
                        activo={opciones[o.clave]}
                        onCambio={() => setCambios((c) => ({ ...c, [o.clave]: !opciones[o.clave] }))}
                        titulo={o.titulo}
                        texto={o.texto}
                      />
                    ))}
                  </section>

                  <section aria-labelledby="exp-mat" className="flex flex-col gap-2">
                    <h3 id="exp-mat" className="text-sm font-bold text-ink">
                      Materiales que se necesitan
                    </h3>
                    <p className="text-xs text-muted">
                      Opcional. Escribí uno por renglón y aparecen como una lista para tildar antes del primer día. No se guarda en la rutina del alumno.
                    </p>
                    <textarea
                      value={materiales}
                      onChange={(e) => {
                        setMateriales(e.target.value);
                        guardarMateriales(alumnoId, e.target.value);
                      }}
                      maxLength={MAX_TEXTO_MATERIALES}
                      rows={5}
                      placeholder={"Colchoneta\nMancuernas de 2 a 5 kg\nBanda elástica\nSilla sin apoyabrazos"}
                      aria-labelledby="exp-mat"
                      className="w-full resize-y rounded-lg bg-surface-high px-3 py-2.5 text-sm text-ink placeholder:text-muted/70"
                    />
                  </section>
                </div>
              )}
            </div>

            {error && (
              <p role="alert" className="mx-5 mb-2 flex items-start gap-2 rounded-lg bg-danger/10 px-3 py-2 text-sm text-danger">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                {error}
              </p>
            )}

            <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-surface-high px-5 py-4">
              {vista === "previa" ? (
                <button
                  type="button"
                  onClick={() => setVista("config")}
                  className="mr-auto flex items-center gap-1.5 rounded-full border border-surface-high px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-body transition-colors hover:border-blue-light hover:text-blue-light"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Cambiar opciones
                </button>
              ) : (
                <button
                  type="button"
                  onClick={verPrevia}
                  disabled={sinDias || ocupado}
                  className="flex items-center gap-1.5 rounded-full border border-blue-light px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-blue-light transition-colors hover:bg-blue-light/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {trabajando === "previa" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                  {trabajando === "previa" ? "Preparando…" : "Vista previa"}
                </button>
              )}
              <button
                type="button"
                onClick={descargar}
                disabled={sinDias || ocupado}
                className="glow-blue flex items-center gap-1.5 rounded-full bg-blue px-5 py-2.5 text-xs font-bold uppercase tracking-wide text-ink transition-transform hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:translate-y-0"
              >
                {trabajando === "descarga" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                {trabajando === "descarga" ? "Generando…" : "Descargar PDF"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
