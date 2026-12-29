"use client";

import { useId, useState } from "react";
import Image from "next/image";
import { ChevronDown } from "lucide-react";

/**
 * La nota que Rami deja para antes de empezar, cerrada en un botón: el que la
 * quiere leer la abre, y al que ya la leyó no le empuja los ejercicios hacia
 * abajo. Arranca cerrada cada vez que se cambia de día.
 */
export function MensajeDelDia({ children }: { children: string }) {
  const [abierto, setAbierto] = useState(false);
  const id = useId();
  return (
    <section aria-label="Mensaje de Rami para este día" className="mb-4">
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-expanded={abierto}
        aria-controls={id}
        className="flex min-h-11 items-center gap-2.5 rounded-full bg-surface-high py-1 pl-1 pr-4 text-base font-semibold text-ink outline-none transition-transform duration-200 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-ink"
      >
        <Image src="/email/rami.jpg" alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-full object-cover" />
        Mensaje de Rami
        <ChevronDown
          aria-hidden="true"
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 motion-reduce:transition-none ${abierto ? "rotate-180" : ""}`}
        />
      </button>
      <div
        id={id}
        inert={!abierto}
        className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out motion-reduce:transition-none ${
          abierto ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          {/* Texto plano (React lo escapa), con los saltos de línea del profe. */}
          <p className="mt-2 whitespace-pre-line break-words rounded-2xl bg-surface-high px-4 py-3 text-base leading-relaxed text-ink">{children}</p>
        </div>
      </div>
    </section>
  );
}
