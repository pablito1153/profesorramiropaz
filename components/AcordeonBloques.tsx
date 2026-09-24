"use client";

import {
  createContext,
  type CSSProperties,
  type ReactNode,
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { ChevronDown } from "lucide-react";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";
import { IconoBloque } from "./IconoBloque";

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
export function AcordeonBloques({ children }: { children: ReactNode }) {
  const [bloqueAbierto, setBloqueAbierto] = useState<string | null>(null);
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
    [bloqueAbierto],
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
      <div className="flex flex-col gap-4">{children}</div>
    </Contexto.Provider>
  );
}

export function BloqueDesplegable({
  id,
  nombre,
  detalle,
  acento = "text-blue-light",
  fondoIcono = "bg-blue/20",
  style,
  children,
}: {
  id: string;
  nombre: string;
  /** Línea chica debajo del nombre, ej. "4 ejercicios". */
  detalle?: string;
  /** Color del ícono del bloque (clase de texto) y del recuadro que lo envuelve (clase de fondo). */
  acento?: string;
  fondoIcono?: string;
  style?: CSSProperties;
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
    <section className="overflow-hidden rounded-lg border border-surface-high/70 bg-surface p-3" style={style}>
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
        className="group flex cursor-pointer items-center justify-between gap-3 rounded-md p-1 outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
      >
        <span className="flex min-w-0 items-center gap-3">
          <span
            className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-md transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none ${fondoIcono} ${
              abierto ? "scale-95" : "group-hover:scale-105"
            }`}
          >
            <IconoBloque nombre={nombre} className={`h-7 w-7 shrink-0 ${acento}`} />
          </span>
          <span className="flex min-w-0 flex-col">
            <h3 className="truncate font-display text-2xl uppercase leading-[0.95] tracking-tight text-ink">{nombre}</h3>
            {detalle && <span className="mt-0.5 text-xs font-semibold text-muted">{detalle}</span>}
          </span>
        </span>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-high/80 text-muted transition-colors group-hover:text-ink">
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
        <div className="flex flex-col gap-3 pt-3">{children}</div>
      </div>
    </section>
  );
}
