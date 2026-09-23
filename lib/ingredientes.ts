/**
 * Cantidad + unidad de los ingredientes de receta (siempre para 1 porción).
 * Módulo puro, sin `server-only`: lo usan el formulario del admin, la
 * acción que guarda, la página de la receta y la lista de Mis comidas.
 */

export type UnidadIngrediente = "g" | "kg" | "ml" | "l" | "unidad" | "cda" | "cdita" | "taza" | "pizca" | "a_gusto";

/** En el orden en que se ofrecen en el `<select>` del admin. Los códigos son los mismos que acepta el CHECK de la base. */
export const UNIDADES: { codigo: UnidadIngrediente; etiqueta: string }[] = [
  { codigo: "g", etiqueta: "g" },
  { codigo: "kg", etiqueta: "kg" },
  { codigo: "ml", etiqueta: "ml" },
  { codigo: "l", etiqueta: "l" },
  { codigo: "unidad", etiqueta: "unidad" },
  { codigo: "cda", etiqueta: "cucharada" },
  { codigo: "cdita", etiqueta: "cucharadita" },
  { codigo: "taza", etiqueta: "taza" },
  { codigo: "pizca", etiqueta: "pizca" },
  { codigo: "a_gusto", etiqueta: "a gusto" },
];

export type IngredienteReceta = {
  id: string;
  nombre: string;
  orden: number;
  cantidad: number | null;
  unidad: UnidadIngrediente | null;
};

/** Lo que recibe `guardar_nutricion_receta` en cada elemento de `p_ingredientes`. */
export type IngredienteGuardable = {
  nombre: string;
  cantidad: number | null;
  unidad: UnidadIngrediente | null;
};

/** Entra en `numeric(10, 2)`. */
const CANTIDAD_MAXIMA = 99_999_999;

export function esUnidad(valor: unknown): valor is UnidadIngrediente {
  return UNIDADES.some((unidad) => unidad.codigo === valor);
}

/** "0,5", "1250", "0,33": coma decimal, sin separador de miles, hasta 2 decimales. */
export function formatearNumero(n: number): string {
  const redondeado = Math.round(n * 100) / 100;
  return redondeado.toLocaleString("es-AR", { maximumFractionDigits: 2, useGrouping: false });
}

/** "200 g", "2 unid.", "1,5 cda.", "2 tazas", "a gusto"; null si no hay ni cantidad ni unidad. */
export function textoCantidad(cantidad: number | null, unidad: UnidadIngrediente | null): string | null {
  if (unidad === "a_gusto") return "a gusto";
  if (cantidad === null || unidad === null) return null;
  const numero = formatearNumero(cantidad);
  const uno = Math.round(cantidad * 100) === 100;
  switch (unidad) {
    case "unidad":
      return `${numero} unid.`;
    case "cda":
      return `${numero} cda.`;
    case "cdita":
      return `${numero} cdita.`;
    case "taza":
      return `${numero} ${uno ? "taza" : "tazas"}`;
    case "pizca":
      return `${numero} ${uno ? "pizca" : "pizcas"}`;
    default:
      return `${numero} ${unidad}`;
  }
}

/** Acepta "0,5" y "0.5". null si está vacío; NaN si no es un número. */
function leerCantidad(valor: unknown): number | null {
  const texto = String(valor ?? "").trim().replace(",", ".");
  if (!texto) return null;
  return /^\d+(\.\d+)?$/.test(texto) ? Number(texto) : Number.NaN;
}

/**
 * Valida lo que manda el formulario del admin: cada elemento es
 * `{nombre, cantidad, unidad}` (cantidad como texto, tal cual se tipeó) o un
 * texto suelto (el prellenado de una sugerencia de alumno). Las filas
 * totalmente vacías se descartan en silencio; lo demás tiene que cumplir las
 * mismas reglas que el CHECK de la base, así el admin ve un mensaje claro en
 * vez de un "No se pudo guardar".
 */
export function leerIngredientesFormulario(
  valor: unknown,
): { ok: true; ingredientes: IngredienteGuardable[] } | { ok: false; error: string } {
  if (!Array.isArray(valor)) return { ok: true, ingredientes: [] };

  const ingredientes: IngredienteGuardable[] = [];
  for (const [indice, fila] of valor.entries()) {
    const esTexto = typeof fila === "string";
    const nombre = String(esTexto ? fila : (fila as { nombre?: unknown })?.nombre ?? "").trim();
    const cantidadCruda = esTexto ? "" : (fila as { cantidad?: unknown })?.cantidad;
    const unidadCruda = esTexto ? "" : String((fila as { unidad?: unknown })?.unidad ?? "").trim();
    const cantidad = leerCantidad(cantidadCruda);

    if (!nombre && cantidad === null && !unidadCruda) continue;
    if (!nombre) return { ok: false, error: `El ingrediente ${indice + 1} no tiene nombre.` };
    if (unidadCruda && !esUnidad(unidadCruda)) return { ok: false, error: `La unidad de ${nombre} no es válida.` };

    const unidad = (unidadCruda || null) as UnidadIngrediente | null;
    if (unidad === "a_gusto") {
      ingredientes.push({ nombre, cantidad: null, unidad });
      continue;
    }
    if (cantidad !== null && (Number.isNaN(cantidad) || cantidad <= 0 || cantidad > CANTIDAD_MAXIMA)) {
      return { ok: false, error: `La cantidad de ${nombre} no es válida.` };
    }
    if (cantidad !== null && !unidad) return { ok: false, error: `Falta la unidad de ${nombre}.` };
    if (cantidad === null && unidad) return { ok: false, error: `Falta la cantidad de ${nombre}.` };

    ingredientes.push({ nombre, cantidad, unidad });
  }
  return { ok: true, ingredientes };
}
