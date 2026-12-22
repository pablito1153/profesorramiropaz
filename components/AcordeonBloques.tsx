"use client";

import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Check, ChevronDown } from "lucide-react";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { Franjas } from "./ritmo/Franjas";

type ContextoAcordeon = {
  bloqueAbierto: string | null;
  alternarBloque: (id: string, posicionSuperior: number) => void;
  registrarEncabezado: (id: string, elemento: HTMLElement | null) => void;
};

const Contexto = createContext<ContextoAcordeon | null>(null);

function contenedorConScroll(elemento: HTMLElement): HTMLElement | Window {
  let actual = elemento.parentElement;

  while (actual) {
    const overflowY = window.getComputedStyle(actual).overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && actual.scrollHeight > actual.clientHeight) {
      return actual;
    }
    actual = actual.parentElement;
  }

  return window;
}

/**
 * Mantiene un solo bloque abierto y compensa el espacio que deja el bloque
 * anterior al cerrarse. Así el encabezado elegido queda quieto en pantalla.
 */
export function AcordeonBloques({
  abierto,
  onAbrir,
  children,
}: {
  /** Para manejarlo desde afuera (el índice de la sesión); sin esto, se maneja solo. */
  abierto?: string | null;
  onAbrir?: (id: string | null) => void;
  children: ReactNode;
}) {
  const [propio, setPropio] = useState<string | null>(null);
  const bloqueAbierto = abierto === undefined ? propio : abierto;
  const setBloqueAbierto = onAbrir ?? setPropio;
  const encabezadosRef = useRef(new Map<string, HTMLElement>());
  const anclaRef = useRef<{ id: string; posicionSuperior: number } | null>(null);

  const alternarBloque = useCallback(
    (id: string, posicionSuperior: number) => {
      if (bloqueAbierto === id) {
        anclaRef.current = null;
        setBloqueAbierto(null);
        return;
      }

      anclaRef.current = { id, posicionSuperior };
      setBloqueAbierto(id);
    },
    [bloqueAbierto, setBloqueAbierto],
  );

  const registrarEncabezado = useCallback((id: string, elemento: HTMLElement | null) => {
    if (elemento) encabezadosRef.current.set(id, elemento);
    else encabezadosRef.current.delete(id);
  }, []);

  useLayoutEffect(() => {
    const ancla = anclaRef.current;
    if (!ancla || ancla.id !== bloqueAbierto) return;

    const encabezado = encabezadosRef.current.get(ancla.id);
    if (!encabezado) return;

    const diferencia = encabezado.getBoundingClientRect().top - ancla.posicionSuperior;
    if (Math.abs(diferencia) > 0.5) {
      const contenedor = contenedorConScroll(encabezado);
      if (contenedor === window) window.scrollBy(0, diferencia);
      else (contenedor as HTMLElement).scrollTop += diferencia;
    }

    anclaRef.current = null;
  }, [bloqueAbierto]);

  const valor = useMemo(
    () => ({ bloqueAbierto, alternarBloque, registrarEncabezado }),
    [bloqueAbierto, alternarBloque, registrarEncabezado],
  );

  return (
    <Contexto.Provider value={valor}>
      <div className="flex min-w-0 flex-col">{children}</div>
    </Contexto.Provider>
  );
}

export function BloqueDesplegable({
  id,
  nombre,
  detalle,
  avance,
  children,
}: {
  id: string;
  nombre: string;
  /** Línea chica debajo del nombre, ej. "4 ejercicios". */
  detalle?: string;
  /** Ejercicios hechos sobre el total, en franjas. Sin esto no se muestra avance. */
  avance?: { hechos: number; total: number };
  children: ReactNode;
}) {
  const contexto = useContext(Contexto);
  const contenidoId = useId();
  const encabezadoId = useId();

  if (!contexto) throw new Error("BloqueDesplegable debe usarse dentro de AcordeonBloques");

  const abierto = contexto.bloqueAbierto === id;
  const contenidoRef = useAnimacionDespliegue(abierto);
  const guardarEncabezado = useCallback(
    (elemento: HTMLElement | null) => contexto.registrarEncabezado(id, elemento),
    [contexto, id],
  );

  const alternar = useCallback(
    (elemento: HTMLElement) => {
      contexto.alternarBloque(id, elemento.getBoundingClientRect().top);
    },
    [contexto, id],
  );

  return (
    <section id={`bloque-${id}`} className="scroll-mt-[calc(4.25rem+env(safe-area-inset-top))] border-t border-surface-high first:border-t-0 lg:scroll-mt-4">
      <div
        ref={guardarEncabezado}
        id={encabezadoId}
        role="button"
        tabIndex={0}
        aria-controls={contenidoId}
        aria-expanded={abierto}
        onClick={(evento) => {
          alternar(evento.currentTarget);
        }}
        onKeyDown={(evento) => {
          if (evento.key !== "Enter" && evento.key !== " ") return;
          evento.preventDefault();
          alternar(evento.currentTarget);
        }}
        className="group flex min-h-20 cursor-pointer items-center justify-between gap-4 rounded-md py-4 outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
      >
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <h3 className="font-display text-3xl uppercase leading-[0.95] text-ink sm:text-4xl">{nombre}</h3>
          {detalle && <span className="text-sm text-muted">{detalle}</span>}
        </span>
        {avance && (
          <span className="flex shrink-0 items-center gap-3">
            <span className="sr-only">
              {avance.hechos} de {avance.total} hechos
            </span>
            {avance.hechos >= avance.total ? (
              <Check aria-hidden="true" className="h-6 w-6 text-emerald-400" strokeWidth={3} />
            ) : (
              <span style={{ width: `${Math.min(avance.total, 8) * 0.75}rem` }}>
                <Franjas total={avance.total} hechas={avance.hechos} />
              </span>
            )}
          </span>
        )}
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high text-ink transition-colors group-hover:text-ink">
          <ChevronDown className={`h-5 w-5 transition-transform duration-200 ${abierto ? "rotate-180" : ""}`} />
        </span>
      </div>

      {/* Cerrado se OCULTA, no se desmonta: el día del alumno se envía leyendo
          el DOM (FormData), y con un solo bloque abierto a la vez, desmontar
          los cerrados mandaba nada más que las series del bloque abierto y
          perdía en silencio todo lo cargado en los demás. Mismo criterio que
          las pestañas de SelectorEjercicioGrupo. */}
      <div
        ref={contenidoRef}
        id={contenidoId}
        role="region"
        aria-labelledby={encabezadoId}
        hidden={!abierto}
        className="overflow-hidden"
      >
        <div className="flex flex-col gap-4 pb-8">{children}</div>
      </div>
    </section>
  );
}
