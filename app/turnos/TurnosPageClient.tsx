"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, CalendarDays, Clock, Loader2, User } from "lucide-react";
import { isDemo } from "@/lib/supabase";
import { vibrar } from "@/lib/haptics";
import { EASE_OUT, MOTION_DURATION } from "@/lib/motion";
import { fechaLegible, getTurnosDisponibles, partesFecha, type Turno } from "@/lib/turnos";
import { dniValido, emailValido, nombreValido, telefonoValido } from "@/lib/validacion-turno";
import { reservarTurnoAction } from "./actions";
import { SuccessToast } from "@/components/SuccessToast";
import { HelpButton } from "@/components/HelpButton";

const MAX_DIAS = 7;

type Reserva = { fecha: string; hora: string; nombre: string };

function TituloPaso({ numero, texto }: { numero: number; texto: string }) {
  return (
    <h2 className="flex items-center gap-3 text-lg font-bold text-ink">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue text-sm font-extrabold text-ink">
        {numero}
      </span>
      {texto}
    </h2>
  );
}

export function TurnosPageClient({
  turnosIniciales,
  errorCargaInicial,
}: {
  turnosIniciales: Turno[];
  errorCargaInicial: boolean;
}) {
  const [turnos, setTurnos] = useState<Turno[]>(turnosIniciales);
  const [cargando, setCargando] = useState(false);
  const [errorCarga, setErrorCarga] = useState<string | null>(
    errorCargaInicial ? "No pudimos cargar los turnos. Probá de nuevo en un rato." : null,
  );

  const [fechaSel, setFechaSel] = useState<string | null>(null);
  const [turnoSel, setTurnoSel] = useState<Turno | null>(null);
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [email, setEmail] = useState("");
  const [dni, setDni] = useState("");

  const [enviando, setEnviando] = useState(false);
  const [errorReserva, setErrorReserva] = useState<string | null>(null);
  const [reserva, setReserva] = useState<Reserva | null>(null);
  const [mostrarToast, setMostrarToast] = useState(false);

  const prefersReducedMotion = useReducedMotion();
  const aparecer = prefersReducedMotion
    ? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
        initial: { opacity: 0, y: 24 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: -12 },
      };

  async function cargarTurnos() {
    setCargando(true);
    setErrorCarga(null);
    try {
      setTurnos(await getTurnosDisponibles());
    } catch {
      setErrorCarga("No pudimos cargar los turnos. Probá de nuevo en un rato.");
    } finally {
      setCargando(false);
    }
  }

  // Agrupa por fecha y toma los próximos días con disponibilidad
  const dias = useMemo(() => {
    const porFecha = new Map<string, Turno[]>();
    for (const t of turnos) {
      if (!porFecha.has(t.fecha)) porFecha.set(t.fecha, []);
      porFecha.get(t.fecha)!.push(t);
    }
    return [...porFecha.entries()].slice(0, MAX_DIAS);
  }, [turnos]);

  const horariosDelDia = useMemo(
    () => dias.find(([fecha]) => fecha === fechaSel)?.[1] ?? [],
    [dias, fechaSel],
  );

  // Las mismas reglas que aplica el servidor en reservarTurnoAction, importadas
  // de un módulo compartido para que no puedan desincronizarse. Acá sólo
  // habilitan el botón: la validación que cuenta es la del servidor.
  const puedeConfirmar =
    nombreValido(nombre) && telefonoValido(telefono) && emailValido(email) && dniValido(dni) && !enviando;

  function elegirFecha(fecha: string) {
    setFechaSel(fecha);
    setTurnoSel(null);
    setErrorReserva(null);
  }

  async function confirmar() {
    if (!turnoSel || !puedeConfirmar) return;
    setEnviando(true);
    setErrorReserva(null);
    try {
      // La fecha y hora del turno confirmado las devuelve el servidor leídas
      // de la fila reservada, no las asumimos de lo que teníamos en pantalla.
      const res = await reservarTurnoAction(turnoSel.id, {
        nombre: nombre.trim(),
        telefono: telefono.trim(),
        email: email.trim(),
        dni: dni.trim(),
      });
      if (res.ok) {
        setReserva({ fecha: res.fecha, hora: res.hora, nombre: nombre.trim() });
        setMostrarToast(true);
        vibrar(15);
      } else {
        setErrorReserva(res.error);
        // Si el DNI ya tenía turno, el horario elegido sigue libre: no tiene
        // sentido hacerle perder la selección ni recargar la lista.
        if (!res.dniDuplicado) {
          setTurnoSel(null);
          await cargarTurnos();
        }
      }
    } catch {
      setErrorReserva("Algo salió mal al reservar. Probá de nuevo.");
    } finally {
      setEnviando(false);
    }
  }

  function volverAlInicio() {
    setReserva(null);
    setMostrarToast(false);
    setFechaSel(null);
    setTurnoSel(null);
    setNombre("");
    setTelefono("");
    setEmail("");
    setDni("");
    setErrorReserva(null);
    cargarTurnos();
  }

  return (
    <main className="mx-auto w-full max-w-lg flex-1 px-4 py-8 sm:py-12">
      <HelpButton
        titulo="Cómo reservar"
        pasos={[
          "Elegí el día en el que querés hacerte la antropometría.",
          "Elegí el horario disponible que más te convenga.",
          "Completá tu nombre, mail, teléfono y DNI.",
          "Confirmá y listo, tu turno queda reservado en el momento.",
          "¿Ya tenés uno reservado? Usá el link de abajo para cancelarlo o cambiarlo de horario (con tu DNI).",
        ]}
      />

      <AnimatePresence>
        {mostrarToast && reserva && (
          <SuccessToast
            titulo="¡Turno confirmado!"
            descripcion={`${fechaLegible(reserva.fecha)} · ${reserva.hora} hs`}
            onClose={() => setMostrarToast(false)}
          />
        )}
      </AnimatePresence>

      <AnimatePresence mode="wait">
        {reserva ? (
          <VistaExito key="exito" reserva={reserva} onVolver={volverAlInicio} />
        ) : (
          <motion.div
            key="flujo"
            initial={{ opacity: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96 }
            }
            transition={{ duration: MOTION_DURATION.panel }}
            className="flex flex-col gap-8"
          >
            {/* Encabezado */}
            <header className="flex flex-col gap-2 items-center text-center lg:items-start lg:text-left">
              <p className="text-xs font-bold uppercase tracking-[0.08em] text-blue-light">
                Profesor Ramiro Paz
              </p>
              <h1 className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink sm:text-5xl">
                Reservá tu antropometría
              </h1>
              <p className="text-body">
                Elegí día y horario, dejá tus datos y listo. Menos de un minuto.
              </p>
              {isDemo && (
                <p className="mt-1 flex items-center gap-2 rounded-md bg-surface-high px-3 py-2 text-sm text-body">
                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-light" />
                  Modo demo: datos de prueba, sin conexión a Supabase.
                </p>
              )}
            </header>

            {/* Estados de carga / error / vacío */}
            {cargando && (
              <div className="flex items-center justify-center gap-3 py-16 text-muted">
                <Loader2 className="h-6 w-6 animate-spin text-blue-light" />
                Buscando turnos disponibles…
              </div>
            )}
            {errorCarga && (
              <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-danger">
                <AlertCircle className="h-5 w-5 shrink-0" />
                {errorCarga}
              </div>
            )}
            {!cargando && !errorCarga && dias.length === 0 && (
              <div className="rounded-lg bg-surface p-8 text-center text-muted">
                <CalendarDays className="mx-auto mb-3 h-10 w-10 text-surface-high" />
                Por ahora no hay turnos disponibles.
                <br />
                Volvé a mirar más tarde.
              </div>
            )}

            {/* Paso 1: día */}
            {!cargando && !errorCarga && dias.length > 0 && (
              <section className="flex flex-col gap-4">
                <TituloPaso numero={1} texto="Elegí el día" />
                <div className="scroll-blue -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3">
                  {dias.map(([fecha]) => {
                    const { diaSemana, diaNumero, mes } = partesFecha(fecha);
                    const activo = fecha === fechaSel;
                    return (
                      <motion.button
                        key={fecha}
                        whileTap={{ scale: 0.94 }}
                        onClick={() => elegirFecha(fecha)}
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
            )}

            {/* Paso 2: horario */}
            <AnimatePresence>
              {fechaSel && horariosDelDia.length > 0 && (
                <motion.section
                  key={`horarios-${fechaSel}`}
                  {...aparecer}
                  transition={{ duration: 0.3 }}
                  className="flex flex-col gap-4"
                >
                  <TituloPaso numero={2} texto="Elegí el horario" />
                  <div className="grid grid-cols-3 gap-3">
                    {horariosDelDia.map((turno) => {
                      const activo = turnoSel?.id === turno.id;
                      return (
                        <motion.button
                          key={turno.id}
                          whileTap={{ scale: 0.94 }}
                          onClick={() => {
                            setTurnoSel(turno);
                            setErrorReserva(null);
                          }}
                          aria-pressed={activo}
                          className={`rounded-md py-4 text-lg font-bold transition-colors ${
                            activo
                              ? "glow-blue bg-blue text-ink"
                              : "hover-select bg-surface text-body hover:bg-surface-high"
                          }`}
                        >
                          {turno.hora}
                        </motion.button>
                      );
                    })}
                  </div>
                </motion.section>
              )}
            </AnimatePresence>

            {/* Paso 3: datos + confirmación */}
            <AnimatePresence>
              {turnoSel && (
                <motion.section
                  key="datos"
                  {...aparecer}
                  transition={{ duration: 0.3 }}
                  className="flex flex-col gap-4"
                >
                  <TituloPaso numero={3} texto="Tus datos" />
                  <div className="flex flex-col gap-3 rounded-lg bg-surface p-5">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-muted">
                        Nombre completo
                      </span>
                      <input
                        type="text"
                        value={nombre}
                        onChange={(e) => setNombre(e.target.value)}
                        placeholder="Ej: Juan Pérez"
                        autoComplete="name"
                        className="hover-field rounded-md bg-surface-high px-4 py-3.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-muted">
                        Teléfono (para contactarte por WhatsApp)
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        value={telefono}
                        onChange={(e) =>
                          setTelefono(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="3525123456"
                        maxLength={15}
                        autoComplete="tel"
                        className="hover-field rounded-md bg-surface-high px-4 py-3.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
                      />
                      <span className="text-xs text-muted">
                        Código de área + número, sin el 15 y sin espacios.
                      </span>
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-muted">
                        Email (para la confirmación del turno)
                      </span>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="tu@email.com"
                        autoComplete="email"
                        className="hover-field rounded-md bg-surface-high px-4 py-3.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-bold uppercase tracking-wide text-muted">DNI</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={dni}
                        onChange={(e) => setDni(e.target.value.replace(/\D/g, ""))}
                        placeholder="30123456"
                        maxLength={8}
                        autoComplete="off"
                        className="hover-field rounded-md bg-surface-high px-4 py-3.5 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light"
                      />
                      <span className="text-xs text-muted">Sin puntos, para identificarte en tu próximo turno.</span>
                    </label>

                    {/* Resumen del turno elegido */}
                    <div className="mt-1 flex items-center gap-2 rounded-md bg-surface-high px-4 py-3 text-sm text-body">
                      <Clock className="h-4 w-4 text-blue-light" />
                      {fechaLegible(turnoSel.fecha)} · {turnoSel.hora} hs ·
                      Presencial
                    </div>
                  </div>

                  {errorReserva && (
                    <div className="flex items-center gap-3 rounded-lg bg-surface p-4 text-sm text-danger">
                      <AlertCircle className="h-5 w-5 shrink-0" />
                      {errorReserva}
                    </div>
                  )}

                  <motion.button
                    whileTap={{ scale: puedeConfirmar ? 0.97 : 1 }}
                    onClick={confirmar}
                    disabled={!puedeConfirmar}
                    className="flex items-center justify-center gap-2 rounded-full bg-blue py-4 text-lg font-extrabold text-ink transition-[transform,background-color,color,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:bg-surface-high disabled:text-muted disabled:shadow-none enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
                  >
                    {enviando ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        Reservando…
                      </>
                    ) : (
                      <>
                        <User className="h-5 w-5" />
                        Confirmar turno presencial
                      </>
                    )}
                  </motion.button>
                </motion.section>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-10 flex flex-col items-center gap-2 text-xs font-bold uppercase tracking-wide">
        <Link
          href="/turnos/mi-turno"
          className="text-muted transition-colors hover:text-blue-light"
        >
          ¿Ya tenés un turno? Gestionalo acá
        </Link>
      </div>
    </main>
  );
}

function VistaExito({
  reserva,
  onVolver,
}: {
  reserva: Reserva;
  onVolver: () => void;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <motion.div
      initial={
        prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }
      }
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.35 }}
      className="flex min-h-[70vh] flex-col items-center justify-center gap-6 text-center"
    >
      {/* Checkmark neón animado */}
      <motion.svg
        viewBox="0 0 52 52"
        className="glow-blue h-32 w-32 rounded-full"
        initial={{ scale: prefersReducedMotion ? 1 : 0.6 }}
        animate={{ scale: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: "spring", stiffness: 200, damping: 14 }
        }
      >
        <motion.circle
          cx="26"
          cy="26"
          r="24"
          fill="none"
          stroke="var(--color-blue)"
          strokeWidth="3"
          initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={{
            duration: prefersReducedMotion ? 0 : 0.5,
            ease: EASE_OUT,
          }}
        />
        <motion.path
          d="M15 27l8 8 15-16"
          fill="none"
          stroke="var(--color-blue)"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: prefersReducedMotion ? 1 : 0 }}
          animate={{ pathLength: 1 }}
          transition={{
            delay: prefersReducedMotion ? 0 : 0.4,
            duration: prefersReducedMotion ? 0 : 0.35,
            ease: EASE_OUT,
          }}
        />
      </motion.svg>

      <div className="flex flex-col gap-2">
        <h1 className="font-display text-4xl uppercase leading-none tracking-tight text-ink">
          ¡Turno confirmado!
        </h1>
        <p className="text-lg text-body">
          Te esperamos,{" "}
          <span className="font-bold text-ink">{reserva.nombre}</span>.
        </p>
      </div>

      <div className="flex w-full max-w-sm flex-col gap-3 rounded-lg bg-surface p-6">
        <div className="flex items-center gap-3 text-ink">
          <CalendarDays className="h-5 w-5 text-blue-light" />
          <span className="text-lg font-bold">
            {fechaLegible(reserva.fecha)}
          </span>
        </div>
        <div className="flex items-center gap-3 text-ink">
          <Clock className="h-5 w-5 text-blue-light" />
          <span className="text-lg font-bold">
            {reserva.hora} hs · Presencial
          </span>
        </div>
      </div>

      <motion.button
        whileTap={{ scale: 0.97 }}
        onClick={onVolver}
        className="glow-blue mt-2 w-full max-w-sm rounded-full bg-blue py-4 text-lg font-extrabold text-ink transition-transform hover:-translate-y-0.5"
      >
        Volver al inicio
      </motion.button>
    </motion.div>
  );
}
