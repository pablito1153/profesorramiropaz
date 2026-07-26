"use client";

import { useActionState, useState } from "react";
import { AlertCircle, Loader2, Save } from "lucide-react";
import type { PerfilAlumno } from "@/lib/perfil-alumno";
import { guardarPerfilAction, type GuardarPerfilState } from "./actions";

type ColorOpcion = "verde" | "amarillo" | "azul" | "rojo";

// Ojo: el "blue" de la marca (--color-blue en globals.css) es en realidad
// un rojo (#c91725), así que para el "azul" de este semáforo de 4 colores
// usamos el sky de Tailwind (no tocado por el theme custom de la app), no
// bg-blue/text-blue-light — si no, "azul" terminaba viéndose rojo.
const FONDO_SELECCIONADO: Record<ColorOpcion, string> = {
  verde: "bg-emerald-500 text-night",
  amarillo: "bg-amber-500 text-night",
  azul: "bg-sky-500 text-night",
  rojo: "bg-danger text-night",
};

const FONDO_TENUE: Record<ColorOpcion, string> = {
  verde: "bg-emerald-500/10",
  amarillo: "bg-amber-500/10",
  azul: "bg-sky-500/10",
  rojo: "bg-danger/10",
};

const PUNTO: Record<ColorOpcion, string> = {
  verde: "bg-emerald-500",
  amarillo: "bg-amber-500",
  azul: "bg-sky-500",
  rojo: "bg-danger",
};

function Pregunta({
  numero,
  texto,
  children,
}: {
  numero: number;
  texto: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-lg bg-surface p-5">
      <p className="flex items-start gap-2 font-bold text-ink">
        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-high text-xs text-blue-light">
          {numero}
        </span>
        {texto}
      </p>
      {children}
    </div>
  );
}

const CAMPO_CLASE =
  "hover-field rounded-md bg-surface-high px-4 py-3 text-base text-ink outline-none transition-shadow focus:ring-2 focus:ring-blue-light";

function SelectorColor<T extends string>({
  name,
  valor,
  onChange,
  opciones,
}: {
  name: string;
  valor: T | "";
  onChange: (v: T) => void;
  opciones: { valor: T; label: string; color: ColorOpcion }[];
}) {
  return (
    <div className="flex flex-col gap-2">
      <input type="hidden" name={name} value={valor} />
      {opciones.map((o) => {
        const seleccionado = valor === o.valor;
        return (
          <button
            key={o.valor}
            type="button"
            aria-pressed={seleccionado}
            onClick={() => onChange(o.valor)}
            className={`hover-select flex items-center gap-2.5 rounded-md px-4 py-3 text-left text-sm transition-colors ${
              seleccionado ? `${FONDO_SELECCIONADO[o.color]} font-bold` : `${FONDO_TENUE[o.color]} text-body`
            }`}
          >
            <span className={`h-3 w-3 shrink-0 rounded-full ${PUNTO[o.color]}`} />
            {o.label}
          </button>
        );
      })}
    </div>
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
    <div className="flex gap-2">
      <input type="hidden" name={name} value={valor === null ? "" : valor ? "si" : "no"} />
      <button
        type="button"
        aria-pressed={valor === true}
        onClick={() => onChange(true)}
        className={`hover-select flex-1 rounded-md px-4 py-2.5 text-sm font-bold transition-colors ${
          valor === true ? "bg-blue text-ink" : "bg-surface-high text-body"
        }`}
      >
        Sí
      </button>
      <button
        type="button"
        aria-pressed={valor === false}
        onClick={() => onChange(false)}
        className={`hover-select flex-1 rounded-md px-4 py-2.5 text-sm font-bold transition-colors ${
          valor === false ? "bg-blue text-ink" : "bg-surface-high text-body"
        }`}
      >
        No
      </button>
    </div>
  );
}

function SelectorSlider({
  name,
  valor,
  onChange,
}: {
  name: string;
  valor: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-muted">
        <span>1</span>
        <span className="text-lg text-blue-light">{valor}</span>
        <span>10</span>
      </div>
      <input
        type="range"
        min={1}
        max={10}
        step={1}
        name={name}
        value={valor}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-blue-light"
      />
    </div>
  );
}

export function CuestionarioForm({ perfil }: { perfil: PerfilAlumno | null }) {
  const [state, action, pending] = useActionState<GuardarPerfilState, FormData>(
    guardarPerfilAction,
    undefined,
  );

  const [fechaNacimiento, setFechaNacimiento] = useState(perfil?.fechaNacimiento ?? "");
  const [peso, setPeso] = useState(perfil ? String(perfil.peso) : "");
  const [altura, setAltura] = useState(perfil ? String(perfil.altura) : "");

  const [condicionMedica, setCondicionMedica] = useState<boolean | null>(perfil?.condicionMedica ?? null);
  const [condicionMedicaDetalle, setCondicionMedicaDetalle] = useState(perfil?.condicionMedicaDetalle ?? "");

  const [lesion, setLesion] = useState<boolean | null>(perfil?.lesion ?? null);
  const [lesionDetalle, setLesionDetalle] = useState(perfil?.lesionDetalle ?? "");

  const [limitacionFisica, setLimitacionFisica] = useState(perfil?.limitacionFisica ?? "");
  const [limitacionFisicaOtro, setLimitacionFisicaOtro] = useState(perfil?.limitacionFisicaOtro ?? "");

  const [nivelEntrenamiento, setNivelEntrenamiento] = useState(perfil?.nivelEntrenamiento ?? "");
  const [diasEntrenamientoActual, setDiasEntrenamientoActual] = useState(perfil?.diasEntrenamientoActual ?? "");

  const [estadoFisico, setEstadoFisico] = useState(perfil?.estadoFisico ?? 5);
  const [calidadSueno, setCalidadSueno] = useState(perfil?.calidadSueno ?? 5);
  const [nivelEnergia, setNivelEnergia] = useState(perfil?.nivelEnergia ?? 5);

  const [objetivos, setObjetivos] = useState(perfil?.objetivos ?? "");
  const [diasDeseados, setDiasDeseados] = useState(perfil ? String(perfil.diasDeseados) : "");
  const [horasDeseadas, setHorasDeseadas] = useState(perfil ? String(perfil.horasDeseadas) : "");
  const [comentariosAdicionales, setComentariosAdicionales] = useState(perfil?.comentariosAdicionales ?? "");

  return (
    <form action={action} className="flex flex-col gap-4">
      <Pregunta numero={1} texto="¿Cuál es tu fecha de nacimiento?">
        <input
          type="date"
          name="fechaNacimiento"
          required
          value={fechaNacimiento}
          onChange={(e) => setFechaNacimiento(e.target.value)}
          className={CAMPO_CLASE}
        />
      </Pregunta>

      <Pregunta numero={2} texto="¿Cuál es tu peso y tu altura?">
        <div className="flex gap-3">
          <label className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Peso (kg)</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="1"
              name="peso"
              required
              value={peso}
              onChange={(e) => setPeso(e.target.value)}
              className={`${CAMPO_CLASE} w-full min-w-0`}
            />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Altura (cm)</span>
            <input
              type="number"
              inputMode="numeric"
              step="1"
              min="1"
              name="altura"
              required
              value={altura}
              onChange={(e) => setAltura(e.target.value)}
              className={`${CAMPO_CLASE} w-full min-w-0`}
            />
          </label>
        </div>
      </Pregunta>

      <Pregunta numero={3} texto="¿Tenés alguna enfermedad o condición médica diagnosticada?">
        <SelectorSiNo name="condicionMedica" valor={condicionMedica} onChange={setCondicionMedica} />
        <textarea
          name="condicionMedicaDetalle"
          value={condicionMedicaDetalle}
          onChange={(e) => setCondicionMedicaDetalle(e.target.value)}
          placeholder="¿Cuál?"
          rows={2}
          hidden={condicionMedica !== true}
          className={CAMPO_CLASE}
        />
      </Pregunta>

      <Pregunta numero={4} texto="¿Tuviste alguna lesión?">
        <SelectorSiNo name="lesion" valor={lesion} onChange={setLesion} />
        <textarea
          name="lesionDetalle"
          value={lesionDetalle}
          onChange={(e) => setLesionDetalle(e.target.value)}
          placeholder="¿Cuál y hace cuánto?"
          rows={2}
          hidden={lesion !== true}
          className={CAMPO_CLASE}
        />
      </Pregunta>

      <Pregunta numero={5} texto="¿Sentís alguna limitación física que te impida entrenar con normalidad?">
        <SelectorColor
          name="limitacionFisica"
          valor={limitacionFisica}
          onChange={setLimitacionFisica}
          opciones={[
            { valor: "ninguna", label: "Ninguna, me siento bien para entrenar.", color: "verde" },
            { valor: "rigidez", label: "Rigidez o falta de movilidad.", color: "amarillo" },
            { valor: "articular", label: "Problemas articulares (rodilla, hombro, etc.).", color: "azul" },
            { valor: "fatiga", label: "Cansancio excesivo o fatiga constante.", color: "rojo" },
          ]}
        />
        <input
          type="text"
          name="limitacionFisicaOtro"
          value={limitacionFisicaOtro}
          onChange={(e) => setLimitacionFisicaOtro(e.target.value)}
          placeholder="Otro (opcional)"
          className={CAMPO_CLASE}
        />
      </Pregunta>

      <Pregunta numero={6} texto="¿Cuál es tu nivel de entrenamiento?">
        <SelectorColor
          name="nivelEntrenamiento"
          valor={nivelEntrenamiento}
          onChange={setNivelEntrenamiento}
          opciones={[
            { valor: "principiante", label: "Principiante — Nunca entrené o lo hice muy poco.", color: "verde" },
            { valor: "intermedio", label: "Intermedio — Entrené un tiempo, hice lo básico.", color: "amarillo" },
            { valor: "avanzado", label: "Avanzado — Entreno de forma constante hace tiempo.", color: "azul" },
            { valor: "retomando", label: "Retomando — Entrené antes, pero dejé y quiero volver.", color: "rojo" },
          ]}
        />
      </Pregunta>

      <Pregunta numero={7} texto="¿Cuántos días por semana entrenás actualmente?">
        <SelectorColor
          name="diasEntrenamientoActual"
          valor={diasEntrenamientoActual}
          onChange={setDiasEntrenamientoActual}
          opciones={[
            { valor: "uno_dos", label: "1-2 días por semana.", color: "verde" },
            { valor: "tres_cuatro", label: "3-4 días por semana.", color: "amarillo" },
            { valor: "cinco_mas", label: "5 o más días por semana.", color: "azul" },
            { valor: "no_entrena", label: "No estoy entrenando.", color: "rojo" },
          ]}
        />
      </Pregunta>

      <Pregunta numero={8} texto="¿Cómo evaluás tu estado físico?">
        <SelectorSlider name="estadoFisico" valor={estadoFisico} onChange={setEstadoFisico} />
      </Pregunta>

      <Pregunta numero={9} texto="¿Cómo evaluás tu calidad de sueño promedio?">
        <SelectorSlider name="calidadSueno" valor={calidadSueno} onChange={setCalidadSueno} />
      </Pregunta>

      <Pregunta numero={10} texto="¿Cómo evaluás tu nivel de energía en el día a día actualmente?">
        <SelectorSlider name="nivelEnergia" valor={nivelEnergia} onChange={setNivelEnergia} />
      </Pregunta>

      <Pregunta numero={11} texto="¿Cuáles son tus principales objetivos o qué buscás mejorar al comenzar este plan?">
        <textarea
          name="objetivos"
          required
          value={objetivos}
          onChange={(e) => setObjetivos(e.target.value)}
          rows={3}
          className={CAMPO_CLASE}
        />
      </Pregunta>

      <Pregunta numero={12} texto="¿Cuántos días y cuántas horas por semana te gustaría entrenar conmigo?">
        <div className="flex gap-3">
          <label className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Días por semana</span>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="7"
              name="diasDeseados"
              required
              value={diasDeseados}
              onChange={(e) => setDiasDeseados(e.target.value)}
              className={`${CAMPO_CLASE} w-full min-w-0`}
            />
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-muted">Horas por semana</span>
            <input
              type="number"
              inputMode="decimal"
              min="0"
              max="20"
              step="any"
              name="horasDeseadas"
              required
              value={horasDeseadas}
              onChange={(e) => setHorasDeseadas(e.target.value)}
              className={`${CAMPO_CLASE} w-full min-w-0`}
            />
          </label>
        </div>
      </Pregunta>

      <Pregunta numero={13} texto="¿Querés contarme algo más que creas importante para tu plan?">
        <textarea
          name="comentariosAdicionales"
          value={comentariosAdicionales}
          onChange={(e) => setComentariosAdicionales(e.target.value)}
          placeholder="Opcional"
          rows={3}
          className={CAMPO_CLASE}
        />
      </Pregunta>

      {state?.ok === false && (
        <div className="flex items-center gap-3 rounded-lg bg-surface-high p-4 text-sm text-danger">
          <AlertCircle className="h-5 w-5 shrink-0" />
          {state.error}
        </div>
      )}

      <button
        type="submit"
        disabled={pending}
        className="flex items-center justify-center gap-2 rounded-full bg-blue py-3 font-extrabold text-ink transition-all disabled:cursor-not-allowed disabled:opacity-70 enabled:glow-blue enabled:hover:-translate-y-0.5"
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        Guardar
      </button>
    </form>
  );
}
