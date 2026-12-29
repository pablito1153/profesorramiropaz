"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BookmarkPlus, Calendar, Check, Loader2 } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado } from "@/lib/rutinas";
import type { Plantilla } from "@/lib/plantillas-admin";
import { CONFIG_NORMAL, normalizarConfig, type ConfigModalidad } from "@/lib/bloques-cronometrados";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { crearPlantillaDesdeBloqueAction, crearPlantillaDiaDesdeDiaAction } from "../actions";
import type { BloqueBorrador, EjercicioBorrador } from "./tipos";

type BloqueParaPlantilla = BloqueBorrador | BloquePlanificado;
type EjercicioParaPlantilla = EjercicioBorrador | EjercicioPlanificado;

function ejercicioParaPayload(e: EjercicioParaPlantilla) {
  return {
    ejercicioId: e.ejercicioId,
    series: e.series,
    repeticiones: e.repeticiones,
    observaciones: e.observaciones,
    porLado: e.porLado,
    tipoMedida: e.tipoMedida,
    unidadTiempo: e.unidadTiempo,
    sinPeso: e.sinPeso,
    alFallo: e.alFallo,
    agrupadoConAnterior: e.agrupadoConAnterior,
    seguidoConAnterior: e.seguidoConAnterior ?? false,
    descansoSegundos: e.descansoSegundos,
    bajadas: e.bajadas,
  };
}

/** Crea una plantilla de bloque sin habilitar la edición de la rutina de origen. */
export function BotonGuardarBloqueComoPlantilla({
  nombreSugerido,
  ejercicios,
  config = CONFIG_NORMAL,
  onCreada,
}: {
  nombreSugerido: string;
  ejercicios: EjercicioParaPlantilla[];
  /** Modalidad del bloque (AMRAP/EMOM viajan con la plantilla). */
  config?: ConfigModalidad;
  onCreada?: (plantilla: Plantilla) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState(nombreSugerido);
  const [error, setError] = useState<string | null>(null);
  const [creada, setCreada] = useState(false);
  const [pending, startTransition] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function alHacerClickFuera(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", alHacerClickFuera);
    return () => document.removeEventListener("mousedown", alHacerClickFuera);
  }, [abierto]);

  if (ejercicios.length === 0) return null;

  function abrir() {
    setNombre(nombreSugerido);
    setError(null);
    setCreada(false);
    setAbierto(true);
  }

  function guardar() {
    if (pending) return;
    const limpio = nombre.trim();
    if (!limpio) {
      setError("Ponele un nombre.");
      return;
    }

    const formData = new FormData();
    formData.set("nombre", limpio);
    formData.set("ejercicios", JSON.stringify(ejercicios.map(ejercicioParaPayload)));
    formData.set("modalidad", JSON.stringify(config));
    setError(null);

    startTransition(async () => {
      const res = await crearPlantillaDesdeBloqueAction(undefined, formData);
      if (res?.ok) {
        onCreada?.(res.plantilla);
        setCreada(true);
        setAbierto(false);
      } else {
        setError(res?.error ?? "No se pudo guardar la plantilla.");
      }
    });
  }

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        data-sin-arrastre
        onClick={abrir}
        aria-label={creada ? "Plantilla creada" : "Guardar este bloque como plantilla"}
        title={creada ? "Plantilla creada" : "Guardar este bloque como plantilla"}
        className={`shrink-0 rounded p-1 transition-colors ${creada ? "text-emerald-500" : "text-muted hover:text-blue-light"}`}
      >
        {creada ? <Check className="h-4 w-4" /> : <BookmarkPlus className="h-4 w-4" />}
      </button>

      {abierto && (
        <PopoverNombre
          titulo="Guardar bloque como plantilla"
          nombre={nombre}
          pending={pending}
          error={error}
          onNombre={setNombre}
          onGuardar={guardar}
          onCancelar={() => setAbierto(false)}
        />
      )}
    </div>
  );
}

/** Crea una plantilla de día con todos sus bloques, incluso desde un período archivado. */
export function BotonGuardarDiaComoPlantilla({
  bloques,
  disabled = false,
  onCreada,
}: {
  bloques: BloqueParaPlantilla[];
  disabled?: boolean;
  onCreada?: (plantilla: PlantillaDia) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [creada, setCreada] = useState(false);
  const [pending, startTransition] = useTransition();
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!abierto) return;
    function alHacerClickFuera(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAbierto(false);
    }
    document.addEventListener("mousedown", alHacerClickFuera);
    return () => document.removeEventListener("mousedown", alHacerClickFuera);
  }, [abierto]);

  function abrir() {
    setNombre("");
    setError(null);
    setCreada(false);
    setAbierto(true);
  }

  function guardar() {
    if (pending) return;
    const limpio = nombre.trim();
    if (!limpio) {
      setError("Ponele un nombre.");
      return;
    }

    const formData = new FormData();
    formData.set("nombre", limpio);
    formData.set(
      "borrador",
      JSON.stringify(
        bloques.map((b) => ({
          id: b.id,
          nombre: b.nombre,
          ...normalizarConfig({ modalidad: b.modalidad, duracionSegundos: b.duracionSegundos, vueltas: b.vueltas }),
          ejercicios: b.ejercicios.map((e) => ({ id: e.id, ...ejercicioParaPayload(e) })),
        })),
      ),
    );
    setError(null);

    startTransition(async () => {
      const res = await crearPlantillaDiaDesdeDiaAction(undefined, formData);
      if (res?.ok) {
        onCreada?.(res.plantilla);
        setCreada(true);
        setAbierto(false);
      } else {
        setError(res?.error ?? "No se pudo guardar la plantilla.");
      }
    });
  }

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={abrir}
        disabled={disabled}
        className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold uppercase tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
          creada
            ? "border-emerald-500/40 text-emerald-500"
            : "border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
        }`}
      >
        {creada ? <Check className="h-3.5 w-3.5" /> : <Calendar className="h-3.5 w-3.5" />}
        {creada ? "Plantilla creada" : "Guardar día como plantilla"}
      </button>

      {abierto && (
        <PopoverNombre
          titulo="Guardar día como plantilla"
          nombre={nombre}
          placeholder="Ej: Full body A"
          pending={pending}
          error={error}
          onNombre={setNombre}
          onGuardar={guardar}
          onCancelar={() => setAbierto(false)}
        />
      )}
    </div>
  );
}

function PopoverNombre({
  titulo,
  nombre,
  placeholder,
  pending,
  error,
  onNombre,
  onGuardar,
  onCancelar,
}: {
  titulo: string;
  nombre: string;
  placeholder?: string;
  pending: boolean;
  error: string | null;
  onNombre: (nombre: string) => void;
  onGuardar: () => void;
  onCancelar: () => void;
}) {
  return (
    <div className="absolute right-0 top-full z-20 mt-1.5 flex w-64 flex-col gap-2 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{titulo}</span>
      <input
        autoFocus
        type="text"
        value={nombre}
        onChange={(e) => onNombre(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && onGuardar()}
        placeholder={placeholder}
        className="hover-field rounded-md bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
      />
      {error && <p className="text-xs text-danger">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onGuardar}
          disabled={pending}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-70"
        >
          {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Guardar"}
        </button>
        <button
          type="button"
          onClick={onCancelar}
          className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
        >
          Cancelar
        </button>
      </div>
    </div>
  );
}
