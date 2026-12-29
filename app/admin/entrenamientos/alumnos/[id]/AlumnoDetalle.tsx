"use client";

import { useCallback, useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ChevronDown,
  ClipboardList,
  Eye,
  HeartPulse,
  FileText,
  Loader2,
  Pencil,
  Eraser,
  Trash2,
  Trophy,
  User,
  UserCheck,
  UserX,
} from "lucide-react";
import { useConfirm } from "@/components/useConfirm";
import { ExportarPdf } from "./ExportarPdf";
import { AccesoAlumno } from "./AccesoAlumno";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import type { UsoEjercicios } from "@/lib/ejercicios-recientes";
import { ConstructorRutina } from "@/app/admin/entrenamientos/constructor/ConstructorRutina";
import type { Ejercicio, EjercicioCatalogo } from "@/app/admin/entrenamientos/constructor/tipos";
import type { AlumnoResumen, DiaAdmin, EstadoPeriodo } from "@/lib/rutina-admin";
import type { BloquePlanificado, HistorialEjercicio, SesionRegistrada } from "@/lib/rutinas";
import type { Plantilla } from "@/lib/plantillas-admin";
import type { PlantillaDia } from "@/lib/plantillas-dia-admin";
import { ControlDia } from "./ControlDia";
import { guardadosPosterioresA, recordarGuardado } from "./guardados-recientes";
import { SelectorSemanaDia } from "./SelectorSemanaDia";
import type {
  DiasEntrenamientoActual,
  LimitacionFisica,
  NivelEntrenamiento,
  PerfilAlumno as PerfilAlumnoData,
} from "@/lib/perfil-alumno";
import type { ResultadoAntropometria } from "@/lib/antropometria";
import { fechaCorta, fechaCortaConAnio, fechaFinDesdeSemanas, fechaISO, fechaISODesdeTimestamp, hoyArgentina, momentoRelativo } from "@/lib/fecha";
import { inicioDeRenovacion, mesDeLaCuota } from "@/lib/renovacion";
import { ElegirMes, ElegirRutina, type Rutina } from "../OpcionesRenovacion";
import type { PeriodoArchivado } from "@/lib/periodos";
import type { Admin } from "@/lib/admin-auth";
import { esMontoAtipico } from "@/lib/finanzas-montos";
import { formatearPesos } from "@/lib/formato";
import { AntropometriaResultados } from "@/components/admin/AntropometriaResultados";
import { FotosProgresoAdmin } from "@/components/progreso/FotosProgresoAdmin";
import { ActividadExtraAdmin } from "@/components/actividades/ActividadExtraAdmin";
import type { ActividadExtra, ActividadFija } from "@/lib/actividades-extra";
import type { ResumenSemana } from "@/lib/resumen-semanal";
import type { FotoProgreso } from "@/lib/fotos-progreso";
import {
  actualizarAlumnoAction,
  actualizarPeriodoAction,
  cambiarEstadoAlumnoAction,
  cambiarResponsableAlumnoAction,
  crearNuevoPeriodoAction,
  eliminarAlumnoAction,
  eliminarResultadoAntropometriaAction,
  enviarResultadoAntropometriaAction,
  urlDescargaResultadoAlumnoAction,
  listarResultadosAntropometriaAction,
  obtenerAlumnoAction,
  subirResultadoAntropometriaAction,
  vaciarRutinasDelPeriodoAction,
} from "../actions";
import { confirmacionEliminarAlumno } from "../tipos";
import { listarDiasAlumnoAction, listarSemanasAlumnoAction } from "../../actions";

const ESTADO_INFO: Record<EstadoPeriodo, { label: string; className: string }> = {
  vencido: { label: "Vencido", className: "bg-danger/15 text-danger" },
  proximo: { label: "Vence pronto", className: "bg-amber-500/15 text-amber-500" },
  activo: { label: "Activo", className: "bg-emerald-500/15 text-emerald-500" },
  "sin-periodo": { label: "Sin período", className: "bg-surface-high text-muted" },
};

/** Las pestañas de la ficha: antes era todo una sola tira larga. */
const PESTANAS_FICHA = [
  { id: "datos", etiqueta: "Datos y período" },
  { id: "cuestionario", etiqueta: "Cuestionario" },
  { id: "antropometria", etiqueta: "Antropometría y fotos" },
  { id: "records", etiqueta: "Récords y actividad" },
] as const;
type PestanaFicha = (typeof PESTANAS_FICHA)[number]["id"];

export function AlumnoDetalle({
  alumnoInicial,
  catalogo,
  recientes,
  masUtilizados,
  entrenados,
  usoEjercicios,
  plantillas,
  plantillasDia,
  rutina,
  generadoEn,
  sesiones,
  historial,
  perfil,
  resultadosAntropometriaInicial,
  fotosProgreso,
  dias: diasIniciales,
  semanas: semanasIniciales,
  periodosArchivados,
  montoSugerido,
  admins,
  actividadExtra,
  diaInicialId = null,
  periodoInicialId = null,
  adminId,
}: {
  alumnoInicial: AlumnoResumen;
  catalogo: EjercicioCatalogo[];
  recientes: Ejercicio[];
  masUtilizados: Ejercicio[];
  entrenados: Ejercicio[];
  /** Último uso de cada ejercicio por este alumno (ayuda visual del cajón). */
  usoEjercicios: UsoEjercicios;
  plantillas: Plantilla[];
  plantillasDia: PlantillaDia[];
  rutina: Record<string, BloquePlanificado[]>;
  /** Hora del servidor al empezar a armar la página: separa lo que `rutina` ya trae de lo guardado después. */
  generadoEn: number;
  sesiones: Record<string, SesionRegistrada>;
  historial: HistorialEjercicio[];
  perfil: PerfilAlumnoData | null;
  resultadosAntropometriaInicial: ResultadoAntropometria[];
  fotosProgreso: { compartidas: boolean; fotos: FotoProgreso[] };
  dias: DiaAdmin[];
  semanas: number[];
  periodosArchivados: PeriodoArchivado[];
  /** Última cuota con monto del alumno: se precarga al crear el período nuevo. */
  montoSugerido: number | null;
  admins: Admin[];
  /** Actividad extra declarada por el alumno: resumen de la semana y últimos 30 días. Sólo lectura. */
  actividadExtra: { resumen: ResumenSemana; actividades: ActividadExtra[]; fijas: ActividadFija[]; hoyISO: string };
  /** Día con el que arranca abierto (`?dia=` en la URL, ej. desde una notificación); null = el primero pendiente. */
  diaInicialId?: string | null;
  /** Período archivado de ese día, si no es del vigente: arranca mirando ese período y `dias` ya son los suyos. */
  periodoInicialId?: string | null;
  /** El admin que está mirando: la conversación de un día es solo con el responsable del alumno. */
  adminId: string;
}) {
  const router = useRouter();
  const { confirm, dialog } = useConfirm();

  const [alumno, setAlumno] = useState(alumnoInicial);
  // Vive acá y no en la ficha: la ficha se remonta al crear un período nuevo.
  const [avisoFinanzas, setAvisoFinanzas] = useState<string | null>(null);
  const [resultadosAntropometria, setResultadosAntropometria] = useState(resultadosAntropometriaInicial);
  const [dias, setDias] = useState(diasIniciales);
  // Días guardados desde el constructor después de generarse esta página.
  // Guardar ya no vuelve a pedir la página al servidor, así que `rutina` queda
  // vieja para esos días: esto la pisa (ver guardados-recientes.ts). Si el
  // servidor manda una página nueva (otra acción que sí revalida), se vuelve
  // a calcular contra su hora y lo que ella ya trae deja de pisarse.
  const [guardadosLocales, setGuardadosLocales] = useState(() => guardadosPosterioresA(generadoEn));
  const [generadoVisto, setGeneradoVisto] = useState(generadoEn);
  if (generadoEn !== generadoVisto) {
    setGeneradoVisto(generadoEn);
    setGuardadosLocales(guardadosPosterioresA(generadoEn));
  }
  const planDe = (diaId: string) => guardadosLocales[diaId] ?? rutina[diaId] ?? [];
  const alGuardarDia = useCallback((diaId: string, bloques: BloquePlanificado[], guardadoEn: number) => {
    recordarGuardado(diaId, bloques, guardadoEn);
    setGuardadosLocales((prev) => ({ ...prev, [diaId]: bloques }));
  }, []);
  const [semanas, setSemanas] = useState(() =>
    periodoInicialId ? semanasDeLosDias(diasIniciales) : semanasIniciales,
  );
  // null = el período vigente (el único editable). Con el id de un período
  // archivado, toda la pantalla pasa a ser una foto de sólo lectura de aquello.
  const [periodoVisto, setPeriodoVisto] = useState<string | null>(periodoInicialId);
  const periodoArchivadoVisto = periodosArchivados.find((p) => p.id === periodoVisto) ?? null;
  const soloLectura = periodoArchivadoVisto !== null;
  // Arranca en el día pedido por la URL si es de los que hay; si no, en el
  // primer día pendiente (o el primero que haya, si no queda ninguno
  // pendiente): siempre hay un día abierto, así el constructor nunca aparece
  // vacío esperando que elijas algo.
  const [diaSeleccionadoId, setDiaSeleccionadoId] = useState<string | null>(
    () =>
      dias.find((d) => d.id === diaInicialId)?.id ?? dias.find((d) => !d.completado)?.id ?? dias[0]?.id ?? null,
  );

  /** Refresca días y semanas juntos: crear/borrar una semana vacía no cambia los días, pero crear/borrar/duplicar un día tampoco cambia qué semanas existen — más simple pedir siempre las dos que llevar la cuenta de cuál cambió. */
  async function recargarPlan() {
    const [nuevosDias, nuevasSemanas] = await Promise.all([
      listarDiasAlumnoAction(id),
      listarSemanasAlumnoAction(id),
    ]);
    setDias(nuevosDias);
    setSemanas(nuevasSemanas);
    // Si el día abierto ya no existe (se borró él o su semana entera), se pasa
    // al primero pendiente en lugar de quedar con el constructor vacío.
    setDiaSeleccionadoId((actual) =>
      actual && nuevosDias.some((d) => d.id === actual)
        ? actual
        : (nuevosDias.find((d) => !d.completado)?.id ?? nuevosDias[0]?.id ?? null),
    );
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
      setSemanas(periodoId ? semanasDeLosDias(nuevosDias) : await listarSemanasAlumnoAction(id));
      setDiaSeleccionadoId(nuevosDias.find((d) => !d.completado)?.id ?? nuevosDias[0]?.id ?? null);
    });
  }
  const [fichaAbierta, setFichaAbierta] = useState(false);
  const [pestana, setPestana] = useState<PestanaFicha>("datos");
  const prefiereMenosMovimiento = useReducedMotion();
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
      alumnoNombre={alumno.nombre}
      dias={dias}
      semanasExistentes={semanas}
      diaSeleccionadoId={diaSeleccionadoId}
      onSeleccionar={setDiaSeleccionadoId}
      onCambio={recargarPlan}
      onDiasOptimistas={setDias}
      soloLectura={soloLectura}
    />
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 px-4 py-4 lg:px-6">
      {dialog}

      {/* Centrado en mobile y a la izquierda desde lg, como el resto de los encabezados del panel. */}
      <header className="flex flex-col items-center gap-3 text-center lg:flex-row lg:flex-wrap lg:items-end lg:justify-between lg:text-left">
        <div className="flex min-w-0 flex-col items-center gap-1.5 lg:items-start">
          <Link
            href="/admin/entrenamientos/alumnos"
            className="flex items-center gap-1 text-xs font-bold text-muted transition-colors hover:text-blue-light"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Alumnos
          </Link>
          <h1 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">{alumno.nombre}</h1>
          <div className="flex flex-wrap items-center justify-center gap-2 lg:justify-start">
            {alumno.esControl ? (
              <span className="rounded-full bg-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                Alumno de control
              </span>
            ) : (
              <span className="text-sm text-muted">{alumno.email}</span>
            )}
            <span
              className={`rounded-full px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide ${estado.className}`}
            >
              {estado.label}
            </span>
            {alumno.soloAntropometria && (
              <span className="rounded-full bg-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                Antropometría
              </span>
            )}
            {!alumno.activo && (
              <span className="rounded-full bg-surface-high px-2.5 py-1 text-[0.65rem] font-bold uppercase tracking-wide text-muted">
                Dado de baja
              </span>
            )}
          </div>
          {/* El de control no entra a la app: no hay conexión que mostrar. */}
          {!alumno.esControl && (
            <span className="text-xs text-muted">
              Última conexión:{" "}
              {alumno.ultimaConexion ? (
                <span className="font-bold text-body">{momentoRelativo(alumno.ultimaConexion)}</span>
              ) : (
                "sin registrar"
              )}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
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
                ? "border-blue-light bg-blue/15 text-blue-light"
                : "border-blue bg-blue text-ink hover:brightness-110"
            } disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {modoEdicion ? <Eye className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
            {modoEdicion ? "Ver control" : "Editar rutina"}
          </button>
          <ExportarPdf
            alumnoId={id}
            dias={dias}
            diaActualId={diaSeleccionadoId}
            periodoArchivadoId={periodoVisto}
            numeroPeriodo={periodoArchivadoVisto?.numero ?? null}
            // El PDF sale de lo guardado: con la edición abierta puede haber cambios sin guardar que no incluiría.
            deshabilitado={modoEdicion}
            motivo="Salí de «Editar rutina» para exportar lo que está guardado."
          />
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

      <AnimatePresence initial={false}>
        {fichaAbierta && (
        <motion.div
          initial={
            prefiereMenosMovimiento
              ? { opacity: 0 }
              : { opacity: 0, height: 0, transform: "translate3d(0, -10px, 0)" }
          }
          animate={{ opacity: 1, height: "auto", transform: "translate3d(0, 0px, 0)" }}
          exit={
            prefiereMenosMovimiento
              ? { opacity: 0 }
              : { opacity: 0, height: 0, transform: "translate3d(0, -8px, 0)" }
          }
          transition={{ duration: MOTION_DURATION.base, ease: EASE_OUT }}
          className="flex flex-col gap-3 overflow-hidden"
        >
          <PestanasFicha activa={pestana} onElegir={setPestana} />
          {/* Los paneles quedan montados aunque no se vean: cambiar de pestaña no borra lo que se estaba escribiendo. */}
          <PanelFicha id="datos" activa={pestana}>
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
              montoSugerido={montoSugerido}
              admins={admins}
              aviso={avisoFinanzas}
              onAviso={setAvisoFinanzas}
            />
          </PanelFicha>
          <PanelFicha id="cuestionario" activa={pestana}>
            <PerfilAlumnoCard perfil={perfil} />
          </PanelFicha>
          <PanelFicha id="antropometria" activa={pestana}>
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
                sinMail={alumno.esControl}
                onDescargar={alumno.esControl ? (resultadoId) => urlDescargaResultadoAlumnoAction(resultadoId) : undefined}
                onEliminar={(resultadoId) => eliminarResultadoAntropometriaAction(resultadoId, id)}
                onCambio={() => listarResultadosAntropometriaAction(id).then(setResultadosAntropometria)}
              />
            </section>
            <FotosProgresoAdmin fotos={fotosProgreso.fotos} compartidas={fotosProgreso.compartidas} />
          </PanelFicha>
          <PanelFicha id="records" activa={pestana}>
            <Records historial={historial} />
            <ActividadExtraAdmin {...actividadExtra} />
          </PanelFicha>
        </motion.div>
        )}
      </AnimatePresence>

      {periodoArchivadoVisto && (
        <div className="flex items-center gap-3 rounded-lg border border-blue-light/40 bg-blue-light/5 p-4">
          <Archive className="h-4 w-4 shrink-0 text-blue-light" />
          <p className="text-sm text-body">
            Estás viendo el <strong className="text-ink">período {periodoArchivadoVisto.numero}</strong>
            {periodoArchivadoVisto.inicio && periodoArchivadoVisto.fin && (
              <> ({fechaCorta(periodoArchivadoVisto.inicio)} al {fechaCorta(periodoArchivadoVisto.fin)})</>
            )}
            , que ya está archivado. La rutina no se puede editar, pero podés guardarla como plantilla.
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
          adminId={adminId}
          alumnoId={id}
          diaId={diaSeleccionadoId}
          dia={diaActual}
          bloquesIniciales={planDe(diaSeleccionadoId)}
          catalogo={catalogo}
          recientes={recientes}
          masUtilizados={masUtilizados}
          entrenados={entrenados}
          usoEjercicios={usoEjercicios}
          plantillas={plantillas}
          plantillasDia={plantillasDia}
          semanasDisponibles={semanas}
          selectorDia={selectorDia}
          onRenombrado={recargarPlan}
          onGuardado={alGuardarDia}
        />
      ) : (
        <ControlDia
          dia={diaActual}
          plan={planDe(diaSeleccionadoId)}
          sesion={sesiones[diaSeleccionadoId]}
          catalogo={catalogo}
          selectorDia={selectorDia}
          permitirCrearPlantillas={soloLectura || alumno.estadoPeriodo === "vencido"}
          conversacion={{
            alumnoId: alumno.id,
            nombreAlumno: alumno.nombre,
            responsable:
              alumno.responsableId === adminId
                ? { esElQueMira: true }
                : { esElQueMira: false, nombre: admins.find((a) => a.id === alumno.responsableId)?.nombre ?? null },
          }}
        />
      )}
    </div>
  );
}

function PestanasFicha({ activa, onElegir }: { activa: PestanaFicha; onElegir: (id: PestanaFicha) => void }) {
  function alTeclear(e: React.KeyboardEvent) {
    const paso = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!paso) return;
    e.preventDefault();
    const actual = PESTANAS_FICHA.findIndex((p) => p.id === activa);
    const siguiente = PESTANAS_FICHA[(actual + paso + PESTANAS_FICHA.length) % PESTANAS_FICHA.length];
    onElegir(siguiente.id);
    document.getElementById(`ficha-pestana-${siguiente.id}`)?.focus();
  }

  return (
    <div
      role="tablist"
      aria-label="Ficha del alumno"
      onKeyDown={alTeclear}
      className="grid grid-cols-2 gap-1 rounded-lg bg-surface p-1 lg:grid-cols-4"
    >
      {PESTANAS_FICHA.map(({ id, etiqueta }) => (
        <button
          key={id}
          id={`ficha-pestana-${id}`}
          type="button"
          role="tab"
          aria-selected={activa === id}
          aria-controls={`ficha-panel-${id}`}
          tabIndex={activa === id ? 0 : -1}
          onClick={() => onElegir(id)}
          className={`rounded-md px-2 py-2 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-light sm:text-sm ${
            activa === id ? "bg-surface-high text-ink" : "text-muted hover:text-ink"
          }`}
        >
          {etiqueta}
        </button>
      ))}
    </div>
  );
}

function PanelFicha({
  id,
  activa,
  children,
}: {
  id: PestanaFicha;
  activa: PestanaFicha;
  children: React.ReactNode;
}) {
  return (
    <div
      id={`ficha-panel-${id}`}
      role="tabpanel"
      aria-labelledby={`ficha-pestana-${id}`}
      className={activa === id ? "flex flex-col gap-3" : "hidden"}
    >
      {children}
    </div>
  );
}

/**
 * Las semanas de un período archivado: no tiene filas en
 * `entrenamiento_semanas` (se borran al archivar), así que salen de sus días.
 */
function semanasDeLosDias(dias: DiaAdmin[]): number[] {
  return [...new Set(dias.map((d) => d.numeroSemana))].sort((a, b) => a - b);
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
  montoSugerido,
  onAviso,
}: {
  alumno: AlumnoResumen;
  onPeriodoNuevo: () => void;
  onVaciado: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
  /** Última cuota con monto del alumno; precarga la del período nuevo. */
  montoSugerido: number | null;
  /** El período se creó pero algo de Finanzas no: se muestra en la ficha. */
  onAviso: (aviso: string) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [inicio, setInicio] = useState("");
  const [cantidadSemanas, setCantidadSemanas] = useState("");
  const [montoMensualidad, setMontoMensualidad] = useState(montoSugerido != null ? String(montoSugerido) : "");
  const [estadoPago, setEstadoPago] = useState<"pendiente" | "pagado">("pendiente");
  const [rutina, setRutina] = useState<Rutina>("repetir");
  const [mesElegido, setMesElegido] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const hoy = fechaISO(hoyArgentina());
  const semanasNum = Number(cantidadSemanas);
  const finCalculado =
    inicio && Number.isInteger(semanasNum) && semanasNum > 0 ? fechaFinDesdeSemanas(inicio, semanasNum) : null;
  const mesSugerido = finCalculado ? mesDeLaCuota(inicio, semanasNum) : hoy.slice(0, 7);
  const mes = mesElegido ?? mesSugerido;

  /** Al abrir propone seguir donde termina el actual, con las mismas semanas. */
  function alternarFormulario() {
    if (!abierto && !inicio && !cantidadSemanas) {
      setInicio(inicioDeRenovacion(alumno.periodoFin, hoy));
      setCantidadSemanas(alumno.cantidadSemanas != null ? String(alumno.cantidadSemanas) : "");
    }
    setAbierto((v) => !v);
  }

  async function crearPeriodo() {
    if (!inicio || !finCalculado) {
      setError("Elegí la fecha de inicio y una cantidad de semanas válida.");
      return;
    }
    const monto = montoMensualidad.trim() === "" ? null : Number(montoMensualidad);
    if (estadoPago === "pagado" && !(monto !== null && Number.isInteger(monto) && monto > 0)) {
      setError("Para marcar la cuota como pagada cargá un monto mayor a $0.");
      return;
    }
    if (monto !== null && esMontoAtipico(monto, montoSugerido)) {
      const seguir = await confirm({
        title: "¿Monto correcto?",
        description: `${formatearPesos(monto)} es muy distinto a la cuota anterior de este alumno (${formatearPesos(montoSugerido)}). ¿Lo guardamos igual?`,
        confirmLabel: "Sí, guardar",
      });
      if (!seguir) return;
    }
    setError(null);
    const formData = new FormData();
    formData.set("alumnoId", alumno.id);
    formData.set("periodoInicio", inicio);
    formData.set("cantidadSemanas", cantidadSemanas);
    formData.set("montoMensualidad", montoMensualidad);
    formData.set("estadoPago", estadoPago);
    formData.set("mesCuota", mes);
    formData.set("repetirRutina", rutina === "repetir" ? "1" : "0");

    startTransition(async () => {
      const res = await crearNuevoPeriodoAction(undefined, formData);
      if (res?.ok) {
        setAbierto(false);
        setInicio("");
        setCantidadSemanas("");
        setEstadoPago("pendiente");
        setMesElegido(null);
        if (res.aviso) onAviso(res.aviso);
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
          onClick={alternarFormulario}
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
            uno nuevo.
          </p>
          <ElegirRutina valor={rutina} onCambiar={setRutina} deshabilitado={pending} />
          <div className="flex gap-2">
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs text-muted">
                Cuota del período (opcional)
                {montoSugerido != null && ` · la última fue de ${formatearPesos(montoSugerido)}`}
              </span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                placeholder="Ej: 30000"
                value={montoMensualidad}
                onChange={(e) => setMontoMensualidad(e.target.value)}
                className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            </label>
            <label className="flex w-full flex-col gap-1">
              <span className="text-xs text-muted">Estado del pago</span>
              <select
                value={estadoPago}
                onChange={(e) => setEstadoPago(e.target.value as "pendiente" | "pagado")}
                className="hover-field w-full rounded-md bg-surface px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              >
                <option value="pendiente">Pendiente</option>
                <option value="pagado">Pagado</option>
              </select>
            </label>
          </div>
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
          {estadoPago === "pagado" && (
            <ElegirMes hoy={hoy} sugerido={mesSugerido} valor={mes} onCambiar={setMesElegido} deshabilitado={pending} />
          )}
          {finCalculado && (
            <p className="text-xs text-muted">Acceso hasta el {fechaCorta(finCalculado)}.</p>
          )}
          {finCalculado && inicio > hoy && !alumno.esControl && (
            <p className="flex items-start gap-1.5 text-xs text-amber-500">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              Hasta el {fechaCorta(inicio)} no va a ver la rutina ni poder escribirte, porque el período actual se cierra ahora.
            </p>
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

function InfoPersonal({
  alumno,
  onCambio,
  onEliminado,
  onPeriodoNuevo,
  onVaciado,
  confirm,
  montoSugerido,
  admins,
  aviso,
  onAviso,
}: {
  alumno: AlumnoResumen;
  onCambio: () => void;
  onEliminado: () => void;
  /** El período vigente se cerró y arrancó uno nuevo: hay que volver a mirar el actual. */
  onPeriodoNuevo: () => void;
  /** Se borraron las rutinas del período: los días siguen, pero vacíos. */
  onVaciado: () => void;
  confirm: ReturnType<typeof useConfirm>["confirm"];
  montoSugerido: number | null;
  admins: Admin[];
  /** Algo de Finanzas no se pudo guardar junto con el período. */
  aviso: string | null;
  onAviso: (aviso: string | null) => void;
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
    // Al de control no se le carga correo: solo se edita el nombre.
    if (!nombreLimpio || (!alumno.esControl && !emailLimpio)) {
      setError(alumno.esControl ? "El nombre no puede estar vacío." : "Nombre y email no pueden estar vacíos.");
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
        onAviso(res.aviso ?? null);
        onCambio();
      } else {
        setError(res?.error ?? "No se pudo guardar el período.");
      }
    });
  }

  function cambiarResponsable(responsableId: string) {
    setError(null);
    startTransition(async () => {
      const res = await cambiarResponsableAlumnoAction(alumno.id, responsableId);
      if (res?.ok) onCambio();
      else setError(res?.error ?? "No se pudo cambiar el responsable.");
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
    const ok = await confirm(confirmacionEliminarAlumno(alumno.nombre));
    if (!ok) return;
    startTransition(async () => {
      const res = await eliminarAlumnoAction(alumno.id);
      if (res?.ok) onEliminado();
      else setError(res?.error ?? "No se pudo eliminar.");
    });
  }

  return (
    <section className="grid gap-x-8 gap-y-4 rounded-lg bg-surface p-4 lg:grid-cols-2 lg:grid-rows-[auto_1fr]">
      <div className="flex min-w-0 flex-col gap-4">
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

        {aviso && (
          <div className="flex items-center gap-3 rounded-lg bg-surface-high p-3 text-sm text-body">
            <AlertCircle className="h-4 w-4 shrink-0 text-blue-light" />
            {aviso}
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
            {!alumno.esControl && (
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                type="email"
                className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light"
              />
            )}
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
            {alumno.esControl ? `${alumno.nombre} — alumno de control, sin acceso a la app` : `${alumno.nombre} — ${alumno.email}`}
          </p>
        )}

        {/* Con key por email: si el profe corrige el mail, el acceso se vuelve a pedir con el nuevo. */}
        {!alumno.esControl && <AccesoAlumno key={alumno.email} alumnoId={alumno.id} />}
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="flex flex-col gap-2 border-t border-surface-high pt-4 lg:border-t-0 lg:pt-0">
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
          montoSugerido={montoSugerido}
          onAviso={onAviso}
        />
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        {admins.length > 1 && (
          <label className="flex flex-col gap-1 border-t border-surface-high pt-4">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Responsable</span>
            <select
              value={alumno.responsableId ?? ""}
              onChange={(e) => cambiarResponsable(e.target.value)}
              disabled={pending}
              className="hover-field w-full rounded-md bg-surface-high px-3 py-2 text-sm text-ink outline-none focus:ring-2 focus:ring-blue-light disabled:opacity-50 sm:w-1/2"
            >
              {alumno.responsableId === null && <option value="">Sin asignar</option>}
              {admins.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
            <span className="text-xs text-muted">
              Las cuotas nuevas van a las finanzas de este admin. Las ya registradas no cambian.
            </span>
          </label>
        )}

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
            <Trash2 className="h-4 w-4" />
            Eliminar alumno
          </button>
        </div>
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
        <ul className="grid gap-2 lg:grid-cols-2">
          {ordenados.map((h) => (
            <li
              key={h.ejercicioId}
              className="flex items-center justify-between gap-3 rounded-md bg-surface-high px-4 py-2.5 text-sm"
            >
              <span className="text-ink">{h.nombre}</span>
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-xs font-bold text-blue-light">
                <Trophy className="h-3.5 w-3.5" />
                {h.mejorPeso === null ? "Sin kilos cargados" : `${h.mejorPeso} kg máx`}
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

/**
 * Condición médica y lesiones: si la respuesta es Sí, van en un recuadro
 * que se ve primero, para que el profe no las pase por alto al armar el plan.
 */
function DatoSalud({
  label,
  destacado,
  children,
}: {
  label: string;
  destacado: boolean;
  children: React.ReactNode;
}) {
  if (!destacado) return <Dato label={label}>{children}</Dato>;
  return (
    <div className="flex gap-3 rounded-md border border-danger/30 bg-danger/10 p-3">
      <HeartPulse className="mt-0.5 h-4 w-4 shrink-0 text-danger" />
      <div className="flex flex-col gap-1">
        <span className="text-xs font-bold uppercase tracking-wide text-danger">{label}</span>
        <div className="text-sm text-ink">{children}</div>
      </div>
    </div>
  );
}

function PerfilAlumnoCard({ perfil }: { perfil: PerfilAlumnoData | null }) {
  return (
    <section className="flex flex-col gap-4 rounded-lg bg-surface p-5 lg:col-span-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
          <ClipboardList className="h-5 w-5 text-blue-light" />
          Cuestionario inicial
        </h2>
        {perfil && (
          <span className="text-xs text-muted">
            Actualizado el {fechaCortaConAnio(fechaISODesdeTimestamp(perfil.actualizadoEn))}
          </span>
        )}
      </div>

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

          <DatoSalud label="Enfermedad o condición médica" destacado={perfil.condicionMedica}>
            {perfil.condicionMedica ? perfil.condicionMedicaDetalle || "Sí (sin detalle)" : "No"}
          </DatoSalud>
          <DatoSalud label="Lesiones" destacado={perfil.lesion}>
            {perfil.lesion ? perfil.lesionDetalle || "Sí (sin detalle)" : "No"}
          </DatoSalud>

          <Dato label={perfil.limitacionesFisicas.length > 1 ? "Limitaciones físicas" : "Limitación física"}>
            <div className="flex flex-wrap gap-1.5">
              {perfil.limitacionesFisicas.map((l) => (
                <Badge key={l} {...LIMITACION_INFO[l]} />
              ))}
            </div>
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

