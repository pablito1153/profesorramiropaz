"use client";

import { useEffect, useState, useTransition } from "react";
import { useActionState } from "react";
import { ChevronDown, Layers, Loader2, Pencil, Plus, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import type { EjercicioPlantilla, Plantilla } from "@/lib/plantillas-admin";
import { formatearRepeticiones, sanearRepeticiones, type TipoMedida } from "@/lib/repeticiones";
import {
  agregarEjercicioPlantillaAction,
  crearPlantillaAction,
  editarEjercicioPlantillaAction,
  eliminarEjercicioPlantillaAction,
  eliminarPlantillaAction,
  listarEjerciciosAction,
  listarPlantillasAction,
  renombrarPlantillaAction,
  type CrearPlantillaState,
} from "./actions";

type Ejercicio = { id: string; nombre: string; categoria: string | null };

function agruparPorCategoria(ejercicios: Ejercicio[]): [string, Ejercicio[]][] {
  const grupos = new Map<string, Ejercicio[]>();
  for (const ej of ejercicios) {
    const clave = ej.categoria ?? "Sin categoría";
    (grupos.get(clave) ?? grupos.set(clave, []).get(clave)!).push(ej);
  }
  return Array.from(grupos.entries());
}

export function GestionPlantillas() {
  const { confirm, dialog } = useConfirm();
  const [plantillas, setPlantillas] = useState<Plantilla[] | null>(null);
  const [ejercicios, setEjercicios] = useState<Ejercicio[]>([]);
  const [expandidaId, setExpandidaId] = useState<string | null>(null);

  function recargar() {
    listarPlantillasAction().then(setPlantillas);
  }

  useEffect(() => {
    recargar();
    listarEjerciciosAction().then(setEjercicios);
  }, []);

  const [state, action, pending] = useActionState<CrearPlantillaState, FormData>(
    async (prevState, formData) => {
      const res = await crearPlantillaAction(prevState, formData);
      if (res?.ok) recargar();
      return res;
    },
    undefined,
  );

  if (!plantillas) {
    return (
      <div className="flex items-center justify-center gap-3 rounded-lg bg-surface p-8 text-muted">
        <Loader2 className="h-5 w-5 animate-spin" />
        Cargando plantillas…
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {dialog}

      <form action={action} className="flex flex-col gap-3 rounded-lg bg-surface p-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <Layers className="h-5 w-5 text-blue-light" />
          Nueva plantilla
        </h2>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            name="nombre"
            placeholder="Ej: Calentamiento tren superior"
            required
            className="hover-field w-full rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
          />
          <button
            type="submit"
            disabled={pending}
            aria-label="Crear plantilla"
            className="flex shrink-0 items-center justify-center gap-2 rounded-full bg-blue px-5 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          </button>
        </div>
        {state?.ok === false && <p className="text-xs text-danger">{state.error}</p>}
      </form>

      {plantillas.length === 0 ? (
        <div className="rounded-lg bg-surface p-8 text-center text-sm text-muted">
          Todavía no hay plantillas creadas.
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          {plantillas.map((p) => (
            <FilaPlantilla
              key={p.id}
              plantilla={p}
              ejerciciosCatalogo={ejercicios}
              expandida={expandidaId === p.id}
              onToggle={() => setExpandidaId(expandidaId === p.id ? null : p.id)}
              onCambio={recargar}
              confirm={confirm}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function FilaPlantilla({
  plantilla,
  ejerciciosCatalogo,
  expandida,
  onToggle,
  onCambio,
  confirm,
}: {
  plantilla: Plantilla;
  ejerciciosCatalogo: Ejercicio[];
  expandida: boolean;
  onToggle: () => void;
  onCambio: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(plantilla.nombre);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [agregando, setAgregando] = useState(false);
  const [ejercicioId, setEjercicioId] = useState("");
  const [series, setSeries] = useState("4");
  const [repeticiones, setRepeticiones] = useState("10");
  const [porLado, setPorLado] = useState(false);
  const [tipoMedida, setTipoMedida] = useState<TipoMedida>("repeticiones");
  const [sinPeso, setSinPeso] = useState(false);

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editSeries, setEditSeries] = useState("");
  const [editRepeticiones, setEditRepeticiones] = useState("");
  const [editPorLado, setEditPorLado] = useState(false);
  const [editTipoMedida, setEditTipoMedida] = useState<TipoMedida>("repeticiones");
  const [editSinPeso, setEditSinPeso] = useState(false);

  function guardarNombre() {
    const limpio = nombre.trim();
    if (!limpio) {
      setError("El nombre no puede estar vacío.");
      return;
    }
    if (limpio === plantilla.nombre) {
      setEditando(false);
      return;
    }
    startTransition(async () => {
      const res = await renombrarPlantillaAction(plantilla.id, limpio);
      if (res?.ok) {
        setEditando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo renombrar.");
      }
    });
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar plantilla?",
      description: `Se va a borrar "${plantilla.nombre}" y sus ${plantilla.ejercicios.length} ejercicio(s). No afecta rutinas ya asignadas a alumnos.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarPlantillaAction(plantilla.id);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo eliminar.");
    });
  }

  function empezarEdicionEjercicio(ej: EjercicioPlantilla) {
    setEditandoId(ej.id);
    setEditSeries(String(ej.series));
    setEditRepeticiones(String(ej.repeticiones));
    setEditPorLado(ej.porLado);
    setEditTipoMedida(ej.tipoMedida);
    setEditSinPeso(ej.sinPeso);
    setError(null);
  }

  function guardarEdicionEjercicio(plantillaEjercicioId: string) {
    const s = Number(editSeries);
    startTransition(async () => {
      const res = await editarEjercicioPlantillaAction(
        plantillaEjercicioId,
        s,
        editRepeticiones,
        editPorLado,
        editTipoMedida,
        editSinPeso,
      );
      if (res?.ok) {
        setEditandoId(null);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo actualizar.");
      }
    });
  }

  function agregarEjercicio() {
    if (!ejercicioId) {
      setError("Elegí un ejercicio.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("plantillaId", plantilla.id);
    formData.set("ejercicioId", ejercicioId);
    formData.set("series", series);
    formData.set("repeticiones", repeticiones);
    formData.set("porLado", porLado ? "1" : "0");
    formData.set("tipoMedida", tipoMedida);
    formData.set("sinPeso", sinPeso ? "1" : "0");

    startTransition(async () => {
      const res = await agregarEjercicioPlantillaAction(undefined, formData);
      if (res?.ok) {
        setEjercicioId("");
        setPorLado(false);
        setTipoMedida("repeticiones");
        setSinPeso(false);
        setAgregando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo agregar.");
      }
    });
  }

  function eliminarEjercicio(plantillaEjercicioId: string) {
    startTransition(async () => {
      await eliminarEjercicioPlantillaAction(plantillaEjercicioId);
      onCambio();
    });
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface p-4">
      <div className="flex items-center justify-between gap-3">
        {editando ? (
          <input
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardarNombre()}
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm font-bold text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        ) : (
          <button onClick={onToggle} className="flex flex-1 items-center gap-2 text-left font-bold text-ink">
            <Layers className="h-4 w-4 shrink-0 text-blue-light" />
            {plantilla.nombre}
            <span className="text-xs font-normal normal-case text-muted">
              {plantilla.ejercicios.length} ejercicio{plantilla.ejercicios.length === 1 ? "" : "s"}
            </span>
            <ChevronDown className={`h-4 w-4 shrink-0 text-muted transition-transform ${expandida ? "rotate-180" : ""}`} />
          </button>
        )}
        <div className="flex shrink-0 items-center gap-4">
          {editando ? (
            <button
              onClick={guardarNombre}
              disabled={pending}
              className="text-xs font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
            >
              Guardar
            </button>
          ) : (
            <button
              onClick={() => setEditando(true)}
              aria-label={`Renombrar ${plantilla.nombre}`}
              className="p-1.5 text-muted transition-colors hover:text-blue-light"
            >
              <Pencil className="h-4 w-4" />
            </button>
          )}
          <button
            onClick={eliminar}
            disabled={pending}
            aria-label={`Eliminar ${plantilla.nombre}`}
            className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {expandida && (
        <div className="flex flex-col gap-2 border-t border-surface-high pt-3">
          {error && <p className="text-xs text-danger">{error}</p>}

          {plantilla.ejercicios.length === 0 && !agregando && (
            <p className="text-sm text-muted">Sin ejercicios en esta plantilla.</p>
          )}

          {plantilla.ejercicios.map((ej) =>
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
                      disabled={editRepeticiones.includes("-")}
                      title={editRepeticiones.includes("-") ? "Se calcula solo por la cantidad de repeticiones cargadas" : undefined}
                      onChange={(e) => setEditSeries(e.target.value)}
                      className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light disabled:cursor-not-allowed disabled:opacity-50"
                    />
                  </label>
                  <label className="flex w-full flex-col gap-1">
                    <span className="text-xs font-bold uppercase tracking-wide text-muted">Repeticiones</span>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="10 u 8-8-6-4"
                      title="Un número para todas las series (10), o uno por serie separado por guiones (8-8-6-4)"
                      value={editRepeticiones}
                      onChange={(e) => {
                        const limpio = sanearRepeticiones(e.target.value);
                        setEditRepeticiones(limpio);
                        const partes = limpio.split("-").filter(Boolean);
                        if (partes.length > 1) setEditSeries(String(partes.length));
                      }}
                      className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                    />
                  </label>
                </div>
                <div className="flex gap-2 text-xs">
                  <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-surface px-2 py-1.5 font-bold text-muted">
                    <input type="checkbox" checked={editPorLado} onChange={(e) => setEditPorLado(e.target.checked)} />
                    Por lado
                  </label>
                  <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-surface px-2 py-1.5 font-bold text-muted">
                    <input
                      type="checkbox"
                      checked={editTipoMedida === "tiempo"}
                      onChange={(e) => setEditTipoMedida(e.target.checked ? "tiempo" : "repeticiones")}
                    />
                    Por tiempo
                  </label>
                  <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-surface px-2 py-1.5 font-bold text-muted">
                    <input type="checkbox" checked={editSinPeso} onChange={(e) => setEditSinPeso(e.target.checked)} />
                    Sin peso
                  </label>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => guardarEdicionEjercicio(ej.id)}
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
                className="flex items-center justify-between gap-3 rounded-md bg-surface-high px-3 py-2 text-sm"
              >
                <span className="text-ink">
                  {ej.nombre}{" "}
                  <span className="text-muted">
                    ({formatearRepeticiones(ej.series, ej.repeticiones, { porLado: ej.porLado, tipoMedida: ej.tipoMedida })}
                    {ej.sinPeso ? ", sin peso" : ""})
                  </span>
                </span>
                <div className="flex items-center gap-4">
                  <button
                    onClick={() => empezarEdicionEjercicio(ej)}
                    disabled={pending}
                    aria-label={`Editar ${ej.nombre}`}
                    className="p-1.5 text-muted transition-colors hover:text-blue-light disabled:opacity-50"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => eliminarEjercicio(ej.id)}
                    disabled={pending}
                    aria-label={`Eliminar ${ej.nombre}`}
                    className="p-1.5 text-muted transition-colors hover:text-danger disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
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
                    disabled={repeticiones.includes("-")}
                    title={repeticiones.includes("-") ? "Se calcula solo por la cantidad de repeticiones cargadas" : undefined}
                    onChange={(e) => setSeries(e.target.value)}
                    className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light disabled:cursor-not-allowed disabled:opacity-50"
                  />
                </label>
                <label className="flex w-full flex-col gap-1">
                  <span className="text-xs font-bold uppercase tracking-wide text-muted">Repeticiones</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="10 u 8-8-6-4"
                    title="Un número para todas las series (10), o uno por serie separado por guiones (8-8-6-4)"
                    value={repeticiones}
                    onChange={(e) => {
                      const limpio = sanearRepeticiones(e.target.value);
                      setRepeticiones(limpio);
                      const partes = limpio.split("-").filter(Boolean);
                      if (partes.length > 1) setSeries(String(partes.length));
                    }}
                    className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
                  />
                </label>
              </div>
              <div className="flex gap-2 text-xs">
                <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-surface px-2 py-1.5 font-bold text-muted">
                  <input type="checkbox" checked={porLado} onChange={(e) => setPorLado(e.target.checked)} />
                  Por lado
                </label>
                <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-surface px-2 py-1.5 font-bold text-muted">
                  <input
                    type="checkbox"
                    checked={tipoMedida === "tiempo"}
                    onChange={(e) => setTipoMedida(e.target.checked ? "tiempo" : "repeticiones")}
                  />
                  Por tiempo
                </label>
                <label className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-surface px-2 py-1.5 font-bold text-muted">
                  <input type="checkbox" checked={sinPeso} onChange={(e) => setSinPeso(e.target.checked)} />
                  Sin peso
                </label>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={agregarEjercicio}
                  disabled={pending}
                  className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-2 text-sm font-extrabold text-ink disabled:opacity-70"
                >
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Agregar"}
                </button>
                <button
                  onClick={() => {
                    setAgregando(false);
                    setError(null);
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
      )}
    </div>
  );
}
