"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CalendarPlus, Loader2, Users, X } from "lucide-react";
import { diasDesde } from "@/lib/fecha";
import { normalizarTexto } from "@/lib/texto";
import {
  borrarListaAction,
  cambiarEstadoAlumnoAction,
  cambiarFijadoAction,
  cambiarMiembroListaAction,
  crearListaAction,
  eliminarAlumnoAction,
  guardarColorFijadoAction,
  guardarNotaFijadoAction,
  listarAlumnosAction,
  listarFijadosAction,
  listarListasAction,
  listarModalidadesAction,
  listarUltimaActividadAction,
  renombrarListaAction,
  reordenarFijadosAction,
} from "./actions";
import { FormAltaAlumno } from "./FormAltaAlumno";
import { useConfirm } from "@/components/useConfirm";
import type { Admin } from "@/lib/admin-auth";
import type { Fijado } from "@/lib/alumnos-fijados";
import type { ListaAlumnos } from "@/lib/listas-alumnos";
import type { Modalidad } from "@/lib/finanzas-modalidad";
import { normalizarNombreLista } from "@/lib/nombre-lista-alumnos";
import type { ColorNota } from "@/lib/nota-fijado";
import { FiltrosAlumnos } from "./FiltrosAlumnos";
import { ElegirParaRenovar, HojaRenovar } from "./RenovarVarios";
import { TablaAlumnos } from "./TablaAlumnos";
import {
  confirmacionEliminarAlumno,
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
  /** Las listas propias del admin ("Por terminar"…). Con una elegida, manda ella y no el chip de estado. */
  const [listas, setListas] = useState<ListaAlumnos[]>([]);
  const [listaActivaId, setListaActivaId] = useState<string | null>(null);
  const listaActiva = listas.find((l) => l.id === listaActivaId) ?? null;
  /** Los elegidos para renovar juntos; null = la lista está como siempre, sin casillas. */
  const [aRenovar, setARenovar] = useState<Set<string> | null>(null);
  const [revisando, setRevisando] = useState(false);
  const [modalidades, setModalidades] = useState<Record<string, Modalidad>>({});

  function empezarARenovar() {
    setARenovar(new Set());
    listarModalidadesAction().then(setModalidades);
  }

  const recargar = useCallback(() => {
    // En paralelo: son dos consultas independientes y la de actividad no tiene
    // por qué demorar la lista.
    listarAlumnosAction().then(setAlumnos);
    listarUltimaActividadAction().then(setUltimaActividad);
    listarFijadosAction().then(setFijadosGuardados);
    listarListasAction().then(setListas);
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function cambiarEstado(id: string, activo: boolean) {
    await cambiarEstadoAlumnoAction(id, activo);
    recargar();
  }

  const { confirm, dialog } = useConfirm();

  /** Borra para siempre, previa confirmación. Se saca de la lista recién cuando el servidor confirma. */
  async function eliminar(alumno: Alumno) {
    if (!(await confirm(confirmacionEliminarAlumno(alumno.nombre)))) return;
    setErrorFijados(null);
    const res = await eliminarAlumnoAction(alumno.id);
    if (!res?.ok) {
      setErrorFijados(res?.error ?? "No se pudo eliminar al alumno.");
      return;
    }
    setAlumnos((prev) => prev?.filter((a) => a.id !== alumno.id) ?? null);
    setFijadosGuardados((prev) => prev.filter((f) => f.alumnoId !== alumno.id));
    setListas((prev) => prev.map((l) => ({ ...l, alumnoIds: l.alumnoIds.filter((id) => id !== alumno.id) })));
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

  function filtrar(valor: Filtro) {
    setListaActivaId(null);
    setFiltro(valor);
  }

  async function crearLista(nombre: string): Promise<string | null> {
    const res = await crearListaAction(nombre);
    if (!res.ok) return res.error;
    const normalizado = normalizarNombreLista(nombre);
    setListas((prev) => [...prev, { id: res.id, nombre: normalizado.ok ? normalizado.valor : nombre.trim(), alumnoIds: [] }]);
    setListaActivaId(res.id);
    return null;
  }

  async function renombrarLista(id: string, nombre: string): Promise<string | null> {
    const res = await renombrarListaAction(id, nombre);
    if (!res?.ok) return res?.error ?? "No se pudo renombrar la lista.";
    listarListasAction().then(setListas);
    return null;
  }

  async function borrarLista(id: string): Promise<string | null> {
    const res = await borrarListaAction(id);
    if (!res?.ok) return res?.error ?? "No se pudo borrar la lista.";
    setListaActivaId(null);
    setListas((prev) => prev.filter((l) => l.id !== id));
    return null;
  }

  /** Meter o sacar de una lista se ve al toque; si el servidor lo rechaza, se vuelven a pedir las guardadas. */
  async function cambiarLista(listaId: string, alumnoId: string, dentro: boolean) {
    setErrorFijados(null);
    setListas((prev) =>
      prev.map((l) => {
        if (l.id !== listaId) return l;
        const sin = l.alumnoIds.filter((id) => id !== alumnoId);
        return { ...l, alumnoIds: dentro ? [...sin, alumnoId] : sin };
      }),
    );
    const res = await cambiarMiembroListaAction(listaId, alumnoId, dentro);
    if (!res?.ok) {
      setErrorFijados(res?.error ?? "No se pudo guardar.");
      listarListasAction().then(setListas);
    }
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
    const enLista = listaActiva ? new Set(listaActiva.alumnoIds) : null;
    const lista = (alumnos ?? [])
      .filter((a) => (enLista ? enLista.has(a.id) : pasaElFiltro(a, filtro)))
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
  }, [alumnos, ultimaActividad, busqueda, filtro, orden, listaActiva]);

  /** Para renovar: sólo los dados de alta, y los que vencen antes van primero. */
  const paraRenovar = useMemo(
    () =>
      visibles
        .filter((a) => a.activo)
        .sort((a, b) => (a.periodoFin ?? "9999").localeCompare(b.periodoFin ?? "9999") || a.nombre.localeCompare(b.nombre)),
    [visibles],
  );
  const elegidosARenovar = (alumnos ?? []).filter((a) => aRenovar?.has(a.id));

  const { fijados, resto } = useMemo(() => separarFijados(visibles, idsFijados), [visibles, idsFijados]);

  return (
    <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6">
      {/* El alta va primero en el DOM para que en mobile quede arriba, como
          estaba; en desktop la grilla la manda a la segunda columna. */}
      <div id="nuevo-alumno" className="scroll-mt-8 lg:sticky lg:top-4 lg:order-2">
        <FormAltaAlumno onAlumnoCreado={recargar} admins={admins} adminActualId={adminActualId} />
      </div>

      <section className="flex flex-col gap-3 rounded-lg bg-surface p-4 lg:order-1">
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
            <Users className="h-5 w-5 text-blue-light" />
            {aRenovar ? "¿A quiénes renovás?" : "Alumnos"}
          </h2>
          {!aRenovar && alumnos && alumnos.length > 0 && (
            <button
              type="button"
              onClick={empezarARenovar}
              className="flex shrink-0 items-center gap-2 rounded-full border border-blue-light/40 px-3.5 py-1.5 text-xs font-bold text-blue-light transition-colors hover:border-blue-light hover:bg-blue-light/10"
            >
              <CalendarPlus className="h-4 w-4" />
              Renovar varios
            </button>
          )}
        </div>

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
              onFiltrar={filtrar}
              conteos={conteos}
              listas={listas.map((l) => ({
                id: l.id,
                nombre: l.nombre,
                // Sólo cuentan los que siguen existiendo (un alumno borrado se va solo por cascade, pero la lista local puede ir atrasada).
                cantidad: l.alumnoIds.filter((id) => alumnos.some((a) => a.id === id)).length,
              }))}
              listaActiva={listaActivaId}
              // Tocar la lista elegida la suelta y vuelve al chip de estado que estaba.
              onElegirLista={(id) => setListaActivaId((actual) => (actual === id ? null : id))}
              onCrearLista={crearLista}
              onRenombrarLista={renombrarLista}
              onBorrarLista={borrarLista}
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
            {aRenovar ? (
              <ElegirParaRenovar
                visibles={paraRenovar}
                modalidades={modalidades}
                elegidos={aRenovar}
                onCambiar={setARenovar}
                onRenovar={() => setRevisando(true)}
                onSalir={() => setARenovar(null)}
              />
            ) : (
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
              onEliminar={eliminar}
              onFijar={fijar}
              listas={listas}
              listaActiva={listaActiva}
              onCambiarLista={cambiarLista}
              mensajeVacio={
                listaActiva && busqueda.trim() === ""
                  ? `Todavía no hay nadie en «${listaActiva.nombre}». Sumalos con el botón de listas de cada alumno.`
                  : undefined
              }
            />
            )}
          </>
        )}
      </section>
      {aRenovar && revisando && elegidosARenovar.length > 0 && (
        <HojaRenovar
          alumnos={elegidosARenovar}
          onQuitar={(id) => setARenovar((prev) => new Set([...(prev ?? [])].filter((x) => x !== id)))}
          onCerrar={() => setRevisando(false)}
          onHecho={() => {
            setRevisando(false);
            setARenovar(null);
            recargar();
          }}
        />
      )}
      {dialog}
    </div>
  );
}
