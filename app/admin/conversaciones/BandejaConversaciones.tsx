"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, Loader2, MessagesSquare } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { consultarBandeja, suscribirBandeja } from "@/lib/conversaciones-datos";
import { CONVERSACIONES_POR_PAGINA, cuantasConversacionesPedir, type ItemBandeja } from "@/lib/conversaciones";
import { etiquetaOrigen, resumenUltimo } from "@/lib/conversacion-vista";
import { momentoRelativo } from "@/lib/fecha";
import { Chat } from "@/components/conversacion/Chat";
import { Avatar } from "@/components/FotoPerfil";
import type { CaraAdmin } from "@/lib/fotos-perfil";

export type AlumnoElegido = { id: string; nombre: string; esMio: boolean; responsable: string | null };

/** Varios cambios seguidos (una sesión con comentarios) se reflejan con un solo pedido. */
const MS_AGRUPAR = 400;

function unirBandeja(actual: ItemBandeja[], nuevos: ItemBandeja[]): ItemBandeja[] {
  const porAlumno = new Map(actual.map((i) => [i.alumnoId, i]));
  for (const i of nuevos) porAlumno.set(i.alumnoId, i);
  return [...porAlumno.values()].sort(
    (a, b) => b.ultimoMensajeAt.localeCompare(a.ultimoMensajeAt) || (a.alumnoId < b.alumnoId ? 1 : -1),
  );
}


/**
 * Lista de conversaciones (por actividad, en vivo) y la conversación elegida.
 * En desktop, lado a lado; en mobile, primero la lista y después la
 * conversación con "Volver". La elegida va en la URL (`?alumno=`) sin recargar.
 */
export function BandejaConversaciones({
  inicial,
  elegidoInicial,
  fotos,
}: {
  inicial: ItemBandeja[] | null;
  elegidoInicial: AlumnoElegido | null;
  /** Las fotos de mis alumnos (por id) y las caras de los admins. */
  fotos: { alumnos: Record<string, string>; admins: Record<string, CaraAdmin> };
}) {
  const [items, setItems] = useState<ItemBandeja[]>(inicial ?? []);
  const [errorCarga] = useState(inicial === null);
  const [hayMas, setHayMas] = useState((inicial?.length ?? 0) >= CONVERSACIONES_POR_PAGINA);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [elegido, setElegido] = useState<AlumnoElegido | null>(elegidoInicial);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cargadas = useRef(items.length);
  useEffect(() => {
    cargadas.current = items.length;
  }, [items.length]);

  // Se refresca reemplazando la lista entera (tantas como se ven): así un
  // alumno que le reasignaron a otro profe desaparece en vez de quedar con
  // datos viejos. Por Realtime (cambios en las conversaciones de mis alumnos;
  // un alumno reasignado ya no manda eventos), al volver a la pestaña y al
  // volver la conexión.
  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    let vigente = true;
    function refrescar() {
      if (temporizador.current) return;
      temporizador.current = setTimeout(() => {
        temporizador.current = null;
        if (!supabase) return;
        const pedidas = cuantasConversacionesPedir(cargadas.current);
        consultarBandeja(supabase, undefined, pedidas)
          .then((nuevos) => {
            if (!vigente) return;
            setItems(unirBandeja([], nuevos));
            setHayMas(nuevos.length >= pedidas);
          })
          .catch(() => {});
      }, MS_AGRUPAR);
    }
    function alVolver() {
      if (document.visibilityState === "visible") refrescar();
    }
    const soltar = suscribirBandeja(supabase, refrescar);
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("online", refrescar);
    return () => {
      vigente = false;
      if (temporizador.current) clearTimeout(temporizador.current);
      soltar();
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("online", refrescar);
    };
  }, []);

  // Atrás/adelante del navegador mueve la elegida.
  useEffect(() => {
    function alVolverAtras() {
      const id = new URL(window.location.href).searchParams.get("alumno");
      if (!id) return setElegido(null);
      const item = items.find((i) => i.alumnoId === id);
      if (item) setElegido({ id, nombre: item.nombre, esMio: true, responsable: null });
    }
    window.addEventListener("popstate", alVolverAtras);
    return () => window.removeEventListener("popstate", alVolverAtras);
  }, [items]);

  function elegir(item: ItemBandeja) {
    setElegido({ id: item.alumnoId, nombre: item.nombre, esMio: true, responsable: null });
    window.history.pushState(null, "", `/admin/conversaciones?alumno=${encodeURIComponent(item.alumnoId)}`);
  }

  function volver() {
    setElegido(null);
    window.history.pushState(null, "", "/admin/conversaciones");
  }

  async function cargarMas() {
    const supabase = createClient();
    const ultimo = items.at(-1);
    if (!supabase || !ultimo || cargandoMas) return;
    setCargandoMas(true);
    try {
      const mas = await consultarBandeja(supabase, { ultimoMensajeAt: ultimo.ultimoMensajeAt, alumnoId: ultimo.alumnoId });
      setItems((actual) => unirBandeja(actual, mas));
      setHayMas(mas.length >= CONVERSACIONES_POR_PAGINA);
    } finally {
      setCargandoMas(false);
    }
  }

  // Abierta y leída: su contador baja a 0 sin esperar a Realtime.
  const alLeer = useCallback(() => {
    if (!elegido) return;
    setItems((actual) => actual.map((i) => (i.alumnoId === elegido.id ? { ...i, sinLeer: 0 } : i)));
  }, [elegido]);

  // La base dijo que este alumno ya no es mío (lo reasignaron): sale de la lista
  // y la conversación abierta muestra el aviso en vez de seguir mostrando mensajes.
  const elegidoId = elegido?.id ?? null;
  const alPerderAcceso = useCallback(() => {
    if (!elegidoId) return;
    setItems((actual) => actual.filter((i) => i.alumnoId !== elegidoId));
  }, [elegidoId]);

  return (
    <div className="flex h-[calc(100dvh-14rem)] min-h-[28rem] overflow-hidden rounded-lg border border-surface-high bg-surface lg:h-[calc(100dvh-13rem)]">
      <nav
        aria-label="Conversaciones"
        className={`scroll-blue w-full shrink-0 overflow-y-auto border-surface-high lg:block lg:w-80 lg:border-r ${
          elegido ? "hidden" : "block"
        }`}
      >
        {errorCarga ? (
          <p className="p-5 text-center text-sm text-danger">No se pudieron cargar las conversaciones. Probá recargar.</p>
        ) : items.length === 0 ? (
          <p className="p-5 text-center text-sm text-muted">
            Todavía no hay conversaciones. Cuando un alumno te escriba o comente un entrenamiento, aparece acá.
          </p>
        ) : (
          <ul className="flex flex-col">
            {items.map((item) => {
              const activo = elegido?.id === item.alumnoId;
              const etiqueta = item.ultimo ? etiquetaOrigen(item.ultimo) : null;
              return (
                <li key={item.alumnoId}>
                  <button
                    type="button"
                    onClick={() => elegir(item)}
                    aria-current={activo ? "true" : undefined}
                    className={`flex w-full items-center gap-3 border-b border-surface-high px-4 py-3 text-left transition-colors hover:bg-surface-high/60 ${
                      activo ? "bg-surface-high" : ""
                    }`}
                  >
                    <Avatar
                      url={fotos.alumnos[item.alumnoId] ?? null}
                      nombre={item.nombre}
                      className="h-10 w-10 text-sm"
                      claseIniciales="bg-blue/20 text-ink"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex items-center justify-between gap-2">
                        <span className={`truncate text-sm ${item.sinLeer > 0 ? "font-extrabold text-ink" : "font-bold text-body"}`}>
                          {item.nombre}
                        </span>
                        <span className="shrink-0 text-[0.7rem] text-muted" suppressHydrationWarning>
                          {momentoRelativo(item.ultimoMensajeAt)}
                        </span>
                      </span>
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate text-xs text-muted">
                          {etiqueta && <span className="font-bold text-blue-light/80">{etiqueta} · </span>}
                          {item.ultimo?.autor === "profe" ? "Vos: " : ""}
                          {resumenUltimo(item.ultimo)}
                        </span>
                        {item.sinLeer > 0 && (
                          <span
                            aria-label={`${item.sinLeer} sin leer`}
                            className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-blue px-1.5 text-[0.7rem] font-bold tabular-nums text-ink"
                          >
                            {item.sinLeer > 99 ? "99+" : item.sinLeer}
                          </span>
                        )}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        {hayMas && (
          <button
            type="button"
            onClick={() => void cargarMas()}
            className="flex w-full items-center justify-center gap-2 py-3 text-xs font-bold text-blue-light hover:underline"
          >
            {cargandoMas && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Ver más conversaciones
          </button>
        )}
      </nav>

      <section className={`min-w-0 flex-1 flex-col ${elegido ? "flex" : "hidden lg:flex"}`}>
        {elegido ? (
          <>
            <header className="flex shrink-0 items-center gap-2 border-b border-surface-high px-3 py-2.5">
              <button
                type="button"
                onClick={volver}
                aria-label="Volver a las conversaciones"
                className="flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-surface-high lg:hidden"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <Avatar url={fotos.alumnos[elegido.id] ?? null} nombre={elegido.nombre} className="h-8 w-8 text-[0.65rem]" claseIniciales="bg-blue/20 text-ink" />
              <h2 className="truncate text-sm font-bold text-ink">{elegido.nombre}</h2>
            </header>
            {elegido.esMio ? (
              <Chat
                key={elegido.id}
                alumnoId={elegido.id}
                lado="profe"
                nombreOtro={elegido.nombre}
                conFrases
                alLeer={alLeer}
                alPerderAcceso={alPerderAcceso}
                fotos={{ alumno: fotos.alumnos[elegido.id] ?? null, admins: fotos.admins, responsableId: null }}
                className="flex-1"
              />
            ) : (
              <p className="p-5 text-sm text-muted">
                La conversación es entre {elegido.nombre} y su responsable
                {elegido.responsable ? ` (${elegido.responsable})` : ""}.
              </p>
            )}
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted">
            <MessagesSquare className="h-8 w-8 text-blue-light/60" />
            Elegí un alumno para ver la conversación.
          </div>
        )}
      </section>
    </div>
  );
}
