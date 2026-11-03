"use client";

import { useState } from "react";
import { AlertCircle, Check, CheckCheck, Clock, CornerUpLeft, Pencil } from "lucide-react";
import { formatearPeso } from "@/lib/progreso";
import { etiquetaOrigen, extracto, horaDelMensaje } from "@/lib/conversacion-vista";
import type { LadoConversacion, MensajeConversacion } from "@/lib/conversaciones";
import { AudioMensaje } from "./AudioMensaje";
import { VideoMensaje } from "./VideoMensaje";
import { Avatar } from "@/components/FotoPerfil";

/**
 * Una burbuja de la conversación. Los comentarios del entrenamiento llevan
 * borde punteado y su rótulo de origen; uno archivado (día reabierto) queda
 * plegado y apagado: es rastro, no información vigente. Un mensaje propio se
 * puede editar durante 15 minutos y queda con la marca "editado".
 */
export function BurbujaMensaje({
  mensaje: m,
  lado,
  nombreOtro,
  fotoOtro = null,
  nombreAvatar,
  visto,
  editable,
  editando,
  alResponder,
  alEditar,
  alReintentar,
  alDescartar,
  alIrA,
}: {
  mensaje: MensajeConversacion;
  lado: LadoConversacion;
  /** "El profe" del lado del alumno; el nombre del alumno del lado del profe. */
  nombreOtro: string;
  /** La foto de quien escribió este mensaje, si no es propio. */
  fotoOtro?: string | null;
  /** Para las iniciales cuando no hay foto ("El profe" no sirve: se usa el nombre real si se sabe). */
  nombreAvatar?: string;
  visto: boolean;
  /** Propio y dentro de los 15 minutos (ver `puedeEditar`). */
  editable: boolean;
  /** Es el que se está editando en el compositor. */
  editando: boolean;
  alResponder: (mensaje: MensajeConversacion) => void;
  alEditar: (mensaje: MensajeConversacion) => void;
  alReintentar: (id: string) => void;
  alDescartar: (id: string) => void;
  alIrA: (id: string) => void;
}) {
  const propio = m.autor === lado;
  const [desplegado, setDesplegado] = useState(false);
  const etiqueta = etiquetaOrigen(m);
  const esComentario = m.origen !== "mensaje";
  const autorCita = m.respondeA?.autor ? (m.respondeA.autor === lado ? "Vos" : nombreOtro) : null;

  return (
    <li
      id={`mensaje-${m.id}`}
      className={`flex scroll-mt-16 flex-col gap-1 rounded-lg transition-colors duration-500 data-[resaltado=true]:bg-blue/10 ${
        propio ? "items-end" : "items-start"
      }`}
    >
      {/* Los del otro llevan su cara al lado, abajo, como en cualquier chat; los propios no. */}
      <div className={`flex w-full items-end gap-2 ${propio ? "justify-end" : "justify-start"}`}>
      {!propio && <Avatar url={fotoOtro} nombre={nombreAvatar ?? nombreOtro} className="mb-0.5 h-7 w-7 text-[0.6rem]" />}
      <div
        className={`burbuja-entra max-w-[85%] rounded-2xl px-3.5 py-2 ${
          propio ? "burbuja-propia origin-bottom-right rounded-br-md text-ink" : "burbuja-otra origin-bottom-left rounded-bl-md text-body"
        } ${esComentario ? "border border-dashed border-muted/40" : ""} ${m.archivado ? "opacity-70" : ""} ${
          editando ? "ring-2 ring-blue-light" : ""
        }`}
      >
        {etiqueta && (
          <p className="mb-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light">{etiqueta}</p>
        )}
        {m.respondeA && (
          <button
            type="button"
            onClick={() => m.respondeA && alIrA(m.respondeA.id)}
            className="mb-1 block w-full rounded-md border-l-2 border-blue-light bg-night/30 px-2 py-1 text-left text-xs"
          >
            {autorCita && <span className="block font-bold text-blue-light">{autorCita}</span>}
            <span className="line-clamp-2 text-muted">
              {m.respondeA.texto ? extracto(m.respondeA.texto, 140) : "Mensaje no disponible"}
            </span>
          </button>
        )}
        {m.archivado && (
          <button
            type="button"
            onClick={() => setDesplegado((d) => !d)}
            aria-expanded={desplegado}
            className="text-left text-xs italic text-muted hover:text-body"
          >
            Comentario de un entrenamiento reabierto · {desplegado ? "ocultar" : "ver"}
          </button>
        )}
        {(!m.archivado || desplegado) && m.texto && (
          <p className="whitespace-pre-wrap break-words text-sm leading-snug">{m.texto}</p>
        )}
        {!m.texto && esComentario && !m.archivado && (
          <p className="text-sm italic text-muted">Comentario no disponible</p>
        )}
        {m.videoPath && <VideoMensaje ruta={m.videoPath} />}
        {m.videoVencido && <p className="text-xs italic text-muted">Video no disponible</p>}
        {(m.audioPath || (m.estadoEnvio && m.audioSegundos !== null)) && (
          <AudioMensaje ruta={m.audioPath} segundos={m.audioSegundos} propio={propio} />
        )}
        {m.audioVencido && <p className="text-xs italic text-muted">Audio no disponible</p>}
        {m.pesoSugerido !== null && (
          <p className="mt-0.5 text-xs font-bold text-emerald-500">Peso sugerido: {formatearPeso(m.pesoSugerido)}</p>
        )}
      </div>
      </div>
      <div className={`flex flex-wrap items-center gap-x-1.5 px-1 text-[0.65rem] text-muted ${propio ? "" : "pl-10"}`}>
        <span>
          {propio ? "Vos" : nombreOtro} · {horaDelMensaje(m)}
          {m.editadoEn && " · editado"}
        </span>
        {propio && m.estadoEnvio === "enviando" && (
          <span className="flex items-center gap-0.5">
            <Clock className="h-3 w-3" /> Enviando…
          </span>
        )}
        {propio &&
          !m.estadoEnvio &&
          (visto ? (
            <CheckCheck role="img" aria-label="Visto" className="h-3.5 w-3.5 text-blue-light" />
          ) : (
            <Check role="img" aria-label="Enviado" className="h-3.5 w-3.5" />
          ))}
        {m.estadoEnvio === "error" ? (
          <>
            <span className="flex items-center gap-0.5 text-danger">
              <AlertCircle className="h-3 w-3" /> No se envió
            </span>
            <button type="button" onClick={() => alReintentar(m.id)} className="font-bold text-blue-light hover:underline">
              Reintentar
            </button>
            <button type="button" onClick={() => alDescartar(m.id)} className="hover:text-ink">
              Descartar
            </button>
          </>
        ) : (
          !m.estadoEnvio && (
            <>
              <button
                type="button"
                onClick={() => alResponder(m)}
                className="flex items-center gap-0.5 font-bold text-blue-light/80 hover:text-blue-light"
              >
                <CornerUpLeft className="h-3 w-3" />
                Responder
              </button>
              {editable && (
                <button
                  type="button"
                  onClick={() => alEditar(m)}
                  className="flex items-center gap-0.5 font-bold text-blue-light/80 hover:text-blue-light"
                >
                  <Pencil className="h-3 w-3" />
                  Editar
                </button>
              )}
            </>
          )
        )}
      </div>
    </li>
  );
}
