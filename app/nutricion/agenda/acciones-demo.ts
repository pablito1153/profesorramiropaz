import type { ComidaAgenda } from "@/lib/nutricion-agenda";
import type { RecetaNutricion } from "@/lib/nutricion";
import type * as acciones from "./actions";

/** Las mismas acciones de Mis comidas, en memoria: /demo se puede usar entera sin cuenta ni base. */
export function accionesDemo(
  recetas: RecetaNutricion[],
  iniciales: { comidas: ComidaAgenda[] }[],
): Pick<
  typeof acciones,
  | "obtenerAgendaMesAction"
  | "guardarComidaAgendaAction"
  | "guardarComidaLibreAgendaAction"
  | "eliminarComidaAgendaAction"
  | "copiarDiaAgendaAction"
> {
  let comidas = iniciales.flatMap((mes) => mes.comidas);

  function guardar(datos: Omit<ComidaAgenda, "id" | "creadoEn">, reemplazarId?: string): ComidaAgenda {
    const comida = { ...datos, id: crypto.randomUUID(), creadoEn: new Date().toISOString() };
    comidas = [...comidas.filter((c) => c.id !== reemplazarId), comida];
    return comida;
  }

  return {
    async obtenerAgendaMesAction(anio, mes) {
      const clave = `${anio}-${String(mes).padStart(2, "0")}`;
      return { ok: true, comidas: comidas.filter((c) => c.fecha.startsWith(clave)) };
    },
    async guardarComidaAgendaAction(fecha, categoriaId, recetaId, reemplazarId) {
      const receta = recetas.find((r) => r.id === recetaId) ?? null;
      return { ok: true, comida: guardar({ fecha, categoriaId, receta, textoLibre: null }, reemplazarId) };
    },
    async guardarComidaLibreAgendaAction(fecha, categoriaId, texto, reemplazarId) {
      return { ok: true, comida: guardar({ fecha, categoriaId, receta: null, textoLibre: texto.trim() }, reemplazarId) };
    },
    async eliminarComidaAgendaAction(id) {
      comidas = comidas.filter((c) => c.id !== id);
      return { ok: true };
    },
    async copiarDiaAgendaAction(origen, destino) {
      const delOrigen = comidas.filter((c) => c.fecha === origen);
      comidas = comidas.filter((c) => c.fecha !== destino);
      const copias = delOrigen.map((c) =>
        guardar({ fecha: destino, categoriaId: c.categoriaId, receta: c.receta, textoLibre: c.textoLibre }),
      );
      return { ok: true, copiadas: copias.length, comidas: copias };
    },
  };
}
