"use client";

import { useState, useTransition } from "react";
import { AnimatePresence } from "framer-motion";
import { AlertCircle, Lightbulb, Loader2, Plus, Trash2 } from "lucide-react";
import { HojaInferior } from "@/components/HojaInferior";
import { SuccessToast } from "@/components/SuccessToast";
import { enviarSugerenciaAction } from "./actions";

const CAMPO =
  "hover-field-verde w-full rounded-md bg-surface px-3 py-2.5 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-verde-light";

/**
 * Botón discreto al fondo de una lista de recetas ("¿No encontrás lo que
 * buscás?") que abre un sheet chico para sugerirle una receta al profe:
 * nombre + ingredientes son obligatorios, la preparación es opcional. El
 * profe la revisa desde /admin/nutricion/sugerencias y, si le parece, la
 * carga como receta real — acá no se piden categorías, objetivos ni
 * imagen, eso lo decide él recién al formalizarla.
 */
export function SugerirReceta() {
  const [abierto, setAbierto] = useState(false);
  const [nombre, setNombre] = useState("");
  const [ingredientes, setIngredientes] = useState([""]);
  const [pasos, setPasos] = useState([""]);
  const [error, setError] = useState<string | null>(null);
  const [enviando, empezarEnvio] = useTransition();
  const [toast, setToast] = useState(false);

  function enviar(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    empezarEnvio(async () => {
      const resultado = await enviarSugerenciaAction(nombre, ingredientes, pasos);
      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }
      setNombre("");
      setIngredientes([""]);
      setPasos([""]);
      setAbierto(false);
      setToast(true);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="mx-auto flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-bold text-muted transition-colors hover:text-verde-light"
      >
        <Lightbulb className="h-3.5 w-3.5" />
        ¿No encontrás tu receta? Sugerila
      </button>

      <HojaInferior abierto={abierto} etiqueta="Sugerir una receta" onCerrar={() => setAbierto(false)}>
        <form onSubmit={enviar} className="flex flex-col gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-verde-light">Nutrición</p>
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">
              Sugerir una receta
            </h2>
            <p className="mt-2 text-sm text-body">
              Contanos el nombre y los ingredientes. La preparación es opcional. Si al profe le gusta, la suma a la
              biblioteca para todos.
            </p>
          </div>

          {error && (
            <div role="alert" className="flex items-center gap-2 rounded-md border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-danger">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          <label className="flex flex-col gap-1.5 text-xs font-bold uppercase tracking-wide text-muted">
            Nombre de la receta
            <input
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Tortitas de avena y manzana"
              maxLength={120}
              required
              className={CAMPO}
            />
          </label>

          <ListaSimple
            titulo="Ingredientes"
            items={ingredientes}
            onChange={setIngredientes}
            placeholder="Ej. 2 huevos"
            agregar="Agregar ingrediente"
          />

          <ListaSimple
            titulo="Preparación (opcional)"
            items={pasos}
            onChange={setPasos}
            placeholder="Describí un paso"
            agregar="Agregar paso"
            multilinea
          />

          <button
            type="submit"
            disabled={enviando}
            className="glow-verde mt-1 flex min-h-12 items-center justify-center gap-2 rounded-full bg-verde text-sm font-bold text-ink transition-transform hover:-translate-y-0.5 disabled:pointer-events-none disabled:opacity-60"
          >
            {enviando ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {enviando ? "Enviando…" : "Enviarle la sugerencia al profe"}
          </button>
        </form>
      </HojaInferior>

      <AnimatePresence>
        {toast && (
          <SuccessToast
            titulo="¡Gracias!"
            descripcion="Le llegó tu sugerencia al profe."
            onClose={() => setToast(false)}
          />
        )}
      </AnimatePresence>
    </>
  );
}

function ListaSimple({
  titulo,
  items,
  onChange,
  placeholder,
  agregar,
  multilinea = false,
}: {
  titulo: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
  agregar: string;
  multilinea?: boolean;
}) {
  function actualizar(indice: number, valor: string) {
    onChange(items.map((item, i) => (i === indice ? valor : item)));
  }
  function eliminar(indice: number) {
    onChange(items.length === 1 ? [""] : items.filter((_, i) => i !== indice));
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-bold uppercase tracking-wide text-muted">{titulo}</span>
      {items.map((item, indice) => (
        <div key={indice} className="flex items-center gap-2">
          {multilinea ? (
            <textarea
              value={item}
              onChange={(e) => actualizar(indice, e.target.value)}
              placeholder={placeholder}
              aria-label={`${placeholder} ${indice + 1}`}
              rows={2}
              className={`${CAMPO} resize-y normal-case tracking-normal`}
            />
          ) : (
            <input
              value={item}
              onChange={(e) => actualizar(indice, e.target.value)}
              placeholder={placeholder}
              aria-label={`${placeholder} ${indice + 1}`}
              className={`${CAMPO} normal-case tracking-normal`}
            />
          )}
          <button
            type="button"
            onClick={() => eliminar(indice)}
            aria-label="Quitar"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-muted transition-colors hover:bg-surface hover:text-danger"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button
        type="button"
        onClick={() => onChange([...items, ""])}
        className="mt-0.5 flex w-fit items-center gap-1.5 text-xs font-bold text-verde-light transition-colors hover:text-ink"
      >
        <Plus className="h-3.5 w-3.5" />
        {agregar}
      </button>
    </div>
  );
}
