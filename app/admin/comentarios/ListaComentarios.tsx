"use client";

import { useMemo, useState } from "react";
import { RenglonNotificacion } from "@/components/admin/RenglonNotificacion";
import { useNotificaciones } from "@/components/admin/ProveedorNotificaciones";
import { mapearConversacionesPorDia, type Conversacion } from "@/lib/conversaciones";
import { esSinResponder } from "@/lib/sin-responder";
import { LIMITE_HISTORIAL, avisoDolor, ordenarDolorPrimero, type Notificacion } from "@/lib/notificaciones";

type Filtro = "con-comentario" | "sin-responder" | "todas";

/**
 * El historial de notificaciones (leídas incluidas), con las que llegan por
 * Realtime mientras la página está abierta sumadas arriba. Marcar como leída
 * va por el mismo estado que el botón verde, así el número baja en los dos.
 */
export function ListaComentarios({
  historial,
  conversaciones,
  alumnosAjenos,
}: {
  historial: Notificacion[];
  /** Las conversaciones vigentes de los días del historial; null = no se pudieron cargar (sin filtro "Sin responder"). */
  conversaciones: Conversacion[] | null;
  /** Alumnos que ya no son de este admin: no se les puede responder. */
  alumnosAjenos: string[];
}) {
  const { notificaciones: noLeidas, noLeidas: totalNoLeidas, marcarLeida, marcarTodas } = useNotificaciones();
  // Para el corte de 15 días de "Sin responder"; alcanza con la hora de apertura.
  const [ahoraAlAbrir] = useState(() => Date.now());
  const [filtro, setFiltro] = useState<Filtro>("con-comentario");
  // Lo que el profe contestó desde acá, para que "Sin responder" se actualice sin recargar.
  const [respondidosAca, setRespondidosAca] = useState<Record<string, string>>({});
  const [leidasAca, setLeidasAca] = useState<Set<string>>(() => new Set());

  const todas = useMemo(() => {
    const ids = new Set(historial.map((n) => n.id));
    const nuevas = noLeidas.filter((n) => !ids.has(n.id));
    // Si el estado compartido tiene todas las no leídas (no se cortó en el
    // límite), cualquiera que no esté ahí ya se leyó, acá o desde el botón.
    const completas = totalNoLeidas <= noLeidas.length;
    const idsNoLeidas = new Set(noLeidas.map((n) => n.id));
    return ordenarDolorPrimero(
      [...nuevas, ...historial].map((n) => ({
        ...n,
        leida: n.leida || leidasAca.has(n.id) || (completas && !idsNoLeidas.has(n.id)),
      })),
    );
  }, [historial, noLeidas, totalNoLeidas, leidasAca]);

  const conComentario = todas.filter((n) => n.cuerpo || avisoDolor(n));
  const ajenos = useMemo(() => new Set(alumnosAjenos), [alumnosAjenos]);
  const sinResponderIds = useMemo(() => {
    const porDia = mapearConversacionesPorDia(conversaciones ?? [], respondidosAca);
    return new Set(
      todas
        .filter((n) => !(n.alumnoId && ajenos.has(n.alumnoId)) && esSinResponder(n, porDia, ahoraAlAbrir))
        .map((n) => n.id),
    );
  }, [todas, conversaciones, respondidosAca, ajenos, ahoraAlAbrir]);
  const sinResponder = todas.filter((n) => sinResponderIds.has(n.id));
  const visibles =
    filtro === "con-comentario" ? conComentario : filtro === "sin-responder" ? sinResponder : todas;
  const hayNoLeidas = todas.some((n) => !n.leida);

  function marcar(id: string) {
    setLeidasAca((actual) => new Set(actual).add(id));
    marcarLeida(id);
  }

  function marcarTodasAca() {
    setLeidasAca(new Set(todas.map((n) => n.id)));
    marcarTodas();
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-between">
        <div className="flex flex-wrap justify-center gap-2">
          <FiltroChip activo={filtro === "con-comentario"} onClick={() => setFiltro("con-comentario")}>
            Con comentario · {conComentario.length}
          </FiltroChip>
          {conversaciones !== null && (
            <FiltroChip activo={filtro === "sin-responder"} onClick={() => setFiltro("sin-responder")}>
              Sin responder · {sinResponder.length}
            </FiltroChip>
          )}
          <FiltroChip activo={filtro === "todas"} onClick={() => setFiltro("todas")}>
            Todos los entrenamientos · {todas.length}
          </FiltroChip>
        </div>
        {hayNoLeidas && (
          <button
            type="button"
            onClick={marcarTodasAca}
            className="text-xs font-bold text-blue-light transition-colors hover:text-ink"
          >
            Marcar todas como leídas
          </button>
        )}
      </div>

      {visibles.length === 0 ? (
        <p className="rounded-lg bg-surface p-5 text-center text-sm text-muted">
          {todas.length === 0
            ? "Todavía no hay nada. Cuando un alumno termine un entrenamiento, te aparece acá."
            : filtro === "sin-responder"
              ? "No le debés respuesta a nadie. Todo lo que dejaron tus alumnos ya está contestado."
              : "Ningún alumno dejó un comentario todavía. En “Todos los entrenamientos” están los que terminaron sin comentar."}
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {visibles.map((n) => (
            <RenglonNotificacion
              key={n.id}
              notificacion={n}
              comoTarjeta
              onAbrir={() => {
                if (!n.leida) marcar(n.id);
              }}
              onMarcarLeida={() => marcar(n.id)}
              onRespondido={() => {
                setRespondidosAca((actual) => ({ ...actual, [n.datos.diaId]: new Date().toISOString() }));
                marcar(n.id);
              }}
              sinResponder={sinResponderIds.has(n.id)}
              puedeResponder={!(n.alumnoId && ajenos.has(n.alumnoId))}
            />
          ))}
        </ul>
      )}

      {historial.length >= LIMITE_HISTORIAL && (
        <p className="text-center text-xs text-muted">Se muestran los últimos {LIMITE_HISTORIAL}.</p>
      )}
    </div>
  );
}

function FiltroChip({
  activo,
  onClick,
  children,
}: {
  activo: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={`rounded-full border px-3.5 py-2 text-xs font-bold transition-colors ${
        activo ? "border-blue bg-blue text-ink" : "border-surface-high bg-surface text-body hover:border-blue-light hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}
