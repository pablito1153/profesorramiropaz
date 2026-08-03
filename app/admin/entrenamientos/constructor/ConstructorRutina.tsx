"use client";

import { useActionState, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { AlertCircle, Calendar, Check, CopyPlus, Loader2, Smartphone } from "lucide-react";
import type { BloquePlanificado } from "@/lib/rutinas";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import type { DiaAdmin } from "@/lib/rutina-admin";
import {
  crearPlantillaDiaDesdeDiaAction,
  duplicarRutinaDiaAction,
  guardarRutinaDiaAction,
  renombrarDiaAction,
} from "../actions";
import { BarraGuardado } from "./BarraGuardado";
import { EditorBloques } from "./EditorBloques";
import { ModalVistaPreviaDia } from "./ModalVistaPreviaDia";
import {
  bloquesDesdePlan,
  bloquesParaVistaPrevia,
  mismoContenido,
  serializarBorrador,
  type BloqueBorrador,
  type Ejercicio,
  type EjercicioCatalogo,
} from "./tipos";

const ID_FORM = "constructor-rutina";

/**
 * El editor de bloques puesto al servicio de un día de la rutina de un alumno:
 * le agrega el guardado contra `rutina_ejercicios` y las acciones que sólo
 * tienen sentido con un alumno adelante (nombrar el día, duplicarlo a otras
 * semanas, guardarlo como plantilla). Todo lo que es armar bloques vive en
 * `EditorBloques`, que también usa el editor de plantillas.
 */
export function ConstructorRutina({
  alumnoId,
  diaId,
  dia,
  bloquesIniciales,
  catalogo,
  recientes,
  masUtilizados,
  entrenados,
  plantillas: plantillasIniciales,
  plantillasDia: plantillasDiaIniciales,
  semanasDisponibles,
  selectorDia,
  onRenombrado,
}: {
  alumnoId: string;
  diaId: string;
  dia: DiaAdmin;
  bloquesIniciales: BloquePlanificado[];
  catalogo: EjercicioCatalogo[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
  /** Semanas ya existentes del alumno, para el selector de destino al duplicar. */
  semanasDisponibles: number[];
  /** Selector de semana/día, va arriba de la columna del medio. */
  selectorDia?: React.ReactNode;
  onRenombrado: () => void;
}) {
  // Estado propio (no sólo el prop inicial) para que una plantilla creada
  // desde un bloque (o un día entero) aparezca al toque en el cajón, sin
  // recargar la página.
  const [plantillas, setPlantillas] = useState(plantillasIniciales);
  const [plantillasDia, setPlantillasDia] = useState(plantillasDiaIniciales);

  const guardado = useMemo(() => bloquesDesdePlan(bloquesIniciales), [bloquesIniciales]);
  // Lo último confirmado contra la base. Se actualiza al guardar, y es contra
  // esto que se decide si hay cambios sin guardar.
  const [referencia, setReferencia] = useState<BloqueBorrador[]>(guardado);
  const [borrador, setBorrador] = useState<BloqueBorrador[]>(guardado);

  const [estado, enviar, guardando] = useActionState(guardarRutinaDiaAction, undefined);

  // Al volver del server action con los ids reales, el borrador local se
  // sincroniza: lo que era `id: null` pasa a tener su id de rutina_ejercicios.
  // Se ajusta durante el render (no en un efecto) para no encadenar un
  // segundo commit con el estado viejo pintado en el medio.
  const [ultimaRespuesta, setUltimaRespuesta] = useState(estado);
  if (estado !== ultimaRespuesta) {
    setUltimaRespuesta(estado);
    if (estado?.ok) {
      const frescos = bloquesDesdePlan(estado.bloques);
      setReferencia(frescos);
      setBorrador(frescos);
    }
  }

  const hayCambios = !mismoContenido(borrador, referencia);

  useEffect(() => {
    if (!hayCambios) return;
    function interceptar(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = "";
    }
    window.addEventListener("beforeunload", interceptar);
    return () => window.removeEventListener("beforeunload", interceptar);
  }, [hayCambios]);

  const totalEjercicios = borrador.reduce((n, b) => n + b.ejercicios.length, 0);

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      {selectorDia}

      <BarraGuardado
        hayCambios={hayCambios}
        guardando={guardando}
        error={estado && !estado.ok ? estado.error : null}
        onDescartar={() => setBorrador(referencia)}
        formId={ID_FORM}
      />

      <EditorBloques
        bloques={borrador}
        setBloques={setBorrador}
        catalogo={catalogo}
        recientes={recientes}
        masUtilizados={masUtilizados}
        entrenados={entrenados}
        plantillas={plantillas}
        plantillasDia={plantillasDia}
        formId={ID_FORM}
        onGuardar={enviar}
        camposOcultos={
          <>
            <input type="hidden" name="alumnoId" value={alumnoId} />
            <input type="hidden" name="diaId" value={diaId} />
            <input type="hidden" name="borrador" value={JSON.stringify(serializarBorrador(borrador))} />
          </>
        }
        titulo={
          <>
            Semana {dia.numeroSemana} · Día {dia.numeroDia}
            {dia.nombre && <span className="text-blue-light">{dia.nombre}</span>}
          </>
        }
        acciones={
          <>
            <BotonVistaPrevia
              bloques={borrador}
              catalogo={catalogo}
              titulo={`Semana ${dia.numeroSemana} · Día ${dia.numeroDia}${dia.nombre ? ` · ${dia.nombre}` : ""}`}
            />
            <BotonRenombrarDia alumnoId={alumnoId} dia={dia} onRenombrado={onRenombrado} />
            <BotonGuardarDiaComoPlantilla
              bloques={borrador}
              disabled={totalEjercicios === 0}
              onCreada={(plantilla) => setPlantillasDia((prev) => [...prev, plantilla])}
            />
            <BotonDuplicarDia
              alumnoId={alumnoId}
              diaId={diaId}
              semanasDisponibles={semanasDisponibles}
              disabled={totalEjercicios === 0 || hayCambios}
              disabledReason={
                hayCambios
                  ? "Guardá los cambios de este día antes de duplicarlo."
                  : totalEjercicios === 0
                    ? "Este día no tiene ejercicios para duplicar."
                    : undefined
              }
              onDuplicado={onRenombrado}
            />
          </>
        }
        onPlantillaCreada={(plantilla) => setPlantillas((prev) => [...prev, plantilla])}
      />
    </div>
  );
}

/**
 * Abre la vista previa del día tal como le llega al alumno. Muestra el
 * BORRADOR, no lo último guardado: la gracia es chequear cómo queda lo que se
 * está armando antes de confirmarlo.
 */
function BotonVistaPrevia({
  bloques,
  catalogo,
  titulo,
}: {
  bloques: BloqueBorrador[];
  catalogo: EjercicioCatalogo[];
  titulo: string;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        title="Ver cómo le queda el día al alumno"
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
      >
        <Smartphone className="h-3.5 w-3.5" />
        Vista previa
      </button>

      <ModalVistaPreviaDia
        abierto={abierto}
        titulo={titulo}
        plan={bloquesParaVistaPrevia(bloques)}
        catalogo={catalogo}
        onCerrar={() => setAbierto(false)}
      />
    </>
  );
}

/**
 * Igual que el "guardar bloque como plantilla" de cada bloque pero para el día
 * entero: guarda todos los bloques del borrador (con su agrupación) como una
 * plantilla de día, para cuando un día completo salió tan bien que vale la
 * pena reusarlo entero en vez de bloque por bloque.
 */
function BotonGuardarDiaComoPlantilla({
  bloques,
  disabled,
  onCreada,
}: {
  bloques: BloqueBorrador[];
  disabled: boolean;
  onCreada: (plantilla: PlantillaDia) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState<string | null>(null);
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
    setAbierto(true);
  }

  function guardar() {
    const limpio = nombre.trim();
    if (!limpio) {
      setError("Ponele un nombre.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("nombre", limpio);
    formData.set("borrador", JSON.stringify(serializarBorrador(bloques)));

    startTransition(async () => {
      const res = await crearPlantillaDiaDesdeDiaAction(undefined, formData);
      if (res?.ok) {
        onCreada(res.plantilla);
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
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
      >
        <Calendar className="h-3.5 w-3.5" />
        Guardar día como plantilla
      </button>

      {abierto && (
        <div className="absolute left-0 top-full z-20 mt-1.5 flex w-64 flex-col gap-2 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
          <span className="text-xs font-bold uppercase tracking-wide text-muted">Guardar día como plantilla</span>
          <input
            autoFocus
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            placeholder="Ej: Full body A"
            className="hover-field rounded-md bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={guardar}
              disabled={pending}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-70"
            >
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Copia la rutina ya guardada de este día a otras semanas, creando SIEMPRE un
 * día nuevo en cada una (nunca sobreescribe un día existente) en el próximo
 * número de día libre de esa semana.
 */
function BotonDuplicarDia({
  alumnoId,
  diaId,
  semanasDisponibles,
  disabled,
  disabledReason,
  onDuplicado,
}: {
  alumnoId: string;
  diaId: string;
  semanasDisponibles: number[];
  disabled: boolean;
  disabledReason?: string;
  /** Avisa al padre que refresque su lista de días: los nuevos días duplicados no aparecen solos. */
  onDuplicado: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [semanas, setSemanas] = useState<Set<number>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [exito, setExito] = useState<string | null>(null);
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
    setSemanas(new Set());
    setError(null);
    setExito(null);
    setAbierto(true);
  }

  function toggleSemana(n: number) {
    setSemanas((prev) => {
      const next = new Set(prev);
      if (next.has(n)) next.delete(n);
      else next.add(n);
      return next;
    });
  }

  function confirmar() {
    if (semanas.size === 0) {
      setError("Elegí al menos una semana.");
      return;
    }
    setError(null);
    setExito(null);
    startTransition(async () => {
      const res = await duplicarRutinaDiaAction(alumnoId, diaId, [...semanas]);
      if (res?.ok) {
        setExito(`Duplicado a ${semanas.size} semana${semanas.size > 1 ? "s" : ""}.`);
        setSemanas(new Set());
        onDuplicado();
      } else {
        setError(res?.error ?? "No se pudo duplicar.");
      }
    });
  }

  return (
    <div ref={raiz} className="relative">
      <button
        type="button"
        onClick={abrir}
        disabled={disabled}
        title={disabled ? disabledReason : undefined}
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-surface-high disabled:hover:text-muted"
      >
        <CopyPlus className="h-3.5 w-3.5" />
        Duplicar a otras semanas
      </button>

      {abierto && (
        <div className="absolute right-0 top-full z-20 mt-1.5 flex w-72 flex-col gap-3 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
          <div className="flex flex-col gap-1">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Duplicar a otras semanas</span>
            <span className="text-xs text-muted">
              Se crea un día nuevo (con el mismo contenido) en cada semana elegida, en su próximo número de día libre.
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {semanasDisponibles.map((n) => {
              const seleccionada = semanas.has(n);
              return (
                <button
                  key={n}
                  type="button"
                  onClick={() => toggleSemana(n)}
                  aria-pressed={seleccionada}
                  className={`rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    seleccionada ? "bg-blue text-ink" : "bg-surface text-body hover:bg-surface/70"
                  }`}
                >
                  Semana {n}
                </button>
              );
            })}
          </div>

          {error && (
            <p className="flex items-center gap-1.5 text-xs text-danger">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}
          {exito && (
            <p className="flex items-center gap-1.5 text-xs text-blue-light">
              <Check className="h-3.5 w-3.5 shrink-0" />
              {exito}
            </p>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirmar}
              disabled={pending || semanas.size === 0}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-50"
            >
              {pending ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                `Duplicar${semanas.size > 0 ? ` a ${semanas.size}` : ""}`
              )}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cerrar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Cambia el apodo del día (por ejemplo "Piernas") sin tocar su ubicación en
 * la grilla semana/día. Popover chico, igual patrón que las otras acciones
 * de este header.
 */
function BotonRenombrarDia({
  alumnoId,
  dia,
  onRenombrado,
}: {
  alumnoId: string;
  dia: DiaAdmin;
  onRenombrado: () => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState(dia.nombre ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function abrir() {
    setNombre(dia.nombre ?? "");
    setError(null);
    setAbierto(true);
  }

  function guardar() {
    setError(null);
    startTransition(async () => {
      const res = await renombrarDiaAction(alumnoId, dia.id, nombre);
      if (res?.ok) {
        setAbierto(false);
        onRenombrado();
      } else {
        setError(res?.error ?? "No se pudo renombrar.");
      }
    });
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => (abierto ? setAbierto(false) : abrir())}
        className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
      >
        Nombrar día
      </button>
      {abierto && (
        <div className="absolute left-0 top-full z-20 mt-1.5 flex w-56 flex-col gap-2 rounded-md border border-surface-high bg-surface-high p-3 shadow-xl">
          <input
            autoFocus
            type="text"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && guardar()}
            placeholder="Ej: Piernas"
            className="hover-field rounded-md bg-surface px-2.5 py-1.5 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          {error && <p className="text-xs text-danger">{error}</p>}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={guardar}
              disabled={pending}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-blue py-1.5 text-xs font-extrabold text-ink disabled:opacity-70"
            >
              {pending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Guardar"}
            </button>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full border border-surface-high px-3 text-xs font-bold text-muted"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
