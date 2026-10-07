"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircleHeart } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { consultarAvisosDelProfe, suscribirMensajesDelAlumno } from "@/lib/conversaciones-datos";
import { textoDelAviso, type AvisoProfe } from "@/lib/avisos-profe";
import { CAJA_TARJETA } from "./TarjetaInicio";

/**
 * Una tarjeta por conversación con una respuesta del profe sin leer, arriba de
 * las secciones del Inicio. Sin nada sin leer no se dibuja nada. Arranca con lo
 * que trajo el servidor y se mantiene al día por Realtime (y al volver a la
 * pestaña), igual que el puntito de la barra. Solo dentro de la app: sin push ni mail.
 *
 * El Inicio está fuera del layout de /entrenamientos, así que no tiene el
 * proveedor de conversaciones: escucha por su cuenta.
 */
export function AvisosDelProfe({
  alumnoId,
  avisosIniciales,
  nombreProfe = null,
}: {
  alumnoId: string;
  avisosIniciales: AvisoProfe[];
  /** El responsable del alumno, si ya se conoce; si no, "Tu profe". */
  nombreProfe?: string | null;
}) {
  const [avisos, setAvisos] = useState<AvisoProfe[]>(avisosIniciales);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;

    function actualizar() {
      if (!supabase) return;
      consultarAvisosDelProfe(supabase, alumnoId)
        .then((lista) => vigente && setAvisos(lista))
        .catch(() => {});
    }

    const dejarDeEscuchar = suscribirMensajesDelAlumno(supabase, alumnoId, (mensaje) => {
      if (mensaje.autor === "profe") actualizar();
    });
    function alVolver() {
      if (document.visibilityState === "visible") actualizar();
    }
    document.addEventListener("visibilitychange", alVolver);

    return () => {
      vigente = false;
      dejarDeEscuchar();
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [alumnoId]);

  if (avisos.length === 0) return null;

  return (
    <section aria-label="Conversación con el profe" className="flex flex-col gap-3">
      {avisos.map((aviso, i) => (
        <Link
          key={aviso.diaId}
          href={`/entrenamientos?dia=${encodeURIComponent(aviso.diaId)}`}
          style={{ animationDelay: `${i * 60}ms` }}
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
            <span className="text-base font-extrabold leading-tight text-ink">
              {textoDelAviso(nombreProfe, aviso.etiqueta)}
            </span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-blue-light transition-transform group-hover:translate-x-0.5" />
        </Link>
      ))}
    </section>
  );
}
