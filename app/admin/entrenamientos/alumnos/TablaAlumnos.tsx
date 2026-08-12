"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Loader2, UserCheck, UserX } from "lucide-react";
import { fechaCorta, diasDesde } from "@/lib/fecha";
import { ESTADO_INFO, type Alumno, type ColumnaOrden, type Orden } from "./tipos";

/** A partir de acá el alumno cuenta como "hace rato que no aparece". */
const DIAS_PARA_ALERTAR = 14;

const COLUMNAS: { valor: ColumnaOrden; label: string; clase: string }[] = [
  { valor: "nombre", label: "Alumno", clase: "justify-self-start" },
  { valor: "vencimiento", label: "Período", clase: "justify-self-start" },
  { valor: "actividad", label: "Última actividad", clase: "justify-self-start" },
];

/**
 * La lista de alumnos: tabla en desktop, tarjetas apiladas abajo de `lg`.
 *
 * Es una sola grilla que cambia de plantilla en `lg`, no dos árboles distintos:
 * duplicar el markup para mobile y desktop obliga a arreglar todo dos veces.
 *
 * El link a la ficha se estira sobre toda la fila (`absolute inset-0`) en vez de
 * envolverla: el botón de baja tiene que quedar afuera del `<a>` porque un
 * `<button>` no puede anidarse adentro de uno.
 */
export function TablaAlumnos({
  alumnos,
  ultimaActividad,
  orden,
  onOrdenar,
  onCambiarEstado,
}: {
  alumnos: Alumno[];
  ultimaActividad: Record<string, string>;
  orden: Orden;
  onOrdenar: (columna: ColumnaOrden) => void;
  onCambiarEstado: (id: string, activo: boolean) => Promise<void>;
}) {
  const [confirmando, setConfirmando] = useState<string | null>(null);
  const [guardando, setGuardando] = useState<string | null>(null);

  async function cambiar(alumno: Alumno) {
    setGuardando(alumno.id);
    await onCambiarEstado(alumno.id, !alumno.activo);
    setGuardando(null);
    setConfirmando(null);
  }

  if (alumnos.length === 0) {
    return <p className="p-4 text-sm text-muted">No hay alumnos que coincidan con esta búsqueda.</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="hidden gap-4 px-4 pb-1 lg:grid lg:grid-cols-[minmax(0,1fr)_8rem_10rem_9rem_2.5rem]">
        {COLUMNAS.map((col, i) => (
          <button
            key={col.valor}
            type="button"
            onClick={() => onOrdenar(col.valor)}
            // El encabezado de Estado no ordena (el orden útil de los estados ya
            // lo dan los chips), así que la primera columna se saltea el hueco.
            style={i === 1 ? { gridColumnStart: 3 } : undefined}
            className={`flex items-center gap-1 text-xs font-bold uppercase tracking-wide transition-colors ${col.clase} ${
              orden.columna === col.valor ? "text-blue-light" : "text-muted hover:text-body"
            }`}
          >
            {col.label}
            {orden.columna === col.valor &&
              (orden.asc ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />)}
          </button>
        ))}
      </div>

      <ul className="flex flex-col gap-2">
        {alumnos.map((alumno) => {
          const estado = ESTADO_INFO[alumno.estadoPeriodo];
          const timestamp = ultimaActividad[alumno.id];
          const dias = timestamp ? diasDesde(timestamp) : null;

          return (
            <li
              key={alumno.id}
              className="relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 rounded-md bg-surface-high p-4 transition-colors hover:bg-surface-high/70 lg:grid-cols-[minmax(0,1fr)_8rem_10rem_9rem_2.5rem]"
            >
              <Link
                href={`/admin/entrenamientos/alumnos/${alumno.id}`}
                className="absolute inset-0 rounded-md focus-visible:ring-2 focus-visible:ring-blue-light focus-visible:outline-none"
              >
                <span className="sr-only">Ver la ficha de {alumno.nombre}</span>
              </Link>

              <span className="col-start-1 row-start-1 flex min-w-0 flex-col">
                <span className="truncate font-bold text-ink">{alumno.nombre}</span>
                <span className="truncate text-xs text-muted">{alumno.email}</span>
              </span>

              <span
                className={`col-start-2 row-start-1 justify-self-end rounded-full px-2.5 py-1 text-center text-[0.65rem] font-bold uppercase tracking-wide lg:justify-self-start ${estado.className}`}
              >
                {estado.label}
              </span>

              {/* En mobile estas dos ocupan sólo la columna 1: la 2 la usan el
                  badge y el botón de baja. */}
              <span className="col-start-1 row-start-2 text-xs text-body lg:col-start-3 lg:row-start-1">
                {alumno.periodoInicio && alumno.periodoFin ? (
                  <>
                    {fechaCorta(alumno.periodoInicio)} → {fechaCorta(alumno.periodoFin)}
                  </>
                ) : (
                  <span className="text-muted">Sin período</span>
                )}
              </span>

              <span
                className={`col-start-1 row-start-3 text-xs lg:col-start-4 lg:row-start-1 ${
                  dias !== null && dias >= DIAS_PARA_ALERTAR ? "font-bold text-amber-500" : "text-body"
                }`}
              >
                {dias === null ? (
                  <span className="text-muted">Nunca entrenó</span>
                ) : dias === 0 ? (
                  "Hoy"
                ) : dias === 1 ? (
                  "Ayer"
                ) : (
                  `Hace ${dias} días`
                )}
              </span>

              {/* z-10 para quedar por encima del link estirado. */}
              <span className="relative z-10 col-start-2 row-start-2 justify-self-end lg:col-start-5 lg:row-start-1">
                {confirmando === alumno.id ? (
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => cambiar(alumno)}
                      disabled={guardando === alumno.id}
                      className="rounded-full bg-blue px-3 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-ink disabled:opacity-70"
                    >
                      {guardando === alumno.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : alumno.activo ? (
                        "Dar de baja"
                      ) : (
                        "Reactivar"
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmando(null)}
                      className="text-[0.65rem] font-bold uppercase tracking-wide text-muted hover:text-body"
                    >
                      No
                    </button>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmando(alumno.id)}
                    title={alumno.activo ? `Dar de baja a ${alumno.nombre}` : `Reactivar a ${alumno.nombre}`}
                    aria-label={alumno.activo ? `Dar de baja a ${alumno.nombre}` : `Reactivar a ${alumno.nombre}`}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-blue-light"
                  >
                    {alumno.activo ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
                  </button>
                )}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
