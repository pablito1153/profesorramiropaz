"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { consultarNoLeidas, marcarNotificacionesLeidas } from "@/lib/notificaciones-datos";
import {
  actualizarNotificacion,
  agregarNotificacion,
  mapearFilaNotificacion,
  marcarLeidaEnEstado,
  marcarTodasEnEstado,
  type EstadoCampana,
  type FilaNotificacion,
} from "@/lib/notificaciones";

/** Como mucho una vez cada tanto se vuelven a pedir las no leídas al volver a la pestaña. */
const MS_ENTRE_SINCRONIZACIONES = 30_000;

export type Notificaciones = EstadoCampana & {
  marcarLeida: (id: string) => void;
  marcarTodas: () => void;
};

/**
 * Las notificaciones sin leer del admin (el botón verde y su modal, y lo que la
 * página de Comentarios marca como leído). Lo usa una sola vez
 * `ProveedorNotificaciones`, en el layout. Arranca con lo que trajo el layout
 * desde el servidor y después se mantiene al día solo:
 * - Realtime: cada INSERT en `notificaciones` para este admin aparece arriba
 *   sin recargar (la RLS hace que solo lleguen las propias);
 * - al volver a la pestaña o reconectarse, se vuelve a pedir todo, por lo que
 *   se haya perdido con la conexión cortada o lo leído en otra pestaña.
 *
 * Marcar como leída es optimista: se ve al toque y, si la base lo rechaza, se
 * vuelve a pedir el estado real. Todo va con el cliente del navegador (sesión
 * del admin + RLS), no con server actions: así no se cruza con la navegación
 * al tocar una notificación ni suma invocaciones.
 */
export function useEstadoNotificaciones(adminId: string, inicial: EstadoCampana): Notificaciones {
  const [estado, setEstado] = useState(inicial);
  // Si el layout se vuelve a renderizar en el servidor (un refresh o un
  // revalidatePath), llega una foto nueva de la base: manda esa.
  const [inicialVisto, setInicialVisto] = useState(inicial);
  if (inicial !== inicialVisto) {
    setInicialVisto(inicial);
    setEstado(inicial);
  }

  const ultimaSincronizacion = useRef(0);
  // Sube con cada cambio local (marcar, o una nueva por Realtime): una
  // respuesta del servidor pedida antes de ese cambio llega vieja y se descarta.
  const version = useRef(0);

  const sincronizar = useCallback(
    async (forzar = false) => {
      const supabase = createClient();
      if (!supabase) return;
      const ahora = Date.now();
      if (!forzar && ahora - ultimaSincronizacion.current < MS_ENTRE_SINCRONIZACIONES) return;
      ultimaSincronizacion.current = ahora;
      const versionPedida = version.current;
      try {
        const fresco = await consultarNoLeidas(supabase, adminId);
        if (version.current === versionPedida) setEstado(fresco);
      } catch {
        // Sin conexión o la sesión venció: se queda con lo que tenía.
      }
    },
    [adminId],
  );

  useEffect(() => {
    // Lo que trajo el layout es de recién: no hace falta pedirlo de nuevo enseguida.
    ultimaSincronizacion.current = Date.now();

    function alVolver() {
      if (document.visibilityState === "visible") void sincronizar();
    }
    document.addEventListener("visibilitychange", alVolver);

    const supabase = createClient();
    let canal: ReturnType<NonNullable<typeof supabase>["channel"]> | null = null;
    let desmontado = false;

    async function suscribir() {
      if (!supabase) return;
      // Antes de unirse al canal hay que darle a Realtime el token de la sesión:
      // realtime-js lo pide recién al conectar (en paralelo), y si el canal se
      // une antes va como `anon`, que no tiene permisos sobre la tabla, y la
      // base rechaza la suscripción. Sin argumentos sigue tomándolo de la
      // sesión, así los tokens renovados se aplican solos.
      await supabase.realtime.setAuth();
      if (desmontado) return;

      // Nombre único por montaje: realtime-js devuelve el canal existente si el
      // nombre se repite, y en desarrollo (Strict Mode) el efecto se monta dos
      // veces antes de que termine de irse el primero.
      let yaSuscripto = false;
      canal = supabase
        .channel(`notificaciones-${adminId}-${Math.random().toString(36).slice(2)}`)
        .on(
          "postgres_changes",
          { event: "INSERT", schema: "public", table: "notificaciones", filter: `admin_id=eq.${adminId}` },
          (payload) => {
            const nueva = mapearFilaNotificacion(payload.new as FilaNotificacion);
            if (!nueva) return;
            version.current += 1;
            setEstado((actual) => agregarNotificacion(actual, nueva));
          },
        )
        // La pendiente de una conversación se actualiza con cada mensaje nuevo
        // del alumno, y marcar como leída también es un UPDATE (por ejemplo,
        // desde otra pestaña o al abrir la conversación).
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "notificaciones", filter: `admin_id=eq.${adminId}` },
          (payload) => {
            const cambiada = mapearFilaNotificacion(payload.new as FilaNotificacion);
            if (!cambiada) return;
            version.current += 1;
            setEstado((actual) => actualizarNotificacion(actual, cambiada));
          },
        )
        .subscribe((estadoCanal) => {
          if (estadoCanal !== "SUBSCRIBED") return;
          // Una reconexión después de un corte: lo que llegó mientras tanto no vino por el canal.
          if (yaSuscripto) void sincronizar(true);
          yaSuscripto = true;
        });
    }
    suscribir().catch(() => {
      // Sin Realtime la campana sigue andando: se pone al día al volver a la pestaña.
    });

    return () => {
      desmontado = true;
      document.removeEventListener("visibilitychange", alVolver);
      if (supabase && canal) void supabase.removeChannel(canal);
    };
  }, [adminId, sincronizar]);

  const marcarLeida = useCallback(
    (id: string) => {
      const supabase = createClient();
      if (!supabase) return;
      version.current += 1;
      setEstado((actual) => marcarLeidaEnEstado(actual, id));
      // Después de escribir se vuelve a pedir el total: la página de Comentarios
      // puede marcar una no leída que no entraba en la lista, y el badge
      // tiene que bajar igual.
      marcarNotificacionesLeidas(supabase, adminId, id).then(
        () => void sincronizar(true),
        () => void sincronizar(true),
      );
    },
    [adminId, sincronizar],
  );

  const marcarTodas = useCallback(() => {
    const supabase = createClient();
    if (!supabase) return;
    version.current += 1;
    setEstado(marcarTodasEnEstado());
    marcarNotificacionesLeidas(supabase, adminId).catch(() => void sincronizar(true));
  }, [adminId, sincronizar]);

  return useMemo(() => ({ ...estado, marcarLeida, marcarTodas }), [estado, marcarLeida, marcarTodas]);
}
