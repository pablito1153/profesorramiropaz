"use client";

import { createContext, useContext, useEffect, useState, useTransition } from "react";
import { Check, Loader2, Pin } from "lucide-react";

/**
 * El comentario por defecto de cada ejercicio del catálogo se puede pisar
 * desde el constructor, sin ir a la planilla de Ejercicios: el profe arma la
 * nota en el día y la deja para las próximas veces. Lo provee `EditorBloques`
 * y lo usan la tarjeta del ejercicio y la nota del modal de series.
 */
export type NotasPorDefecto = {
  comentarioDe: (ejercicioId: string) => string | null;
  /** Devuelve el error, o null si se guardó. */
  guardar: (ejercicioId: string, comentario: string) => Promise<string | null>;
};

export const NotasPorDefectoContext = createContext<NotasPorDefecto | null>(null);

/**
 * "Usar para las próximas": aparece sólo cuando la nota escrita difiere del
 * comentario por defecto del ejercicio. Si ya había uno, el title dice cuál
 * se reemplaza — no se pisa nada sin verlo. Los días ya armados no cambian.
 */
export function BotonNotaPorDefecto({
  ejercicioId,
  nota,
  className = "",
}: {
  ejercicioId: string;
  nota: string | null;
  className?: string;
}) {
  const notas = useContext(NotasPorDefectoContext);
  const [pendiente, iniciar] = useTransition();
  const [guardada, setGuardada] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!guardada) return;
    const t = setTimeout(() => setGuardada(false), 2500);
    return () => clearTimeout(t);
  }, [guardada]);

  if (!notas) return null;
  const limpia = (nota ?? "").trim();
  const actual = notas.comentarioDe(ejercicioId) ?? "";

  if (guardada) {
    return (
      <p className={`flex items-center gap-1 text-[0.7rem] font-bold text-emerald-500 ${className}`}>
        <Check className="h-3 w-3" /> Guardada para las próximas veces
      </p>
    );
  }
  if (!limpia || limpia === actual) return null;

  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <button
        type="button"
        disabled={pendiente}
        onClick={() =>
          iniciar(async () => {
            setError(null);
            const fallo = await notas.guardar(ejercicioId, limpia);
            if (fallo) setError(fallo);
            else setGuardada(true);
          })
        }
        title={actual ? `Reemplaza la nota por defecto: «${actual}»` : "Se va a poner sola cada vez que agregues este ejercicio"}
        className="flex w-fit items-center gap-1 text-[0.7rem] font-bold text-muted transition-colors hover:text-blue-light disabled:opacity-60"
      >
        {pendiente ? <Loader2 className="h-3 w-3 animate-spin" /> : <Pin className="h-3 w-3" />}
        {actual ? "Reemplazar la nota por defecto con esta" : "Usar esta nota las próximas veces"}
      </button>
      {actual && <p className="truncate text-[0.65rem] italic text-muted">Ahora: «{actual}»</p>}
      {error && <p className="text-[0.7rem] text-danger">{error}</p>}
    </div>
  );
}
