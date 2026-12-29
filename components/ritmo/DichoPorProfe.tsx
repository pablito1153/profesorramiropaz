"use client";

import { useConversacionAlumno } from "@/components/conversacion/ProveedorConversacionAlumno";
import { Avatar } from "@/components/FotoPerfil";

/**
 * La indicación que el profe le dejó a un ejercicio, con su cara al lado: es la
 * misma foto que en el chat (la carga desde el panel). Sin foto, sus iniciales.
 */
export function DichoPorProfe({ texto }: { texto: string }) {
  const { caraProfe } = useConversacionAlumno();
  return (
    <p className="flex items-start gap-3 text-base leading-snug text-ink">
      <Avatar
        url={caraProfe?.url ?? null}
        nombre={caraProfe?.nombre ?? "Ramiro Paz"}
        className="h-12 w-12 text-base"
        claseIniciales="bg-blue text-ink"
      />
      {/* Con un renglón queda centrado con la cara; con más, arranca arriba. */}
      <span className="min-w-0 self-center whitespace-pre-line break-words">
        <span className="sr-only">Indicación del profe: </span>
        {texto}
      </span>
    </p>
  );
}
