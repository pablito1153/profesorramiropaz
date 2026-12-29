/**
 * Categorías de gasto. Módulo puro (sin `server-only`): lo usan el servidor
 * (validación y cuentas en lib/finanzas.ts) y los formularios del navegador.
 *
 * Hay dos clases: las fijas de acá abajo, iguales para todos (sumar una es
 * agregar una línea y ampliar el CHECK de `finanzas_gastos.categoria`), y las
 * propias que crea cada admin (tabla `finanzas_categorias_gasto`).
 */
export const CATEGORIAS_GASTO = [
  { codigo: "alquiler", etiqueta: "Alquiler" },
  { codigo: "equipamiento", etiqueta: "Equipamiento" },
  { codigo: "publicidad", etiqueta: "Publicidad" },
  { codigo: "colaboradores", etiqueta: "Colaboradores" },
  { codigo: "software", etiqueta: "Apps y software" },
  { codigo: "impuestos", etiqueta: "Impuestos" },
  { codigo: "auto", etiqueta: "Auto y seguro" },
  { codigo: "muebles", etiqueta: "Muebles y escritorio" },
  { codigo: "otros", etiqueta: "Otros" },
] as const;

/** El código de una categoría fija o el id de una propia. */
export type CategoriaGasto = string;

export type CategoriaPropia = {
  id: string;
  nombre: string;
  /** Sacada de la lista: los gastos que ya la usan la conservan. */
  archivada: boolean;
};

/** Largo máximo de la nota de un gasto (el CHECK de la base dice lo mismo). */
export const NOTA_GASTO_MAX = 120;
/** Largo máximo del nombre de una categoría propia (ídem). */
export const NOMBRE_CATEGORIA_MAX = 40;

export function esCategoriaFija(valor: string): boolean {
  return CATEGORIAS_GASTO.some((c) => c.codigo === valor);
}

export function esCategoriaGasto(valor: string, propias: CategoriaPropia[] = []): boolean {
  return esCategoriaFija(valor) || propias.some((c) => c.id === valor);
}

export function etiquetaCategoriaGasto(categoria: CategoriaGasto, propias: CategoriaPropia[] = []): string {
  return (
    CATEGORIAS_GASTO.find((c) => c.codigo === categoria)?.etiqueta ??
    propias.find((c) => c.id === categoria)?.nombre ??
    "Categoría propia"
  );
}

/** Para comparar nombres: sin mayúsculas, acentos ni espacios de más. */
function normalizar(nombre: string): string {
  return nombre
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function mismaCategoria(a: string, b: string): boolean {
  return normalizar(a) === normalizar(b);
}

/**
 * Valida el nombre de una categoría propia. No puede repetir una fija ni otra
 * propia; `idActual` es la que se está renombrando (consigo misma no choca).
 * Al crear, repetir una archivada vale: quien llama la recupera.
 */
export function validarNombreCategoria(
  texto: string,
  propias: CategoriaPropia[],
  idActual?: string,
): { ok: true; nombre: string } | { ok: false; error: string } {
  const nombre = texto.trim().replace(/\s+/g, " ");
  if (!nombre) return { ok: false, error: "Escribí el nombre de la categoría." };
  if (nombre.length > NOMBRE_CATEGORIA_MAX) {
    return { ok: false, error: `El nombre puede tener hasta ${NOMBRE_CATEGORIA_MAX} caracteres.` };
  }
  const fija = CATEGORIAS_GASTO.find((c) => mismaCategoria(c.etiqueta, nombre));
  if (fija) return { ok: false, error: `"${fija.etiqueta}" ya está en la lista.` };

  const propia = propias.find((c) => c.id !== idActual && mismaCategoria(c.nombre, nombre));
  if (propia && !propia.archivada) return { ok: false, error: `Ya tenés "${propia.nombre}" en la lista.` };
  if (propia && idActual) {
    return { ok: false, error: `Sacaste una categoría "${propia.nombre}". Creala de nuevo para recuperarla.` };
  }
  return { ok: true, nombre };
}
