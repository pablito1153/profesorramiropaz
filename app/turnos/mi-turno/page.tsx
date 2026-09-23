"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  Mail,
  Search,
  XCircle,
} from "lucide-react";
import { fechaLegible, getTurnosDisponibles, partesFecha, type Turno, type TurnoPublico } from "@/lib/turnos";
import { dniValido } from "@/lib/validacion-turno";
import { HelpButton } from "@/components/HelpButton";
import { useConfirm } from "@/components/useConfirm";
import {
  cerrarSesionTurnoAction,
  liberarTurnoAction,
  obtenerMiTurnoAction,
  pedirCodigoTurnoAction,
  reprogramarTurnoAction,
  verificarCodigoTurnoAction,
} from "../actions";

const MAX_DIAS = 7;

type Vista =
  "buscar" | "codigo" | "encontrado" | "reprogramando" | "cancelado" | "reprogramado";

function Paso({ numero, texto }: { numero: number; texto: string }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-bold text-ink">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-ink">
        {numero}
      </span>
      {texto}
    </h2>
  );
}

export default function MiTurnoPage() {
  const { confirm, dialog } = useConfirm();
  const [vista, setVista] = useState<Vista>("buscar");

  const [dni, setDni] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [errorBusqueda, setErrorBusqueda] = useState<string | null>(null);
  const [turno, setTurno] = useState<TurnoPublico | null>(null);

  // Paso de verificación: el turno no se muestra hasta probar posesión del
  // mail registrado (ver lib/turno-sesion.ts).
  const [codigo, setCodigo] = useState("");
  const [verificando, setVerificando] = useState(false);
  const [errorCodigo, setErrorCodigo] = useState<string | null>(null);

  const [cancelando, setCancelando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  // Reprogramación
  const [disponibles, setDisponibles] = useState<Turno[]>([]);
  const [cargandoDisponibles, setCargandoDisponibles] = useState(false);
  const [fechaSel, setFechaSel] = useState<string | null>(null);
  const [nuevoSel, setNuevoSel] = useState<Turno | null>(null);
  const [confirmando, setConfirmando] = useState(false);

  const prefersReducedMotion = useReducedMotion();
  const slideIn = prefersReducedMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 12 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0 },
      };
  const scaleIn = prefersReducedMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 } }
    : {
        initial: { opacity: 0, scale: 0.95 },
        animate: { opacity: 1, scale: 1 },
      };

  const dniOk = dniValido(dni);
  const codigoOk = /^\d{6}$/.test(codigo.trim());

  /**
   * Paso 1: pedir el código. El servidor responde igual exista o no un turno
   * con ese DNI, así que siempre avanzamos a la pantalla del código — decir
   * "no encontramos nada" acá volvería a filtrar quién tiene turno.
   */
  async function pedirCodigo() {
    if (!dniOk || buscando) return;
    setBuscando(true);
    setErrorBusqueda(null);
    try {
      const res = await pedirCodigoTurnoAction(dni.trim());
      if (res.ok) {
        setCodigo("");
        setErrorCodigo(null);
        setVista("codigo");
      } else {
        setErrorBusqueda(res.error);
      }
    } catch {
      setErrorBusqueda("No pudimos enviarte el código. Probá de nuevo en un rato.");
    } finally {
      setBuscando(false);
    }
  }

  /** Paso 2: validar el código y recién ahí traer el turno. */
  async function verificar() {
    if (!codigoOk || verificando) return;
    setVerificando(true);
    setErrorCodigo(null);
    try {
      const res = await verificarCodigoTurnoAction(dni.trim(), codigo.trim());
      if (!res.ok) {
        setErrorCodigo(res.error);
        return;
      }
      const encontrado = await obtenerMiTurnoAction();
      if (!encontrado) {
        setErrorCodigo("No encontramos tu turno. Probá de nuevo en un rato.");
        return;
      }
      setTurno(encontrado);
      setVista("encontrado");
    } catch {
      setErrorCodigo("No pudimos verificar el código. Probá de nuevo en un rato.");
    } finally {
      setVerificando(false);
    }
  }

  async function cancelar() {
    if (!turno) return;
    const confirmado = await confirm({
      title: "¿Cancelar turno?",
      description: `Tu turno del ${fechaLegible(turno.fecha)} a las ${turno.hora} hs queda libre para que lo reserve otra persona.`,
      confirmLabel: "Cancelar turno",
      cancelLabel: "Volver",
    });
    if (!confirmado) return;
    setCancelando(true);
    setErrorAccion(null);
    try {
      // Sin DNI: la identidad la pone la cookie de sesión verificada.
      const res = await liberarTurnoAction(turno.id);
      if (res.ok) setVista("cancelado");
      else setErrorAccion(res.error);
    } catch {
      setErrorAccion("No pudimos cancelar el turno. Probá de nuevo.");
    } finally {
      setCancelando(false);
    }
  }

  async function empezarReprogramacion() {
    setVista("reprogramando");
    setFechaSel(null);
    setNuevoSel(null);
    setErrorAccion(null);
    setCargandoDisponibles(true);
    try {
      setDisponibles(await getTurnosDisponibles());
    } catch {
      setErrorAccion("No pudimos cargar los horarios disponibles.");
    } finally {
      setCargandoDisponibles(false);
    }
  }

  const dias = useMemo(() => {
    const porFecha = new Map<string, Turno[]>();
    for (const t of disponibles) {
      if (!porFecha.has(t.fecha)) porFecha.set(t.fecha, []);
      porFecha.get(t.fecha)!.push(t);
    }
    return [...porFecha.entries()].slice(0, MAX_DIAS);
  }, [disponibles]);

  const horariosDelDia = useMemo(
    () => dias.find(([fecha]) => fecha === fechaSel)?.[1] ?? [],
    [dias, fechaSel],
  );

  async function confirmarReprogramacion() {
    if (!turno || !nuevoSel) return;
    setConfirmando(true);
    setErrorAccion(null);
    try {
      const resultado = await reprogramarTurnoAction(turno.id, nuevoSel.id);
      if (resultado.ok) {
        setTurno(nuevoSel);
        setVista("reprogramado");
      } else {
        setErrorAccion(resultado.error);
        setNuevoSel(null);
        setDisponibles(await getTurnosDisponibles());
      }
    } catch {
      setErrorAccion("Algo salió mal al reprogramar. Probá de nuevo.");
    } finally {
      setConfirmando(false);
    }
  }

  function reiniciar() {
    // Al volver al principio se cierra también la sesión de gestión: si no,
    // la cookie seguiría vigente 30 minutos en un dispositivo prestado.
    cerrarSesionTurnoAction().catch(() => {});
    setVista("buscar");
    setDni("");
    setCodigo("");
    setTurno(null);
    setErrorBusqueda(null);
    setErrorCodigo(null);
    setErrorAccion(null);
    setFechaSel(null);
    setNuevoSel(null);
  }

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:py-12">
      {dialog}
      <HelpButton
        titulo="Cómo gestionar tu turno"
        pasos={[
          "Ingresá el mismo DNI con el que reservaste el turno.",
          "Te mandamos un código de 6 dígitos al mail que dejaste al reservar.",
          "Pegá el código y vas a ver la opción de reprogramar el turno (elegir otro día/horario) o cancelarlo.",
          "Si lo cancelás, el horario queda libre para que otra persona lo reserve.",
        ]}
      />

      <header className="mb-8 flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
        <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
          Profesor Ramiro Paz
        </p>
        <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
          Gestioná tu turno
        </h1>
        <p className="text-body">
          Buscalo con tu DNI y te mandamos un código al mail para cancelarlo o
          cambiarlo de horario.
        </p>
      </header>

      <AnimatePresence mode="wait">
        {vista === "buscar" && (
          <motion.section
            key="buscar"
            {...slideIn}
            className="flex flex-col gap-4"
          >
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">DNI</span>
              <input
                type="text"
                inputMode="numeric"
                value={dni}
                onChange={(e) => {
                  setDni(e.target.value.replace(/\D/g, ""));
                  setErrorBusqueda(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && pedirCodigo()}
                placeholder="30123456"
                maxLength={8}
                autoComplete="off"
                className="hover-field rounded-md bg-surface-high px-4 py-3.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
              />
              <span className="text-xs text-muted">El mismo con el que reservaste, sin puntos.</span>
            </label>

            {errorBusqueda && (
              <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
                <AlertCircle className="h-5 w-5 shrink-0" />
                {errorBusqueda}
              </div>
            )}

            <motion.button
              whileTap={{ scale: dniOk ? 0.97 : 1 }}
              onClick={pedirCodigo}
              disabled={!dniOk || buscando}
              className="flex items-center justify-center gap-2 rounded-full bg-blue py-4 text-lg font-extrabold text-ink transition-[transform,background-color,color,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:bg-surface-high disabled:text-muted enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
            >
              {buscando ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : (
                <Search className="h-5 w-5" />
              )}
              Buscar mi turno
            </motion.button>
          </motion.section>
        )}

        {vista === "codigo" && (
          <motion.section key="codigo" {...slideIn} className="flex flex-col gap-4">
            <div className="flex items-start gap-3 rounded-lg bg-surface p-4 text-sm text-body">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-blue-light" />
              <span>
                Si hay un turno reservado con ese DNI, te mandamos un código de 6
                dígitos al mail con el que reservaste. Puede tardar un minuto.
              </span>
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-muted">Código</span>
              <input
                type="text"
                inputMode="numeric"
                value={codigo}
                onChange={(e) => {
                  setCodigo(e.target.value.replace(/\D/g, ""));
                  setErrorCodigo(null);
                }}
                onKeyDown={(e) => e.key === "Enter" && verificar()}
                placeholder="482917"
                maxLength={6}
                autoComplete="one-time-code"
                autoFocus
                className="hover-field rounded-md bg-surface-high px-4 py-3.5 text-center text-2xl font-bold tracking-[0.3em] text-ink outline-none transition-shadow placeholder:text-muted placeholder:tracking-[0.3em] focus:ring-2 focus:ring-blue-light"
              />
              <span className="text-xs text-muted">Vence a los 10 minutos.</span>
            </label>

            {errorCodigo && (
              <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
                <AlertCircle className="h-5 w-5 shrink-0" />
                {errorCodigo}
              </div>
            )}

            <motion.button
              whileTap={{ scale: codigoOk ? 0.97 : 1 }}
              onClick={verificar}
              disabled={!codigoOk || verificando}
              className="flex items-center justify-center gap-2 rounded-full bg-blue py-4 text-lg font-extrabold text-ink transition-[transform,background-color,color,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:bg-surface-high disabled:text-muted enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
            >
              {verificando && <Loader2 className="h-5 w-5 animate-spin" />}
              Ver mi turno
            </motion.button>

            <button
              onClick={reiniciar}
              className="text-center text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
            >
              Usar otro DNI
            </button>
          </motion.section>
        )}

        {vista === "encontrado" && turno && (
          <motion.section
            key="encontrado"
            {...slideIn}
            className="flex flex-col gap-4"
          >
            <div className="flex flex-col gap-3 rounded-lg bg-surface p-5">
              <div className="flex items-center gap-2 text-ink">
                <CalendarDays className="h-5 w-5 text-blue-light" />
                <span className="text-lg font-bold">
                  {fechaLegible(turno.fecha)}
                </span>
              </div>
              <div className="flex items-center gap-2 text-ink">
                <Clock className="h-5 w-5 text-blue-light" />
                <span className="text-lg font-bold">
                  {turno.hora} hs · Presencial
                </span>
              </div>
            </div>

            {errorAccion && (
              <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
                <AlertCircle className="h-5 w-5 shrink-0" />
                {errorAccion}
              </div>
            )}

            <button
              onClick={empezarReprogramacion}
              className="rounded-full border border-blue-light bg-transparent py-3.5 font-bold text-ink transition-colors hover:bg-blue"
            >
              Reprogramar horario
            </button>
            <button
              onClick={cancelar}
              disabled={cancelando}
              className="flex items-center justify-center gap-2 rounded-full border border-danger bg-transparent py-3.5 font-bold text-danger transition-colors hover:bg-danger hover:text-night disabled:opacity-60"
            >
              {cancelando && <Loader2 className="h-4 w-4 animate-spin" />}
              Cancelar turno
            </button>
            <button
              onClick={reiniciar}
              className="text-center text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
            >
              Buscar otro DNI
            </button>
          </motion.section>
        )}

        {vista === "reprogramando" && turno && (
          <motion.section
            key="reprogramando"
            {...slideIn}
            className="flex flex-col gap-6"
          >
            <button
              onClick={() => setVista("encontrado")}
              className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver
            </button>

            {cargandoDisponibles ? (
              <div className="flex items-center justify-center gap-3 py-16 text-muted">
                <Loader2 className="h-6 w-6 animate-spin text-blue-light" />
                Buscando horarios…
              </div>
            ) : dias.length === 0 ? (
              <div className="rounded-lg bg-surface p-8 text-center text-muted">
                No hay otros turnos disponibles por ahora.
              </div>
            ) : (
              <>
                <section className="flex flex-col gap-4">
                  <Paso numero={1} texto="Elegí el nuevo día" />
                  <div className="scroll-blue -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3">
                    {dias.map(([fecha]) => {
                      const { diaSemana, diaNumero, mes } = partesFecha(fecha);
                      const activo = fecha === fechaSel;
                      return (
                        <motion.button
                          key={fecha}
                          whileTap={{ scale: 0.94 }}
                          onClick={() => {
                            setFechaSel(fecha);
                            setNuevoSel(null);
                          }}
                          aria-pressed={activo}
                          className={`w-28 shrink-0 snap-start rounded-lg p-4 text-center transition-colors ${
                            activo
                              ? "glow-blue bg-blue text-ink"
                              : "hover-select bg-surface text-body hover:bg-surface-high"
                          }`}
                        >
                          <span
                            className={`block text-xs font-bold uppercase tracking-wide ${
                              activo ? "text-ink/70" : "text-muted"
                            }`}
                          >
                            {diaSemana}
                          </span>
                          <span className="font-display block text-3xl">
                            {diaNumero}
                          </span>
                          <span
                            className={`block text-sm ${
                              activo ? "text-ink/70" : "text-muted"
                            }`}
                          >
                            {mes}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </section>

                <AnimatePresence>
                  {fechaSel && horariosDelDia.length > 0 && (
                    <motion.section
                      key={`horarios-${fechaSel}`}
                      initial={{ opacity: 0, y: prefersReducedMotion ? 0 : 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: prefersReducedMotion ? 0 : -8 }}
                      className="flex flex-col gap-4"
                    >
                      <Paso numero={2} texto="Elegí el nuevo horario" />
                      <div className="grid grid-cols-3 gap-3">
                        {horariosDelDia.map((h) => {
                          const activo = nuevoSel?.id === h.id;
                          return (
                            <motion.button
                              key={h.id}
                              whileTap={{ scale: 0.94 }}
                              onClick={() => setNuevoSel(h)}
                              aria-pressed={activo}
                              className={`rounded-md py-4 text-lg font-bold transition-colors ${
                                activo
                                  ? "glow-blue bg-blue text-ink"
                                  : "hover-select bg-surface text-body hover:bg-surface-high"
                              }`}
                            >
                              {h.hora}
                            </motion.button>
                          );
                        })}
                      </div>
                    </motion.section>
                  )}
                </AnimatePresence>

                {errorAccion && (
                  <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
                    <AlertCircle className="h-5 w-5 shrink-0" />
                    {errorAccion}
                  </div>
                )}

                {nuevoSel && (
                  <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={confirmarReprogramacion}
                    disabled={confirmando}
                    className="flex items-center justify-center gap-2 rounded-full bg-blue py-4 text-lg font-extrabold text-ink transition-[transform,background-color,color,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:bg-surface-high disabled:text-muted enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
                  >
                    {confirmando && (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    )}
                    Confirmar nuevo horario
                  </motion.button>
                )}
              </>
            )}
          </motion.section>
        )}

        {vista === "cancelado" && turno && (
          <motion.section
            key="cancelado"
            {...scaleIn}
            className="flex flex-col items-center gap-4 py-10 text-center"
          >
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-surface text-danger">
              <XCircle className="h-8 w-8" />
            </div>
            <h2 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">
              Turno cancelado
            </h2>
            <p className="text-body">
              Liberamos tu horario del {fechaLegible(turno.fecha)} a las{" "}
              {turno.hora} hs.
            </p>
            <Link
              href="/turnos"
              className="glow-blue mt-2 w-full max-w-xs rounded-full bg-blue py-4 text-center text-lg font-extrabold text-ink transition-transform hover:-translate-y-0.5"
            >
              Reservar un turno nuevo
            </Link>
          </motion.section>
        )}

        {vista === "reprogramado" && turno && (
          <motion.section
            key="reprogramado"
            {...scaleIn}
            className="flex flex-col items-center gap-4 py-10 text-center"
          >
            <div className="glow-blue flex h-16 w-16 items-center justify-center rounded-full bg-blue text-ink">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <h2 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">
              Turno reprogramado
            </h2>
            <p className="text-body">
              Tu nuevo turno es el{" "}
              <span className="font-bold text-ink">
                {fechaLegible(turno.fecha)}
              </span>{" "}
              a las <span className="font-bold text-ink">{turno.hora} hs</span>.
            </p>
            <Link
              href="/turnos"
              className="mt-2 w-full max-w-xs rounded-full border border-surface-high py-4 text-center font-bold text-body transition-colors hover:border-blue-light hover:text-blue-light"
            >
              Volver al inicio
            </Link>
          </motion.section>
        )}
      </AnimatePresence>

      <Link
        href="/turnos"
        className="mt-10 block text-center text-xs font-bold uppercase tracking-wide text-muted transition-colors hover:text-blue-light"
      >
        Volver a reservar
      </Link>
    </main>
  );
}
