"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { Check, ClipboardPaste, Copy, Plus, RotateCcw, Trash2, X } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import { MAX_DIAS_POR_SEMANA, moverDiaEnLista } from "@/lib/orden-dias";
import type { DiaAdmin } from "@/lib/rutina-admin";
import {
  fotoSemanaCopiada,
  guardarSemanaCopiada,
  olvidarSemanaCopiada,
  parsearSemanaCopiada,
  suscribirSemanaCopiada,
  type SemanaCopiada,
} from "@/lib/semana-copiada";
import {
  crearDiaAction,
  crearSemanaAction,
  eliminarDiaAction,
  eliminarSemanaAction,
  moverDiaAction,
  pegarSemanaAction,
  reabrirDiaAction,
} from "../../actions";
import { useArrastreDia, type Fantasma } from "./useArrastreDia";

/**
 * Navegación semana → día: reemplaza la tira de 7 días por fecha calendario.
 * Cada semana es colapsable; dentro, los días (completados en verde,
 * pendientes en gris) con acciones para agregar el siguiente día/semana,
 * renombrar y reabrir un día completado.
 *
 * Los días se arrastran para cambiarles el orden o pasarlos a otra semana. El
 * reacomodo se pinta apenas soltás (contra el estado local, vía
 * `moverDiaEnLista`) y recién después se confirma contra la base; si el
 * servidor rechaza el movimiento, se vuelve a la foto previa al arrastre.
 */
export function SelectorSemanaDia({
  alumnoId,
  alumnoNombre,
  dias,
  semanasExistentes,
  diaSeleccionadoId,
  onSeleccionar,
  onCambio,
  onDiasOptimistas,
  soloLectura = false,
}: {
  alumnoId: string;
  /** Para decir de quién es la semana copiada cuando se pega en otro alumno. */
  alumnoNombre: string;
  dias: DiaAdmin[];
  /** Todos los números de semana que existen, incluidas las vacías (sin días todavía) — ver lib/rutina-admin.ts:listarSemanasAlumno. */
  semanasExistentes: number[];
  diaSeleccionadoId: string | null;
  onSeleccionar: (id: string) => void;
  onCambio: () => void | Promise<void>;
  /** Pisa la lista de días mientras dura el arrastre, antes de que conteste el servidor. */
  onDiasOptimistas: (dias: DiaAdmin[]) => void;
  /** En un período archivado se puede navegar pero no tocar nada. */
  soloLectura?: boolean;
}) {
  const { confirm, dialog } = useConfirm();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const copiada = useSemanaCopiada();

  const semanas = useMemo(() => {
    const porSemana = new Map<number, DiaAdmin[]>();
    for (const numeroSemana of semanasExistentes) porSemana.set(numeroSemana, []);
    for (const d of dias) {
      const lista = porSemana.get(d.numeroSemana) ?? [];
      lista.push(d);
      porSemana.set(d.numeroSemana, lista);
    }
    return [...porSemana.entries()]
      .sort(([a], [b]) => a - b)
      .map(([numeroSemana, dias]) => ({ numeroSemana, dias: dias.sort((a, b) => a.numeroDia - b.numeroDia) }));
  }, [dias, semanasExistentes]);

  // El arrastre corre fuera de React (listeners de pointer en window), así que
  // sus callbacks leen la lista de acá y no de la clausura, que a mitad del
  // gesto ya quedó vieja.
  const diasRef = useRef(dias);
  useEffect(() => {
    diasRef.current = dias;
  }, [dias]);

  /** La lista tal como estaba antes de empezar a arrastrar, para poder volver. */
  const previoAlArrastre = useRef<DiaAdmin[] | null>(null);

  const alPreview = useCallback(
    (diaId: string, semana: number, posicion: number) => {
      const resultado = moverDiaEnLista(diasRef.current, diaId, semana, posicion);
      if (!resultado.ok) return false;
      // Se guarda la foto en el primer movimiento aceptado, que es el momento
      // exacto en que la lista deja de ser la original.
      previoAlArrastre.current ??= diasRef.current;
      // El ref se adelanta al render: si llegan dos `pointermove` antes de que
      // React commitee, el segundo tiene que calcular sobre el resultado del
      // primero y no sobre la lista vieja.
      diasRef.current = resultado.dias;
      onDiasOptimistas(resultado.dias);
      return true;
    },
    [onDiasOptimistas],
  );

  const revertir = useCallback(() => {
    if (previoAlArrastre.current) onDiasOptimistas(previoAlArrastre.current);
    previoAlArrastre.current = null;
  }, [onDiasOptimistas]);

  const alSoltarDia = useCallback(
    (diaId: string) => {
      const antes = previoAlArrastre.current;
      previoAlArrastre.current = null;
      if (!antes) return; // nunca llegó a moverse de lugar

      const original = antes.find((d) => d.id === diaId);
      const movido = diasRef.current.find((d) => d.id === diaId);
      if (!original || !movido) return;
      if (original.numeroSemana === movido.numeroSemana && original.numeroDia === movido.numeroDia) return;

      setError(null);
      startTransition(async () => {
        // La base trabaja con posiciones base 0; en pantalla el día 1 es el primero.
        const res = await moverDiaAction(alumnoId, diaId, movido.numeroSemana, movido.numeroDia - 1);
        if (res?.ok) {
          onCambio();
        } else {
          onDiasOptimistas(antes);
          setError(res?.error ?? "No se pudo mover el día.");
        }
      });
    },
    [alumnoId, onCambio, onDiasOptimistas],
  );

  const { fantasma, fantasmaRef, destinoInvalido, alPresionar } = useArrastreDia({
    onPreview: alPreview,
    onSoltar: alSoltarDia,
    onCancelar: revertir,
  });

  const diaFantasma = fantasma ? dias.find((d) => d.id === fantasma.diaId) : undefined;

  function agregarDia(numeroSemana: number) {
    setError(null);
    startTransition(async () => {
      const res = await crearDiaAction(alumnoId, numeroSemana, null);
      if (res?.ok) {
        await onCambio();
        onSeleccionar(res.id);
      } else {
        setError(res?.error ?? "No se pudo crear el día.");
      }
    });
  }

  /** Crea la semana sin ningún día — el profe le agrega días o le duplica un día de otra semana desde el constructor. */
  function agregarSemana() {
    setError(null);
    startTransition(async () => {
      const res = await crearSemanaAction(alumnoId);
      if (res?.ok) {
        await onCambio();
      } else {
        setError(res?.error ?? "No se pudo crear la semana.");
      }
    });
  }

  function copiarSemana(numeroSemana: number, diasSemana: DiaAdmin[]) {
    setError(null);
    guardarSemanaCopiada({ alumnoId, alumnoNombre, numeroSemana, diaIds: diasSemana.map((d) => d.id) });
    setAviso(`Semana ${numeroSemana} copiada. Pegala en una semana vacía o como semana nueva, acá o en otro alumno.`);
  }

  /** `numeroSemana` null = como semana nueva al final. */
  function pegarSemana(semana: SemanaCopiada, numeroSemana: number | null) {
    setError(null);
    setAviso(null);
    startTransition(async () => {
      const res = await pegarSemanaAction(semana.alumnoId, semana.diaIds, alumnoId, numeroSemana);
      // Aun si falló a mitad de camino pudo haber pegado algunos días: se recarga igual.
      await onCambio();
      if (res?.ok) setAviso(`Listo: quedó pegada como Semana ${res.numeroSemana}.`);
      else setError(res?.error ?? "No se pudo pegar la semana.");
    });
  }

  function borrarSemanaVacia(numeroSemana: number) {
    setError(null);
    startTransition(async () => {
      const res = await eliminarSemanaAction(alumnoId, numeroSemana);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo borrar la semana.");
    });
  }

  async function reabrir(dia: DiaAdmin) {
    setError(null);
    const ok = await confirm({
      title: "¿Reabrir este día?",
      description: `Se va a borrar lo que el alumno cargó para el Día ${dia.numeroDia} de la Semana ${dia.numeroSemana}. No se puede deshacer.`,
      confirmLabel: "Reabrir",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await reabrirDiaAction(alumnoId, dia.id);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo reabrir el día.");
    });
  }

  async function eliminar(dia: DiaAdmin) {
    setError(null);
    const ok = await confirm({
      title: "¿Borrar este día?",
      description: `Se va a borrar el Día ${dia.numeroDia} de la Semana ${dia.numeroSemana} junto con sus ejercicios${
        dia.completado ? " y lo que el alumno haya cargado" : ""
      }. No se puede deshacer.`,
      confirmLabel: "Borrar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarDiaAction(alumnoId, dia.id);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo borrar el día.");
    });
  }

  const arrastrable = !soloLectura;

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-3">
      {dialog}
      {error && <p className="text-xs text-danger">{error}</p>}
      {aviso && !error && <p className="text-xs text-blue-light">{aviso}</p>}

      {semanas.map((semana) => (
        <div
          key={semana.numeroSemana}
          data-zona="semana"
          data-semana={semana.numeroSemana}
          className="flex flex-col gap-1.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Semana {semana.numeroSemana}</span>
            <div className="flex items-center gap-3">
              {semana.dias.length > 0 && (
                <BotonCopiarSemana
                  numeroSemana={semana.numeroSemana}
                  yaCopiada={esLaCopiada(copiada, alumnoId, semana.dias)}
                  onCopiar={() => copiarSemana(semana.numeroSemana, semana.dias)}
                />
              )}
              {semana.dias.length === 0 && !soloLectura && (
                <button
                  type="button"
                  onClick={() => borrarSemanaVacia(semana.numeroSemana)}
                  disabled={pending}
                  aria-label={`Borrar Semana ${semana.numeroSemana} (vacía)`}
                  title="Borrar semana vacía"
                  className="text-muted transition-colors hover:text-danger disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
              {/* Con días, el "+" va en la grilla (abajo). Acá queda sólo para la semana vacía. */}
              {semana.dias.length === 0 && !soloLectura && (
                <button
                  type="button"
                  onClick={() => agregarDia(semana.numeroSemana)}
                  disabled={pending}
                  className="flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  Día
                </button>
              )}
            </div>
          </div>
          {semana.dias.length === 0 ? (
            copiada && !soloLectura ? (
              <button
                type="button"
                onClick={() => pegarSemana(copiada, semana.numeroSemana)}
                disabled={pending}
                className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-blue-light/60 px-2 py-2 text-xs font-bold text-blue-light transition-colors hover:bg-blue/10 disabled:opacity-50"
              >
                <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Pegar acá la {nombreCopiada(copiada, alumnoId)}</span>
              </button>
            ) : (
              <p className="rounded-md border border-dashed border-surface-high py-2 text-center text-xs text-muted">
                {soloLectura
                  ? "Semana sin días."
                  : "Semana vacía — agregale un día, duplicale uno o pegale una semana copiada."}
              </p>
            )
          ) : (
            <div className="grid grid-cols-5 gap-1.5">
              {semana.dias.map((dia, indice) => {
                const seleccionado = dia.id === diaSeleccionadoId;
                const levantado = fantasma?.diaId === dia.id;
                return (
                  <div
                    key={dia.id}
                    data-zona="dia"
                    data-indice={indice}
                    onPointerDown={arrastrable ? (e) => alPresionar(e, dia.id) : undefined}
                    // Sin `touch-none` a propósito: el día ocupa toda su celda
                    // y es también el área de scroll del dedo. En táctil el
                    // arrastre lo dispara la presión sostenida, igual que las
                    // tarjetas del constructor.
                    className={`group relative ${levantado ? "opacity-30" : ""}`}
                  >
                    <button
                      type="button"
                      onClick={() => onSeleccionar(dia.id)}
                      aria-pressed={seleccionado}
                      title={dia.nombre ?? undefined}
                      className={`hover-select flex w-full flex-col items-center gap-0.5 rounded-md p-1.5 text-center transition-colors ${
                        arrastrable ? "cursor-grab" : ""
                      } ${dia.completado ? "bg-emerald-500 text-ink" : "bg-surface-high text-body"} ${
                        seleccionado ? "dia-seleccionado" : ""
                      }`}
                    >
                      <span className="text-sm font-extrabold">{dia.numeroDia}</span>
                    </button>
                    {dia.completado && !soloLectura && (
                      <button
                        type="button"
                        data-sin-arrastre
                        onClick={() => reabrir(dia)}
                        disabled={pending}
                        aria-label={`Reabrir Día ${dia.numeroDia} de la Semana ${dia.numeroSemana}`}
                        title="Reabrir día"
                        className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-surface text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                      >
                        <RotateCcw className="h-3 w-3" />
                      </button>
                    )}
                    {!soloLectura && (
                      <button
                        type="button"
                        data-sin-arrastre
                        onClick={() => eliminar(dia)}
                        disabled={pending}
                        aria-label={`Borrar Día ${dia.numeroDia} de la Semana ${dia.numeroSemana}`}
                        title="Borrar día"
                        className="absolute -left-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-surface text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
              {semana.dias.length < MAX_DIAS_POR_SEMANA && !soloLectura && (
                <button
                  type="button"
                  onClick={() => agregarDia(semana.numeroSemana)}
                  disabled={pending}
                  aria-label={`Agregar un día a la Semana ${semana.numeroSemana}`}
                  title="Agregar día"
                  className="flex items-center justify-center rounded-md border border-dashed border-surface-high p-1.5 text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
                >
                  <Plus className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>
      ))}

      {!soloLectura && (
        <button
          type="button"
          onClick={agregarSemana}
          disabled={pending}
          className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-surface-high py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar semana
        </button>
      )}

      {!soloLectura && copiada && (
        <div className="flex items-stretch gap-1.5">
          <button
            type="button"
            onClick={() => pegarSemana(copiada, null)}
            disabled={pending}
            className="flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-md border border-dashed border-blue-light/60 px-2 py-2 text-xs font-bold text-blue-light transition-colors hover:bg-blue/10 disabled:opacity-50"
          >
            <ClipboardPaste className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Pegar la {nombreCopiada(copiada, alumnoId)} como semana nueva</span>
          </button>
          <button
            type="button"
            onClick={() => {
              olvidarSemanaCopiada();
              setAviso(null);
            }}
            aria-label="Descartar la semana copiada"
            title="Descartar la semana copiada"
            className="rounded-md border border-surface-high px-2 text-muted transition-colors hover:text-danger"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {fantasma && diaFantasma && (
        <FantasmaDia
          fantasma={fantasma}
          fantasmaRef={fantasmaRef}
          dia={diaFantasma}
          invalido={destinoInvalido}
        />
      )}
    </section>
  );
}

/** Lo que hay en el portapapeles de semanas; se actualiza si se copia en otra pestaña. */
function useSemanaCopiada(): SemanaCopiada | null {
  const crudo = useSyncExternalStore(suscribirSemanaCopiada, fotoSemanaCopiada, () => null);
  return useMemo(() => parsearSemanaCopiada(crudo), [crudo]);
}

/** "Semana 2" si es de este alumno; "Semana 2 de Juan Pérez" si viene de otro. */
function nombreCopiada(copiada: SemanaCopiada, alumnoId: string): string {
  return copiada.alumnoId === alumnoId
    ? `Semana ${copiada.numeroSemana}`
    : `Semana ${copiada.numeroSemana} de ${copiada.alumnoNombre}`;
}

function esLaCopiada(copiada: SemanaCopiada | null, alumnoId: string, diasSemana: DiaAdmin[]): boolean {
  if (!copiada || copiada.alumnoId !== alumnoId) return false;
  return copiada.diaIds.length === diasSemana.length && diasSemana.every((d) => copiada.diaIds.includes(d.id));
}

function BotonCopiarSemana({
  numeroSemana,
  yaCopiada,
  onCopiar,
}: {
  numeroSemana: number;
  yaCopiada: boolean;
  onCopiar: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onCopiar}
      aria-label={yaCopiada ? `Semana ${numeroSemana} copiada` : `Copiar Semana ${numeroSemana}`}
      title={yaCopiada ? "Copiada" : "Copiar semana entera"}
      className={`flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wide transition-colors ${
        yaCopiada ? "text-blue-light" : "text-muted hover:text-blue-light"
      }`}
    >
      {yaCopiada ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
      {yaCopiada ? "Copiada" : "Copiar"}
    </button>
  );
}

/**
 * La copia del día que sigue al cursor. Va en un portal a `document.body`, no
 * dentro del selector, por el mismo motivo que el fantasma del constructor
 * (ver EditorBloques): cualquier ancestro con `transform` convertiría el
 * `position: fixed` en relativo a ese ancestro y el fantasma quedaría corrido.
 */
function FantasmaDia({
  fantasma,
  fantasmaRef,
  dia,
  invalido,
}: {
  fantasma: Fantasma;
  fantasmaRef: React.RefObject<HTMLDivElement | null>;
  dia: DiaAdmin;
  invalido: boolean;
}) {
  return createPortal(
    // `pointer-events-none` no es cosmético: sin eso el fantasma tapa la grilla
    // y `elementsFromPoint` nunca encontraría la semana de abajo.
    <div
      ref={fantasmaRef}
      aria-hidden
      className="pointer-events-none fixed z-[60]"
      style={{
        width: fantasma.ancho,
        height: fantasma.alto,
        left: 0,
        top: 0,
        transform: `translate3d(${fantasma.x - fantasma.offsetX}px, ${fantasma.y - fantasma.offsetY}px, 0)`,
      }}
    >
      <div
        className={`flex h-full w-full items-center justify-center rounded-md shadow-xl ring-2 ${
          dia.completado ? "bg-emerald-500 text-ink" : "bg-surface-high text-body"
        } ${invalido ? "ring-danger" : "ring-blue-light"}`}
      >
        <span className="text-sm font-extrabold">{dia.numeroDia}</span>
      </div>
    </div>,
    document.body,
  );
}
