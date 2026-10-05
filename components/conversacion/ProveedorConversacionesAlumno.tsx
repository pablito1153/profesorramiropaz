"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { consultarDiasSinLeerAlumno, suscribirMensajesDelAlumno } from "@/lib/conversaciones-datos";

type Contexto = {
  /** Días de entrenamiento donde el profe escribió y el alumno todavía no lo vio. */
  diasSinLeer: ReadonlySet<string>;
  /** Avisa que un día está a la vista (lo que llegue ahí se lee al toque). Devuelve la función para soltarlo. */
  alAbrirDia: (diaId: string) => () => void;
  /** El alumno leyó ese día. */
  alLeerDia: (diaId: string) => void;
};

const VACIO: Contexto = {
  diasSinLeer: new Set(),
  alAbrirDia: () => () => {},
  alLeerDia: () => {},
};

const ContextoConversaciones = createContext<Contexto>(VACIO);

/**
 * Qué días tienen algo nuevo del profe, para el puntito del día y el de
 * "Entrenamiento" en la barra. Arranca con lo que trajo el layout y se
 * mantiene al día por Realtime. Si no hay proveedor (el lado del profe),
 * `useConversacionesAlumno` devuelve algo vacío que no hace nada.
 */
export function ProveedorConversacionesAlumno({
  alumnoId,
  diasSinLeerIniciales,
  children,
}: {
  alumnoId: string;
  diasSinLeerIniciales: string[];
  children: React.ReactNode;
}) {
  const [diasSinLeer, setDiasSinLeer] = useState<ReadonlySet<string>>(() => new Set(diasSinLeerIniciales));
  const abiertos = useRef<Map<string, number>>(new Map());

  const alLeerDia = useCallback((diaId: string) => {
    setDiasSinLeer((actual) => {
      if (!actual.has(diaId)) return actual;
      const siguiente = new Set(actual);
      siguiente.delete(diaId);
      return siguiente;
    });
  }, []);

  const alAbrirDia = useCallback((diaId: string) => {
    abiertos.current.set(diaId, (abiertos.current.get(diaId) ?? 0) + 1);
    return () => {
      const quedan = (abiertos.current.get(diaId) ?? 1) - 1;
      if (quedan <= 0) abiertos.current.delete(diaId);
      else abiertos.current.set(diaId, quedan);
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;

    const dejarDeEscuchar = suscribirMensajesDelAlumno(supabase, alumnoId, (mensaje) => {
      // Solo lo del profe cuenta, y no si ese día ya está a la vista (ahí se lee al llegar).
      if (mensaje.autor !== "profe" || abiertos.current.has(mensaje.diaId)) return;
      setDiasSinLeer((actual) => (actual.has(mensaje.diaId) ? actual : new Set(actual).add(mensaje.diaId)));
    });

    // Al volver a la pestaña se pone al día, por lo que se haya perdido con la conexión cortada.
    function alVolver() {
      if (document.visibilityState !== "visible" || !supabase) return;
      consultarDiasSinLeerAlumno(supabase, alumnoId)
        .then((dias) => setDiasSinLeer(new Set(dias.filter((d) => !abiertos.current.has(d)))))
        .catch(() => {});
    }
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      dejarDeEscuchar();
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [alumnoId]);

  const valor = useMemo(() => ({ diasSinLeer, alAbrirDia, alLeerDia }), [diasSinLeer, alAbrirDia, alLeerDia]);
  return <ContextoConversaciones value={valor}>{children}</ContextoConversaciones>;
}

export function useConversacionesAlumno(): Contexto {
  return useContext(ContextoConversaciones);
}
