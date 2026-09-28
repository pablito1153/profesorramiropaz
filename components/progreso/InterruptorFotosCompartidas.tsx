"use client";

import { useId, useState, useTransition } from "react";
import { AlertCircle, Lock, Users } from "lucide-react";
import { cambiarPrivacidadFotosAction } from "@/app/entrenamientos/historial/actions";

/**
 * "Compartir con mi profe": si el profe puede ver las fotos de progreso del
 * alumno. Vive en Historial (junto a las fotos) y en el Perfil (en
 * Privacidad), siempre este mismo componente. Con el interruptor apagado el
 * profe no las ve: el servidor ni se las manda.
 *
 * Cambia al instante y vuelve atrás si el guardado falla.
 */
export function InterruptorFotosCompartidas({ compartidasInicial }: { compartidasInicial: boolean }) {
  const [compartidas, setCompartidas] = useState(compartidasInicial);
  const [error, setError] = useState<string | null>(null);
  const [guardando, startTransition] = useTransition();
  const etiquetaId = useId();

  function cambiar() {
    const nuevo = !compartidas;
    setCompartidas(nuevo);
    setError(null);
    startTransition(async () => {
      const res = await cambiarPrivacidadFotosAction(nuevo);
      if (!res.ok) {
        setCompartidas(!nuevo);
        setError(res.error);
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-high/60 px-3 py-2.5">
        <div className="flex min-w-0 items-start gap-2">
          {compartidas ? (
            <Users className="mt-0.5 h-4 w-4 shrink-0 text-celeste-light" />
          ) : (
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
          )}
          <div className="flex flex-col">
            <span id={etiquetaId} className="text-sm font-bold text-ink">
              Compartir con mi profe
            </span>
            <span className="text-xs text-muted">
              {compartidas ? "Tus fotos las ven vos y tu profe." : "Solo las ves vos: tu profe no tiene acceso."}{" "}
              Las podés borrar cuando quieras.
            </span>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={compartidas}
          aria-labelledby={etiquetaId}
          onClick={cambiar}
          disabled={guardando}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-celeste-light disabled:opacity-60 ${
            compartidas ? "bg-celeste" : "bg-surface-high ring-1 ring-inset ring-muted/40"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 rounded-full bg-ink shadow transition-transform duration-200 ${
              compartidas ? "translate-x-6" : "translate-x-1"
            }`}
          />
        </button>
      </div>
      {error && (
        <p className="flex items-center gap-2 text-xs text-danger">
          <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
