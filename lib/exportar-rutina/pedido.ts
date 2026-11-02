import { MAX_DIAS_POR_EXPORT, MAX_TEXTO_MATERIALES, type Alcance, type Estilo, type OpcionesExport, type PedidoExport } from "./tipos";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ALCANCES: readonly Alcance[] = ["dia", "semana", "periodo", "personalizado"];
const ESTILOS: readonly Estilo[] = ["profesional", "lectura-facil"];

function esObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Lo que llega del navegador no es confiable: se revisa campo por campo y lo
 * que sobra se descarta. Devuelve el pedido limpio o el motivo del rechazo.
 */
export function validarPedido(crudo: unknown): { ok: true; pedido: PedidoExport } | { ok: false; error: string } {
  if (!esObjeto(crudo)) return { ok: false, error: "El pedido no es válido." };

  const alumnoId = crudo.alumnoId;
  if (typeof alumnoId !== "string" || !UUID.test(alumnoId)) return { ok: false, error: "Falta el alumno." };

  const periodo = crudo.periodoArchivadoId ?? null;
  if (periodo !== null && (typeof periodo !== "string" || !UUID.test(periodo))) return { ok: false, error: "El período no es válido." };

  const alcance = crudo.alcance;
  if (typeof alcance !== "string" || !(ALCANCES as readonly string[]).includes(alcance)) return { ok: false, error: "Elegí qué exportar." };

  if (!Array.isArray(crudo.diaIds)) return { ok: false, error: "Elegí al menos un día." };
  const diaIds = [...new Set(crudo.diaIds)];
  if (diaIds.length === 0) return { ok: false, error: "Elegí al menos un día." };
  if (diaIds.length > MAX_DIAS_POR_EXPORT) return { ok: false, error: `Se pueden exportar hasta ${MAX_DIAS_POR_EXPORT} días a la vez.` };
  if (!diaIds.every((d): d is string => typeof d === "string" && UUID.test(d))) return { ok: false, error: "Hay un día que no es válido." };

  const o = crudo.opciones;
  if (!esObjeto(o)) return { ok: false, error: "Faltan las opciones." };
  const estilo = o.estilo;
  if (typeof estilo !== "string" || !(ESTILOS as readonly string[]).includes(estilo)) return { ok: false, error: "Elegí un estilo." };
  const opciones: OpcionesExport = {
    estilo: estilo as Estilo,
    portada: o.portada === true,
    fotos: o.fotos === true,
    qr: o.qr === true,
    anotar: o.anotar === true,
  };

  const materiales = crudo.materiales ?? "";
  if (typeof materiales !== "string") return { ok: false, error: "Los materiales no son válidos." };
  if (materiales.length > MAX_TEXTO_MATERIALES) return { ok: false, error: "La lista de materiales es demasiado larga." };

  return { ok: true, pedido: { alumnoId, periodoArchivadoId: periodo, diaIds, alcance: alcance as Alcance, opciones, materiales } };
}
