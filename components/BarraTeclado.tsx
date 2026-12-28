"use client";

import { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { PortalCuerpo } from "@/components/PortalCuerpo";

const SELECTOR_CAMPOS = 'input[inputmode="numeric"], input[inputmode="decimal"]';

/** Los casilleros numéricos del formulario que se ven y se pueden tocar, en orden de pantalla. */
function camposDe(formulario: HTMLFormElement): HTMLInputElement[] {
  return Array.from(formulario.querySelectorAll<HTMLInputElement>(SELECTOR_CAMPOS)).filter(
    (campo) => !campo.disabled && campo.offsetParent !== null,
  );
}

function esCampoNumerico(el: Element | null): el is HTMLInputElement {
  return el instanceof HTMLInputElement && el.matches(SELECTOR_CAMPOS) && el.form !== null;
}

/**
 * El casillero al que se pasa desde `actual`. Desde uno de kilos se saltean las
 * reps que ya están puestas: quien carga todo al final va de kilo en kilo.
 */
function destinoDe(actual: HTMLInputElement, paso: 1 | -1): HTMLInputElement | undefined {
  if (!actual.form) return undefined;
  const campos = camposDe(actual.form);
  const indice = campos.indexOf(actual);
  if (indice === -1) return undefined;
  let i = indice + paso;
  if (actual.inputMode === "decimal") while (campos[i] && campos[i].inputMode !== "decimal" && campos[i].value !== "") i += paso;
  return campos[i];
}

/**
 * Pasa al casillero numérico siguiente (o anterior) del mismo formulario.
 * Devuelve false si no hay más en esa dirección.
 */
export function moverCampo(actual: HTMLInputElement, paso: 1 | -1): boolean {
  const destino = destinoDe(actual, paso);
  if (!destino) return false;
  destino.focus();
  destino.select();
  destino.scrollIntoView({ block: "center", behavior: "smooth" });
  return true;
}

/**
 * Enter dentro de un casillero numérico: pasa al siguiente, o cierra el
 * teclado si era el último. Nunca deja que el Enter envíe el formulario: eso
 * sería "Terminar entrenamiento" con la carga a medias.
 *
 * Va en el `onKeyDown` del `<form>`; los textarea (comentarios) quedan afuera
 * para que Enter siga haciendo salto de línea.
 */
export function manejarEnterEnFormulario(e: React.KeyboardEvent<HTMLFormElement>) {
  if (e.key !== "Enter" || !esCampoNumerico(e.target as Element)) return;
  e.preventDefault();
  const campo = e.target as HTMLInputElement;
  if (!moverCampo(campo, 1)) campo.blur();
}

/**
 * Barra pegada arriba del teclado cuando el alumno edita un casillero
 * numérico (reps, minutos, segundos, kilos).
 *
 * Existe porque el teclado numérico del iPhone no tiene tecla Enter: el único
 * "Listo" era el ✓ chiquito de Safari, lejos del casillero, y en la app
 * instalada ni aparece. Acá van Anterior / Siguiente / Listo, grandes.
 *
 * Los botones no le sacan el foco al casillero (`preventDefault` en
 * pointerdown), así el teclado no parpadea al tocarlos.
 */
export function BarraTeclado() {
  const [campo, setCampo] = useState<HTMLInputElement | null>(null);
  const [alturaTeclado, setAlturaTeclado] = useState(0);

  useEffect(() => {
    const alEnfocar = (e: FocusEvent) => {
      if (esCampoNumerico(e.target as Element)) setCampo(e.target as HTMLInputElement);
    };
    // El foco pasa por "nada" un instante al saltar de un casillero a otro:
    // se espera un tick para no ocultar y volver a mostrar la barra.
    const alDesenfocar = () => {
      setTimeout(() => {
        if (!esCampoNumerico(document.activeElement)) setCampo(null);
      }, 0);
    };
    document.addEventListener("focusin", alEnfocar);
    document.addEventListener("focusout", alDesenfocar);
    return () => {
      document.removeEventListener("focusin", alEnfocar);
      document.removeEventListener("focusout", alDesenfocar);
    };
  }, []);

  // En iOS el teclado achica el viewport visual pero no el de layout, así que
  // un `fixed; bottom: 0` quedaría tapado: se sube lo que ocupa el teclado.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const medir = () => setAlturaTeclado(Math.max(0, window.innerHeight - vv.height - vv.offsetTop));
    medir();
    vv.addEventListener("resize", medir);
    vv.addEventListener("scroll", medir);
    return () => {
      vv.removeEventListener("resize", medir);
      vv.removeEventListener("scroll", medir);
    };
  }, []);

  const mover = useCallback(
    (paso: 1 | -1) => {
      if (campo) moverCampo(campo, paso);
    },
    [campo],
  );

  if (!campo) return null;

  const mantenerFoco = (e: React.PointerEvent) => e.preventDefault();
  const BOTON =
    "flex h-11 items-center justify-center rounded-full bg-surface-high px-5 text-ink transition-[transform,opacity] active:scale-95 disabled:opacity-30";

  return (
    <PortalCuerpo>
      <div
        role="toolbar"
        data-barra-teclado
        aria-label="Teclado numérico"
        style={{ bottom: alturaTeclado }}
        className="fixed inset-x-0 z-[85] flex items-center gap-2 border-t border-surface-high bg-night/95 px-3 py-2 backdrop-blur"
      >
        <button
          type="button"
          onPointerDown={mantenerFoco}
          onClick={() => mover(-1)}
          disabled={!destinoDe(campo, -1)}
          aria-label="Casillero anterior"
          className={BOTON}
        >
          <ChevronUp className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={mantenerFoco}
          onClick={() => mover(1)}
          disabled={!destinoDe(campo, 1)}
          aria-label="Casillero siguiente"
          className={BOTON}
        >
          <ChevronDown className="h-5 w-5" />
        </button>
        <button
          type="button"
          onPointerDown={mantenerFoco}
          onClick={() => campo.blur()}
          className="ml-auto flex h-11 items-center justify-center fondo-hecho rounded-full px-8 font-display text-xl transition-transform active:scale-95"
        >
          Listo
        </button>
      </div>
    </PortalCuerpo>
  );
}
