"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircleHeart } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { consultarConversacion, suscribirConversacion } from "@/lib/conversaciones-datos";
import { textoDelAviso } from "@/lib/avisos-profe";
import { tieneSinLeer, type Conversacion } from "@/lib/conversaciones";
import { CAJA_TARJETA } from "./TarjetaInicio";

/**
 * Una tarjeta arriba de las secciones del Inicio cuando el profe escribió algo
 * que el alumno todavía no vio. Lleva a la conversación (`?conversacion=1`
 * abre el modal). El Inicio está fuera de los layouts del alumno, así que no
 * tiene el proveedor: escucha por su cuenta (solo la cabecera).
 */
export function AvisosDelProfe({
  alumnoId,
  conversacionInicial,
  nombreProfe = null,
}: {
  alumnoId: string;
  conversacionInicial: Conversacion | null;
  /** El responsable del alumno, si ya se conoce; si no, "Tu profe". */
  nombreProfe?: string | null;
}) {
  const [conversacion, setConversacion] = useState<Conversacion | null>(conversacionInicial);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    const soltar = suscribirConversacion(supabase, alumnoId, {
      alActualizar: (c) => vigente && setConversacion(c),
    });
    function alVolver() {
      if (document.visibilityState !== "visible" || !supabase) return;
      consultarConversacion(supabase, alumnoId)
        .then((c) => vigente && setConversacion(c))
        .catch(() => {});
    }
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vigente = false;
      soltar();
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [alumnoId]);

  if (!conversacion || !tieneSinLeer(conversacion, "alumno")) return null;

  return (
    <section aria-label="Conversación con el profe" className="flex flex-col gap-3">
      <Link
        href="/entrenamientos?conversacion=1"
        prefetch={false}
        className={`${CAJA_TARJETA} flex-row items-center gap-4 hover:-translate-y-0.5 hover:border-blue-light/45 active:translate-y-0 active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-blue-light`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-[radial-gradient(120%_140%_at_0%_0%,rgb(201_23_37_/_26%),transparent_62%)]"
        />
        <span className="glow-blue relative flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
          <MessageCircleHeart className="h-5 w-5" />
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-blue-light ring-2 ring-surface"
          />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-blue-light">
            Conversación con el profe
          </span>
          <span className="text-base font-extrabold leading-tight text-ink">{textoDelAviso(nombreProfe)}</span>
        </span>
        <ArrowRight className="h-5 w-5 shrink-0 text-blue-light transition-transform group-hover:translate-x-0.5" />
      </Link>
    </section>
  );
}
