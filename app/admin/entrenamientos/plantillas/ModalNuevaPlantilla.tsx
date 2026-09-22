"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Calendar, CopyPlus, Layers, Search, Sparkles, X } from "lucide-react";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import type { TipoPlantilla } from "./EditorPlantilla";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";

const RUTA_EDITOR = "/admin/entrenamientos/plantillas/editor";
/** A partir de acá la lista de plantillas de origen se vuelve incómoda sin buscador. */
const MINIMO_PARA_BUSCADOR = 8;

type Paso = "tipo" | "origen" | "elegir";

/** Lo que el modal necesita saber de una plantilla para ofrecerla como punto de partida. */
type Opcion = { id: string; nombre: string; resumen: string };

function opcionesDeBloque(plantillas: Plantilla[]): Opcion[] {
  return plantillas.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    resumen: `${p.ejercicios.length} ejercicio${p.ejercicios.length === 1 ? "" : "s"}`,
  }));
}

function opcionesDeDia(plantillas: PlantillaDia[]): Opcion[] {
  return plantillas.map((p) => {
    const ejercicios = p.bloques.reduce((n, b) => n + b.ejercicios.length, 0);
    return {
      id: p.id,
      nombre: p.nombre,
      resumen: `${p.bloques.length} bloque${p.bloques.length === 1 ? "" : "s"} · ${ejercicios} ejercicio${
        ejercicios === 1 ? "" : "s"
      }`,
    };
  });
}

/**
 * El paso previo a abrir el editor: qué tipo de plantilla y de dónde parte.
 * No crea nada por su cuenta — termina navegando al editor con los parámetros
 * que definen su estado inicial (ver `editor/page.tsx`).
 */
export function ModalNuevaPlantilla({
  abierto,
  onCerrar,
  plantillas,
  plantillasDia,
}: {
  abierto: boolean;
  onCerrar: () => void;
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
}) {
  const router = useRouter();
  const [paso, setPaso] = useState<Paso>("tipo");
  const [direccionPaso, setDireccionPaso] = useState(1);
  const [tipo, setTipo] = useState<TipoPlantilla>("dia");
  const [busqueda, setBusqueda] = useState("");
  const prefiereMenosMovimiento = useReducedMotion();

  useEffect(() => {
    if (!abierto) return;
    function alTeclear(e: KeyboardEvent) {
      if (e.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [abierto, onCerrar]);

  const opciones = useMemo(
    () => (tipo === "bloque" ? opcionesDeBloque(plantillas) : opcionesDeDia(plantillasDia)),
    [tipo, plantillas, plantillasDia],
  );

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return q ? opciones.filter((o) => o.nombre.toLowerCase().includes(q)) : opciones;
  }, [opciones, busqueda]);

  function elegirTipo(elegido: TipoPlantilla) {
    setTipo(elegido);
    setDireccionPaso(1);
    setPaso("origen");
  }

  function volverPaso() {
    setDireccionPaso(-1);
    setPaso(paso === "elegir" ? "origen" : "tipo");
  }

  function irAlEditor(params: string) {
    onCerrar();
    router.push(`${RUTA_EDITOR}?${params}`);
  }

  return (
    // Los pasos se reinician recién cuando terminó de irse: reiniciarlos al
    // cerrar haría que se vea saltar al primer paso durante el fundido.
    <AnimatePresence
      onExitComplete={() => {
        setPaso("tipo");
        setBusqueda("");
      }}
    >
      {abierto && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: MOTION_DURATION.overlay }}
          role="dialog"
          aria-modal="true"
          aria-label="Crear nueva plantilla"
          onClick={onCerrar}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-night/90 p-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97 }}
            transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-[min(95vw,34rem)] flex-col gap-4 rounded-lg bg-surface-high p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                {paso !== "tipo" && (
                  <button
                    type="button"
                    onClick={volverPaso}
                    aria-label="Volver al paso anterior"
                    className="shrink-0 text-muted transition-colors hover:text-blue-light"
                  >
                    <ArrowLeft className="h-4 w-4" />
                  </button>
                )}
                <p className="truncate text-sm font-bold uppercase tracking-wide text-ink">
                  {paso === "tipo" && "Crear nueva plantilla"}
                  {paso === "origen" && (tipo === "bloque" ? "Plantilla de bloque" : "Plantilla de día")}
                  {paso === "elegir" && "¿A partir de cuál?"}
                </p>
              </div>
              <button
                type="button"
                onClick={onCerrar}
                aria-label="Cerrar"
                className="shrink-0 text-muted transition-colors hover:text-blue-light"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={paso}
                initial={{
                  opacity: 0,
                  transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionPaso * 18}px, 0, 0)`,
                }}
                animate={{ opacity: 1, transform: "translate3d(0px, 0, 0)" }}
                exit={{
                  opacity: 0,
                  transform: `translate3d(${prefiereMenosMovimiento ? 0 : direccionPaso * -12}px, 0, 0)`,
                }}
                transition={{ duration: MOTION_DURATION.fast, ease: EASE_OUT }}
                className="flex min-h-0 flex-col gap-2"
              >
            {paso === "tipo" && (
              <div className="flex flex-col gap-2">
                <Tarjeta
                  icono={Layers}
                  titulo="Plantilla de bloque"
                  detalle="Un grupo de ejercicios reutilizable, como un calentamiento."
                  onClick={() => elegirTipo("bloque")}
                />
                <Tarjeta
                  icono={Calendar}
                  titulo="Plantilla de día"
                  detalle="Un día entero con todos sus bloques."
                  onClick={() => elegirTipo("dia")}
                />
              </div>
            )}

            {paso === "origen" && (
              <div className="flex flex-col gap-2">
                <Tarjeta
                  icono={Sparkles}
                  titulo="Crear desde cero"
                  detalle="Abre el editor vacío."
                  onClick={() => irAlEditor(`tipo=${tipo}`)}
                />
                <Tarjeta
                  icono={CopyPlus}
                  titulo="Crear desde otra plantilla"
                  detalle={
                    opciones.length === 0
                      ? `Todavía no hay ninguna ${tipo === "bloque" ? "plantilla de bloque" : "plantilla de día"} para copiar.`
                      : "Abre una copia editable. La original queda intacta."
                  }
                  disabled={opciones.length === 0}
                  onClick={() => {
                    setDireccionPaso(1);
                    setPaso("elegir");
                  }}
                />
              </div>
            )}

            {paso === "elegir" && (
              <>
                {opciones.length >= MINIMO_PARA_BUSCADOR && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
                    <input
                      autoFocus
                      type="text"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Buscar plantilla…"
                      aria-label="Buscar plantilla"
                      className="hover-field w-full rounded-md bg-surface py-2.5 pl-9 pr-3 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-blue-light"
                    />
                  </div>
                )}

                <div className="flex min-h-0 flex-col gap-2 overflow-y-auto">
                  {filtradas.length === 0 ? (
                    <p className="py-6 text-center text-sm text-muted">No hay ninguna con ese nombre.</p>
                  ) : (
                    filtradas.map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => irAlEditor(`tipo=${tipo}&desde=${o.id}`)}
                        className="hover-select flex items-center justify-between gap-3 rounded-md bg-surface px-4 py-3 text-left transition-colors"
                      >
                        <span className="truncate text-sm font-bold text-ink">{o.nombre}</span>
                        <span className="shrink-0 text-xs text-muted">{o.resumen}</span>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Tarjeta({
  icono: Icono,
  titulo,
  detalle,
  disabled,
  onClick,
}: {
  icono: typeof Layers;
  titulo: string;
  detalle: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="flex items-start gap-3 rounded-md bg-surface p-4 text-left transition-colors hover:bg-surface/70 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-surface"
    >
      <Icono className="mt-0.5 h-5 w-5 shrink-0 text-blue-light" />
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm font-bold text-ink">{titulo}</span>
        <span className="text-xs text-muted">{detalle}</span>
      </span>
    </button>
  );
}
