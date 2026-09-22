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
import { useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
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
  acento = "text-blue-light",
  style,
  children,
}: {
  id: string;
  nombre: string;
  acento?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const contexto = useContext(Contexto);
  const contenidoId = useId();
  const encabezadoId = useId();
  const reducirMovimiento = useReducedMotion();
  const contenidoRef = useRef<HTMLDivElement>(null);

  if (!contexto) throw new Error("BloqueDesplegable debe usarse dentro de AcordeonBloques");

  const abierto = contexto.bloqueAbierto === id;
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

  useLayoutEffect(() => {
    const contenido = contenidoRef.current;
    if (!abierto || !contenido || reducirMovimiento) return;

    const alturaFinal = contenido.getBoundingClientRect().height;
    const animacion = contenido.animate(
      [
        { height: "0px", opacity: 0, transform: "translateY(-10px)" },
        { height: `${alturaFinal}px`, opacity: 1, transform: "translateY(0)" },
      ],
      {
        duration: 360,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        fill: "both",
      },
    );

    void animacion.finished.then(() => animacion.cancel()).catch(() => {});
    return () => animacion.cancel();
  }, [abierto, reducirMovimiento]);

  return (
    <section className="overflow-hidden rounded-lg bg-surface p-3" style={style}>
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
        className="flex cursor-pointer items-center justify-between gap-2 rounded-sm px-1 py-1 outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
      >
        <span className="flex items-center gap-2">
          <IconoBloque
            nombre={nombre}
            className={`h-8 w-8 shrink-0 transition-[transform,opacity] duration-200 ${acento} ${
              abierto ? "scale-90 opacity-70" : ""
            }`}
          />
          <h3 className="text-xs font-bold uppercase tracking-wide text-body">{nombre}</h3>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </div>

      {abierto && (
        <div
          ref={contenidoRef}
          id={contenidoId}
          role="region"
          aria-labelledby={encabezadoId}
          className="overflow-hidden"
        >
          <div className="flex flex-col gap-3 pt-3">{children}</div>
        </div>
      )}
    </section>
  );
}
