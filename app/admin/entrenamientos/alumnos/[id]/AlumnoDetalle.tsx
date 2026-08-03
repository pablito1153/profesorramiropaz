"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Archive,
  ChevronDown,
  ClipboardList,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Plus,
  Eraser,
  RotateCcw,
  Trash2,
  Trophy,
  User,
  UserCheck,
  UserX,
} from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import { ConstructorRutina } from "@/app/admin/entrenamientos/constructor/ConstructorRutina";
import type { Ejercicio, EjercicioCatalogo } from "@/app/admin/entrenamientos/constructor/tipos";
import type { AlumnoResumen, DiaAdmin, EstadoPeriodo } from "@/lib/rutina-admin";
import type { BloquePlanificado, HistorialEjercicio, SesionRegistrada } from "@/lib/rutinas";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { ControlDia } from "./ControlDia";
import type {
  DiasEntrenamientoActual,
  LimitacionFisica,
  NivelEntrenamiento,
  PerfilAlumno as PerfilAlumnoData,
} from "@/lib/perfil-alumno";
import type { ResultadoAntropometria } from "@/lib/antropometria";
import { fechaCorta, fechaFinDesdeSemanas } from "@/lib/fecha";
import type { PeriodoArchivado } from "@/lib/periodos";
import { AntropometriaResultados } from "@/components/admin/AntropometriaResultados";
import {
  actualizarAlumnoAction,
  actualizarPeriodoAction,
  cambiarEstadoAlumnoAction,
  crearNuevoPeriodoAction,
  eliminarAlumnoAction,
  eliminarResultadoAntropometriaAction,
  enviarResultadoAntropometriaAction,
  listarResultadosAntropometriaAction,
  obtenerAlumnoAction,
  subirResultadoAntropometriaAction,
  vaciarRutinasDelPeriodoAction,
} from "../actions";
import {
  crearDiaAction,
  crearSemanaAction,
  eliminarDiaAction,
  eliminarSemanaAction,
  listarDiasAlumnoAction,
  listarSemanasAlumnoAction,
  reabrirDiaAction,
  renombrarDiaAction,
} from "../../actions";

const ESTADO_INFO: Record<EstadoPeriodo, { label: string; className: string }> = {
  vencido: { label: "Vencido", className: "bg-danger/15 text-danger" },
  proximo: { label: "Vence pronto", className: "bg-amber-500/15 text-amber-500" },
  activo: { label: "Activo", className: "bg-blue/15 text-blue-light" },
  "sin-periodo": { label: "Sin período", className: "bg-surface-high text-muted" },
};

export function AlumnoDetalle({
  alumnoInicial,
  catalogo,
  recientes,
  masUtilizados,
  entrenados,
  plantillas,
  plantillasDia,
  rutina,
  sesiones,
  historial,
  perfil,
  resultadosAntropometriaInicial,
  dias: diasIniciales,
  semanas: semanasIniciales,
  periodosArchivados,
}: {
  alumnoInicial: AlumnoResumen;
  catalogo: EjercicioCatalogo[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
  rutina: Record<string, BloquePlanificado[]>;
  sesiones: Record<string, SesionRegistrada>;
  historial: HistorialEjercicio[];
  perfil: PerfilAlumnoData | null;
  resultadosAntropometriaInicial: ResultadoAntropometria[];
  dias: DiaAdmin[];
  semanas: number[];
  periodosArchivados: PeriodoArchivado[];
}) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();

  const [alumno, setAlumno] = useState(alumnoInicial);
  const [resultadosAntropometria, setResultadosAntropometria] = useState(resultadosAntropometriaInicial);
  const [dias, setDias] = useState(diasIniciales);
  const [semanas, setSemanas] = useState(semanasIniciales);
  // null = el período vigente (el único editable). Con el id de un período
  // archivado, toda la pantalla pasa a ser una foto de sólo lectura de aquello.
  const [periodoVisto, setPeriodoVisto] = useState<string | null>(null);
  const periodoArchivadoVisto = periodosArchivados.find((p) => p.id === periodoVisto) ?? null;
  const soloLectura = periodoArchivadoVisto !== null;
  // Arranca en el primer día pendiente (o el primero que haya, si no queda
  // ninguno pendiente): siempre hay un día abierto, así el constructor nunca
  // aparece vacío esperando que elijas algo.
  const [diaSeleccionadoId, setDiaSeleccionadoId] = useState<string | null>(
    () => dias.find((d) => !d.completado)?.id ?? dias[0]?.id ?? null,
  );

  /** Refresca días y semanas juntos: crear/borrar una semana vacía no cambia los días, pero crear/borrar/duplicar un día tampoco cambia qué semanas existen — más simple pedir siempre las dos que llevar la cuenta de cuál cambió. */
  async function recargarPlan() {
    const [nuevosDias, nuevasSemanas] = await Promise.all([
      listarDiasAlumnoAction(id),
      listarSemanasAlumnoAction(id),
    ]);
    setDias(nuevosDias);
    setSemanas(nuevasSemanas);
  }

  /**
   * Cambia qué período se está mirando. Un período archivado no tiene filas en
   * `entrenamiento_semanas` (se borran al archivar): sus semanas se deducen de
   * los números de semana de sus días.
   */
  function verPeriodo(periodoId: string | null) {
    setPeriodoVisto(periodoId);
    setModoEdicion(false);
    startTransitionPeriodo(async () => {
      const nuevosDias = await listarDiasAlumnoAction(id, periodoId);
      setDias(nuevosDias);
      setSemanas(
        periodoId
          ? [...new Set(nuevosDias.map((d) => d.numeroSemana))].sort((a, b) => a - b)
          : await listarSemanasAlumnoAction(id),
      );
      setDiaSeleccionadoId(nuevosDias.find((d) => !d.completado)?.id ?? nuevosDias[0]?.id ?? null);
    });
  }
  const [fichaAbierta, setFichaAbierta] = useState(false);
  // Arranca en modo "control" (solo lectura, para ver el rendimiento del
  // alumno) y no en edición: evita tocar la rutina sin querer solo por
  // entrar a revisar cómo le fue. El profe entra a editar a propósito.
  const [modoEdicion, setModoEdicion] = useState(false);
  const [cambiandoPeriodo, startTransitionPeriodo] = useTransition();

  const id = alumno.id;
  const estado = ESTADO_INFO[alumno.estadoPeriodo];
  // Puede no estar en `dias` todavía si `onCambio()` no terminó de recargar
  // (ver recargarDias): se guarda contra eso más abajo, mostrando el mismo
  // estado vacío que cuando no hay ningún día seleccionado, en vez de
  // reventar con un `dia` undefined.
  const diaActual = dias.find((d) => d.id === diaSeleccionadoId);

  const selectorDia = (
    <SelectorSemanaDia
      alumnoId={id}
      dias={dias}
      semanasExistentes={semanas}
      diaSeleccionadoId={diaSeleccionadoId}
      onSeleccionar={setDiaSeleccionadoId}
      onCambio={recargarPlan}
      soloLectura={soloLectura}
    />
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-4 px-4 py-5 lg:px-6">
      {dialog}

      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1.5">
          <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">{alumno.nombre}</h1>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">{alumno.email}</span>
            <span
              className={`rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${estado.className}`}
            >
              {estado.label}
            </span>
            {!alumno.activo && (
              <span className="rounded-full bg-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                Dado de baja
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {periodosArchivados.length > 0 && (
            <SelectorPeriodo
              periodos={periodosArchivados}
              periodoVisto={periodoVisto}
              alumno={alumno}
              cambiando={cambiandoPeriodo}
              onCambiar={verPeriodo}
            />
          )}
          <button
            type="button"
            onClick={() => setModoEdicion((v) => !v)}
            disabled={soloLectura}
            title={soloLectura ? "Un período archivado no se edita." : undefined}
            aria-pressed={modoEdicion}
            className={`flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-bold uppercase tracking-wide transition-colors ${
              modoEdicion
                ? "border-blue bg-blue text-ink"
                : "border-surface-high text-muted hover:border-blue-light hover:text-blue-light"
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {modoEdicion ? <Eye className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
            {modoEdicion ? "Ver control" : "Editar rutina"}
          </button>
          <button
            type="button"
            onClick={() => setFichaAbierta((v) => !v)}
            aria-expanded={fichaAbierta}
            className="flex items-center gap-1.5 rounded-full border border-surface-high px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light"
          >
            <User className="h-3.5 w-3.5" />
            Ficha del alumno
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${fichaAbierta ? "rotate-180" : ""}`} />
          </button>
        </div>
      </header>

      {fichaAbierta && (
        <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
          <InfoPersonal
            // La ficha guarda las fechas del período en estado propio: al
            // arrancar uno nuevo hay que remontarla, si no sigue mostrando las
            // del período que se acaba de archivar.
            key={`${alumno.periodoInicio ?? ""}-${alumno.cantidadSemanas ?? ""}`}
            alumno={alumno}
            onPeriodoNuevo={() => {
              obtenerAlumnoAction(id).then((a) => a && setAlumno(a));
              router.refresh();
              verPeriodo(null);
            }}
            onVaciado={recargarPlan}
            onCambio={() => obtenerAlumnoAction(id).then((a) => a && setAlumno(a))}
            onEliminado={() => router.push("/admin/entrenamientos/alumnos")}
            confirm={confirm}
          />
          <Records historial={historial} />
          <PerfilAlumnoCard perfil={perfil} />
          <section className="flex flex-col gap-4 rounded-lg bg-surface p-5 lg:col-span-2">
            <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
              <FileText className="h-5 w-5 text-blue-light" />
              Antropometría
            </h2>
            <AntropometriaResultados
              resultados={resultadosAntropometria}
              confirm={confirm}
              onSubir={(archivo) => {
                const formData = new FormData();
                formData.set("alumnoId", id);
                formData.set("archivo", archivo);
                return subirResultadoAntropometriaAction(formData);
              }}
              onEnviar={(resultadoId) => enviarResultadoAntropometriaAction(resultadoId)}
              onEliminar={(resultadoId) => eliminarResultadoAntropometriaAction(resultadoId, id)}
              onCambio={() => listarResultadosAntropometriaAction(id).then(setResultadosAntropometria)}
            />
          </section>
        </div>
      )}

      {periodoArchivadoVisto && (
        <div className="flex items-center gap-3 rounded-lg border border-blue-light/40 bg-blue-light/5 p-4">
          <Archive className="h-4 w-4 shrink-0 text-blue-light" />
          <p className="text-sm text-body">
            Estás viendo el <strong className="text-ink">período {periodoArchivadoVisto.numero}</strong>
            {periodoArchivadoVisto.inicio && periodoArchivadoVisto.fin && (
              <> ({fechaCorta(periodoArchivadoVisto.inicio)} al {fechaCorta(periodoArchivadoVisto.fin)})</>
            )}
            , que ya está archivado. Es sólo lectura.
          </p>
        </div>
      )}

      {!diaSeleccionadoId || !diaActual ? (
        <div className="flex flex-col gap-3">
          {selectorDia}
          <p className="rounded-lg bg-surface p-5 text-center text-sm text-muted">
            {soloLectura
              ? "Este período archivado no tiene días cargados."
              : "Todavía no hay ningún día cargado. Agregá una semana y despues un día arriba."}
          </p>
        </div>
      ) : modoEdicion ? (
        <ConstructorRutina
          key={diaSeleccionadoId}
          alumnoId={id}
          diaId={diaSeleccionadoId}
          dia={diaActual}
          bloquesIniciales={rutina[diaSeleccionadoId] ?? []}
          catalogo={catalogo}
          recientes={recientes}
          masUtilizados={masUtilizados}
          entrenados={entrenados}
          plantillas={plantillas}
          plantillasDia={plantillasDia}
          semanasDisponibles={semanas}
          selectorDia={selectorDia}
          onRenombrado={recargarPlan}
        />
      ) : (
        <ControlDia
          dia={diaActual}
          plan={rutina[diaSeleccionadoId] ?? []}
          sesion={sesiones[diaSeleccionadoId]}
          catalogo={catalogo}
          selectorDia={selectorDia}
        />
      )}
    </div>
  );
}

/**
 * Elige qué período mirar: el vigente (editable) o alguno de los archivados
 * (sólo lectura). Sólo aparece cuando el alumno tiene al menos un período
 * cerrado — antes del primer "nuevo período" no hay nada que elegir.
 */
function SelectorPeriodo({
  periodos,
  periodoVisto,
  alumno,
  cambiando,
  onCambiar,
}: {
  periodos: PeriodoArchivado[];
  periodoVisto: string | null;
  alumno: AlumnoResumen;
  cambiando: boolean;
  onCambiar: (periodoId: string | null) => void;
}) {
  function etiqueta(inicio: string | null, fin: string | null): string {
    if (!inicio || !fin) return "sin fechas";
    return `${fechaCorta(inicio)} – ${fechaCorta(fin)}`;
  }

  return (
    <label className="flex items-center gap-2">
      <span className="sr-only">Período a mostrar</span>
      <select
        value={periodoVisto ?? "actual"}
        disabled={cambiando}
        onChange={(e) => onCambiar(e.target.value === "actual" ? null : e.target.value)}
        className="hover-field rounded-full border border-surface-high bg-surface px-3 py-2 text-xs font-bold uppercase tracking-wide text-muted outline-none focus:ring-2 focus:ring-blue-light disabled:opacity-50"
      >
        <option value="actual">Período actual ({etiqueta(alumno.periodoInicio, alumno.periodoFin)})</option>
        {periodos.map((p) => (
          <option key={p.id} value={p.id}>
            Período {p.numero} ({etiqueta(p.inicio, p.fin)})
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * Las dos acciones que operan sobre el período entero. Están separadas del
 * resto de la ficha (y con confirmación) porque tocan de una todo el plan del
 * alumno, no un día suelto.
 */
function AccionesDelPeriodo({
  alumno,
  onPeriodoNuevo,
  onVaciado,
  confirm,
}: {
  alumno: AlumnoResumen;
  onPeriodoNuevo: () => void;
  onVaciado: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const [abierto, setAbierto] = useState(false);
  const [inicio, setInicio] = useState("");
  const [cantidadSemanas, setCantidadSemanas] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const semanasNum = Number(cantidadSemanas);
  const finCalculado =
    inicio && Number.isInteger(semanasNum) && semanasNum > 0 ? fechaFinDesdeSemanas(inicio, semanasNum) : null;

  function crearPeriodo() {
    if (!inicio || !finCalculado) {
      setError("Elegí la fecha de inicio y una cantidad de semanas válida.");
      return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("alumnoId", alumno.id);
    formData.set("periodoInicio", inicio);
    formData.set("cantidadSemanas", cantidadSemanas);

    startTransition(async () => {
      const res = await crearNuevoPeriodoAction(undefined, formData);
      if (res?.ok) {
        setAbierto(false);
        setInicio("");
        setCantidadSemanas("");
        onPeriodoNuevo();
      } else {
        setError(res?.error ?? "No se pudo crear el período.");
      }
    });
  }

  async function vaciar() {
    const ok = await confirm({
      title: "¿Vaciar las rutinas del período?",
      description:
        "Se borran los ejercicios cargados en los días pendientes de este período, para volver a asignarlos desde cero. Las semanas, los días y los entrenamientos que el alumno ya completó quedan como están.",
      confirmLabel: "Vaciar rutinas",
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await vaciarRutinasDelPeriodoAction(alumno.id);
      if (res?.ok) onVaciado();
      else setError(res?.error ?? "No se pudieron borrar las rutinas.");
    });
  }

  return (
    <div className="flex flex-col gap-3 border-t border-surface-high pt-4">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">Período completo</span>

      {error && (
        <p className="flex items-start gap-1.5 text-xs text-danger">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setAbierto((v) => !v)}
          aria-expanded={abierto}
          className="flex items-center gap-2 rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light"
        >
          <Archive className="h-4 w-4" />
          Crear período nuevo
        </button>
        <button
          type="button"
          onClick={vaciar}
          disabled={pending}
          className="flex items-center gap-2 rounded-full border border-danger/40 px-4 py-2 text-sm font-bold text-danger transition-colors hover:border-danger disabled:opacity-50"
        >
          <Eraser className="h-4 w-4" />
          Vaciar rutinas
        </button>
      </div>

      {abierto && (
        <div className="flex flex-col gap-2 rounded-md bg-surface-high p-3">
          <p className="text-xs text-muted">
            El período actual queda archivado como historial (con sus días y todo lo que el alumno registró) y arranca
            uno nuevo, con las semanas vacías.
          </p>
          <div className="flex gap-2">
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs text-muted">Inicio</span>
              <input
                type="date"
                value={inicio}
                onChange={(e) => setInicio(e.target.value)}
                className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            </label>
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs text-muted">Cantidad de semanas</span>
              <input
                type="number"
                inputMode="numeric"
                min="1"
                placeholder="Ej: 8"
                value={cantidadSemanas}
                onChange={(e) => setCantidadSemanas(e.target.value)}
                className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            </label>
          </div>
          {finCalculado && (
            <p className="text-xs text-muted">Acceso hasta el {fechaCorta(finCalculado)}.</p>
          )}
          <button
            type="button"
            onClick={crearPeriodo}
            disabled={pending}
            className="flex items-center justify-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Archivar el actual y empezar el nuevo"}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Navegación semana → día: reemplaza la tira de 7 días por fecha calendario.
 * Cada semana es colapsable; dentro, los días (completados en verde,
 * pendientes en gris) con acciones para agregar el siguiente día/semana,
 * renombrar y reabrir un día completado.
 */
function SelectorSemanaDia({
  alumnoId,
  dias,
  semanasExistentes,
  diaSeleccionadoId,
  onSeleccionar,
  onCambio,
  soloLectura = false,
}: {
  alumnoId: string;
  dias: DiaAdmin[];
  /** Todos los números de semana que existen, incluidas las vacías (sin días todavía) — ver lib/rutina-admin.ts:listarSemanasAlumno. */
  semanasExistentes: number[];
  diaSeleccionadoId: string | null;
  onSeleccionar: (id: string) => void;
  onCambio: () => void;
  /** En un período archivado se puede navegar pero no tocar nada. */
  soloLectura?: boolean;
}) {
  const { confirm, dialog } = useConfirm();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const semanas = useMemo(() => {
    const porSemana = new Map<number, DiaAdmin[]>();
    for (const numeroSemana of semanasExistentes) porSemana.set(numeroSemana, []);
    for (const d of dias) {
      const lista = porSemana.get(d.numeroSemana) ?? [];
      lista.push(d);
      porSemana.set(d.numeroSemana, lista);
    }
    return [...porSemana.entries()]
      .sort(([a], [b]) => a - b)
      .map(([numeroSemana, dias]) => ({ numeroSemana, dias: dias.sort((a, b) => a.numeroDia - b.numeroDia) }));
  }, [dias, semanasExistentes]);

  function agregarDia(numeroSemana: number) {
    setError(null);
    startTransition(async () => {
      const res = await crearDiaAction(alumnoId, numeroSemana, null);
      if (res?.ok) {
        await onCambio();
        onSeleccionar(res.id);
      } else {
        setError(res?.error ?? "No se pudo crear el día.");
      }
    });
  }

  /** Crea la semana sin ningún día — el profe le agrega días o le duplica un día de otra semana desde el constructor. */
  function agregarSemana() {
    setError(null);
    startTransition(async () => {
      const res = await crearSemanaAction(alumnoId);
      if (res?.ok) {
        await onCambio();
      } else {
        setError(res?.error ?? "No se pudo crear la semana.");
      }
    });
  }

  function borrarSemanaVacia(numeroSemana: number) {
    setError(null);
    startTransition(async () => {
      const res = await eliminarSemanaAction(alumnoId, numeroSemana);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo borrar la semana.");
    });
  }

  async function reabrir(dia: DiaAdmin) {
    setError(null);
    const ok = await confirm({
      title: "¿Reabrir este día?",
      description: `Se va a borrar lo que el alumno cargó para el Día ${dia.numeroDia} de la Semana ${dia.numeroSemana}. No se puede deshacer.`,
      confirmLabel: "Reabrir",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await reabrirDiaAction(alumnoId, dia.id);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo reabrir el día.");
    });
  }

  async function eliminar(dia: DiaAdmin) {
    setError(null);
    const ok = await confirm({
      title: "¿Borrar este día?",
      description: `Se va a borrar el Día ${dia.numeroDia} de la Semana ${dia.numeroSemana} junto con sus ejercicios${
        dia.completado ? " y lo que el alumno haya cargado" : ""
      }. No se puede deshacer.`,
      confirmLabel: "Borrar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarDiaAction(alumnoId, dia.id);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo borrar el día.");
    });
  }

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-3">
      {dialog}
      {error && <p className="text-xs text-danger">{error}</p>}

      {semanas.map((semana) => (
        <div key={semana.numeroSemana} className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Semana {semana.numeroSemana}</span>
            <div className="flex items-center gap-3">
              {semana.dias.length === 0 && !soloLectura && (
                <button
                  type="button"
                  onClick={() => borrarSemanaVacia(semana.numeroSemana)}
                  disabled={pending}
                  aria-label={`Borrar Semana ${semana.numeroSemana} (vacía)`}
                  title="Borrar semana vacía"
                  className="text-muted transition-colors hover:text-danger disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
              {semana.dias.length < 5 && !soloLectura && (
                <button
                  type="button"
                  onClick={() => agregarDia(semana.numeroSemana)}
                  disabled={pending}
                  className="flex items-center gap-1 text-[0.65rem] font-bold uppercase tracking-wide text-blue-light disabled:opacity-50"
                >
                  <Plus className="h-3 w-3" />
                  Día
                </button>
              )}
            </div>
          </div>
          {semana.dias.length === 0 ? (
            <p className="rounded-md border border-dashed border-surface-high py-2 text-center text-xs text-muted">
              {soloLectura ? "Semana sin días." : "Semana vacía — agregale un día o duplicale uno de otra semana."}
            </p>
          ) : (
            <div className="grid grid-cols-5 gap-1.5">
              {semana.dias.map((dia) => {
              const seleccionado = dia.id === diaSeleccionadoId;
              return (
                <div key={dia.id} className="group relative">
                  <button
                    type="button"
                    onClick={() => onSeleccionar(dia.id)}
                    aria-pressed={seleccionado}
                    title={dia.nombre ?? undefined}
                    className={`hover-select flex w-full flex-col items-center gap-0.5 rounded-md p-1.5 text-center transition-colors ${
                      dia.completado ? "bg-emerald-500 text-ink" : "bg-surface-high text-body"
                    } ${seleccionado ? "dia-seleccionado" : ""}`}
                  >
                    <span className="text-sm font-extrabold">{dia.numeroDia}</span>
                  </button>
                  {dia.completado && !soloLectura && (
                    <button
                      type="button"
                      onClick={() => reabrir(dia)}
                      disabled={pending}
                      aria-label={`Reabrir Día ${dia.numeroDia} de la Semana ${dia.numeroSemana}`}
                      title="Reabrir día"
                      className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-surface text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  )}
                  {!soloLectura && (
                    <button
                      type="button"
                      onClick={() => eliminar(dia)}
                      disabled={pending}
                      aria-label={`Borrar Día ${dia.numeroDia} de la Semana ${dia.numeroSemana}`}
                      title="Borrar día"
                      className="absolute -left-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-surface text-muted opacity-0 transition-opacity hover:text-danger group-hover:opacity-100"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
            </div>
          )}
        </div>
      ))}

      {!soloLectura && (
        <button
          type="button"
          onClick={agregarSemana}
          disabled={pending}
          className="flex items-center justify-center gap-1.5 rounded-md border border-dashed border-surface-high py-2 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" />
          Agregar semana
        </button>
      )}
    </section>
  );
}

function InfoPersonal({
  alumno,
  onCambio,
  onEliminado,
  onPeriodoNuevo,
  onVaciado,
  confirm,
}: {
  alumno: AlumnoResumen;
  onCambio: () => void;
  onEliminado: () => void;
  /** El período vigente se cerró y arrancó uno nuevo: hay que volver a mirar el actual. */
  onPeriodoNuevo: () => void;
  /** Se borraron las rutinas del período: los días siguen, pero vacíos. */
  onVaciado: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
}) {
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(alumno.nombre);
  const [email, setEmail] = useState(alumno.email);
  const [inicio, setInicio] = useState(alumno.periodoInicio ?? "");
  const [cantidadSemanas, setCantidadSemanas] = useState(
    alumno.cantidadSemanas != null ? String(alumno.cantidadSemanas) : "",
  );
  const [metaSemanal, setMetaSemanal] = useState(
    alumno.entrenamientosPorSemana != null ? String(alumno.entrenamientosPorSemana) : "",
  );
  const [mensajePeriodo, setMensajePeriodo] = useState(alumno.mensajePeriodo ?? "");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [guardadoPeriodo, setGuardadoPeriodo] = useState(false);

  function guardarDatos() {
    const nombreLimpio = nombre.trim();
    const emailLimpio = email.trim();
    if (!nombreLimpio || !emailLimpio) {
      setError("Nombre y email no pueden estar vacíos.");
      return;
    }
    setError(null);
    startTransition(async () => {
      const res = await actualizarAlumnoAction(alumno.id, nombreLimpio, emailLimpio);
      if (res?.ok) {
        setEditando(false);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo guardar.");
      }
    });
  }

  // Ya no se elige la fecha fin directamente: sale de inicio + cantidad de
  // semanas (mismo ancho de semana que usa el resto de la app para calcular
  // la semana activa — ver lib/fecha.ts:fechaFinDesdeSemanas). Se recalcula
  // acá para mostrarla de una, sin esperar a guardar.
  const semanasNum = Number(cantidadSemanas);
  const finCalculado =
    inicio && Number.isInteger(semanasNum) && semanasNum > 0 ? fechaFinDesdeSemanas(inicio, semanasNum) : null;

  function guardarPeriodo() {
    setError(null);
    setGuardadoPeriodo(false);
    if (inicio && !finCalculado) {
      setError("Elegí una cantidad de semanas válida (mayor a 0).");
      return;
    }
    const formData = new FormData();
    formData.set("alumnoId", alumno.id);
    formData.set("periodoInicio", inicio);
    formData.set("cantidadSemanas", cantidadSemanas);
    formData.set("entrenamientosPorSemana", metaSemanal);
    formData.set("mensajePeriodo", mensajePeriodo);
    startTransition(async () => {
      const res = await actualizarPeriodoAction(undefined, formData);
      if (res?.ok) {
        setGuardadoPeriodo(true);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo guardar el período.");
      }
    });
  }

  function cambiarEstado() {
    startTransition(async () => {
      const res = await cambiarEstadoAlumnoAction(alumno.id, !alumno.activo);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo actualizar.");
    });
  }

  async function eliminar() {
    const ok = await confirm({
      title: "¿Eliminar alumno?",
      description: `Se va a borrar la cuenta de "${alumno.nombre}" junto con toda su rutina e historial. No se puede deshacer.`,
      confirmLabel: "Eliminar",
    });
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarAlumnoAction(alumno.id);
      if (res?.ok) onEliminado();
      else setError(res?.error ?? "No se pudo eliminar.");
    });
  }

  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <User className="h-5 w-5 text-blue-light" />
          Info personal
        </h2>
        {!editando && (
          <button
            onClick={() => setEditando(true)}
            aria-label="Editar datos"
            className="-m-1.5 p-1.5 text-muted transition-colors hover:text-blue-light"
          >
            <Pencil className="h-4 w-4" />
          </button>
        )}
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-lg bg-surface-high p-3 text-sm text-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {error}
        </div>
      )}

      {editando ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Nombre"
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          <input
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email"
            type="email"
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
          <button
            onClick={guardarDatos}
            disabled={pending}
            className="shrink-0 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            Guardar
          </button>
        </div>
      ) : (
        <p className="text-sm text-body">
          {alumno.nombre} — {alumno.email}
        </p>
      )}

      <div className="flex flex-col gap-2 border-t border-surface-high pt-4">
        <span className="text-xs font-bold uppercase tracking-wide text-muted">Período de acceso</span>
        <div className="flex gap-2">
          <label className="flex w-full flex-col gap-1">
            <span className="text-xs text-muted">Inicio</span>
            <input
              type="date"
              value={inicio}
              onChange={(e) => setInicio(e.target.value)}
              className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          </label>
          <label className="flex w-full flex-col gap-1">
            <span className="text-xs text-muted">Cantidad de semanas</span>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              placeholder="Ej: 8"
              value={cantidadSemanas}
              onChange={(e) => setCantidadSemanas(e.target.value)}
              className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
            />
          </label>
        </div>
        {inicio && (
          <p className="text-xs text-muted">
            {finCalculado
              ? `Acceso hasta el ${new Date(`${finCalculado}T00:00:00`).toLocaleDateString("es-AR")}.`
              : "Elegí la cantidad de semanas para calcular hasta cuándo tiene acceso."}
          </p>
        )}
        {/* La nota del período viaja con las fechas, no aparte: el período no es
            una entidad propia, es un puñado de campos del alumno que se guardan
            juntos con este mismo botón. */}
        <label className="flex w-full flex-col gap-1">
          <span className="text-xs text-muted">Mensaje para el alumno (lo ve arriba de su rutina)</span>
          <textarea
            value={mensajePeriodo}
            onChange={(e) => setMensajePeriodo(e.target.value)}
            rows={2}
            placeholder="Ej: Este período es para definir. Bajamos cargas y subimos volumen."
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        </label>
        <label className="flex w-full flex-col gap-1 sm:w-1/2">
          <span className="text-xs text-muted">Entrenamientos por semana (para la meta del mes)</span>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            placeholder="Ej: 4"
            value={metaSemanal}
            onChange={(e) => setMetaSemanal(e.target.value)}
            className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
          />
        </label>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={guardarPeriodo}
            disabled={pending}
            className="flex items-center justify-center gap-2 rounded-full bg-blue px-4 py-2 text-sm font-extrabold text-ink disabled:opacity-70"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar período"}
          </button>
          {guardadoPeriodo && !pending && <span className="text-xs font-bold text-blue-light">Guardado.</span>}
        </div>
      </div>

      <AccionesDelPeriodo
        alumno={alumno}
        onPeriodoNuevo={onPeriodoNuevo}
        onVaciado={onVaciado}
        confirm={confirm}
      />

      <div className="flex flex-wrap gap-2 border-t border-surface-high pt-4">
        <button
          type="button"
          onClick={cambiarEstado}
          disabled={pending}
          className="flex items-center justify-center gap-2 rounded-full border border-surface-high px-4 py-2 text-sm font-bold text-muted transition-colors hover:border-blue-light hover:text-blue-light disabled:opacity-50"
        >
          {alumno.activo ? <UserX className="h-4 w-4" /> : <UserCheck className="h-4 w-4" />}
          {alumno.activo ? "Dar de baja" : "Reactivar"}
        </button>
        <button
          type="button"
          onClick={eliminar}
          disabled={pending}
          className="flex items-center justify-center gap-2 rounded-full border border-danger/40 px-4 py-2 text-sm font-bold text-danger transition-colors hover:border-danger disabled:opacity-50"
        >
          Eliminar alumno
        </button>
      </div>
    </section>
  );
}

function Records({ historial }: { historial: HistorialEjercicio[] }) {
  const ordenados = useMemo(
    () => historial.slice().sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [historial],
  );

  return (
    <section className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <Trophy className="h-5 w-5 text-blue-light" />
        Récords
      </h2>
      {ordenados.length === 0 ? (
        <p className="text-sm text-muted">Todavía no registró entrenamientos.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {ordenados.map((h) => (
            <li
              key={h.ejercicioId}
              className="flex items-center justify-between gap-3 rounded-md bg-surface-high px-4 py-2.5 text-sm"
            >
              <span className="text-ink">{h.nombre}</span>
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-bold text-blue-light">
                <Trophy className="h-3.5 w-3.5" />
                {h.mejorPeso} kg máx
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const LIMITACION_INFO: Record<LimitacionFisica, { label: string; className: string }> = {
  ninguna: { label: "Ninguna, se siente bien para entrenar.", className: "bg-emerald-500/15 text-emerald-500" },
  rigidez: { label: "Rigidez o falta de movilidad.", className: "bg-amber-500/15 text-amber-500" },
  articular: { label: "Problemas articulares (rodilla, hombro, etc.).", className: "bg-blue/15 text-blue-light" },
  fatiga: { label: "Cansancio excesivo o fatiga constante.", className: "bg-danger/15 text-danger" },
};

const NIVEL_INFO: Record<NivelEntrenamiento, { label: string; className: string }> = {
  principiante: {
    label: "Principiante — nunca entrenó o lo hizo muy poco.",
    className: "bg-emerald-500/15 text-emerald-500",
  },
  intermedio: {
    label: "Intermedio — entrenó un tiempo, hizo lo básico.",
    className: "bg-amber-500/15 text-amber-500",
  },
  avanzado: {
    label: "Avanzado — entrena de forma constante hace tiempo.",
    className: "bg-blue/15 text-blue-light",
  },
  retomando: {
    label: "Retomando — entrenó antes, dejó y quiere volver.",
    className: "bg-danger/15 text-danger",
  },
};

const DIAS_ACTUAL_INFO: Record<DiasEntrenamientoActual, { label: string; className: string }> = {
  uno_dos: { label: "1-2 días por semana.", className: "bg-emerald-500/15 text-emerald-500" },
  tres_cuatro: { label: "3-4 días por semana.", className: "bg-amber-500/15 text-amber-500" },
  cinco_mas: { label: "5 o más días por semana.", className: "bg-blue/15 text-blue-light" },
  no_entrena: { label: "No está entrenando actualmente.", className: "bg-danger/15 text-danger" },
};

function edadDesde(fechaNacimiento: string): number {
  const [anio, mes, dia] = fechaNacimiento.split("-").map(Number);
  const hoy = new Date();
  let edad = hoy.getFullYear() - anio;
  const cumplioEsteAnio = hoy.getMonth() + 1 > mes || (hoy.getMonth() + 1 === mes && hoy.getDate() >= dia);
  if (!cumplioEsteAnio) edad -= 1;
  return edad;
}

function fechaLegiblePerfil(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return new Date(anio, mes - 1, dia).toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function Badge({ label, className }: { label: string; className: string }) {
  return <span className={`inline-flex w-fit rounded-full px-3 py-1 text-xs font-bold ${className}`}>{label}</span>;
}

function Dato({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{label}</span>
      <div className="text-sm text-body">{children}</div>
    </div>
  );
}

function PerfilAlumnoCard({ perfil }: { perfil: PerfilAlumnoData | null }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5 lg:col-span-2">
      <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
        <ClipboardList className="h-5 w-5 text-blue-light" />
        Cuestionario inicial
      </h2>

      {!perfil ? (
        <p className="text-sm text-muted">Todavía no completó el cuestionario.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Dato label="Edad">
            {edadDesde(perfil.fechaNacimiento)} años ({fechaLegiblePerfil(perfil.fechaNacimiento)})
          </Dato>
          <Dato label="Peso y altura">
            {perfil.peso} kg — {perfil.altura} cm
          </Dato>

          <Dato label="Enfermedad o condición médica">
            {perfil.condicionMedica ? perfil.condicionMedicaDetalle || "Sí (sin detalle)" : "No"}
          </Dato>
          <Dato label="Lesiones">{perfil.lesion ? perfil.lesionDetalle || "Sí (sin detalle)" : "No"}</Dato>

          <Dato label="Limitación física">
            <Badge {...LIMITACION_INFO[perfil.limitacionFisica]} />
            {perfil.limitacionFisicaOtro && <p className="mt-1.5">{perfil.limitacionFisicaOtro}</p>}
          </Dato>
          <Dato label="Nivel de entrenamiento">
            <Badge {...NIVEL_INFO[perfil.nivelEntrenamiento]} />
          </Dato>

          <Dato label="Días que entrena actualmente">
            <Badge {...DIAS_ACTUAL_INFO[perfil.diasEntrenamientoActual]} />
          </Dato>
          <Dato label="Autoevaluación (1-10)">
            Estado físico {perfil.estadoFisico} · Sueño {perfil.calidadSueno} · Energía {perfil.nivelEnergia}
          </Dato>

          <Dato label="Objetivos">{perfil.objetivos}</Dato>
          <Dato label="Disponibilidad deseada">
            {perfil.diasDeseados} días y {perfil.horasDeseadas} hs por semana
          </Dato>

          {perfil.comentariosAdicionales && (
            <div className="sm:col-span-2">
              <Dato label="Comentarios adicionales">{perfil.comentariosAdicionales}</Dato>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

