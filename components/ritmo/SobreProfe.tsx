"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { useConversacionAlumno } from "@/components/conversacion/ProveedorConversacionAlumno";
import { HojaInferior } from "@/components/HojaInferior";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { etiquetaSinLeer } from "@/lib/conversaciones";
import { useRutasAlumno } from "./rutas";

/** El globo de la portada en compu: abre la conversación con el profe y cuenta lo que falta leer. En el celular está en `BarraInferior`. */
export function SobreProfe() {
  const { esDemo } = useRutasAlumno();
  const conversacion = useConversacionAlumno();
  const [demoAbierta, setDemoAbierta] = useState(false);
  if (!esDemo && !conversacion.disponible) return null;

  const sinLeer = esDemo ? 2 : conversacion.cantidadSinLeer;
  return (
    <>
      <button
        type="button"
        onClick={() => (esDemo ? setDemoAbierta(true) : conversacion.abrir())}
        aria-haspopup="dialog"
        aria-label={`Conversación con el profe${sinLeer > 0 ? `: ${etiquetaSinLeer(sinLeer)} sin leer` : ""}`}
        className="relative hidden h-11 w-11 shrink-0 items-center justify-center rounded-full bg-night/70 lg:flex text-ink outline-none transition-transform active:scale-95 focus-visible:ring-2 focus-visible:ring-ink"
      >
        <MessageCircle className="h-5 w-5" />
        {sinLeer > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[0.6875rem] font-extrabold tabular-nums text-blue"
          >
            {etiquetaSinLeer(sinLeer)}
          </span>
        )}
      </button>
      {esDemo && <HojaConversacionDemo abierta={demoAbierta} onCerrar={() => setDemoAbierta(false)} />}
    </>
  );
}

/** El chat de mentira de /demo. */
export function HojaConversacionDemo({ abierta, onCerrar }: { abierta: boolean; onCerrar: () => void }) {
  return (
    <PortalCuerpo>
      <HojaInferior abierto={abierta} etiqueta="Conversación de ejemplo" onCerrar={onCerrar}>
        <h2 className="font-display text-2xl uppercase leading-none text-ink">Conversación con el profe</h2>
        <p className="mt-1 text-xs text-muted">Ejemplo. En la app de verdad acá se abre el chat.</p>
        <div className="mt-4 flex flex-col gap-2 text-sm text-body">
          <p className="burbuja-otra max-w-[85%] rounded-2xl rounded-bl-md px-4 py-2.5">¡Muy bien el lunes! Se notó la técnica.</p>
          <p className="burbuja-otra max-w-[85%] rounded-2xl rounded-bl-md px-4 py-2.5">Hoy subimos un poquito el press.</p>
        </div>
      </HojaInferior>
    </PortalCuerpo>
  );
}
