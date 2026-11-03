"use client";

import { useState, useSyncExternalStore } from "react";
import { HojaInferior } from "@/components/HojaInferior";
import { PortalCuerpo } from "@/components/PortalCuerpo";
import { Download, Laptop, Monitor, PlayCircle, Smartphone, type LucideIcon } from "lucide-react";
import { estaInstalada, hayInstalacionNativa, instalarNativo, suscribirInstalacion } from "@/lib/instalacion";

export type Plataforma = "iphone" | "android" | "windows" | "mac";

const PLATAFORMAS: { valor: Plataforma; etiqueta: string; icono: LucideIcon; navegador: string; pasos: string[]; video?: string }[] = [
  {
    valor: "iphone",
    etiqueta: "iPhone",
    icono: Smartphone,
    video: "g3b22MFH7FM",
    navegador: "Abrí esta página desde Safari.",
    pasos: [
      "Tocá el botón Compartir (el cuadrado con la flecha hacia arriba), abajo en el centro de la pantalla.",
      "Deslizá el menú hacia abajo y elegí «Agregar a inicio».",
      "Dejá el nombre como está y tocá «Agregar», arriba a la derecha.",
      "Listo: el ícono queda en tu pantalla de inicio. Abrila desde ahí y no desde Safari.",
    ],
  },
  {
    valor: "android",
    etiqueta: "Android",
    icono: Smartphone,
    video: "fTCvrm1Lwb4",
    navegador: "Abrí esta página desde Chrome.",
    pasos: [
      "Tocá el menú de tres puntos (⋮), arriba a la derecha.",
      "Elegí «Instalar app» o, si no aparece, «Agregar a la pantalla principal».",
      "Confirmá tocando «Instalar».",
      "Listo: el ícono queda en tu pantalla de inicio y en el cajón de apps.",
    ],
  },
  {
    valor: "windows",
    etiqueta: "Windows",
    icono: Monitor,
    navegador: "Abrí esta página desde Chrome o Edge.",
    pasos: [
      "Buscá el ícono de instalar al final de la barra de direcciones (una pantalla con una flecha hacia abajo) y hacé clic.",
      "Si no lo ves, abrí el menú de tres puntos (⋮ o ···) y elegí «Instalar Profesor Ramiro Paz» (en Edge: «Aplicaciones» → «Instalar este sitio como una aplicación»).",
      "Confirmá con «Instalar».",
      "Listo: se abre en su propia ventana y queda en el menú Inicio y la barra de tareas.",
    ],
  },
  {
    valor: "mac",
    etiqueta: "Mac",
    icono: Laptop,
    navegador: "Funciona desde Chrome, Edge o Safari 17 o más nuevo.",
    pasos: [
      "En Chrome o Edge: hacé clic en el ícono de instalar al final de la barra de direcciones, o abrí el menú de tres puntos y elegí «Instalar Profesor Ramiro Paz».",
      "En Safari: menú «Archivo» → «Agregar al Dock».",
      "Confirmá con «Instalar» o «Agregar».",
      "Listo: se abre en su propia ventana y queda en el Dock y en Launchpad.",
    ],
  },
];

/** La plataforma del dispositivo, o null en el servidor (todavía no se sabe). */
function detectarPlataforma(): Plataforma | null {
  const ua = navigator.userAgent;
  // Un iPad moderno se presenta como Mac; se distingue por la pantalla táctil.
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iphone";
  if (/Android/.test(ua)) return "android";
  if (/Windows/.test(ua)) return "windows";
  if (/Macintosh/.test(ua)) return "mac";
  return null;
}

const BOTON_VIDEO =
  "flex items-center justify-center gap-2 rounded-full border border-surface-high px-4 py-2.5 text-xs font-bold uppercase tracking-wide text-body transition-colors hover:border-blue-light hover:text-blue-light focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light";

const sinSuscripcion = () => () => {};

/**
 * Lo que hace falta para ofrecer instalar: en qué dispositivo está, si ya la
 * tiene instalada y si el navegador permite instalar con un toque.
 * `instalar()` usa el cartel nativo cuando existe y si no, abre la guía.
 */
export function useInstalacion() {
  const plataforma = useSyncExternalStore(sinSuscripcion, detectarPlataforma, () => null);
  const instalada = useSyncExternalStore(suscribirInstalacion, estaInstalada, () => false);
  const nativa = useSyncExternalStore(suscribirInstalacion, hayInstalacionNativa, () => false);
  const [guiaAbierta, setGuiaAbierta] = useState(false);

  async function instalar() {
    const resultado = await instalarNativo();
    if (resultado === null) setGuiaAbierta(true);
  }

  return {
    plataforma,
    instalada,
    nativa,
    instalar,
    guiaAbierta,
    abrirGuia: () => setGuiaAbierta(true),
    cerrarGuia: () => setGuiaAbierta(false),
  };
}

/**
 * La tarjeta de Inicio: grande y con color para que no pase de largo. Se
 * oculta sola si la app ya está abierta como instalada.
 */
export function InstalarApp() {
  const { plataforma, instalada, nativa, instalar, guiaAbierta, abrirGuia, cerrarGuia } = useInstalacion();
  if (instalada) return null;
  const dispositivo = plataforma === "windows" || plataforma === "mac" ? "compu" : "celu";

  return (
    <section
      aria-labelledby="titulo-instalar"
      className="relative isolate flex flex-col gap-4 overflow-hidden rounded-lg border border-blue-light/40 bg-surface p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
    >
      <span
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-[radial-gradient(90%_140%_at_0%_0%,rgb(201_23_37_/_30%),transparent_60%)]"
      />
      <div className="flex items-start gap-4">
        <span className="glow-blue flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-blue text-ink">
          <Download className="h-6 w-6" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 id="titulo-instalar" className="font-display text-3xl uppercase leading-none tracking-tight text-ink">
            Instalá la app
          </h2>
          <p className="max-w-md text-sm text-body">
            Queda como un ícono más en tu {dispositivo}: se abre más rápido, en pantalla completa y sin perderte entre
            las pestañas del navegador.
          </p>
        </div>
      </div>
      <div className="flex flex-col gap-2 sm:items-end">
        <button
          type="button"
          onClick={instalar}
          className="glow-blue flex items-center justify-center gap-2 rounded-full bg-blue px-6 py-3 text-sm font-extrabold uppercase tracking-wide text-ink transition-transform hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink"
        >
          <Download className="h-4 w-4" />
          {nativa ? "Instalar ahora" : "Cómo instalarla"}
        </button>
        {nativa && (
          <button
            type="button"
            onClick={abrirGuia}
            className="text-xs font-bold text-muted underline-offset-4 hover:text-blue-light hover:underline"
          >
            Ver el paso a paso
          </button>
        )}
      </div>
      <GuiaInstalacion abierta={guiaAbierta} onCerrar={cerrarGuia} plataforma={plataforma} />
    </section>
  );
}

/**
 * Guía paso a paso para instalar la app en iPhone, Android, Windows y Mac,
 * en una hoja inferior. Arranca en la pestaña del dispositivo de quien mira.
 */
export function GuiaInstalacion({
  abierta,
  onCerrar,
  plataforma,
}: {
  abierta: boolean;
  onCerrar: () => void;
  plataforma: Plataforma | null;
}) {
  const [elegida, setElegida] = useState<Plataforma | null>(null);
  // La plataforma cuyo video está desplegado: el reproductor se monta recién al tocar, para no descargar nada de YouTube antes.
  const [videoVisible, setVideoVisible] = useState<Plataforma | null>(null);

  const activa = elegida ?? plataforma ?? "iphone";
  const actual = PLATAFORMAS.find((p) => p.valor === activa) ?? PLATAFORMAS[0];

  return (
    <PortalCuerpo>
      <HojaInferior
        abierto={abierta}
        etiqueta="Cómo instalar la app"
        onCerrar={() => {
          onCerrar();
          setVideoVisible(null);
        }}
      >
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1 pr-10">
            <h2 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Instalá la app</h2>
            <p className="text-sm text-body">Tenela como una app más en tu celu o compu, sin pasar por la tienda.</p>
          </div>

          <div role="tablist" aria-label="Dispositivo" className="grid grid-cols-4 gap-1 rounded-lg bg-surface p-1">
            {PLATAFORMAS.map((p) => {
              const seleccionado = p.valor === activa;
              const Icono = p.icono;
              return (
                <button
                  key={p.valor}
                  type="button"
                  role="tab"
                  id={`instalar-tab-${p.valor}`}
                  aria-selected={seleccionado}
                  aria-controls="instalar-panel"
                  onClick={() => setElegida(p.valor)}
                  className={`flex flex-col items-center justify-center gap-1 rounded-md px-1 py-2 text-xs font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue-light ${
                    seleccionado ? "bg-blue text-ink" : "text-muted hover:text-ink"
                  }`}
                >
                  <Icono className="h-4 w-4" />
                  {p.etiqueta}
                </button>
              );
            })}
          </div>

          <div
            id="instalar-panel"
            role="tabpanel"
            aria-labelledby={`instalar-tab-${actual.valor}`}
            className="flex flex-col gap-4"
          >
            <p className="text-sm font-semibold text-ink">{actual.navegador}</p>
            <ol className="flex flex-col gap-3">
              {actual.pasos.map((paso, i) => (
                <li key={paso} className="flex items-start gap-3 text-sm text-body">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue/15 text-xs font-extrabold text-blue-light">
                    {i + 1}
                  </span>
                  <span className="pt-0.5">{paso}</span>
                </li>
              ))}
            </ol>
            {actual.video &&
              (videoVisible === actual.valor ? (
                // Vertical 9:16, con el alto limitado para que entre entero en la hoja también en celulares chicos.
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${actual.video}?autoplay=1&rel=0&playsinline=1`}
                  title={`Video: instalar la app en ${actual.etiqueta}`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  className="mx-auto aspect-[9/16] h-[min(60vh,32rem)] max-w-full rounded-lg bg-night"
                />
              ) : (
                <button type="button" onClick={() => setVideoVisible(actual.valor)} className={BOTON_VIDEO}>
                  <PlayCircle className="h-4 w-4" />
                  Ver el paso a paso en video
                </button>
              ))}
          </div>
        </div>
      </HojaInferior>
    </PortalCuerpo>
  );
}

