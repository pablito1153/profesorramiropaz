/**
 * Formato liviano para el contenido de los tips, que se carga como texto plano
 * desde el admin (sin editor enriquecido):
 *
 * - Cada renglón es un párrafo.
 * - Los renglones que empiezan con "- " o "• " son ítems de una lista; los
 *   consecutivos forman una sola lista.
 * - Un renglón corto que termina en ":" es un subtítulo ("Algunas opciones:").
 * - Un párrafo que arranca con una etiqueta corta seguida de ":" ("Tip: …",
 *   "Función: …") muestra esa etiqueta en negrita.
 *
 * Así el texto se escribe como en un documento cualquiera y se lee ordenado
 * en la app, y un tip viejo sin nada de esto sigue viéndose como antes.
 */

export type BloqueTexto =
  | { tipo: "parrafo"; etiqueta: string | null; texto: string }
  | { tipo: "subtitulo"; texto: string }
  | { tipo: "lista"; items: string[] };

const MARCA_ITEM = /^[-•]\s+/;
/** Hasta 40 caracteres terminados en ":" y nada más: "Algunas opciones:". */
const SUBTITULO = /^[^:]{1,40}:$/;
/** Etiqueta de hasta 30 caracteres, sin punto adentro, seguida de ":" y texto. */
const ETIQUETA = /^([^:.]{1,30}):\s+(.+)$/;

export function parsearTextoTip(texto: string): BloqueTexto[] {
  const bloques: BloqueTexto[] = [];

  for (const renglonCrudo of texto.split(/\r?\n/)) {
    const renglon = renglonCrudo.trim();
    if (!renglon) continue;

    if (MARCA_ITEM.test(renglon)) {
      const item = renglon.replace(MARCA_ITEM, "");
      const ultimo = bloques[bloques.length - 1];
      if (ultimo?.tipo === "lista") ultimo.items.push(item);
      else bloques.push({ tipo: "lista", items: [item] });
      continue;
    }

    if (SUBTITULO.test(renglon)) {
      bloques.push({ tipo: "subtitulo", texto: renglon.slice(0, -1) });
      continue;
    }

    const conEtiqueta = ETIQUETA.exec(renglon);
    bloques.push(
      conEtiqueta
        ? { tipo: "parrafo", etiqueta: conEtiqueta[1], texto: conEtiqueta[2] }
        : { tipo: "parrafo", etiqueta: null, texto: renglon },
    );
  }

  return bloques;
}
