import { parsearTextoTip } from "@/lib/texto-tip";

/**
 * Contenido de un tip con el formato liviano de `lib/texto-tip.ts`: párrafos,
 * subtítulos, listas con viñetas y etiquetas en negrita. Lo usan los tips
 * generales, los de cada objetivo y las fichas de Suplementación.
 *
 * `ficha`: para Suplementación, donde cada suplemento se escribe como "Qué es:
 * …", "Cuándo: …", "Cuánto: …". Ahí la etiqueta va como rótulo arriba de su
 * texto (igual que un subtítulo), así la ficha se escanea por campos.
 */
export function TextoTip({
  texto,
  className = "",
  ficha = false,
}: {
  texto: string;
  className?: string;
  ficha?: boolean;
}) {
  const bloques = parsearTextoTip(texto);
  const rotulo = "text-[0.6875rem] font-bold uppercase tracking-wide";

  return (
    <div className={`flex flex-col gap-2 text-sm leading-relaxed text-body ${className}`}>
      {bloques.map((bloque, indice) => {
        // Índice como key: los bloques salen de partir un texto fijo, no se reordenan.
        if (bloque.tipo === "subtitulo") {
          return (
            <p key={indice} className={`pt-1 ${ficha ? `${rotulo} text-verde-light` : "text-xs font-bold uppercase tracking-wide text-ink"}`}>
              {bloque.texto}
            </p>
          );
        }
        if (bloque.tipo === "lista") {
          return (
            <ul key={indice} className="flex flex-col gap-1">
              {bloque.items.map((item, i) => (
                <li key={i} className="flex gap-2">
                  <span aria-hidden="true" className="mt-[0.55rem] h-1 w-1 shrink-0 rounded-full bg-verde-light" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (ficha && bloque.etiqueta) {
          return (
            <div key={indice} className="flex flex-col gap-0.5 pt-1">
              <p className={`${rotulo} text-verde-light`}>{bloque.etiqueta}</p>
              <p>{bloque.texto}</p>
            </div>
          );
        }
        return (
          <p key={indice}>
            {bloque.etiqueta && <span className="font-bold text-ink">{bloque.etiqueta}: </span>}
            {bloque.texto}
          </p>
        );
      })}
    </div>
  );
}
