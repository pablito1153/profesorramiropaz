"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Reorder, useDragControls, type DragControls } from "framer-motion";
import { ArrowDown, ArrowUp, Check, CircleCheck, GripVertical, ListChecks, Loader2, Pin, PinOff, Trash2, UserCheck, UserX } from "lucide-react";
import type { ListaAlumnos } from "@/lib/listas-alumnos";
import { fechaCorta, diasDesde } from "@/lib/fecha";
import { INFO_COLOR_NOTA, type ColorNota } from "@/lib/nota-fijado";
import { NotaFijado } from "./NotaFijado";
import { ESTADO_INFO, type Alumno, type ColumnaOrden, type Orden } from "./tipos";

/** A partir de acá el alumno cuenta como "hace rato que no aparece". */
const DIAS_PARA_ALERTAR = 14;

const COLUMNAS: { valor: ColumnaOrden; label: string; clase: string }[] = [
  { valor: "nombre", label: "Alumno", clase: "justify-self-start" },
  { valor: "vencimiento", label: "Período", clase: "justify-self-start" },
  { valor: "actividad", label: "Última conexión", clase: "justify-self-start" },
];

const GRILLA = "lg:grid-cols-[minmax(0,1fr)_7rem_7rem_8rem_10.5rem]";
const CLASE_FILA = `relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-md bg-surface-high px-4 py-2.5 transition-colors hover:bg-surface-high/70 ${GRILLA}`;

type AccionesFila = {
  onCambiarEstado: (id: string, activo: boolean) => Promise<void>;
  /** Pide confirmación y borra al alumno para siempre. */
  onEliminar: (alumno: Alumno) => void;
  onFijar: (id: string, fijado: boolean) => void;
  onGuardarNota: (id: string, texto: string) => Promise<string | null>;
  onCambiarColor: (id: string, color: ColorNota | null) => void;
  /** Las listas propias del admin ("Por terminar"…), para meter o sacar al alumno. */
  listas: ListaAlumnos[];
  /** La lista elegida en los chips, si hay: cada fila muestra el botón para sacarlo de ahí. */
  listaActiva: ListaAlumnos | null;
  onCambiarLista: (listaId: string, alumnoId: string, dentro: boolean) => void;
};

/**
 * El contenido de una fila, igual para fijados y no fijados: lo único que
 * cambia es el envoltorio (un `<li>` común o uno que se arrastra) y la manija.
 */
function ContenidoFila({
  alumno,
  ultimaActividad,
  fijado,
  arrastre,
  onCambiarEstado,
  onEliminar,
  onFijar,
  onGuardarNota,
  onCambiarColor,
  listas,
  listaActiva,
  onCambiarLista,
  nota = null,
  color = null,
  notaAbierta = false,
}: AccionesFila & {
  alumno: Alumno;
  ultimaActividad: Record<string, string>;
  fijado: boolean;
  /** Nota del admin (sólo tiene sentido en los fijados). */
  nota?: string | null;
  /** Semáforo de urgencia de la nota. */
  color?: ColorNota | null;
  /** Recién fijado: la nota arranca abierta para escribir el motivo. */
  notaAbierta?: boolean;
  /** Sólo los fijados se arrastran, y sólo desde la manija: el resto de la fila es el link a la ficha. */
  arrastre?: DragControls;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const estado = ESTADO_INFO[alumno.estadoPeriodo];
  const timestamp = ultimaActividad[alumno.id];
  const dias = timestamp ? diasDesde(timestamp) : null;

  async function cambiar() {
    setGuardando(true);
    await onCambiarEstado(alumno.id, !alumno.activo);
    setGuardando(false);
    setConfirmando(false);
  }

  return (
    <>
      <Link
        href={`/admin/entrenamientos/alumnos/${alumno.id}`}
        className="absolute inset-0 rounded-md focus-visible:ring-2 focus-visible:ring-blue-light focus-visible:outline-none"
      >
        <span className="sr-only">Ver la ficha de {alumno.nombre}</span>
      </Link>

      <span className="col-start-1 row-start-1 flex min-w-0 items-center gap-2">
        {arrastre && (
          // z-10 para quedar por encima del link estirado; touch-none para que
          // en el celular arrastrar no scrollee la página.
          <button
            type="button"
            onPointerDown={(e) => arrastre.start(e)}
            aria-label={`Arrastrar a ${alumno.nombre} para cambiarlo de lugar`}
            className="relative z-10 -ml-2 cursor-grab touch-none rounded p-1 text-muted transition-colors hover:text-blue-light active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>
        )}
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-bold text-ink">{alumno.nombre}</span>
          {alumno.esControl ? (
            <span className="text-xs text-muted">Alumno de control</span>
          ) : (
            <span className="truncate text-xs text-muted">{alumno.email}</span>
          )}
          {fijado && (
            <NotaFijado
              nombre={alumno.nombre}
              nota={nota}
              color={color}
              abrirAlMontar={notaAbierta}
              onGuardar={(texto) => onGuardarNota(alumno.id, texto)}
              onCambiarColor={(nuevo) => onCambiarColor(alumno.id, nuevo)}
            />
          )}
        </span>
      </span>

      <span
        className={`col-start-2 row-start-1 justify-self-end rounded-full px-2.5 py-1 text-center text-[0.65rem] font-bold uppercase tracking-wide lg:justify-self-start ${estado.className}`}
      >
        {estado.label}
      </span>

      {/* En mobile estas dos ocupan sólo la columna 1: la 2 la usan el
          badge y los botones. */}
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
          <span className="text-muted">Sin conexión registrada</span>
        ) : dias === 0 ? (
          "Hoy"
        ) : dias === 1 ? (
          "Ayer"
        ) : (
          `Hace ${dias} días`
        )}
      </span>

      {/* z-10 para quedar por encima del link estirado; con el menú de listas
          abierto sube a z-30, porque si no los botones de la fila de abajo lo tapan. */}
      <span className="relative z-10 col-start-2 row-start-2 flex items-center justify-self-end has-[[aria-expanded=true]]:z-30 lg:col-start-5 lg:row-start-1">
        {confirmando ? (
          <span className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={cambiar}
              disabled={guardando}
              className="rounded-full bg-blue px-3 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-ink disabled:opacity-70"
            >
              {guardando ? <Loader2 className="h-3 w-3 animate-spin" /> : alumno.activo ? "Dar de baja" : "Reactivar"}
            </button>
            <button
              type="button"
              onClick={() => setConfirmando(false)}
              className="text-[0.65rem] font-bold uppercase tracking-wide text-muted hover:text-body"
            >
              No
            </button>
          </span>
        ) : (
          <>
            {listaActiva && (
              <button
                type="button"
                onClick={() => onCambiarLista(listaActiva.id, alumno.id, false)}
                title={`Listo: sacar a ${alumno.nombre} de «${listaActiva.nombre}»`}
                aria-label={`Listo: sacar a ${alumno.nombre} de ${listaActiva.nombre}`}
                className="flex h-8 w-8 items-center justify-center rounded-full text-emerald-500 transition-colors hover:bg-surface hover:text-emerald-400"
              >
                <CircleCheck className="h-4 w-4" />
              </button>
            )}
            <MenuListas
              nombre={alumno.nombre}
              alumnoId={alumno.id}
              listas={listas}
              onCambiarLista={onCambiarLista}
            />
            <button
              type="button"
              onClick={() => onFijar(alumno.id, !fijado)}
              aria-pressed={fijado}
              title={fijado ? `Desfijar a ${alumno.nombre}` : `Fijar a ${alumno.nombre} arriba`}
              aria-label={fijado ? `Desfijar a ${alumno.nombre}` : `Fijar a ${alumno.nombre} arriba`}
              className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-surface ${
                fijado ? "text-blue-light hover:text-muted" : "text-muted hover:text-blue-light"
              }`}
            >
              {fijado ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => setConfirmando(true)}
              title={alumno.activo ? `Dar de baja a ${alumno.nombre}` : `Reactivar a ${alumno.nombre}`}
              aria-label={alumno.activo ? `Dar de baja a ${alumno.nombre}` : `Reactivar a ${alumno.nombre}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-blue-light"
            >
              {alumno.activo ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
            </button>
            <button
              type="button"
              onClick={() => onEliminar(alumno)}
              title={`Eliminar a ${alumno.nombre}`}
              aria-label={`Eliminar a ${alumno.nombre}`}
              className="flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-danger"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </>
        )}
      </span>
    </>
  );
}

/**
 * Botón de listas de la fila: abre un menú con una casilla por lista. Se cierra
 * tocando afuera o con Escape.
 */
function MenuListas({
  nombre,
  alumnoId,
  listas,
  onCambiarLista,
}: {
  nombre: string;
  alumnoId: string;
  listas: ListaAlumnos[];
  onCambiarLista: (listaId: string, alumnoId: string, dentro: boolean) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLSpanElement>(null);
  const enAlguna = listas.some((l) => l.alumnoIds.includes(alumnoId));

  useEffect(() => {
    if (!abierto) return;
    function alTocar(e: PointerEvent) {
      if (caja.current && !caja.current.contains(e.target as Node)) setAbierto(false);
    }
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") setAbierto(false);
    }
    document.addEventListener("pointerdown", alTocar);
    document.addEventListener("keydown", alTeclear);
    return () => {
      document.removeEventListener("pointerdown", alTocar);
      document.removeEventListener("keydown", alTeclear);
    };
  }, [abierto]);

  return (
    <span ref={caja} className="relative">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-haspopup="true"
        title={`Listas de ${nombre}`}
        aria-label={`Listas de ${nombre}`}
        className={`flex h-8 w-8 items-center justify-center rounded-full transition-colors hover:bg-surface ${
          enAlguna ? "text-blue-light" : "text-muted hover:text-blue-light"
        }`}
      >
        <ListChecks className="h-4 w-4" />
      </button>
      {abierto && (
        <span className="absolute right-0 top-9 flex w-56 flex-col gap-0.5 rounded-md bg-surface p-2 shadow-xl shadow-night/60 ring-1 ring-surface-high">
          <span className="px-2 pb-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">Listas</span>
          {listas.length === 0 ? (
            <span className="px-2 py-1 text-xs text-muted">Todavía no tenés listas: creá una con «Nueva lista», arriba.</span>
          ) : (
            listas.map((l) => {
              const dentro = l.alumnoIds.includes(alumnoId);
              return (
                <button
                  key={l.id}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={dentro}
                  onClick={() => onCambiarLista(l.id, alumnoId, !dentro)}
                  className="flex items-center gap-2 rounded px-2 py-1.5 text-left text-xs text-body transition-colors hover:bg-surface-high hover:text-ink"
                >
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                      dentro ? "bg-blue-light text-night" : "ring-1 ring-muted/50"
                    }`}
                  >
                    {dentro && <Check className="h-3 w-3" />}
                  </span>
                  <span className="truncate">{l.nombre}</span>
                </button>
              );
            })
          )}
        </span>
      )}
    </span>
  );
}

/** Un fijado: cada uno necesita sus propios controles de arrastre. */
function FilaFijada({
  alumno,
  ultimaActividad,
  nota,
  color,
  notaAbierta,
  onSoltar,
  ...acciones
}: AccionesFila & {
  alumno: Alumno;
  ultimaActividad: Record<string, string>;
  nota: string | null;
  color: ColorNota | null;
  notaAbierta: boolean;
  onSoltar: () => void;
}) {
  const arrastre = useDragControls();
  return (
    <Reorder.Item
      as="li"
      value={alumno.id}
      dragListener={false}
      dragControls={arrastre}
      onDragEnd={onSoltar}
      whileDrag={{ scale: 1.01, zIndex: 20, boxShadow: "0 8px 24px rgb(0 0 0 / 0.35)" }}
      // El semáforo de la nota también se ve de lejos: una franja a la izquierda.
      className={`${CLASE_FILA} ring-1 ring-blue-light/25 ${color ? `border-l-4 ${INFO_COLOR_NOTA[color].borde}` : ""}`}
    >
      <ContenidoFila
        alumno={alumno}
        ultimaActividad={ultimaActividad}
        fijado
        nota={nota}
        color={color}
        notaAbierta={notaAbierta}
        arrastre={arrastre}
        {...acciones}
      />
    </Reorder.Item>
  );
}

/**
 * La lista de alumnos: tabla en desktop, tarjetas apiladas abajo de `lg`.
 *
 * Es una sola grilla que cambia de plantilla en `lg`, no dos árboles distintos:
 * duplicar el markup para mobile y desktop obliga a arreglar todo dos veces.
 *
 * El link a la ficha se estira sobre toda la fila (`absolute inset-0`) en vez de
 * envolverla: los botones tienen que quedar afuera del `<a>` porque un
 * `<button>` no puede anidarse adentro de uno.
 *
 * Arriba van los fijados del admin, en el orden en que los dejó arrastrando;
 * el orden por columna sólo ordena el resto.
 */
export function TablaAlumnos({
  fijados,
  resto,
  ultimaActividad,
  notas,
  colores,
  notaAbiertaId,
  orden,
  onOrdenar,
  onReordenar,
  mensajeVacio = "No hay alumnos que coincidan con esta búsqueda.",
  ...acciones
}: AccionesFila & {
  fijados: Alumno[];
  resto: Alumno[];
  ultimaActividad: Record<string, string>;
  /** Nota del admin por id de alumno fijado. */
  notas: Record<string, string | null>;
  /** Semáforo de urgencia por id de alumno fijado. */
  colores: Record<string, ColorNota | null>;
  /** El fijado que se acaba de fijar, para abrirle la nota. */
  notaAbiertaId: string | null;
  orden: Orden;
  onOrdenar: (columna: ColumnaOrden) => void;
  /** Los ids de los fijados visibles en su orden nuevo, al soltar. */
  onReordenar: (idsEnOrden: string[]) => void;
  mensajeVacio?: string;
}) {
  // Mientras se arrastra, el orden vive acá: framer lo va moviendo y recién al
  // soltar se avisa para guardar. Si cambian los fijados (se fijó o desfijó
  // uno, o llegó el orden guardado), se vuelve a tomar el que viene de arriba.
  const idsFijados = fijados.map((a) => a.id);
  const claveFijados = idsFijados.join(",");
  const [ordenLocal, setOrdenLocal] = useState(idsFijados);
  const [claveAnterior, setClaveAnterior] = useState(claveFijados);
  if (claveAnterior !== claveFijados) {
    setClaveAnterior(claveFijados);
    setOrdenLocal(idsFijados);
  }
  // El orden al que se llegó arrastrando, o null si el arrastre no movió nada.
  const ordenArrastrado = useRef<string[] | null>(null);

  const porId = new Map(fijados.map((a) => [a.id, a]));

  if (fijados.length === 0 && resto.length === 0) {
    return <p className="p-4 text-sm text-muted">{mensajeVacio}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <div className={`hidden gap-4 px-4 pb-1 lg:grid ${GRILLA}`}>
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

      {fijados.length > 0 && (
        <>
          <p className="flex items-center gap-1.5 px-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
            <Pin className="h-3 w-3 text-blue-light" />
            Fijados{fijados.length > 1 && " · arrastrá para ordenarlos"}
          </p>
          <Reorder.Group as="ul" axis="y" values={ordenLocal} onReorder={(nuevo) => {
              ordenArrastrado.current = nuevo;
              setOrdenLocal(nuevo);
            }} className="flex flex-col gap-2">
            {ordenLocal.flatMap((id) => {
              const alumno = porId.get(id);
              return alumno
                ? [
                    <FilaFijada
                      key={id}
                      alumno={alumno}
                      ultimaActividad={ultimaActividad}
                      nota={notas[id] ?? null}
                      color={colores[id] ?? null}
                      notaAbierta={notaAbiertaId === id}
                      onSoltar={() => {
                        const nuevo = ordenArrastrado.current;
                        ordenArrastrado.current = null;
                        if (nuevo && nuevo.join(",") !== claveFijados) onReordenar(nuevo);
                      }}
                      {...acciones}
                    />,
                  ]
                : [];
            })}
          </Reorder.Group>
          {resto.length > 0 && <div className="my-2 border-t border-surface-high" />}
        </>
      )}

      <ul className="flex flex-col gap-1.5">
        {resto.map((alumno) => (
          <li key={alumno.id} className={CLASE_FILA}>
            <ContenidoFila alumno={alumno} ultimaActividad={ultimaActividad} fijado={false} {...acciones} />
          </li>
        ))}
      </ul>
    </div>
  );
}
