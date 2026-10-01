"use client";

import { useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import { LARGO_MAXIMO_TEXTO_LIBRE, validarTextoLibre } from "@/lib/comida-libre";

/**
 * Campo para anotar una comida que no es una receta de la app ("Milanesas con
 * ensalada"). Vive dentro de la hoja del selector: se muestra en lugar de la
 * lista de recetas y se vuelve a ella con "Elegir una receta". Se monta de
 * nuevo cada vez que se abre (lo desmonta la hoja al cerrarse), así que arranca
 * siempre con el texto que le llega en `textoInicial` y no arrastra borradores.
 */
export function FormularioComidaLibre({
  textoInicial,
  guardando,
  onGuardar,
  onVolver,
}: {
  /** El texto actual al editar una comida libre; vacío al agregar una nueva. */
  textoInicial: string;
  guardando: boolean;
  onGuardar: (texto: string) => void;
  onVolver: () => void;
}) {
  const [texto, setTexto] = useState(textoInicial);
  const validado = validarTextoLibre(texto);

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (validado.ok && !guardando) onGuardar(validado.texto);
      }}
    >
      <div className="flex flex-col gap-1.5">
        <label htmlFor="comida-libre" className="text-sm font-bold text-ink">
          ¿Qué comiste?
        </label>
        <input
          id="comida-libre"
          type="text"
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          maxLength={LARGO_MAXIMO_TEXTO_LIBRE}
          placeholder="Ej: Milanesas con ensalada"
          autoComplete="off"
          enterKeyHint="done"
          className="hover-field-verde w-full rounded-lg bg-surface px-3.5 py-3 text-sm text-ink outline-none placeholder:text-muted focus:ring-2 focus:ring-verde-light"
        />
        <p className="text-right text-[0.6875rem] text-muted" aria-live="polite">
          {texto.length}/{LARGO_MAXIMO_TEXTO_LIBRE}
        </p>
      </div>

      <button
        type="submit"
        disabled={!validado.ok || guardando}
        className="glow-verde flex items-center justify-center gap-2 rounded-xl bg-verde py-3.5 text-sm font-bold text-ink outline-none transition-colors hover:bg-verde/85 focus-visible:ring-2 focus-visible:ring-verde-light disabled:opacity-50"
      >
        {guardando && <Loader2 className="h-4 w-4 animate-spin" />}
        Guardar
      </button>

      <button
        type="button"
        onClick={onVolver}
        disabled={guardando}
        className="flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-bold text-verde-light outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-verde-light disabled:opacity-50"
      >
        <ArrowLeft className="h-4 w-4" />
        Elegir una receta
      </button>
    </form>
  );
}
