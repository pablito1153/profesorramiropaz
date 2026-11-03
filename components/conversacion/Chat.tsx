"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Loader2, MessagesSquare } from "lucide-react";
import { fechaISO, hoyArgentina } from "@/lib/fecha";
import { armarItems, estaVisto, primerSinLeer } from "@/lib/conversacion-vista";
import { puedeEditar, type LadoConversacion, type MensajeConversacion } from "@/lib/conversaciones";
import { caraDelProfe, SIN_FOTOS, type FotosConversacion } from "@/lib/fotos-perfil";
import { BurbujaMensaje } from "./BurbujaMensaje";
import { Compositor } from "./Compositor";
import { useConversacion, type Escuchar } from "./useConversacion";

/** Sobre qué ejercicio, bloque o día se escribe (al abrir desde un ejercicio). */
export type AnclaChat = {
  diaId: string;
  rutinaEjercicioId?: string;
  rutinaBloqueId?: string;
  nombre: string | null;
};

/** Cuántos píxeles del final cuentan como "estoy abajo de todo". */
const CERCA_DEL_FINAL = 120;

/**
 * La conversación permanente de un alumno, para los dos lados (modal del
 * alumno y bandeja del profe). Abre en lo último (o en "Mensajes sin leer"),
 * carga lo anterior al llegar arriba sin saltar, y solo baja sola si ya
 * estabas abajo; si no, avisa con "Mensajes nuevos". Ocupa el alto que le dé
 * el padre (`className` con alto o flex-1).
 */
export function Chat({
  alumnoId,
  lado,
  nombreOtro,
  escuchar,
  ancla = null,
  alQuitarAncla,
  conFrases = false,
  puedeEscribir = true,
  avisoSinEscritura = "",
  alLeer,
  alPerderAcceso,
  fotos = SIN_FOTOS,
  className = "",
}: {
  alumnoId: string;
  lado: LadoConversacion;
  nombreOtro: string;
  escuchar?: Escuchar;
  ancla?: AnclaChat | null;
  alQuitarAncla?: () => void;
  conFrases?: boolean;
  puedeEscribir?: boolean;
  avisoSinEscritura?: string;
  alLeer?: () => void;
  /** La base dijo que quien mira ya no tiene acceso (reasignaron al alumno a otro profe). */
  alPerderAcceso?: () => void;
  /** Las caras de quienes escriben, para los mensajes del otro lado. */
  fotos?: FotosConversacion;
  className?: string;
}) {
  const estado = useConversacion({ alumnoId, lado, escuchar, alLeer });
  const [respondiendoA, setRespondiendoA] = useState<MensajeConversacion | null>(null);
  const [editando, setEditando] = useState<MensajeConversacion | null>(null);
  const [nuevosAbajo, setNuevosAbajo] = useState(false);
  // El reloj de "Editar": el botón se va solo a los 15 minutos (la base igual lo verifica).
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    const intervalo = window.setInterval(() => setAhora(Date.now()), 30_000);
    return () => window.clearInterval(intervalo);
  }, []);
  const [hoy] = useState(() => fechaISO(hoyArgentina()));
  const lista = useRef<HTMLDivElement>(null);
  const centinela = useRef<HTMLDivElement>(null);
  const cerca = useRef(true);
  const posicionado = useRef(false);
  const ultimoId = useRef<string | null>(null);
  const alturaAntes = useRef<{ alto: number; arriba: number } | null>(null);

  // Sin acceso: se avisa una vez al padre (la bandeja lo saca de la lista).
  const { sinAcceso } = estado;
  useEffect(() => {
    if (sinAcceso) alPerderAcceso?.();
  }, [sinAcceso, alPerderAcceso]);

  const sinLeerId = useMemo(
    () => primerSinLeer(estado.mensajes, lado, estado.leidaAlAbrir),
    [estado.mensajes, lado, estado.leidaAlAbrir],
  );
  const items = useMemo(
    () => armarItems(estado.mensajes, { hoy, primerSinLeerId: sinLeerId }),
    [estado.mensajes, hoy, sinLeerId],
  );

  // Primera carga: al separador de sin leer, o al final.
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el || estado.cargando || posicionado.current) return;
    posicionado.current = true;
    const marca = el.querySelector<HTMLElement>("[data-sin-leer]");
    el.scrollTop = marca ? Math.max(0, marca.offsetTop - 16) : el.scrollHeight;
    ultimoId.current = estado.mensajes.at(-1)?.id ?? null;
  }, [estado.cargando, estado.mensajes]);

  // Llegó una página anterior: se mantiene a la vista lo que se estaba leyendo.
  useLayoutEffect(() => {
    const el = lista.current;
    const antes = alturaAntes.current;
    if (!el || !antes) return;
    alturaAntes.current = null;
    el.scrollTop = el.scrollHeight - antes.alto + antes.arriba;
  }, [estado.mensajes]);

  // Mensaje nuevo al final: baja si ya estabas abajo o si es tuyo; si no, avisa.
  useEffect(() => {
    if (!posicionado.current) return;
    const ultimo = estado.mensajes.at(-1);
    if (!ultimo || ultimo.id === ultimoId.current) return;
    ultimoId.current = ultimo.id;
    const el = lista.current;
    if (!el) return;
    if (cerca.current || ultimo.autor === lado) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    else setNuevosAbajo(true);
  }, [estado.mensajes, lado]);

  // Lo anterior se pide al acercarse al principio.
  const { hayAnteriores, cargarAnteriores } = estado;
  useEffect(() => {
    const el = centinela.current;
    const raiz = lista.current;
    if (!el || !raiz || !hayAnteriores || typeof IntersectionObserver === "undefined") return;
    const observador = new IntersectionObserver(
      (entradas) => {
        if (!posicionado.current || !entradas.some((e) => e.isIntersecting)) return;
        alturaAntes.current = { alto: raiz.scrollHeight, arriba: raiz.scrollTop };
        void cargarAnteriores().finally(() => {
          // Si no llegó nada, que la marca no quede para el próximo cambio.
          requestAnimationFrame(() => {
            alturaAntes.current = null;
          });
        });
      },
      { root: raiz, rootMargin: "200px 0px 0px 0px" },
    );
    observador.observe(el);
    return () => observador.disconnect();
  }, [hayAnteriores, cargarAnteriores]);

  function alScrollear() {
    const el = lista.current;
    if (!el) return;
    cerca.current = el.scrollHeight - el.scrollTop - el.clientHeight < CERCA_DEL_FINAL;
    if (cerca.current && nuevosAbajo) setNuevosAbajo(false);
  }

  function bajar() {
    lista.current?.scrollTo({ top: lista.current.scrollHeight, behavior: "smooth" });
    setNuevosAbajo(false);
  }

  function irA(id: string) {
    const el = document.getElementById(`mensaje-${id}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.dataset.resaltado = "true";
    window.setTimeout(() => delete el.dataset.resaltado, 1600);
  }

  const vacio =
    lado === "alumno"
      ? "Todavía no hay mensajes. Escribile al profe acá: todo lo que le cuentes queda guardado en esta conversación."
      : `Todavía no hay mensajes con ${nombreOtro}.`;

  return (
    <div className={`flex min-h-0 flex-col ${className}`}>
      <div className="relative min-h-0 flex-1">
        <div
          ref={lista}
          onScroll={alScrollear}
          role="log"
          aria-label="Mensajes"
          className="scroll-blue fondo-chat relative h-full overflow-y-auto px-3 py-3"
        >
          {estado.sinAcceso ? (
            <p className="text-sm text-muted">
              {lado === "profe"
                ? `Ya no sos el responsable de ${nombreOtro}: la conversación sigue con su profe actual.`
                : "No se pudo abrir la conversación. Probá recargar la app."}
            </p>
          ) : estado.cargando ? (
            <p className="flex items-center gap-2 text-sm text-muted">
              <Loader2 className="h-4 w-4 animate-spin" /> Cargando…
            </p>
          ) : estado.errorCarga ? (
            <p className="text-sm text-danger">No se pudo cargar la conversación. Probá de nuevo en un rato.</p>
          ) : estado.mensajes.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-blue/15 text-blue-light">
                <MessagesSquare className="h-6 w-6" />
              </span>
              <p className="max-w-xs text-sm text-muted">{vacio}</p>
            </div>
          ) : (
            <>
              <div ref={centinela} aria-hidden="true" className="h-px" />
              {estado.cargandoAnteriores && (
                <p className="flex justify-center py-2 text-muted">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </p>
              )}
              {!estado.hayAnteriores && (
                <p className="pb-2 text-center text-[0.7rem] text-muted">Este es el comienzo de la conversación.</p>
              )}
              <ul className="flex flex-col gap-2">
                {items.map((item) =>
                  item.tipo === "fecha" ? (
                    <li key={item.clave} className="sticky top-0 z-10 flex justify-center py-1">
                      <span className="rounded-full bg-surface-high/90 px-3 py-0.5 text-[0.7rem] font-bold text-muted shadow-sm ring-1 ring-white/5 backdrop-blur">
                        {item.etiqueta}
                      </span>
                    </li>
                  ) : item.tipo === "sin-leer" ? (
                    <li
                      key={item.clave}
                      data-sin-leer
                      className="flex items-center gap-2 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light"
                    >
                      <span aria-hidden="true" className="h-px flex-1 bg-blue-light/40" />
                      Mensajes sin leer
                      <span aria-hidden="true" className="h-px flex-1 bg-blue-light/40" />
                    </li>
                  ) : (
                    <BurbujaMensaje
                      key={item.clave}
                      mensaje={item.mensaje}
                      lado={lado}
                      nombreOtro={nombreOtro}
                      {...caraDelOtro(item.mensaje, lado, fotos, nombreOtro)}
                      visto={estaVisto(item.mensaje, estado.conversacion, lado)}
                      editable={puedeEscribir && !estado.sinAcceso && puedeEditar(item.mensaje, lado, ahora)}
                      editando={editando?.id === item.mensaje.id}
                      alResponder={(mensaje) => {
                        setEditando(null);
                        setRespondiendoA(mensaje);
                      }}
                      alEditar={(mensaje) => {
                        setRespondiendoA(null);
                        setEditando(mensaje);
                      }}
                      alReintentar={(id) => void estado.reintentar(id)}
                      alDescartar={estado.descartar}
                      alIrA={irA}
                    />
                  ),
                )}
              </ul>
            </>
          )}
        </div>
        {nuevosAbajo && (
          <button
            type="button"
            onClick={bajar}
            className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-blue px-3 py-1.5 text-xs font-bold text-ink shadow-lg"
          >
            Mensajes nuevos <ArrowDown className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {estado.sinAcceso ? null : puedeEscribir ? (
        <Compositor
          lado={lado}
          nombreOtro={nombreOtro}
          respondiendoA={respondiendoA}
          alCancelarRespuesta={() => setRespondiendoA(null)}
          editando={editando}
          alCancelarEdicion={() => setEditando(null)}
          alGuardarEdicion={(texto) => {
            if (!editando) return Promise.resolve(null);
            const id = editando.id;
            setEditando(null);
            return estado.editar(id, texto);
          }}
          ancla={ancla}
          alQuitarAncla={alQuitarAncla}
          permitirVideo={lado === "alumno" && Boolean(ancla?.rutinaEjercicioId || ancla?.rutinaBloqueId)}
          conFrases={conFrases}
          alEnviar={async (texto, video, audio) => {
            const resultado = await estado.enviar({
              texto,
              video,
              audio,
              diaId: ancla?.diaId,
              rutinaEjercicioId: ancla?.rutinaEjercicioId,
              rutinaBloqueId: ancla?.rutinaBloqueId,
              nombreAncla: ancla?.nombre ?? null,
              respondeAId: respondiendoA?.id,
              respondeA: respondiendoA,
            });
            if (!resultado.quitado) {
              setRespondiendoA(null);
              alQuitarAncla?.();
            }
            return resultado;
          }}
        />
      ) : (
        <p className="shrink-0 border-t border-surface-high px-3 py-3 text-xs text-muted">{avisoSinEscritura}</p>
      )}
    </div>
  );
}

/** La foto y el nombre (para las iniciales) de quien escribió un mensaje del otro lado. */
function caraDelOtro(
  mensaje: MensajeConversacion,
  lado: LadoConversacion,
  fotos: FotosConversacion,
  nombreOtro: string,
): { fotoOtro: string | null; nombreAvatar: string } {
  if (lado === "profe") return { fotoOtro: fotos.alumno, nombreAvatar: nombreOtro };
  const cara = caraDelProfe(fotos, mensaje.autorAdminId ?? null);
  return { fotoOtro: cara?.url ?? null, nombreAvatar: cara?.nombre ?? nombreOtro };
}
