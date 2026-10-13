"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { consultarConversacion, suscribirConversacion } from "@/lib/conversaciones-datos";
import { tieneSinLeer, type Conversacion } from "@/lib/conversaciones";
import type { AnclaChat } from "./Chat";
import type { Escuchar, ManejadoresConversacion } from "./useConversacion";
import { ModalConversacion } from "./ModalConversacion";

type Contexto = {
  /** Falso fuera del área del alumno (el lado del profe): todo lo demás no hace nada. */
  disponible: boolean;
  alumnoId: string | null;
  conversacion: Conversacion | null;
  /** El profe escribió algo que el alumno todavía no vio: puntito del sobre. */
  sinLeer: boolean;
  abierta: boolean;
  abrir: (ancla?: AnclaChat) => void;
  cerrar: () => void;
  /** El canal único de Realtime del alumno, compartido (modal, día, Inicio no: está fuera del layout). */
  escuchar: Escuchar;
};

const VACIO: Contexto = {
  disponible: false,
  alumnoId: null,
  conversacion: null,
  sinLeer: false,
  abierta: false,
  abrir: () => {},
  cerrar: () => {},
  escuchar: () => () => {},
};

const ContextoConversacion = createContext<Contexto>(VACIO);

/**
 * La conversación del alumno en sus pantallas (/entrenamientos y /nutricion):
 * UN canal de Realtime, el estado "sin leer" del sobre y el modal, que se abre
 * desde el sobre del dock, la barra lateral, "Responder" en un ejercicio o el
 * link del Inicio (`?conversacion=1`).
 */
export function ProveedorConversacionAlumno({
  alumnoId,
  conversacionInicial,
  children,
}: {
  alumnoId: string;
  conversacionInicial: Conversacion | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [conversacion, setConversacion] = useState<Conversacion | null>(conversacionInicial);
  const [abierta, setAbierta] = useState(false);
  const [ancla, setAncla] = useState<AnclaChat | null>(null);
  const oyentes = useRef(new Set<ManejadoresConversacion>());

  // Navegar cierra el modal (como los del nav). Ajustado durante el render, mismo patrón que NavEntrenamientos.
  const [pathnamePrevio, setPathnamePrevio] = useState(pathname);
  if (pathname !== pathnamePrevio) {
    setPathnamePrevio(pathname);
    setAbierta(false);
    setAncla(null);
  }

  const abrir = useCallback((nuevaAncla?: AnclaChat) => {
    setAncla(nuevaAncla ?? null);
    setAbierta(true);
  }, []);
  const cerrar = useCallback(() => {
    setAbierta(false);
    setAncla(null);
  }, []);

  const escuchar = useCallback<Escuchar>((manejadores) => {
    oyentes.current.add(manejadores);
    return () => {
      oyentes.current.delete(manejadores);
    };
  }, []);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    // La cabecera (el puntito del sobre), por lo que se haya perdido con la conexión cortada.
    function refrescarCabecera() {
      if (!supabase) return;
      consultarConversacion(supabase, alumnoId)
        .then((c) => c && setConversacion(c))
        .catch(() => {});
    }
    const soltar = suscribirConversacion(supabase, alumnoId, {
      alInsertar: (evento) => oyentes.current.forEach((o) => o.alInsertar?.(evento)),
      alCambiarMensaje: (evento) => oyentes.current.forEach((o) => o.alCambiarMensaje?.(evento)),
      alActualizar: (c) => {
        setConversacion(c);
        oyentes.current.forEach((o) => o.alActualizar?.(c));
      },
      // También al reconectarse: se pone al día la cabecera y cada oyente pide lo suyo.
      alConectar: () => {
        refrescarCabecera();
        oyentes.current.forEach((o) => o.alConectar?.());
      },
    });
    function alVolver() {
      if (document.visibilityState === "visible") refrescarCabecera();
    }
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", refrescarCabecera);
    return () => {
      soltar();
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("online", refrescarCabecera);
    };
  }, [alumnoId]);

  // Link del Inicio: /entrenamientos?conversacion=1 abre el modal y limpia la URL.
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("conversacion") !== "1") return;
    url.searchParams.delete("conversacion");
    window.history.replaceState(window.history.state, "", url.toString());
    // eslint-disable-next-line react-hooks/set-state-in-effect -- se lee la URL una sola vez, al montar
    setAbierta(true);
  }, []);

  // Se leyó en el modal: el puntito se apaga sin esperar a Realtime.
  const alLeer = useCallback(() => {
    setConversacion((c) => (c ? { ...c, leidaAlumnoAt: new Date().toISOString() } : c));
  }, []);

  const sinLeer = conversacion ? tieneSinLeer(conversacion, "alumno") : false;
  const valor = useMemo<Contexto>(
    () => ({ disponible: true, alumnoId, conversacion, sinLeer, abierta, abrir, cerrar, escuchar }),
    [alumnoId, conversacion, sinLeer, abierta, abrir, cerrar, escuchar],
  );

  return (
    <ContextoConversacion value={valor}>
      {children}
      <ModalConversacion
        abierta={abierta}
        alCerrar={cerrar}
        alumnoId={alumnoId}
        ancla={ancla}
        alQuitarAncla={() => setAncla(null)}
        escuchar={escuchar}
        alLeer={alLeer}
      />
    </ContextoConversacion>
  );
}

export function useConversacionAlumno(): Contexto {
  return useContext(ContextoConversacion);
}
