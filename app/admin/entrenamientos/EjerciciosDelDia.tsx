"use client";

import { useState, useTransition } from "react";
import { ChevronDown, ChevronUp, Layers, Loader2, Pencil, Plus, Trash2, X } from "lucide-react";
import type { BloquePlanificado, EjercicioPlanificado } from "@/lib/rutinas";
import type { Plantilla } from "@/lib/plantillas-admin";
import {
  agregarEjercicioAction,
  aplicarPlantillaAction,
  crearBloqueAction,
  editarEjercicioAction,
  eliminarBloqueAction,
  eliminarEjercicioAction,
  moverBloqueAction,
} from "./actions";

type Ejercicio = { id: string; nombre: string; categoria: string | null };

/** Agrupa ejercicios por categoría preservando el orden ya traído (categoría, luego nombre). */
function agruparPorCategoria(ejercicios: Ejercicio[]): [string, Ejercicio[]][] {
  const grupos = new Map<string, Ejercicio[]>();
  for (const ej of ejercicios) {
    const clave = ej.categoria ?? "Sin categoría";
    (grupos.get(clave) ?? grupos.set(clave, []).get(clave)!).push(ej);
  }
  return Array.from(grupos.entries());
}

const BLOQUES_SUGERIDOS = ["Activación", "Movilidad", "Bloque 1", "Bloque 2", "Bloque 3"];

function fechaLegible(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const d = new Date(anio, mes - 1, dia);
  const texto = d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

export function EjerciciosDelDia({
  fecha,
  alumnoId,
  ejercicios,
  plantillas,
  bloques,
  onCambio,
}: {
  fecha: string;
  alumnoId: string;
  ejercicios: Ejercicio[];
  plantillas: Plantilla[];
  bloques: BloquePlanificado[];
  onCambio: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-md bg-surface-high p-4">
      <h3 className="font-bold text-ink">{fechaLegible(fecha)}</h3>

      {bloques.length === 0 && <p className="text-sm text-muted">Sin bloques cargados.</p>}

      {bloques.map((bloque, idx) => (
        <BloqueDelDia
          key={bloque.id}
          bloque={bloque}
          ejerciciosCatalogo={ejercicios}
          esPrimero={idx === 0}
          esUltimo={idx === bloques.length - 1}
          onCambio={onCambio}
        />
      ))}

      <AgregarBloque alumnoId={alumnoId} fecha={fecha} plantillas={plantillas} onCambio={onCambio} />
    </div>
  );
}

function BloqueDelDia({
  bloque,
  ejerciciosCatalogo,
  esPrimero,
  esUltimo,
  onCambio,
}: {
  bloque: BloquePlanificado;
  ejerciciosCatalogo: Ejercicio[];
  esPrimero: boolean;
  esUltimo: boolean;
  onCambio: () => void;
}) {
  const [agregando, setAgregando] = useState(false);
  const [ejercicioId, setEjercicioId] = useState("");
  const [series, setSeries] = useState("4");
  const [repeticiones, setRepeticiones] = useState("10");
  const [observaciones, setObservaciones] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editSeries, setEditSeries] = useState("");
  const [editRepeticiones, setEditRepeticiones] = useState("");
  const [editObservaciones, setEditObservaciones] = useState("");
  const [editError, setEditError] = useState<string | null>(null);

  function empezarEdicion(ej: EjercicioPlanificado) {
    setEditandoId(ej.id);
    setEditSeries(String(ej.series));
    setEditRepeticiones(String(ej.repeticiones));
    setEditObservaciones(ej.observaciones ?? "");
    setEditError(null);
  }

  function guardarEdicion(rutinaEjercicioId: string) {
    const formData = new FormData();
    formData.set("rutinaEjercicioId", rutinaEjercicioId);
    formData.set("series", editSeries);
    formData.set("repeticiones", editRepeticiones);
    formData.set("observaciones", editObservaciones);

    startTransition(async () => {
      const res = await editarEjercicioAction(undefined, formData);
      if (res?.ok) {
        setEditandoId(null);
        onCambio();
      } else {
        setEditError(res?.error ?? "No se pudo actualizar.");
      }
    });
  }

  function agregar() {
    if (!ejercicioId) {
      setError("Elegí un ejercicio.");
      return;
    }
    setError(null);

    const formData = new FormData();
    formData.set("bloqueId", bloque.id);
    formData.set("ejercicioId", ejercicioId);
    formData.set("series", series);
    formData.set("repeticiones", repeticiones);
    formData.set("observaciones", observaciones);

    startTransition(async () => {
      const res = await agregarEjercicioAction(undefined, formData);
      if (res?.ok) {
        setEjercicioId("");
        setObservaciones("");
        setAgregando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo agregar.");
      }
    });
  }

  function eliminar(rutinaEjercicioId: string) {
    const formData = new FormData();
    formData.set("rutinaEjercicioId", rutinaEjercicioId);
    startTransition(async () => {
      await eliminarEjercicioAction(undefined, formData);
      onCambio();
    });
  }

  function mover(direccion: "arriba" | "abajo") {
    const formData = new FormData();
    formData.set("bloqueId", bloque.id);
    formData.set("direccion", direccion);
    startTransition(async () => {
      await moverBloqueAction(undefined, formData);
      onCambio();
    });
  }

  function eliminarBloque() {
    const formData = new FormData();
    formData.set("bloqueId", bloque.id);
    startTransition(async () => {
      await eliminarBloqueAction(undefined, formData);
      onCambio();
    });
  }

  return (
    <div className="flex flex-col gap-2 rounded-md bg-surface p-3">
      <div className="flex items-center justify-between gap-2">
        <h4 className="text-sm font-bold uppercase tracking-wide text-blue-light">{bloque.nombre}</h4>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => mover("arriba")}
            disabled={pending || esPrimero}
            aria-label="Subir bloque"
            className="rounded p-1 text-muted transition-colors hover:text-blue-light disabled:opacity-30"
          >
            <ChevronUp className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => mover("abajo")}
            disabled={pending || esUltimo}
            aria-label="Bajar bloque"
            className="rounded p-1 text-muted transition-colors hover:text-blue-light disabled:opacity-30"
          >
            <ChevronDown className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={eliminarBloque}
            disabled={pending}
            aria-label={`Eliminar bloque ${bloque.nombre}`}
            className="rounded p-1 text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {bloque.ejercicios.length === 0 && !agregando && (
        <p className="text-sm text-muted">Sin ejercicios en este bloque.</p>
      )}

      {bloque.ejercicios.map((ej) =>
        editandoId === ej.id ? (
          <div key={ej.id} className="flex flex-col gap-2 rounded-md bg-surface-high p-3 text-sm">
            <span className="text-ink">{ej.nombre}</span>
            <div className="flex gap-2">
              <label className="flex w-full flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">Series</span>
                <input
                  type="number"
                  min="1"
                  value={editSeries}
                  onChange={(e) => setEditSeries(e.target.value)}
                  className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                />
              </label>
              <label className="flex w-full flex-col gap-1">
                <span className="text-xs font-bold uppercase tracking-wide text-muted">Repeticiones</span>
                <input
                  type="number"
                  min="1"
                  value={editRepeticiones}
                  onChange={(e) => setEditRepeticiones(e.target.value)}
                  className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                />
              </label>
            </div>
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">
                Observaciones (opcional)
              </span>
              <textarea
                value={editObservaciones}
                onChange={(e) => setEditObservaciones(e.target.value)}
                placeholder="Ej: bajar lento, subir rápido"
                rows={2}
                className="hover-field w-full resize-none rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            </label>
            {editError && <p className="text-xs text-danger">{editError}</p>}
            <div className="flex gap-2">
              <button
                onClick={() => guardarEdicion(ej.id)}
                disabled={pending}
                className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-2 text-sm font-extrabold text-ink disabled:opacity-70"
              >
                {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar"}
              </button>
              <button
                onClick={() => setEditandoId(null)}
                className="rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted"
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div
            key={ej.id}
            className="flex flex-col gap-1.5 rounded-md bg-surface-high px-3 py-2 text-sm"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="text-ink">
                {ej.nombre} <span className="text-muted">({ej.series}x{ej.repeticiones})</span>
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={() => empezarEdicion(ej)}
                  disabled={pending}
                  aria-label={`Editar ${ej.nombre}`}
                  className="text-muted transition-colors hover:text-blue-light disabled:opacity-50"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  onClick={() => eliminar(ej.id)}
                  disabled={pending}
                  aria-label={`Eliminar ${ej.nombre}`}
                  className="text-muted transition-colors hover:text-danger disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
            {ej.observaciones && (
              <p className="text-xs italic text-blue-light">{ej.observaciones}</p>
            )}
          </div>
        ),
      )}

      {agregando ? (
        <div className="flex flex-col gap-2 rounded-md bg-surface-high p-3">
          <select
            value={ejercicioId}
            onChange={(e) => setEjercicioId(e.target.value)}
            className="hover-field rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          >
            <option value="">Elegí un ejercicio…</option>
            {agruparPorCategoria(ejerciciosCatalogo).map(([categoria, items]) => (
              <optgroup key={categoria} label={categoria}>
                {items.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <div className="flex gap-2">
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">Series</span>
              <input
                type="number"
                min="1"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            </label>
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">Repeticiones</span>
              <input
                type="number"
                min="1"
                value={repeticiones}
                onChange={(e) => setRepeticiones(e.target.value)}
                className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            </label>
          </div>
          <label className="flex w-full flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">
              Observaciones (opcional)
            </span>
            <textarea
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              placeholder="Ej: bajar lento, subir rápido"
              rows={2}
              className="hover-field w-full resize-none rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          </label>
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={agregar}
              disabled={pending}
              className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-2 text-sm font-extrabold text-ink disabled:opacity-70"
            >
              {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Agregar"}
            </button>
            <button
              onClick={() => {
                setAgregando(false);
                setError(null);
                setObservaciones("");
              }}
              className="rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      ) : (
        <button
          onClick={() => setAgregando(true)}
          className="flex items-center justify-center gap-1.5 rounded-full border border-dashed border-surface-high py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar ejercicio
        </button>
      )}
    </div>
  );
}

function AgregarBloque({
  alumnoId,
  fecha,
  plantillas,
  onCambio,
}: {
  alumnoId: string;
  fecha: string;
  plantillas: Plantilla[];
  onCambio: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [plantillaPendienteId, setPlantillaPendienteId] = useState<string | null>(null);

  function crear(nombreBloque: string) {
    if (!nombreBloque.trim()) {
      setError("Ponele un nombre al bloque.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("alumnoId", alumnoId);
    formData.set("fecha", fecha);
    formData.set("nombre", nombreBloque.trim());

    startTransition(async () => {
      const res = await crearBloqueAction(undefined, formData);
      if (res?.ok) {
        setNombre("");
        setAbierto(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo crear el bloque.");
      }
    });
  }

  function usarPlantilla(plantillaId: string) {
    setError(null);
    setPlantillaPendienteId(plantillaId);
    const formData = new FormData();
    formData.set("alumnoId", alumnoId);
    formData.set("fecha", fecha);
    formData.set("plantillaId", plantillaId);

    startTransition(async () => {
      const res = await aplicarPlantillaAction(undefined, formData);
      setPlantillaPendienteId(null);
      if (res?.ok) {
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo aplicar la plantilla.");
      }
    });
  }

  return (
    <div className="flex flex-col gap-2">
      {plantillas.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Desde una plantilla</span>
          <div className="flex flex-wrap gap-2">
            {plantillas.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => usarPlantilla(p.id)}
                disabled={pending}
                className="flex items-center gap-1.5 rounded-full border border-dashed border-blue-light/50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-blue-light transition-colors hover:border-blue-light disabled:opacity-50"
              >
                {pending && plantillaPendienteId === p.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Layers className="h-3.5 w-3.5" />
                )}
                {p.nombre}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {BLOQUES_SUGERIDOS.map((sugerido) => (
          <button
            key={sugerido}
            type="button"
            onClick={() => crear(sugerido)}
            disabled={pending}
            className="rounded-full border border-dashed border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
          >
            + {sugerido}
          </button>
        ))}
      </div>

      {abierto ? (
        <div className="flex gap-2">
          <input
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre del bloque"
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          <button
            type="button"
            onClick={() => crear(nombre)}
            disabled={pending}
            className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Crear"}
          </button>
          <button
            type="button"
            onClick={() => setAbierto(false)}
            aria-label="Cancelar"
            className="shrink-0 rounded-full border border-surface-high px-3 text-muted"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="flex items-center justify-center gap-1.5 rounded-full border border-dashed border-surface-high py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <Plus className="h-3.5 w-3.5" />
          Bloque personalizado
        </button>
      )}
      {error && <p className="text-xs text-danger">{error}</p>}
    </div>
  );
}
