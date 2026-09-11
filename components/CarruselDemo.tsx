"use client";

import Image from "next/image";
import { Play } from "lucide-react";
import type { MediaEjercicio } from "@/lib/rutinas";

/**
 * Tira horizontal de miniaturas de demostración de un ejercicio (fotos y
 * videos de YouTube). Tocar una la abre a pantalla completa: el modal lo
 * maneja quien use este componente, que solo avisa cuál se tocó y desde qué
 * miniatura (para poder devolverle el foco al cerrar).
 *
 * Las miniaturas son `<span role="button">` y no `<button>`: en la vista previa
 * que ve el profe, la pantalla del alumno se renderiza dentro de un `<fieldset
 * disabled>` para que no se pueda cargar nada, y ahí adentro un `<button>`
 * queda deshabilitado y no responde al click. Mirar la demo no es cargar nada,
 * así que no tiene que caerse junto con el resto del formulario.
 */
export function CarruselDemo({
  media,
  nombreEjercicio,
  onAmpliar,
  className = "scroll-blue flex snap-x gap-2 overflow-x-auto px-1",
}: {
  media: MediaEjercicio[];
  nombreEjercicio: string;
  onAmpliar: (media: MediaEjercicio, disparador: HTMLElement) => void;
  className?: string;
}) {
  if (media.length === 0) return null;

  return (
    <div className={className}>
      {media.map((m) => (
        <span
          key={m.id}
          role="button"
          tabIndex={0}
          onClick={(e) => onAmpliar(m, e.currentTarget)}
          onKeyDown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            // Un <span> no dispara click con Enter/Espacio como un <button>:
            // hay que replicarlo a mano (y frenar el scroll del espacio).
            e.preventDefault();
            onAmpliar(m, e.currentTarget);
          }}
          aria-label={`Ver ${nombreEjercicio} a pantalla completa`}
          className="hover-media relative aspect-video w-full shrink-0 snap-center overflow-hidden rounded-md bg-surface"
        >
          {m.tipo === "imagen" ? (
            <Image
              src={m.url}
              alt={nombreEjercicio}
              fill
              sizes="(min-width: 640px) 480px, 100vw"
              className="object-cover"
            />
          ) : (
            <>
              <Image
                src={`https://img.youtube.com/vi/${m.url}/hqdefault.jpg`}
                alt={nombreEjercicio}
                fill
                unoptimized
                sizes="(min-width: 640px) 480px, 100vw"
                className="object-cover"
              />
              <span className="absolute bottom-2 right-2 flex h-9 w-9 items-center justify-center rounded-full bg-night/70 text-ink">
                <Play className="h-4 w-4" fill="currentColor" />
              </span>
            </>
          )}
        </span>
      ))}
    </div>
  );
}
