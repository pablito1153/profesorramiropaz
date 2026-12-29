"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, AlertTriangle, CalendarPlus, Check, Loader2, Minus, Plus, X } from "lucide-react";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { fechaCorta, fechaCortaConAnio, fechaFinDesdeSemanas, fechaISO, hoyArgentina } from "@/lib/fecha";
import { esMontoAtipico } from "@/lib/finanzas-montos";
import type { Modalidad } from "@/lib/finanzas-modalidad";
import { formatearPesos } from "@/lib/formato";
import type { DatosDeRenovacion } from "@/lib/periodos";
import { inicioDeRenovacion, MAX_SEMANAS_A_SUMAR, mesDeLaCuota, mesMasRepetido, sumarDias } from "@/lib/renovacion";
import { crearNuevoPeriodoAction, listarDatosDeRenovacionAction, sumarSemanasAction } from "./actions";
import { ElegirMes, ElegirRutina, Segmentos, type Rutina } from "./OpcionesRenovacion";
import { ESTADO_INFO, type Alumno } from "./tipos";

/** Las semanas que se proponen si el alumno nunca tuvo un período. */
const SEMANAS_POR_DEFECTO = 4;

const CAMPO =
  "hover-field w-full rounded-md bg-surface px-2 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light disabled:opacity-60";

/**
 * La lista de alumnos con casillas. Respeta el filtro, la lista propia y la
 * búsqueda que estén puestos arriba, pero lo elegido no se pierde al
 * cambiarlos: se puede ir sumando gente de a poco.
 */
export function ElegirParaRenovar({
  visibles,
  modalidades,
  elegidos,
  onCambiar,
  onRenovar,
  onSalir,
}: {
  visibles: Alumno[];
  modalidades: Record<string, Modalidad>;
  elegidos: Set<string>;
  onCambiar: (elegidos: Set<string>) => void;
  onRenovar: () => void;
  onSalir: () => void;
}) {
  const presenciales = visibles.filter((a) => modalidades[a.id] === "presencial");
  const todosElegidos = visibles.length > 0 && visibles.every((a) => elegidos.has(a.id));

  function sumar(alumnos: Alumno[]) {
    onCambiar(new Set([...elegidos, ...alumnos.map((a) => a.id)]));
  }
  function alternar(id: string) {
    const nuevo = new Set(elegidos);
    if (!nuevo.delete(id)) nuevo.add(id);
    onCambiar(nuevo);
  }

  const boton =
    "rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold text-body transition-colors hover:border-blue-light hover:text-ink disabled:opacity-40";

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={boton} disabled={todosElegidos || visibles.length === 0} onClick={() => sumar(visibles)}>
          Elegir todos ({visibles.length})
        </button>
        {presenciales.length > 0 && (
          <button type="button" className={boton} onClick={() => sumar(presenciales)}>
            Elegir presenciales ({presenciales.length})
          </button>
        )}
        {elegidos.size > 0 && (
          <button type="button" className="px-2 text-xs font-bold text-muted hover:text-ink" onClick={() => onCambiar(new Set())}>
            Ninguno
          </button>
        )}
      </div>

      {visibles.length === 0 ? (
        <p className="p-4 text-sm text-muted">No hay alumnos dados de alta en este filtro.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {visibles.map((a) => {
            const elegido = elegidos.has(a.id);
            const estado = ESTADO_INFO[a.estadoPeriodo];
            return (
              <li key={a.id}>
                <label
                  className={`flex cursor-pointer items-center gap-3 rounded-md px-3 py-2.5 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue-light ${
                    elegido ? "bg-blue/15 ring-1 ring-blue-light/40" : "bg-surface-high hover:bg-surface-high/70"
                  }`}
                >
                  <input type="checkbox" checked={elegido} onChange={() => alternar(a.id)} className="sr-only" />
                  <span
                    aria-hidden="true"
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded ${
                      elegido ? "bg-blue text-ink" : "ring-1 ring-muted/60"
                    }`}
                  >
                    {elegido && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-bold text-ink">{a.nombre}</span>
                    <span className="text-xs text-muted">
                      {a.periodoFin ? `Vence el ${fechaCorta(a.periodoFin)}` : "Sin período"}
                      {modalidades[a.id] === "presencial" && " · Presencial"}
                      {modalidades[a.id] === "online" && " · Online"}
                    </span>
                  </span>
                  <span className={`shrink-0 rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${estado.className}`}>
                    {estado.label}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      )}

      {/* Pegada abajo mientras se recorre la lista; en el celular queda por encima de la navegación. */}
      <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex items-center gap-3 rounded-lg border border-surface-high bg-night/95 p-3 shadow-xl shadow-night/60 lg:bottom-4">
        <span aria-live="polite" className="min-w-0 flex-1 text-sm font-bold text-ink">
          {elegidos.size === 0 ? "Elegí a quiénes renovar" : elegidos.size === 1 ? "1 elegido" : `${elegidos.size} elegidos`}
        </span>
        <button type="button" onClick={onSalir} className="px-2 py-2 text-sm font-bold text-muted hover:text-ink">
          Cancelar
        </button>
        <button
          type="button"
          onClick={onRenovar}
          disabled={elegidos.size === 0}
          className="flex items-center gap-2 rounded-full bg-blue px-5 py-2.5 text-sm font-extrabold text-ink transition-opacity disabled:opacity-40"
        >
          <CalendarPlus className="h-4 w-4" />
          Renovar
        </button>
      </div>
    </div>
  );
}

type Modo = "todo" | "semanas";
type Arranque = "vencimiento" | "hoy";
type Cambios = { inicio?: string; semanas?: string; monto?: string };
type Progreso = { estado: "haciendo" } | { estado: "listo"; aviso?: string } | { estado: "error"; error: string };

/** Lo que se va a hacer con un alumno, ya resuelto (lo propuesto más lo que se corrigió a mano). */
type Fila = {
  alumno: Alumno;
  inicio: string;
  semanas: string;
  monto: string;
  fin: string | null;
  /** Por qué no se puede renovar todavía; null = está todo bien. */
  falta: string | null;
  /** Lo que conviene saber antes de confirmar. */
  avisos: string[];
  sinAccesoHasta: string | null;
};

/**
 * La revisión y la ejecución: qué hacer, con qué fechas y montos, y después el
 * resultado de cada uno. Van de a uno a propósito: si uno falla, los demás
 * siguen, y se puede reintentar sólo ese (el servidor frena si el período ya
 * cambió, así que reintentar nunca renueva dos veces).
 */
export function HojaRenovar({
  alumnos,
  onQuitar,
  onCerrar,
  onHecho,
}: {
  alumnos: Alumno[];
  onQuitar: (id: string) => void;
  /** Sin haber hecho nada: vuelve a la selección. */
  onCerrar: () => void;
  /** Se renovó al menos a uno: hay que volver a pedir la lista. */
  onHecho: () => void;
}) {
  const [hoy] = useState(() => fechaISO(hoyArgentina()));
  const [modo, setModo] = useState<Modo>("todo");
  const [semanasASumar, setSemanasASumar] = useState(1);
  const [rutina, setRutina] = useState<Rutina>("repetir");
  const [arranque, setArranque] = useState<Arranque>("vencimiento");
  const [pagada, setPagada] = useState<"pendiente" | "pagado">("pendiente");
  const [mesElegido, setMesElegido] = useState<string | null>(null);
  const [cambios, setCambios] = useState<Record<string, Cambios>>({});
  /** null = cargando; "error" = no se pudieron leer cuotas y rutinas. */
  const [datos, setDatos] = useState<Record<string, DatosDeRenovacion> | "error" | null>(null);
  const [progreso, setProgreso] = useState<Record<string, Progreso>>({});
  const [corriendo, setCorriendo] = useState(false);
  const cerrarRef = useRef<HTMLButtonElement>(null);

  const [ids] = useState(() => alumnos.map((a) => a.id));
  useEffect(() => {
    let vigente = true;
    listarDatosDeRenovacionAction(ids).then(
      (d) => vigente && setDatos(d ?? "error"),
      () => vigente && setDatos("error"),
    );
    cerrarRef.current?.focus();
    return () => {
      vigente = false;
    };
  }, [ids]);

  const hechos = Object.values(progreso).filter((p) => p.estado === "listo").length;
  const fallidos = Object.values(progreso).filter((p) => p.estado === "error").length;
  const empezado = Object.keys(progreso).length > 0;
  const terminado = empezado && !corriendo;

  function cerrar() {
    if (corriendo) return;
    if (hechos > 0) onHecho();
    else onCerrar();
  }

  // Escape cierra; y si está a mitad de camino, el navegador avisa antes de irse.
  useEffect(() => {
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") cerrar();
    }
    function alIrse(e: BeforeUnloadEvent) {
      if (corriendo) e.preventDefault();
    }
    window.addEventListener("keydown", alTeclear);
    window.addEventListener("beforeunload", alIrse);
    return () => {
      window.removeEventListener("keydown", alTeclear);
      window.removeEventListener("beforeunload", alIrse);
    };
  });

  const filas: Fila[] = alumnos.map((alumno) => {
    const dato = datos && datos !== "error" ? datos[alumno.id] : undefined;
    const cambio = cambios[alumno.id] ?? {};

    if (modo === "semanas") {
      const sirve = alumno.periodoFin && alumno.cantidadSemanas;
      const fin = sirve ? sumarDias(alumno.periodoFin!, semanasASumar * 7) : null;
      return {
        alumno,
        inicio: alumno.periodoInicio ?? "",
        semanas: "",
        monto: "",
        fin,
        falta: sirve ? null : "No tiene un período para estirar: renovalo entero.",
        avisos: fin && fin < hoy ? ["Va a seguir vencido: sumale más semanas o renovalo entero."] : [],
        sinAccesoHasta: null,
      };
    }

    const sugerido = inicioDeRenovacion(alumno.periodoFin, hoy);
    const inicio = cambio.inicio ?? (arranque === "hoy" && sugerido > hoy ? hoy : sugerido);
    const semanas = cambio.semanas ?? String(alumno.cantidadSemanas ?? SEMANAS_POR_DEFECTO);
    const monto = cambio.monto ?? (dato?.monto != null ? String(dato.monto) : "");
    const cantidad = Number(semanas);
    const montoNumero = monto.trim() === "" ? null : Number(monto);

    let falta: string | null = null;
    if (!inicio) falta = "Falta la fecha de inicio.";
    else if (!Number.isInteger(cantidad) || cantidad <= 0) falta = "Faltan las semanas.";
    else if (montoNumero !== null && (!Number.isInteger(montoNumero) || montoNumero < 0)) falta = "El monto no es válido.";
    else if (pagada === "pagado" && !(montoNumero !== null && montoNumero > 0)) falta = "Para marcarla pagada falta el monto.";

    const avisos: string[] = [];
    if (dato && dato.diasPendientes > 0) {
      avisos.push(
        dato.diasPendientes === 1
          ? "Le queda 1 día sin hacer: pasa al historial."
          : `Le quedan ${dato.diasPendientes} días sin hacer: pasan al historial.`,
      );
    }
    if (dato && rutina === "repetir" && !dato.tieneRutina) avisos.push("No tiene rutina para repetir: arranca vacío.");
    if (dato && montoNumero !== null && esMontoAtipico(montoNumero, dato.monto)) {
      avisos.push(`El monto es muy distinto a su última cuota (${formatearPesos(dato.monto)}).`);
    }
    return {
      alumno,
      inicio,
      semanas,
      monto,
      fin: falta === null || (inicio && cantidad > 0) ? fechaFinDesdeSemanas(inicio, cantidad) : null,
      falta,
      avisos,
      // Los de control no usan la app: no pierden nada.
      sinAccesoHasta: inicio > hoy && !alumno.esControl ? inicio : null,
    };
  });

  const mesSugerido =
    mesMasRepetido(filas.filter((f) => f.inicio && Number(f.semanas) > 0).map((f) => mesDeLaCuota(f.inicio, Number(f.semanas)))) ??
    hoy.slice(0, 7);
  const mes = mesElegido ?? mesSugerido;

  const porHacer = filas.filter((f) => progreso[f.alumno.id]?.estado !== "listo");
  const conFalta = porHacer.filter((f) => f.falta);
  const listas = porHacer.filter((f) => !f.falta);
  const sinAcceso = modo === "todo" ? porHacer.filter((f) => f.sinAccesoHasta).length : 0;
  const cargando = modo === "todo" && datos === null;

  function cambiar(id: string, cambio: Cambios) {
    setCambios((prev) => ({ ...prev, [id]: { ...prev[id], ...cambio } }));
  }

  async function renovar() {
    setCorriendo(true);
    for (const fila of listas) {
      const { id, periodoFin } = fila.alumno;
      setProgreso((prev) => ({ ...prev, [id]: { estado: "haciendo" } }));
      let resultado: Progreso;
      try {
        let res;
        if (modo === "semanas") {
          res = await sumarSemanasAction(id, semanasASumar, periodoFin!);
        } else {
          const datosForm = new FormData();
          datosForm.set("alumnoId", id);
          datosForm.set("periodoInicio", fila.inicio);
          datosForm.set("cantidadSemanas", fila.semanas);
          datosForm.set("montoMensualidad", fila.monto);
          datosForm.set("estadoPago", pagada);
          datosForm.set("mesCuota", mes);
          datosForm.set("repetirRutina", rutina === "repetir" ? "1" : "0");
          datosForm.set("finEsperado", periodoFin ?? "");
          res = await crearNuevoPeriodoAction(undefined, datosForm);
        }
        resultado = res?.ok
          ? { estado: "listo", aviso: "aviso" in res ? res.aviso : undefined }
          : { estado: "error", error: res?.error ?? "No se pudo renovar." };
      } catch {
        resultado = { estado: "error", error: "Se cortó la conexión. Reintentá: si ya se había renovado, te va a avisar." };
      }
      setProgreso((prev) => ({ ...prev, [id]: resultado }));
    }
    setCorriendo(false);
  }

  const cuantos = (n: number) => `${n} ${n === 1 ? "alumno" : "alumnos"}`;

  return (
    <PortalCuerpo>
      <div className="fixed inset-0 z-[80] flex items-end justify-center bg-night/85 sm:items-center sm:p-4" onClick={cerrar}>
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-renovar"
          onClick={(e) => e.stopPropagation()}
          className="flex max-h-[94dvh] w-full max-w-3xl flex-col rounded-t-xl bg-surface-high sm:rounded-xl"
        >
          <header className="flex items-center justify-between gap-3 px-4 pt-4 sm:px-6">
            <h2 id="titulo-renovar" className="font-display text-3xl uppercase leading-none tracking-tight text-ink">
              Renovar {cuantos(alumnos.length)}
            </h2>
            <button
              ref={cerrarRef}
              type="button"
              onClick={cerrar}
              disabled={corriendo}
              aria-label="Cerrar"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink hover:text-blue-light disabled:opacity-40"
            >
              <X className="h-4 w-4" />
            </button>
          </header>

          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 py-4 sm:px-6">
            {!empezado && (
              <>
                <Segmentos
                  etiqueta="Qué querés hacer"
                  valor={modo}
                  onCambiar={setModo}
                  opciones={[
                    { valor: "todo", texto: "Renovar todo" },
                    { valor: "semanas", texto: "Sumar semanas" },
                  ]}
                />

                {modo === "semanas" ? (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        aria-label="Una semana menos"
                        disabled={semanasASumar <= 1}
                        onClick={() => setSemanasASumar((n) => n - 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span aria-live="polite" className="min-w-24 text-center font-extrabold text-ink">
                        {semanasASumar} {semanasASumar === 1 ? "semana" : "semanas"}
                      </span>
                      <button
                        type="button"
                        aria-label="Una semana más"
                        disabled={semanasASumar >= MAX_SEMANAS_A_SUMAR}
                        onClick={() => setSemanasASumar((n) => n + 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-surface text-ink disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="min-w-52 flex-1 text-xs text-muted">
                      Les corre el vencimiento y agrega las semanas vacías al final. No toca su rutina ni les crea otra cuota.
                    </p>
                  </div>
                ) : (
                  <div className="grid gap-4 sm:grid-cols-2">
                    <ElegirRutina valor={rutina} onCambiar={setRutina} />
                    <div className="flex flex-col gap-1">
                      <Segmentos
                        etiqueta="Cuándo arranca"
                        valor={arranque}
                        onCambiar={(v) => {
                          setArranque(v);
                          // Elegir para todos pisa las fechas corregidas a mano.
                          setCambios((prev) =>
                            Object.fromEntries(Object.entries(prev).map(([id, c]) => [id, { semanas: c.semanas, monto: c.monto }])),
                          );
                        }}
                        opciones={[
                          { valor: "vencimiento", texto: "Al terminar el actual" },
                          { valor: "hoy", texto: "Hoy" },
                        ]}
                      />
                      <span className="text-xs text-muted">Abajo podés cambiar la fecha de cada uno.</span>
                    </div>
                    <Segmentos
                      etiqueta="Cuota"
                      valor={pagada}
                      onCambiar={setPagada}
                      opciones={[
                        { valor: "pendiente", texto: "Pendiente" },
                        { valor: "pagado", texto: "Pagada" },
                      ]}
                    />
                    {pagada === "pagado" && <ElegirMes hoy={hoy} sugerido={mesSugerido} valor={mes} onCambiar={setMesElegido} />}
                  </div>
                )}

                {sinAcceso > 0 && (
                  <div className="flex items-start gap-2.5 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-500">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div className="flex flex-col items-start gap-1.5">
                      <p>
                        {sinAcceso === 1 ? "1 alumno no va" : `${sinAcceso} alumnos no van`} a ver la rutina ni poder escribirte hasta que
                        arranque el período nuevo, porque el actual se cierra ahora.
                      </p>
                      {arranque !== "hoy" && (
                        <button type="button" onClick={() => setArranque("hoy")} className="font-extrabold underline underline-offset-2">
                          Que arranquen hoy
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {modo === "todo" && datos === "error" && (
                  <p className="flex items-start gap-2 text-sm text-danger">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    No se pudieron leer las últimas cuotas. Podés cargar los montos a mano, o cerrar y volver a entrar.
                  </p>
                )}
              </>
            )}

            {empezado && (
              <p aria-live="polite" className="text-sm font-bold text-ink">
                {corriendo
                  ? `Renovando… ${hechos + fallidos} de ${alumnos.length}. No cierres la página.`
                  : `${hechos === 1 ? "1 renovado" : `${hechos} renovados`}${fallidos > 0 ? ` · ${fallidos} con problemas` : ""}.`}
              </p>
            )}

            <ul className="flex flex-col gap-2">
              {filas.map((f) => (
                <FilaRenovar
                  key={f.alumno.id}
                  fila={f}
                  modo={modo}
                  cargando={cargando}
                  progreso={progreso[f.alumno.id] ?? null}
                  bloqueada={empezado}
                  onCambiar={(c) => cambiar(f.alumno.id, c)}
                  onQuitar={alumnos.length > 1 ? () => onQuitar(f.alumno.id) : null}
                />
              ))}
            </ul>
          </div>

          <footer className="flex flex-col gap-2 border-t border-ink/10 px-4 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-3 sm:px-6">
            {!empezado && conFalta.length > 0 && (
              <p className="text-xs text-amber-500">
                {conFalta.length === 1 ? "A 1 le falta un dato" : `A ${conFalta.length} les falta un dato`} y no se{" "}
                {conFalta.length === 1 ? "va" : "van"} a renovar.
              </p>
            )}
            <div className="flex gap-3">
              {terminado ? (
                <>
                  {fallidos > 0 && listas.length > 0 && (
                    <button
                      type="button"
                      onClick={renovar}
                      className="flex-1 rounded-full border border-surface py-3 font-bold text-body hover:border-blue-light hover:text-ink"
                    >
                      Reintentar {listas.length}
                    </button>
                  )}
                  <button type="button" onClick={cerrar} className="flex-1 rounded-full bg-blue py-3 font-extrabold text-ink">
                    Listo
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={renovar}
                  disabled={corriendo || cargando || listas.length === 0}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-3 font-extrabold text-ink transition-opacity disabled:opacity-50"
                >
                  {(corriendo || cargando) && <Loader2 className="h-4 w-4 animate-spin" />}
                  {modo === "semanas"
                    ? `Sumar ${semanasASumar} ${semanasASumar === 1 ? "semana" : "semanas"} a ${cuantos(listas.length)}`
                    : `Renovar ${cuantos(listas.length)}`}
                </button>
              )}
            </div>
          </footer>
        </div>
      </div>
    </PortalCuerpo>
  );
}

function FilaRenovar({
  fila,
  modo,
  cargando,
  progreso,
  bloqueada,
  onCambiar,
  onQuitar,
}: {
  fila: Fila;
  modo: Modo;
  cargando: boolean;
  progreso: Progreso | null;
  bloqueada: boolean;
  onCambiar: (cambios: Cambios) => void;
  onQuitar: (() => void) | null;
}) {
  const { alumno, fin } = fila;
  return (
    <li className="flex flex-col gap-2 rounded-md bg-surface/60 p-3 ring-1 ring-ink/5">
      <div className="flex items-start gap-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-bold text-ink">{alumno.nombre}</span>
          <span className="text-xs text-muted">
            {alumno.periodoFin ? `Vence ${fechaCorta(alumno.periodoFin)}` : "Sin período"}
            {fin && (
              <>
                {" → "}
                <span className="font-bold text-body">nuevo vencimiento {fechaCortaConAnio(fin)}</span>
              </>
            )}
          </span>
        </div>
        {progreso?.estado === "haciendo" && <Loader2 aria-label="Renovando" className="h-5 w-5 animate-spin text-blue-light" />}
        {progreso?.estado === "listo" && (
          <span className="flex items-center gap-1 text-xs font-bold text-emerald-500">
            <Check className="h-4 w-4" /> Listo
          </span>
        )}
        {!bloqueada && onQuitar && (
          <button
            type="button"
            onClick={onQuitar}
            aria-label={`Sacar a ${alumno.nombre}`}
            title="Sacar de esta tanda"
            className="-mr-1 -mt-1 flex h-8 w-8 items-center justify-center rounded-full text-muted hover:text-danger"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {modo === "todo" && !bloqueada && (
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.8fr)_minmax(0,1.2fr)] gap-2">
          <label className="flex flex-col gap-1 text-xs text-muted">
            Arranca
            <input type="date" value={fila.inicio} onChange={(e) => onCambiar({ inicio: e.target.value })} className={CAMPO} />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Semanas
            <input
              type="number"
              inputMode="numeric"
              min="1"
              value={fila.semanas}
              onChange={(e) => onCambiar({ semanas: e.target.value })}
              className={CAMPO}
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted">
            Cuota ($)
            <input
              type="number"
              inputMode="numeric"
              min="0"
              value={fila.monto}
              disabled={cargando}
              placeholder={cargando ? "Buscando…" : "Sin monto"}
              onChange={(e) => onCambiar({ monto: e.target.value })}
              className={CAMPO}
            />
          </label>
        </div>
      )}

      {!bloqueada && fila.falta && <p className="text-xs font-bold text-amber-500">{fila.falta}</p>}
      {!bloqueada && fila.avisos.map((a) => <p key={a} className="text-xs text-amber-500">{a}</p>)}
      {progreso?.estado === "error" && (
        <p className="flex items-start gap-1.5 text-xs text-danger">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {progreso.error}
        </p>
      )}
      {progreso?.estado === "listo" && progreso.aviso && <p className="text-xs text-amber-500">{progreso.aviso}</p>}
      {bloqueada && !progreso && fila.falta && <p className="text-xs text-muted">No se renueva: {fila.falta}</p>}
    </li>
  );
}
