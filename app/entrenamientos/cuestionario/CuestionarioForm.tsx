"use client";

import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, Loader2, Save } from "lucide-react";
import {
  alternarLimitacion,
  alturaEnCm,
  erroresDelPaso,
  pasoDeCampo,
  PASOS,
  validarCuestionario,
  type CampoCuestionario,
  type ErroresCuestionario,
  type LimitacionFisica,
  type RespuestasCuestionario,
} from "@/lib/cuestionario";
import { MESES, partirFechaNacimiento } from "@/lib/fecha";
import { leerDecimal, normalizarDecimal } from "@/lib/numero";
import type { PerfilAlumno } from "@/lib/perfil-alumno";
import { guardarPerfilAction, type GuardarPerfilState } from "./actions";

const CAMPO_CLASE =
  "hover-field w-full min-w-0 rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow placeholder:text-muted focus:ring-2 focus:ring-blue-light";

/**
 * Los tres campos de la fecha de nacimiento van con alto fijo: un `<select>`
 * no calcula su altura igual que un `<input>`, así que con el mismo padding
 * el mes quedaba más bajo que día y año y las tres cajas no alineaban.
 */
const ALTO_CAMPO_FECHA = "h-[3.25rem]";

const ETIQUETA = "text-xs font-bold uppercase tracking-wide text-muted";

function respuestasIniciales(perfil: PerfilAlumno | null): RespuestasCuestionario {
  const fecha = partirFechaNacimiento(perfil?.fechaNacimiento);
  return {
    nacimientoDia: fecha.dia,
    nacimientoMes: fecha.mes,
    nacimientoAnio: fecha.anio,
    peso: perfil ? String(perfil.peso) : "",
    altura: perfil ? String(perfil.altura) : "",
    condicionMedica: perfil?.condicionMedica ?? null,
    condicionMedicaDetalle: perfil?.condicionMedicaDetalle ?? "",
    lesion: perfil?.lesion ?? null,
    lesionDetalle: perfil?.lesionDetalle ?? "",
    limitaciones: perfil?.limitacionesFisicas ?? [],
    limitacionFisicaOtro: perfil?.limitacionFisicaOtro ?? "",
    nivelEntrenamiento: perfil?.nivelEntrenamiento ?? "",
    diasEntrenamientoActual: perfil?.diasEntrenamientoActual ?? "",
    // Sin número elegido en un cuestionario nuevo: antes arrancaban en 5 y
    // se guardaba un 5 que el alumno nunca había elegido.
    estadoFisico: perfil?.estadoFisico ?? null,
    calidadSueno: perfil?.calidadSueno ?? null,
    nivelEnergia: perfil?.nivelEnergia ?? null,
    objetivos: perfil?.objetivos ?? "",
    diasDeseados: perfil ? String(perfil.diasDeseados) : "",
    horasDeseadas: perfil ? String(perfil.horasDeseadas) : "",
    comentariosAdicionales: perfil?.comentariosAdicionales ?? "",
  };
}

function MensajeError({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null;
  return (
    <p id={id} className="flex items-center gap-1.5 text-xs font-bold text-danger">
      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
      {texto}
    </p>
  );
}

/** Una pregunta: el texto, sus controles y, si hay, el error debajo. */
function Pregunta({
  campos,
  texto,
  ayuda,
  error,
  children,
}: {
  /** Las preguntas de lib/cuestionario.ts que viven acá (para saltar a ellas si tienen error). */
  campos: CampoCuestionario[];
  texto: string;
  ayuda?: string;
  error?: string;
  children: React.ReactNode;
}) {
  const id = `pregunta-${campos[0]}`;
  return (
    <div
      role="group"
      data-campos={campos.join(" ")}
      aria-labelledby={id}
      aria-describedby={error ? `error-${campos[0]}` : undefined}
      className={`flex scroll-mt-24 flex-col gap-3 rounded-lg bg-surface p-5 transition-shadow ${
        error ? "ring-2 ring-danger/50" : ""
      }`}
    >
      <p id={id} className="font-bold text-ink">
        {texto}
        {ayuda && <span className="font-normal text-muted"> {ayuda}</span>}
      </p>
      {children}
      <MensajeError id={`error-${campos[0]}`} texto={error} />
    </div>
  );
}

/** Botón de opción: fila completa o chip, marcado en el rojo de la marca. */
function Opcion({
  seleccionada,
  onClick,
  multiple = false,
  children,
  className = "",
}: {
  seleccionada: boolean;
  onClick: () => void;
  multiple?: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      role={multiple ? "checkbox" : "radio"}
      aria-checked={seleccionada}
      onClick={onClick}
      className={`hover-select flex items-center gap-3 rounded-md px-4 py-3 text-left text-sm transition-[background-color,color,transform] duration-150 active:scale-[0.98] ${
        seleccionada ? "bg-blue font-bold text-ink" : "bg-surface-high text-body"
      } ${className}`}
    >
      <span
        aria-hidden
        className={`flex h-5 w-5 shrink-0 items-center justify-center border-2 transition-colors ${
          multiple ? "rounded-[5px]" : "rounded-full"
        } ${seleccionada ? "border-ink bg-ink text-blue" : "border-muted/60"}`}
      >
        {seleccionada && <Check className="h-3 w-3" strokeWidth={4} />}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

function SelectorSiNo({
  name,
  valor,
  onChange,
}: {
  name: string;
  valor: boolean | null;
  onChange: (v: boolean) => void;
}) {
  return (
    <div role="radiogroup" className="grid grid-cols-2 gap-2">
      <input type="hidden" name={name} value={valor === null ? "" : valor ? "si" : "no"} />
      {[
        { v: true, label: "Sí" },
        { v: false, label: "No" },
      ].map(({ v, label }) => (
        <button
          key={label}
          type="button"
          role="radio"
          aria-checked={valor === v}
          onClick={() => onChange(v)}
          className={`hover-select rounded-full py-3 text-sm font-extrabold uppercase tracking-wide transition-[background-color,color,transform] duration-150 active:scale-[0.97] ${
            valor === v ? "bg-blue text-ink" : "bg-surface-high text-body"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** Escala del 1 al 10 en botones; ninguno elegido hasta que el alumno toque uno. */
function SelectorEscala({
  name,
  valor,
  onChange,
  minimo,
  maximo,
}: {
  name: string;
  valor: number | null;
  onChange: (v: number) => void;
  minimo: string;
  maximo: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={valor ?? ""} />
      <div role="radiogroup" className="grid grid-cols-5 gap-2">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={valor === n}
            aria-label={String(n)}
            onClick={() => onChange(n)}
            className={`hover-select rounded-md py-2.5 font-display text-2xl leading-none transition-[background-color,color,transform] duration-150 active:scale-[0.94] ${
              valor === n ? "bg-blue text-ink" : "bg-surface-high text-body"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className={`flex justify-between ${ETIQUETA}`}>
        <span>1 · {minimo}</span>
        <span>{maximo} · 10</span>
      </div>
    </div>
  );
}

const LIMITACIONES_OPCIONES: { valor: LimitacionFisica; label: string }[] = [
  { valor: "ninguna", label: "Ninguna, me siento bien para entrenar." },
  { valor: "rigidez", label: "Rigidez o falta de movilidad." },
  { valor: "articular", label: "Problemas articulares (rodilla, hombro, etc.)." },
  { valor: "fatiga", label: "Cansancio excesivo o fatiga constante." },
];

const NIVELES_OPCIONES = [
  { valor: "principiante", titulo: "Principiante", detalle: "Nunca entrené o lo hice muy poco." },
  { valor: "intermedio", titulo: "Intermedio", detalle: "Entrené un tiempo, hice lo básico." },
  { valor: "avanzado", titulo: "Avanzado", detalle: "Entreno de forma constante hace tiempo." },
  { valor: "retomando", titulo: "Retomando", detalle: "Entrené antes, pero dejé y quiero volver." },
];

const DIAS_ACTUAL_OPCIONES = [
  { valor: "uno_dos", label: "1-2 días" },
  { valor: "tres_cuatro", label: "3-4 días" },
  { valor: "cinco_mas", label: "5 o más" },
  { valor: "no_entrena", label: "No estoy entrenando" },
];

/**
 * Cuestionario inicial en 4 pasos (lib/cuestionario.ts define cuáles y qué
 * valida cada uno). Es un solo `<form>` con un solo envío al final: los pasos
 * que no se ven siguen montados (ocultos), así ir y volver no pierde nada.
 *
 * `desdePerfil`: al guardar vuelve al perfil en vez de al entrenamiento, y
 * la barra de pasos deja saltar a cualquiera (en el primer ingreso se
 * recorren en orden).
 */
export function CuestionarioForm({ perfil, desdePerfil = false }: { perfil: PerfilAlumno | null; desdePerfil?: boolean }) {
  const [state, action, pending] = useActionState<GuardarPerfilState, FormData>(guardarPerfilAction, undefined);

  const [r, setR] = useState<RespuestasCuestionario>(() => respuestasIniciales(perfil));
  const [paso, setPaso] = useState(0);
  const [errores, setErrores] = useState<ErroresCuestionario>({});
  const [avisoAltura, setAvisoAltura] = useState<string | null>(null);
  const inicioRef = useRef<HTMLDivElement>(null);
  const ultimoEstado = useRef<GuardarPerfilState>(undefined);

  const esUltimo = paso === PASOS.length - 1;

  function cambiar<K extends keyof RespuestasCuestionario>(campo: K, valor: RespuestasCuestionario[K]) {
    setR((prev) => ({ ...prev, [campo]: valor }));
    // El error de una pregunta se va apenas se la toca: el alumno ya está
    // corrigiendo, no hace falta seguir marcándola en rojo.
    setErrores((prev) => {
      const claves = campoDeRespuesta(campo);
      if (!claves.some((c) => prev[c])) return prev;
      const siguiente = { ...prev };
      for (const c of claves) delete siguiente[c];
      return siguiente;
    });
  }

  function irAPaso(nuevo: number, enfocarCampo?: CampoCuestionario) {
    setPaso(nuevo);
    // Espera a que el paso nuevo esté visible antes de mover la pantalla.
    requestAnimationFrame(() => {
      const destino = enfocarCampo
        ? inicioRef.current?.parentElement?.querySelector<HTMLElement>(`[data-campos~="${enfocarCampo}"]`)
        : inicioRef.current;
      destino?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }

  function primerCampo(e: ErroresCuestionario): CampoCuestionario | undefined {
    return Object.keys(e)[0] as CampoCuestionario | undefined;
  }

  function siguiente() {
    const resultado = validarCuestionario(r);
    const delPaso = resultado.ok ? {} : erroresDelPaso(resultado.errores, paso);
    const campo = primerCampo(delPaso);
    if (campo) {
      setErrores(delPaso);
      irAPaso(paso, campo);
      return;
    }
    setErrores({});
    irAPaso(paso + 1);
  }

  /**
   * El envío es a mano (sin `<form action>`): con `action`, React reinicia el
   * formulario después de cada respuesta del servidor, y la lista del mes
   * —controlada— quedaba vacía en el DOM aunque en pantalla siguiera elegida.
   * Si el servidor rechazaba algo, el reintento llegaba sin fecha.
   */
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // Un Enter en un campo de los primeros pasos no envía: avanza.
    if (!esUltimo) {
      siguiente();
      return;
    }
    const resultado = validarCuestionario(r);
    if (!resultado.ok) {
      mostrarErrores(resultado.errores);
      return;
    }
    const datos = new FormData(e.currentTarget);
    startTransition(() => action(datos));
  }

  function mostrarErrores(e: ErroresCuestionario) {
    const campo = primerCampo(e);
    if (!campo) return;
    const pasoError = pasoDeCampo(campo);
    setErrores(erroresDelPaso(e, pasoError));
    irAPaso(pasoError, campo);
  }

  // Si el servidor rechaza algo (no debería, el cliente valida lo mismo),
  // se salta al paso de la primera pregunta con error.
  useEffect(() => {
    if (state === ultimoEstado.current) return;
    ultimoEstado.current = state;
    if (state?.ok === false && state.errores) mostrarErrores(state.errores);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function alSalirDeAltura() {
    const valor = leerDecimal(r.altura);
    if (valor === null || !Number.isFinite(valor)) return;
    const cm = alturaEnCm(valor);
    if (cm !== valor) {
      cambiar("altura", String(cm));
      setAvisoAltura(`La pasamos a centímetros: ${cm} cm.`);
    }
  }

  // Sin errores por pregunta (ej. sesión vencida): el mensaje va arriba del botón.
  const errorGeneral = state?.ok === false && !state.errores ? state.error : null;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {desdePerfil && <input type="hidden" name="volver" value="perfil" />}

      <div ref={inicioRef} className="flex scroll-mt-24 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[0.6875rem] font-bold uppercase tracking-[0.12em] text-blue-light">
            Paso {paso + 1} de {PASOS.length} · {PASOS[paso].eyebrow}
          </span>
        </div>
        <nav aria-label="Pasos del cuestionario" className="grid grid-cols-4 gap-1.5">
          {PASOS.map((p, i) => {
            const clase = `h-1.5 rounded-full transition-colors duration-300 ${
              i <= paso ? "bg-gradient-to-r from-blue to-blue-light" : "bg-surface-high"
            }`;
            return desdePerfil ? (
              <button
                key={p.titulo}
                type="button"
                onClick={() => {
                  setErrores({});
                  irAPaso(i);
                }}
                aria-current={i === paso ? "step" : undefined}
                aria-label={`Ir al paso ${i + 1}: ${p.titulo}`}
                className="group flex flex-col gap-1.5 py-1 text-left outline-none"
              >
                <span className={`${clase} group-hover:opacity-80 group-focus-visible:ring-2 group-focus-visible:ring-blue-light`} />
                <span className={`hidden text-[0.625rem] font-bold uppercase tracking-wide sm:block ${i === paso ? "text-ink" : "text-muted"}`}>
                  {p.titulo}
                </span>
              </button>
            ) : (
              <span key={p.titulo} aria-current={i === paso ? "step" : undefined} className={clase} />
            );
          })}
        </nav>
      </div>

      {/* Paso 1 · Sobre vos */}
      <Paso indice={0} actual={paso}>
        <Pregunta campos={["nacimiento"]} texto="¿Cuál es tu fecha de nacimiento?" error={errores.nacimiento}>
          {/* Tres campos y no un `<input type="date">`: en el celular el
              calendario nativo arranca en hoy y hay que retroceder décadas para
              una fecha que la persona ya sabe de memoria. El mes va como lista
              porque es lo único ambiguo (14/11 contra 11/14). */}
          <div className="flex gap-3">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className={ETIQUETA}>Día</span>
              <input
                type="text"
                inputMode="numeric"
                name="nacimientoDia"
                autoComplete="bday-day"
                maxLength={2}
                placeholder="14"
                value={r.nacimientoDia}
                onChange={(e) => cambiar("nacimientoDia", e.target.value.replace(/\D/g, ""))}
                className={`${CAMPO_CLASE} ${ALTO_CAMPO_FECHA}`}
              />
            </label>
            {/* El mes pesa más porque tiene que entrar "Septiembre". */}
            <label className="flex min-w-0 flex-[1.5] flex-col gap-1.5">
              <span className={ETIQUETA}>Mes</span>
              <select
                name="nacimientoMes"
                autoComplete="bday-month"
                value={r.nacimientoMes}
                onChange={(e) => cambiar("nacimientoMes", e.target.value)}
                className={`${CAMPO_CLASE} ${ALTO_CAMPO_FECHA} ${r.nacimientoMes ? "" : "text-muted"}`}
              >
                <option value="">Elegí…</option>
                {MESES.map((nombre, i) => (
                  <option key={nombre} value={i + 1}>
                    {nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className={ETIQUETA}>Año</span>
              <input
                type="text"
                inputMode="numeric"
                name="nacimientoAnio"
                autoComplete="bday-year"
                maxLength={4}
                placeholder="1990"
                value={r.nacimientoAnio}
                onChange={(e) => cambiar("nacimientoAnio", e.target.value.replace(/\D/g, ""))}
                className={`${CAMPO_CLASE} ${ALTO_CAMPO_FECHA}`}
              />
            </label>
          </div>
        </Pregunta>

        <Pregunta campos={["peso", "altura"]} texto="¿Cuál es tu peso y tu altura?" error={errores.peso ?? errores.altura}>
          <div className="flex gap-3">
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className={ETIQUETA}>Peso (kg)</span>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                name="peso"
                value={r.peso}
                onChange={(e) => cambiar("peso", normalizarDecimal(e.target.value))}
                className={CAMPO_CLASE}
              />
            </label>
            <label className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className={ETIQUETA}>Altura (cm)</span>
              <input
                type="text"
                inputMode="decimal"
                autoComplete="off"
                name="altura"
                value={r.altura}
                onChange={(e) => {
                  setAvisoAltura(null);
                  cambiar("altura", normalizarDecimal(e.target.value));
                }}
                onBlur={alSalirDeAltura}
                className={CAMPO_CLASE}
              />
            </label>
          </div>
          {avisoAltura && <p className="text-xs text-blue-light">{avisoAltura}</p>}
        </Pregunta>
      </Paso>

      {/* Paso 2 · Tu salud */}
      <Paso indice={1} actual={paso}>
        <Pregunta
          campos={["condicionMedica", "condicionMedicaDetalle"]}
          texto="¿Tenés alguna enfermedad o condición médica diagnosticada?"
          error={errores.condicionMedica ?? errores.condicionMedicaDetalle}
        >
          <SelectorSiNo
            name="condicionMedica"
            valor={r.condicionMedica}
            onChange={(v) => cambiar("condicionMedica", v)}
          />
          <textarea
            name="condicionMedicaDetalle"
            value={r.condicionMedicaDetalle}
            onChange={(e) => cambiar("condicionMedicaDetalle", e.target.value)}
            placeholder="¿Cuál?"
            rows={2}
            hidden={r.condicionMedica !== true}
            className={CAMPO_CLASE}
          />
        </Pregunta>

        <Pregunta
          campos={["lesion", "lesionDetalle"]}
          texto="¿Tuviste alguna lesión?"
          error={errores.lesion ?? errores.lesionDetalle}
        >
          <SelectorSiNo name="lesion" valor={r.lesion} onChange={(v) => cambiar("lesion", v)} />
          <textarea
            name="lesionDetalle"
            value={r.lesionDetalle}
            onChange={(e) => cambiar("lesionDetalle", e.target.value)}
            placeholder="¿Cuál y hace cuánto?"
            rows={2}
            hidden={r.lesion !== true}
            className={CAMPO_CLASE}
          />
        </Pregunta>

        <Pregunta
          campos={["limitaciones"]}
          texto="¿Sentís alguna limitación física que te impida entrenar con normalidad?"
          ayuda="Podés elegir varias."
          error={errores.limitaciones}
        >
          <div className="flex flex-col gap-2">
            {r.limitaciones.map((v) => (
              <input key={v} type="hidden" name="limitaciones" value={v} />
            ))}
            {LIMITACIONES_OPCIONES.map((o) => (
              <Opcion
                key={o.valor}
                multiple
                seleccionada={r.limitaciones.includes(o.valor)}
                onClick={() => cambiar("limitaciones", alternarLimitacion(r.limitaciones, o.valor))}
              >
                {o.label}
              </Opcion>
            ))}
          </div>
          <input
            type="text"
            name="limitacionFisicaOtro"
            value={r.limitacionFisicaOtro}
            onChange={(e) => cambiar("limitacionFisicaOtro", e.target.value)}
            placeholder="Otra limitación (opcional)"
            className={CAMPO_CLASE}
          />
        </Pregunta>
      </Paso>

      {/* Paso 3 · Cómo entrenás */}
      <Paso indice={2} actual={paso}>
        <Pregunta campos={["nivelEntrenamiento"]} texto="¿Cuál es tu nivel de entrenamiento?" error={errores.nivelEntrenamiento}>
          <input type="hidden" name="nivelEntrenamiento" value={r.nivelEntrenamiento} />
          <div role="radiogroup" className="grid gap-2 sm:grid-cols-2">
            {NIVELES_OPCIONES.map((o) => (
              <Opcion
                key={o.valor}
                seleccionada={r.nivelEntrenamiento === o.valor}
                onClick={() => cambiar("nivelEntrenamiento", o.valor)}
              >
                <span className="block font-bold">{o.titulo}</span>
                <span className={`block text-xs ${r.nivelEntrenamiento === o.valor ? "text-ink/85" : "text-muted"}`}>
                  {o.detalle}
                </span>
              </Opcion>
            ))}
          </div>
        </Pregunta>

        <Pregunta
          campos={["diasEntrenamientoActual"]}
          texto="¿Cuántos días por semana entrenás actualmente?"
          error={errores.diasEntrenamientoActual}
        >
          <input type="hidden" name="diasEntrenamientoActual" value={r.diasEntrenamientoActual} />
          <div role="radiogroup" className="grid grid-cols-2 gap-2">
            {DIAS_ACTUAL_OPCIONES.map((o) => (
              <Opcion
                key={o.valor}
                seleccionada={r.diasEntrenamientoActual === o.valor}
                onClick={() => cambiar("diasEntrenamientoActual", o.valor)}
              >
                {o.label}
              </Opcion>
            ))}
          </div>
        </Pregunta>

        <Pregunta campos={["estadoFisico"]} texto="¿Cómo evaluás tu estado físico?" error={errores.estadoFisico}>
          <SelectorEscala
            name="estadoFisico"
            valor={r.estadoFisico}
            onChange={(v) => cambiar("estadoFisico", v)}
            minimo="Muy bajo"
            maximo="Excelente"
          />
        </Pregunta>

        <Pregunta campos={["calidadSueno"]} texto="¿Cómo evaluás tu calidad de sueño promedio?" error={errores.calidadSueno}>
          <SelectorEscala
            name="calidadSueno"
            valor={r.calidadSueno}
            onChange={(v) => cambiar("calidadSueno", v)}
            minimo="Muy mala"
            maximo="Excelente"
          />
        </Pregunta>

        <Pregunta
          campos={["nivelEnergia"]}
          texto="¿Cómo evaluás tu nivel de energía en el día a día actualmente?"
          error={errores.nivelEnergia}
        >
          <SelectorEscala
            name="nivelEnergia"
            valor={r.nivelEnergia}
            onChange={(v) => cambiar("nivelEnergia", v)}
            minimo="Muy bajo"
            maximo="Excelente"
          />
        </Pregunta>
      </Paso>

      {/* Paso 4 · Qué buscás */}
      <Paso indice={3} actual={paso}>
        <Pregunta
          campos={["objetivos"]}
          texto="¿Cuáles son tus principales objetivos o qué buscás mejorar al comenzar este plan?"
          error={errores.objetivos}
        >
          <textarea
            name="objetivos"
            value={r.objetivos}
            onChange={(e) => cambiar("objetivos", e.target.value)}
            rows={3}
            className={CAMPO_CLASE}
          />
        </Pregunta>

        <Pregunta
          campos={["diasDeseados", "horasDeseadas"]}
          texto="¿Cuántos días y cuántas horas por semana te gustaría entrenar conmigo?"
          error={errores.diasDeseados ?? errores.horasDeseadas}
        >
          <div className="flex flex-col gap-1.5">
            <span className={ETIQUETA}>Días por semana</span>
            <input type="hidden" name="diasDeseados" value={r.diasDeseados} />
            <div role="radiogroup" className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 7 }, (_, i) => String(i + 1)).map((n) => (
                <button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={r.diasDeseados === n}
                  onClick={() => cambiar("diasDeseados", n)}
                  className={`hover-select rounded-md py-2.5 font-display text-2xl leading-none transition-[background-color,color,transform] duration-150 active:scale-[0.94] ${
                    r.diasDeseados === n ? "bg-blue text-ink" : "bg-surface-high text-body"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className={ETIQUETA}>Horas por semana</span>
            <input
              type="text"
              inputMode="decimal"
              autoComplete="off"
              name="horasDeseadas"
              value={r.horasDeseadas}
              onChange={(e) => cambiar("horasDeseadas", normalizarDecimal(e.target.value))}
              className={CAMPO_CLASE}
            />
          </label>
        </Pregunta>

        <div role="group" aria-labelledby="pregunta-comentarios" className="flex flex-col gap-3 rounded-lg bg-surface p-5">
          <p id="pregunta-comentarios" className="font-bold text-ink">
            ¿Querés contarme algo más que creas importante para tu plan?
            <span className="font-normal text-muted"> Opcional.</span>
          </p>
          <textarea
            name="comentariosAdicionales"
            value={r.comentariosAdicionales}
            onChange={(e) => cambiar("comentariosAdicionales", e.target.value)}
            rows={3}
            className={CAMPO_CLASE}
          />
        </div>
      </Paso>

      {errorGeneral && (
        <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {errorGeneral}
        </div>
      )}

      <div className="flex gap-3">
        {paso > 0 && (
          <button
            type="button"
            onClick={() => {
              setErrores({});
              irAPaso(paso - 1);
            }}
            aria-label="Paso anterior"
            className="hover-select flex shrink-0 items-center justify-center rounded-full bg-surface-high px-5 text-body transition-transform active:scale-[0.96]"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        {esUltimo ? (
          <button
            type="submit"
            disabled={pending}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-3.5 font-extrabold text-ink transition-[transform,box-shadow,opacity] duration-200 disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5 enabled:active:translate-y-0 enabled:active:scale-[0.98]"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Guardar respuestas
          </button>
        ) : (
          <button
            type="button"
            onClick={siguiente}
            className="flex flex-1 items-center justify-center gap-2 rounded-full bg-blue py-3.5 font-extrabold text-ink transition-[transform,box-shadow] duration-200 glow-blue hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
          >
            Siguiente
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
    </form>
  );
}

/**
 * Un paso del cuestionario. Los que no se ven quedan montados con `hidden`:
 * sus campos siguen en el form (se envían al final) y conservan lo cargado.
 */
function Paso({ indice, actual, children }: { indice: number; actual: number; children: React.ReactNode }) {
  const visible = indice === actual;
  const { titulo, bajada } = PASOS[indice];
  return (
    <section hidden={!visible} aria-labelledby={`paso-${indice}`} className={visible ? "inicio-entrar" : undefined}>
      <div className="flex flex-col gap-4">
        <header className="flex flex-col gap-1">
          <h2 id={`paso-${indice}`} className="font-display text-4xl uppercase leading-[0.95] tracking-tight text-ink">
            {titulo}
          </h2>
          <p className="text-sm text-body">{bajada}</p>
        </header>
        {children}
      </div>
    </section>
  );
}

/** Qué errores borra tocar una respuesta (peso y altura comparten pregunta, etc.). */
function campoDeRespuesta(campo: keyof RespuestasCuestionario): CampoCuestionario[] {
  switch (campo) {
    case "nacimientoDia":
    case "nacimientoMes":
    case "nacimientoAnio":
      return ["nacimiento"];
    case "condicionMedica":
    case "condicionMedicaDetalle":
      return ["condicionMedica", "condicionMedicaDetalle"];
    case "lesion":
    case "lesionDetalle":
      return ["lesion", "lesionDetalle"];
    case "limitacionFisicaOtro":
    case "comentariosAdicionales":
      return [];
    default:
      return [campo];
  }
}
