import { Dumbbell, HeartPulse, Layers, Move, Rocket, Zap } from "lucide-react";

const NUMERO_BLOQUE: Record<string, number> = {
  "Bloque 1": 1,
  "Bloque 2": 2,
  "Bloque 3": 3,
  "Bloque 4": 4,
  "Bloque 5": 5,
};

/** "Bloque N": el número solo, encerrado en un círculo — no hay icono así en lucide. */
function CirculoNumero({ numero }: { numero: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-full w-full">
      <circle cx="12" cy="12" r="9" />
      <text x="12" y="16" textAnchor="middle" fontSize="10.5" fontWeight="700" stroke="none" fill="currentColor">
        {numero}
      </text>
    </svg>
  );
}

/** "Aeróbico": figura corriendo con líneas de velocidad — no hay icono así en lucide. */
function Corredor() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <circle cx="15" cy="4" r="1.75" />
      <path d="M15 6.5 12.5 11.5" />
      <path d="M13 8.5 16.5 7" />
      <path d="M13 8.5 10 11" />
      <path d="M12.5 11.5 15.5 14.5 14 18.5" />
      <path d="M12.5 11.5 9 13.5 10.5 17.5" />
      <path d="M4 9h3.5" />
      <path d="M3.5 12.5h4" />
      <path d="M4.5 16h3.5" />
    </svg>
  );
}

/**
 * Icono decorativo por tipo de bloque (ver lib/bloque-nombres.ts): identifica
 * de un vistazo un bloque cerrado sin tener que abrirlo a leer el nombre.
 * Toma el color de texto que traiga `className` (currentColor) — no el
 * color propio de cada tipo de bloque, para que todos los iconos lean
 * parejo con el resto de los detalles.
 */
export function IconoBloque({ nombre, className }: { nombre: string; className?: string }) {
  const numero = NUMERO_BLOQUE[nombre];

  return (
    <span aria-hidden="true" className={className}>
      {numero ? (
        <CirculoNumero numero={numero} />
      ) : nombre === "Movilidad" ? (
        <Move className="h-full w-full" />
      ) : nombre === "Activación" ? (
        <Zap className="h-full w-full" />
      ) : nombre === "Recovery o elongación" ? (
        <HeartPulse className="h-full w-full" />
      ) : nombre === "Fuerza" ? (
        <Dumbbell className="h-full w-full" />
      ) : nombre === "Potencia" ? (
        <Rocket className="h-full w-full" />
      ) : nombre === "Aeróbico" ? (
        <Corredor />
      ) : (
        <Layers className="h-full w-full" />
      )}
    </span>
  );
}
