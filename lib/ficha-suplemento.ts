import { normalizarTexto } from "./texto";

/**
 * Las fichas de Suplementación se cargan como texto plano con un renglón por
 * sección: "Función: …", "¿Cuándo tomar? …", "TIP: …". Esto las parte para la
 * página de cada suplemento, con el título de cada sección tal como lo
 * escribió la nutricionista (no se reescribe ni se inventa ninguna: una
 * ficha sin "¿Cuánto…?" no la muestra).
 */

export type TipoSeccion = "funcion" | "cuando" | "cuanto" | "tip" | "atencion" | "otra";
export type SeccionFicha = { titulo: string; tipo: TipoSeccion; texto: string };
export type FichaSuplemento = { intro: string; secciones: SeccionFicha[] };

/** "¿Cuándo tomar? 45 min antes" → pregunta + texto (el texto puede venir en el renglón siguiente). */
const PREGUNTA = /^(¿[^?]{1,60}\?)\s*(.*)$/;
/** "Función: puede ayudar…" → etiqueta corta, sin punto ni coma, seguida de texto. */
const ETIQUETA = /^([^:.,?¿]{1,30}):\s+(.+)$/;

function tipoDeSeccion(titulo: string): TipoSeccion {
  const t = normalizarTexto(titulo).replace(/[¿?]/g, "").trim();
  if (t === "funcion") return "funcion";
  if (t.startsWith("cuando")) return "cuando";
  if (t.startsWith("cuanto")) return "cuanto";
  if (t === "tip") return "tip";
  if (t === "a tener en cuenta") return "atencion";
  return "otra";
}

function encabezado(renglon: string): { titulo: string; texto: string } | null {
  const pregunta = PREGUNTA.exec(renglon);
  if (pregunta) return { titulo: pregunta[1], texto: pregunta[2] };
  const etiqueta = ETIQUETA.exec(renglon);
  if (etiqueta) return { titulo: etiqueta[1].trim(), texto: etiqueta[2] };
  return null;
}

export function partirFichaSuplemento(contenido: string): FichaSuplemento {
  const intro: string[] = [];
  const secciones: SeccionFicha[] = [];

  for (const crudo of contenido.split(/\r?\n/)) {
    const renglon = crudo.trim();
    if (!renglon) continue;

    const nuevo = encabezado(renglon);
    if (nuevo) {
      secciones.push({ titulo: nuevo.titulo, tipo: tipoDeSeccion(nuevo.titulo), texto: nuevo.texto });
      continue;
    }

    const actual = secciones[secciones.length - 1];
    if (actual) actual.texto = actual.texto ? `${actual.texto}\n${renglon}` : renglon;
    else intro.push(renglon);
  }

  return { intro: intro.join("\n"), secciones };
}

const LARGO_RESUMEN = 140;

/** La primera oración del primer renglón de la intro, para la tarjeta del listado. */
export function resumenFicha(intro: string): string {
  const primerRenglon = intro.split("\n")[0].trim();
  const corte = primerRenglon.indexOf(". ");
  const oracion = corte === -1 ? primerRenglon : primerRenglon.slice(0, corte + 1);
  return oracion.length > LARGO_RESUMEN ? `${oracion.slice(0, LARGO_RESUMEN - 1).trimEnd()}…` : oracion;
}

/** La dirección de la ficha: "Bicarbonato de sodio" → "bicarbonato-de-sodio". */
export function slugDesdeTitulo(titulo: string): string {
  return (
    normalizarTexto(titulo)
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 72) || "suplemento"
  );
}

/** `base` si nadie la usa; si no, la primera de `base-2`, `base-3`… libre. */
export function slugLibre(base: string, usados: Set<string>): string {
  if (!usados.has(base)) return base;
  let n = 2;
  while (usados.has(`${base}-${n}`)) n++;
  return `${base}-${n}`;
}
