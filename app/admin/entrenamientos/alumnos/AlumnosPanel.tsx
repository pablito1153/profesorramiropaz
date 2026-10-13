"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, Loader2, Users, X } from "lucide-react";
import { diasDesde } from "@/lib/fecha";
import { normalizarTexto } from "@/lib/texto";
import {
  cambiarEstadoAlumnoAction,
  cambiarFijadoAction,
  guardarColorFijadoAction,
  guardarNotaFijadoAction,
  listarAlumnosAction,
  listarFijadosAction,
  listarUltimaActividadAction,
  reordenarFijadosAction,
} from "./actions";
import { FormAltaAlumno } from "./FormAltaAlumno";
import type { Admin } from "@/lib/admin-auth";
import type { Fijado } from "@/lib/alumnos-fijados";
import type { ColorNota } from "@/lib/nota-fijado";
import { FiltrosAlumnos } from "./FiltrosAlumnos";
import { TablaAlumnos } from "./TablaAlumnos";
import {
  FILTROS,
  ORDEN_INICIAL,
  pasaElFiltro,
  reordenarVisibles,
  separarFijados,
  type Alumno,
  type ColumnaOrden,
  type Filtro,
  type Orden,
} from "./tipos";

/**
 * Panel de alumnos. Acá vive el estado (lista, búsqueda, filtro y orden) y se
 * reparte a las tres piezas: alta, filtros y tabla.
 *
 * En desktop es tabla + panel de alta pegado al scroll; abajo de `lg` vuelve a
 * una columna con el alta arriba, que es la vista que ya existía en mobile.
 * Ver el spec 2026-08-12-panel-alumnos-desktop-design.md.
 */
export function AlumnosPanel({
  admins,
  adminActualId,
  filtroInicial = "todos",
}: {
  admins: Admin[];
  adminActualId: string;
  /** Viene de `?filtro=` en la URL: el Inicio del panel linkea directo a "Vence pronto", "Vencidos", etc. */
  filtroInicial?: Filtro;
}) {
  const [alumnos, setAlumnos] = useState<Alumno[] | null>(null);
  const [ultimaActividad, setUltimaActividad] = useState<Record<string, string>>({});
  const [busqueda, setBusqueda] = useState("");
  const [filtro, setFiltro] = useState<Filtro>(filtroInicial);
  const [orden, setOrden] = useState<Orden>(ORDEN_INICIAL);
  /** Ids de los alumnos que este admin fijó arriba, en su orden. */
  const [fijadosGuardados, setFijadosGuardados] = useState<Fijado[]>([]);
  const idsFijados = useMemo(() => fijadosGuardados.map((f) => f.alumnoId), [fijadosGuardados]);
  const notas = useMemo(
    () => Object.fromEntries(fijadosGuardados.map((f) => [f.alumnoId, f.nota])) as Record<string, string | null>,
    [fijadosGuardados],
  );
  const colores = useMemo(
    () => Object.fromEntries(fijadosGuardados.map((f) => [f.alumnoId, f.color])) as Record<string, ColorNota | null>,
    [fijadosGuardados],
  );
  /** El que se acaba de fijar: su nota arranca abierta para escribir el motivo. */
  const [notaAbiertaId, setNotaAbiertaId] = useState<string | null>(null);
  const [errorFijados, setErrorFijados] = useState<string | null>(null);

  const recargar = useCallback(() => {
    // En paralelo: son dos consultas independientes y la de actividad no tiene
    // por qué demorar la lista.
    listarAlumnosAction().then(setAlumnos);
    listarUltimaActividadAction().then(setUltimaActividad);
    listarFijadosAction().then(setFijadosGuardados);
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function cambiarEstado(id: string, activo: boolean) {
    await cambiarEstadoAlumnoAction(id, activo);
    recargar();
  }

  /** Fijar o desfijar se ve al toque; si el servidor lo rechaza, se vuelve a pedir la lista guardada. */
  async function fijar(id: string, fijado: boolean) {
    setErrorFijados(null);
    setNotaAbiertaId(fijado ? id : null);
    setFijadosGuardados((prev) => {
      const sin = prev.filter((f) => f.alumnoId !== id);
      return fijado ? [...sin, { alumnoId: id, nota: null, color: null }] : sin;
    });
    const res = await cambiarFijadoAction(id, fijado);
    if (!res?.ok) {
      setErrorFijados(res?.error ?? "No se pudo guardar.");
      listarFijadosAction().then(setFijadosGuardados);
    }
  }

  /** Llega el orden nuevo de los fijados visibles; los que esconde el filtro se quedan en su lugar. */
  async function reordenar(visiblesEnOrden: string[]) {
    setErrorFijados(null);
    const nuevo = reordenarVisibles(idsFijados, visiblesEnOrden);
    // Reordena sin perder la nota de cada uno (el servidor tampoco la pisa).
    setFijadosGuardados((prev) => nuevo.flatMap((id) => prev.filter((f) => f.alumnoId === id)));
    const res = await reordenarFijadosAction(nuevo);
    if (!res?.ok) {
      setErrorFijados(res?.error ?? "No se pudo guardar el orden.");
      listarFijadosAction().then(setFijadosGuardados);
    }
  }

  /** Guarda la nota al toque; devuelve el error para que el campo se reabra si el servidor la rechaza. */
  async function guardarNota(id: string, texto: string): Promise<string | null> {
    const anterior = fijadosGuardados;
    const limpio = texto.trim();
    setFijadosGuardados((prev) => prev.map((f) => (f.alumnoId === id ? { ...f, nota: limpio || null } : f)));
    const res = await guardarNotaFijadoAction(id, texto);
    if (res?.ok) return null;
    setFijadosGuardados(anterior);
    return res?.error ?? "No se pudo guardar la nota.";
  }

  /** El color se ve al toque; si el servidor lo rechaza, vuelve el anterior y avisa arriba de la lista. */
  async function guardarColor(id: string, color: ColorNota | null) {
    setErrorFijados(null);
    const anterior = fijadosGuardados;
    setFijadosGuardados((prev) => prev.map((f) => (f.alumnoId === id ? { ...f, color } : f)));
    const res = await guardarColorFijadoAction(id, color);
    if (res?.ok) return;
    setFijadosGuardados(anterior);
    setErrorFijados(res?.error ?? "No se pudo guardar el color.");
  }

  function ordenarPor(columna: ColumnaOrden) {
    // Volver a tocar la misma columna invierte; cambiar de columna arranca
    // ascendente, que es lo que se espera al ordenar por primera vez.
    setOrden((previo) => (previo.columna === columna ? { columna, asc: !previo.asc } : { columna, asc: true }));
  }

  const conteos = useMemo(() => {
    const lista = alumnos ?? [];
    return Object.fromEntries(
      FILTROS.map(({ valor }) => [valor, lista.filter((a) => pasaElFiltro(a, valor)).length]),
    ) as Record<Filtro, number>;
  }, [alumnos]);

  const visibles = useMemo(() => {
    const termino = normalizarTexto(busqueda.trim());
    const lista = (alumnos ?? [])
      .filter((a) => pasaElFiltro(a, filtro))
      .filter(
        (a) =>
          termino === "" ||
          normalizarTexto(a.nombre).includes(termino) ||
          normalizarTexto(a.email).includes(termino),
      );

    const signo = orden.asc ? 1 : -1;
    return [...lista].sort((a, b) => {
      if (orden.columna === "vencimiento") {
        // Sin período va siempre al fondo, mire para donde mire el orden: no
        // tiene fecha con la cual compararse y arriba sería sólo ruido.
        if (!a.periodoFin || !b.periodoFin) return !a.periodoFin && !b.periodoFin ? 0 : a.periodoFin ? -1 : 1;
        return signo * a.periodoFin.localeCompare(b.periodoFin);
      }
      if (orden.columna === "actividad") {
        // Igual criterio: el que nunca entrenó no compite por la punta.
        const diasA = ultimaActividad[a.id] ? diasDesde(ultimaActividad[a.id]) : null;
        const diasB = ultimaActividad[b.id] ? diasDesde(ultimaActividad[b.id]) : null;
        if (diasA === null || diasB === null) return diasA === diasB ? 0 : diasA === null ? 1 : -1;
        return signo * (diasA - diasB);
      }
      return signo * a.nombre.localeCompare(b.nombre);
    });
  }, [alumnos, ultimaActividad, busqueda, filtro, orden]);

  const { fijados, resto } = useMemo(() => separarFijados(visibles, idsFijados), [visibles, idsFijados]);

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
      {/* El alta va primero en el DOM para que en mobile quede arriba, como
          estaba; en desktop la grilla la manda a la segunda columna. */}
      <div id="nuevo-alumno" className="scroll-mt-8 lg:sticky lg:top-8 lg:order-2">
        <FormAltaAlumno onAlumnoCreado={recargar} admins={admins} adminActualId={adminActualId} />
      </div>

      <section className="flex flex-col gap-4 rounded-lg bg-surface p-5 lg:order-1">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <Users className="h-5 w-5 text-blue-light" />
          Alumnos
        </h2>

        {!alumnos ? (
          <div className="flex items-center justify-center gap-3 p-8 text-muted">
            <Loader2 className="h-5 w-5 animate-spin" />
            Cargando…
          </div>
        ) : alumnos.length === 0 ? (
          <p className="text-sm text-muted">Todavía no diste de alta a ningún alumno.</p>
        ) : (
          <>
            <FiltrosAlumnos
              busqueda={busqueda}
              onBuscar={setBusqueda}
              filtro={filtro}
              onFiltrar={setFiltro}
              conteos={conteos}
            />
            {errorFijados && (
              <div className="flex items-center justify-between gap-3 rounded-md border border-danger/40 bg-danger/10 px-3 py-2 text-sm text-danger">
                <span className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {errorFijados}
                </span>
                <button type="button" onClick={() => setErrorFijados(null)} aria-label="Cerrar aviso">
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}
            <TablaAlumnos
              fijados={fijados}
              resto={resto}
              ultimaActividad={ultimaActividad}
              notas={notas}
              colores={colores}
              notaAbiertaId={notaAbiertaId}
              onGuardarNota={guardarNota}
              onCambiarColor={guardarColor}
              orden={orden}
              onOrdenar={ordenarPor}
              onReordenar={reordenar}
              onCambiarEstado={cambiarEstado}
              onFijar={fijar}
            />
          </>
        )}
      </section>
    </div>
  );
}
