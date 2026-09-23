"use client";

import { useId, useMemo, useState } from "react";
import {
  Activity,
  ChevronDown,
  Droplets,
  Lightbulb,
  Moon,
  Search,
  Sunrise,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { agruparTipsPorCategoria, buscarTips } from "@/lib/tips";
import type { TipNutricion } from "@/lib/nutricion-tips";
import { normalizarTexto } from "@/lib/texto";
import { useAnimacionDespliegue } from "@/hooks/useAnimacionDespliegue";

/**
 * Ícono y color de cada categoría. Las categorías son texto libre que carga el
 * admin, así que se reconocen por palabra clave; lo desconocido cae en una
 * lamparita verde. Cada tema tiene su color para distinguirlos de un vistazo:
 * `circulo` es el ícono de cada tip, `texto` el título del grupo y `chip` el
 * filtro seleccionado. Clases completas y literales para que Tailwind las
 * genere.
 */
type EstiloCategoria = { icono: LucideIcon; circulo: string; texto: string; chip: string };

const VERDE = { circulo: "bg-verde/30 text-verde-light", texto: "text-verde-light", chip: "bg-verde text-ink" };

const ESTILOS_CATEGORIA: (EstiloCategoria & { claves: string[] })[] = [
  {
    claves: ["hidrat", "agua"],
    icono: Droplets,
    circulo: "bg-celeste/25 text-celeste-light",
    texto: "text-celeste-light",
    chip: "bg-celeste text-ink",
  },
  { claves: ["antes"], icono: Sunrise, ...VERDE },
  {
    claves: ["durante"],
    icono: Activity,
    circulo: "bg-blue/25 text-blue-light",
    texto: "text-blue-light",
    chip: "bg-blue text-ink",
  },
  {
    claves: ["energ", "sintoma"],
    icono: Zap,
    circulo: "bg-ambar-light/15 text-ambar-light",
    texto: "text-ambar-light",
    chip: "bg-ambar-light text-night",
  },
  {
    claves: ["descans", "sueno", "dorm"],
    icono: Moon,
    circulo: "bg-violet-500/20 text-violet-300",
    texto: "text-violet-300",
    chip: "bg-violet-500 text-ink",
  },
];

function estiloCategoria(categoria: string): EstiloCategoria {
  const normalizada = normalizarTexto(categoria);
  return (
    ESTILOS_CATEGORIA.find((e) => e.claves.some((clave) => normalizada.includes(clave))) ?? {
      icono: Lightbulb,
      ...VERDE,
    }
  );
}

/** Un tip: título siempre visible, contenido al tocarlo. Mientras se busca, se muestra abierto para que se vea por qué coincidió. */
function TarjetaTip({ tip, abiertoPorBusqueda }: { tip: TipNutricion; abiertoPorBusqueda: boolean }) {
  const [abiertoManual, setAbiertoManual] = useState(false);
  const abierto = abiertoManual || abiertoPorBusqueda;
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);
  const { icono: Icono, circulo } = estiloCategoria(tip.categoria);

  return (
    <li className="rounded-lg bg-surface-high/70 transition-colors hover:bg-surface-high">
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={() => setAbiertoManual((actual) => !actual)}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-verde-light"
      >
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${circulo}`}>
          <Icono className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1 text-sm font-bold leading-snug text-ink">{tip.titulo}</span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </button>
      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="overflow-hidden">
          <p className="px-3 pb-3.5 pl-[3.75rem] text-sm leading-relaxed text-body">{tip.contenido}</p>
        </div>
      )}
    </li>
  );
}

/**
 * "Tips generales" de la pestaña Contenido de Nutrición: plegados de entrada;
 * al abrir, buscador por palabras clave, filtro por categoría y los tips
 * agrupados. No se renderiza si no hay tips publicados.
 */
export function TipsNutricion({ tips }: { tips: TipNutricion[] }) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [categoria, setCategoria] = useState<string | null>(null);
  const contenidoId = useId();
  const contenidoRef = useAnimacionDespliegue(abierto);

  const categorias = useMemo(() => agruparTipsPorCategoria(tips).map((g) => g.categoria), [tips]);
  const buscando = busqueda.trim() !== "";
  const grupos = useMemo(() => {
    const filtrados = buscarTips(tips, busqueda).filter((tip) => categoria === null || tip.categoria === categoria);
    return agruparTipsPorCategoria(filtrados);
  }, [tips, busqueda, categoria]);
  const cantidad = grupos.reduce((acc, g) => acc + g.tips.length, 0);

  if (tips.length === 0) return null;

  return (
    <section className="relative overflow-hidden rounded-lg border border-surface-high bg-surface">
      {/* Brillo verde de fondo, mismo recurso que las tarjetas de objetivos. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_0%_0%,rgb(63_107_76_/_32%),transparent_55%)]"
      />
      <button
        type="button"
        aria-expanded={abierto}
        aria-controls={contenidoId}
        onClick={() => setAbierto((actual) => !actual)}
        className="relative flex w-full cursor-pointer items-center gap-4 rounded-lg p-5 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-verde-light"
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-verde text-ink shadow-[0_8px_24px_-8px_rgb(63_107_76_/_45%)]">
          <Lightbulb className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Consejos</span>
          <span className="mt-0.5 block text-lg font-extrabold leading-tight text-ink">Tips generales</span>
        </span>
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-muted transition-transform duration-200 ${abierto ? "rotate-180" : ""}`}
        />
      </button>

      {abierto && (
        <div ref={contenidoRef} id={contenidoId} className="relative overflow-hidden">
          <div className="flex flex-col gap-4 px-5 pb-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={busqueda}
                onChange={(event) => setBusqueda(event.target.value)}
                placeholder="Buscar un tip… (ej: agua, dormir)"
                aria-label="Buscar tips por palabras clave"
                className="hover-field-verde w-full rounded-lg bg-surface-high py-3 pl-10 pr-4 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-verde-light"
              />
            </div>

            {categorias.length > 1 && (
              <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none]" role="group" aria-label="Filtrar por tema">
                {[null, ...categorias].map((c) => {
                  const activa = categoria === c;
                  const colorActivo = c === null ? VERDE.chip : estiloCategoria(c).chip;
                  return (
                    <button
                      key={c ?? "todos"}
                      type="button"
                      aria-pressed={activa}
                      onClick={() => setCategoria(c)}
                      className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-verde-light ${
                        activa ? colorActivo : "bg-surface-high text-muted hover:text-ink"
                      }`}
                    >
                      {c ?? "Todos"}
                    </button>
                  );
                })}
              </div>
            )}

            <p className="sr-only" aria-live="polite">
              {cantidad} {cantidad === 1 ? "tip encontrado" : "tips encontrados"}
            </p>

            {cantidad === 0 ? (
              <div className="flex flex-col items-center gap-1 rounded-lg bg-surface-high/60 px-4 py-6 text-center">
                <p className="text-sm font-bold text-ink">No encontramos tips con esas palabras</p>
                <p className="text-xs text-muted">Probá con otra, por ejemplo “agua” o “descanso”.</p>
              </div>
            ) : (
              <div className="flex flex-col gap-5">
                {grupos.map((grupo) => {
                  const { icono: Icono, texto } = estiloCategoria(grupo.categoria);
                  return (
                    <div key={grupo.categoria} className="flex flex-col gap-2">
                      <h3 className={`flex items-center gap-2 text-xs font-bold uppercase tracking-wide ${texto}`}>
                        <Icono className="h-3.5 w-3.5" />
                        {grupo.categoria}
                      </h3>
                      <ul className="flex flex-col gap-2">
                        {grupo.tips.map((tip) => (
                          <TarjetaTip key={tip.id} tip={tip} abiertoPorBusqueda={buscando} />
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
