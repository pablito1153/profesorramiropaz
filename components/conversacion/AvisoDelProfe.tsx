"use client";

import { MessageSquareReply } from "lucide-react";
import { ultimoDelProfeAnclado } from "@/lib/conversaciones";
import { useMensajesDelDia } from "./MensajesDelDia";

/** "42,5": el número como lo escribe el alumno, sin unidad. */
function numeroCorto(n: number): string {
  return String(n).replace(".", ",");
}

/**
 * Lo que el profe le dijo al alumno sobre UN ejercicio (o bloque AMRAP/EMOM)
 * del día: un renglón "Rami: …" con su último mensaje anclado, el peso que
 * sugirió ("Rami sugiere 42,5 kg · tu último fue 40") y un botón que abre el
 * hilo del día filtrado por ese ejercicio. No muestra nada si el profe no
 * escribió sobre él (o fuera del día del alumno, p. ej. la vista previa).
 */
export function AvisoDelProfe({
  rutinaEjercicioId,
  rutinaBloqueId,
  ejercicioId,
  ultimoPeso = null,
  conSugerencia = true,
}: {
  rutinaEjercicioId?: string;
  rutinaBloqueId?: string;
  /** El ejercicio del catálogo: con él se busca el peso sugerido, que vale en cualquier día. */
  ejercicioId?: string;
  /** Lo último que el alumno cargó en este ejercicio, para compararlo con la sugerencia. */
  ultimoPeso?: number | null;
  /** Falso en un día ya terminado: la sugerencia era para cargar. */
  conSugerencia?: boolean;
}) {
  const estado = useMensajesDelDia();
  if (!estado || estado.lado !== "alumno") return null;

  const ancla = { rutinaEjercicioId, rutinaBloqueId };
  const ultimo = ultimoDelProfeAnclado(estado.mensajes, ancla);
  const peso = conSugerencia && ejercicioId ? estado.pesoSugeridoPara(ejercicioId) : null;
  const texto = ultimo?.texto ?? "";
  // Sin nada del profe en este ejercicio, el alumno igual tiene cómo empezar: escribirle o mostrarle su técnica en video.
  if (!texto && peso === null) {
    return (
      <button
        type="button"
        onClick={() => estado.abrirHilo(ancla)}
        className="flex w-fit items-center gap-1 text-xs font-bold text-blue-light hover:underline"
      >
        <MessageSquareReply className="h-3.5 w-3.5" />
        Escribirle al profe o mandarle un video
      </button>
    );
  }
  // Respuesta del profe que el alumno todavía no vio (se apaga al abrir o ver el hilo del día).
  const sinLeer = Boolean(
    (rutinaEjercicioId && estado.anclasSinLeer.has(rutinaEjercicioId)) ||
      (rutinaBloqueId && estado.anclasSinLeer.has(rutinaBloqueId)),
  );

  return (
    <div className="flex flex-col gap-1.5 rounded-md border-l-2 border-blue-light/70 bg-blue/10 px-3 py-2 text-xs leading-relaxed text-body">
      {sinLeer && (
        <p className="flex items-center gap-1.5 text-[0.6875rem] font-bold uppercase tracking-[0.08em] text-blue-light">
          <span aria-hidden="true" className="h-2 w-2 rounded-full bg-blue-light" />
          Respuesta nueva
        </p>
      )}
      {peso !== null && (
        <p className="font-bold text-ink">
          Rami sugiere {numeroCorto(peso)} kg{ultimoPeso !== null && ` · tu último fue ${numeroCorto(ultimoPeso)}`}
        </p>
      )}
      {texto && (
        <p className="line-clamp-3 whitespace-pre-wrap break-words">
          <span className="font-bold text-blue-light">Rami:</span> {texto}
        </p>
      )}
      <button
        type="button"
        onClick={() => estado.abrirHilo(ancla)}
        className="flex w-fit items-center gap-1 font-bold text-blue-light hover:underline"
      >
        <MessageSquareReply className="h-3.5 w-3.5" />
        Responder
      </button>
    </div>
  );
}
