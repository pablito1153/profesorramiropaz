"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  baseDe,
  borrarBorradorLocal,
  guardarBorradorLocal,
  leerBorradorLocal,
  type BorradorLocal,
} from "./borrador-local";
import { reservarClaves, type BloqueBorrador } from "./tipos";

const ESPERA_MS = 600;

export type EstadoCopiaLocal = "sin-cambios" | "guardada" | "no-se-pudo";

/**
 * Autoguardado local + recuperación del borrador de un editor.
 *
 * Ciclo: al montar busca un borrador previo. Si trae algo distinto de lo que
 * hay en la base lo ofrece (`pendiente`) y NO escribe nada hasta que el admin
 * elija —así el borrador viejo no se pisa con el estado limpio del editor—.
 * Después, mientras haya cambios, los copia a disco con debounce; cuando ya no
 * hay cambios (se guardó en la base o se descartó) borra la copia.
 *
 * Un guardado remoto fallido no toca la copia: sólo `borrar()` o volver a un
 * editor sin cambios la eliminan.
 */
export function useBorradorLocal({
  clave,
  bloques,
  nombre,
  base,
  hayCambios,
  habilitado = true,
}: {
  clave: string;
  bloques: BloqueBorrador[];
  nombre?: string;
  /** Firma de lo guardado en la base ahora (`baseDe` de la referencia). */
  base: string;
  hayCambios: boolean;
  /** false una vez guardado con éxito y mientras se navega: no hay que volver a escribir. */
  habilitado?: boolean;
}) {
  const [fase, setFase] = useState<"leyendo" | "decidiendo" | "activa">("leyendo");
  const [pendiente, setPendiente] = useState<BorradorLocal | null>(null);
  const [resultadoCopia, setResultadoCopia] = useState<EstadoCopiaLocal>("sin-cambios");
  // Sin cambios no hay copia que mostrar: se deriva, no se guarda.
  const copia: EstadoCopiaLocal = hayCambios ? resultadoCopia : "sin-cambios";
  const [guardadoEn, setGuardadoEn] = useState<number | null>(null);

  // Lo último que vio el editor, para el volcado de salida (pagehide/desmontaje),
  // que corre fuera del ciclo de render y no puede leer props viejas.
  const ultimo = useRef({ clave, bloques, nombre, base, hayCambios, habilitado, fase });
  useEffect(() => {
    ultimo.current = { clave, bloques, nombre, base, hayCambios, habilitado, fase };
  });

  // Lectura inicial (una sola vez: el editor se monta con `key` por día/plantilla).
  useEffect(() => {
    const previo = leerBorradorLocal(clave);
    if (previo && baseDe(previo.bloques, previo.nombre) !== base) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- sincroniza con un sistema externo (localStorage) tras la hidratación
      setPendiente(previo);
      setFase("decidiendo");
    } else {
      // Sin borrador, o uno idéntico a lo guardado (nada que recuperar).
      if (previo) borrarBorradorLocal(clave);
      setFase("activa");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- sólo al montar
  }, []);

  // Autoguardado con debounce, o limpieza si ya no hay nada pendiente.
  useEffect(() => {
    if (fase !== "activa" || !habilitado) return;
    if (!hayCambios) {
      borrarBorradorLocal(clave);
      return;
    }
    const t = setTimeout(() => {
      const ahora = Date.now();
      const r = guardarBorradorLocal(clave, { version: 1, guardadoEn: ahora, base, nombre, bloques });
      setResultadoCopia(r === "ok" ? "guardada" : "no-se-pudo");
      if (r === "ok") setGuardadoEn(ahora);
    }, ESPERA_MS);
    return () => clearTimeout(t);
  }, [fase, habilitado, hayCambios, clave, base, nombre, bloques]);

  // Volcado inmediato al esconder la pestaña, cerrar o cambiar de día (desmontaje):
  // no depende de `beforeunload`, escribe sincrónicamente lo último que se vio.
  useEffect(() => {
    function volcar() {
      const u = ultimo.current;
      if (u.fase !== "activa" || !u.habilitado || !u.hayCambios) return;
      guardarBorradorLocal(u.clave, {
        version: 1,
        guardadoEn: Date.now(),
        base: u.base,
        nombre: u.nombre,
        bloques: u.bloques,
      });
    }
    function alCambiarVisibilidad() {
      if (document.visibilityState === "hidden") volcar();
    }
    document.addEventListener("visibilitychange", alCambiarVisibilidad);
    window.addEventListener("pagehide", volcar);
    return () => {
      document.removeEventListener("visibilitychange", alCambiarVisibilidad);
      window.removeEventListener("pagehide", volcar);
      volcar();
    };
  }, []);

  /** El admin eligió recuperar: devuelve lo guardado para que el editor lo cargue. */
  const recuperar = useCallback((): BorradorLocal | null => {
    const recuperado = pendiente;
    if (recuperado) reservarClaves(recuperado.bloques);
    setPendiente(null);
    setFase("activa");
    return recuperado;
  }, [pendiente]);

  const descartar = useCallback(() => {
    borrarBorradorLocal(clave);
    setPendiente(null);
    setFase("activa");
  }, [clave]);

  /** Tras un guardado remoto confirmado. */
  const borrar = useCallback(() => {
    borrarBorradorLocal(clave);
    setResultadoCopia("sin-cambios");
  }, [clave]);

  return {
    pendiente,
    /** La base cambió desde que se empezó este borrador: otra persona (o dispositivo) la modificó. */
    conflicto: pendiente !== null && pendiente.base !== base,
    copia,
    guardadoEn,
    recuperar,
    descartar,
    borrar,
  };
}
