"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Users } from "lucide-react";
import { diasDesde } from "@/lib/fecha";
import { normalizarTexto } from "@/lib/texto";
import {
  cambiarEstadoAlumnoAction,
  listarAlumnosAction,
  listarUltimaActividadAction,
} from "./actions";
import { FormAltaAlumno } from "./FormAltaAlumno";
import type { Admin } from "@/lib/admin-auth";
import { FiltrosAlumnos } from "./FiltrosAlumnos";
import { TablaAlumnos } from "./TablaAlumnos";
import {
  FILTROS,
  ORDEN_INICIAL,
  pasaElFiltro,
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

  const recargar = useCallback(() => {
    // En paralelo: son dos consultas independientes y la de actividad no tiene
    // por qué demorar la lista.
    listarAlumnosAction().then(setAlumnos);
    listarUltimaActividadAction().then(setUltimaActividad);
  }, []);

  useEffect(() => {
    recargar();
  }, [recargar]);

  async function cambiarEstado(id: string, activo: boolean) {
    await cambiarEstadoAlumnoAction(id, activo);
    recargar();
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
            <TablaAlumnos
              alumnos={visibles}
              ultimaActividad={ultimaActividad}
              orden={orden}
              onOrdenar={ordenarPor}
              onCambiarEstado={cambiarEstado}
            />
          </>
        )}
      </section>
    </div>
  );
}
