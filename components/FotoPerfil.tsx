"use client";

import { useRef, useState, useTransition } from "react";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { inicialesNombre, LADO_FOTO_PERFIL } from "@/lib/fotos-perfil";
import { fotoCuadrada } from "@/lib/media-client";
import { useConfirm } from "@/components/useConfirm";

/**
 * La cara de alguien: su foto en un círculo o, si no tiene, sus iniciales.
 * `<img>` común a propósito: la foto ya se guarda chica (320 px) y pasarla por
 * el optimizador de imágenes gastaría una transformación por link firmado.
 */
export function Avatar({
  url,
  nombre,
  className = "h-9 w-9 text-xs",
  claseIniciales = "bg-blue-light/15 text-blue-light",
}: {
  url: string | null;
  nombre: string;
  /** Tamaño y tamaño de letra. */
  className?: string;
  /** Colores del círculo de iniciales. */
  claseIniciales?: string;
}) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        aria-hidden="true"
        width={LADO_FOTO_PERFIL}
        height={LADO_FOTO_PERFIL}
        loading="lazy"
        decoding="async"
        className={`shrink-0 rounded-full bg-surface-high object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full font-extrabold ${claseIniciales} ${className}`}
    >
      {inicialesNombre(nombre)}
    </span>
  );
}

type Resultado = { ok: true; url: string | null } | { ok: false; error: string };

/**
 * El avatar con lo necesario para cambiarlo: tocarlo abre la galería o la
 * cámara, la foto se recorta cuadrada y se achica en el navegador, y se sube.
 * Se usa en el Perfil del alumno y en el menú del admin.
 */
export function EditorFotoPerfil({
  urlInicial,
  nombre,
  subir,
  quitar,
  className = "h-16 w-16 text-xl",
  claseIniciales,
  compacto = false,
}: {
  urlInicial: string | null;
  nombre: string;
  subir: (formData: FormData) => Promise<Resultado>;
  quitar: () => Promise<Resultado>;
  className?: string;
  claseIniciales?: string;
  /** Sin los botones de texto: sólo el avatar con la camarita (para el menú). */
  compacto?: boolean;
}) {
  const [url, setUrl] = useState(urlInicial);
  // Si la foto cambia desde otro lado (el menú del celular y el de escritorio
  // son dos editores; al guardar se revalida), éste se pone al día.
  // Ajustado durante el render, mismo patrón que el resto de la app.
  const [urlPrevia, setUrlPrevia] = useState(urlInicial);
  if (urlInicial !== urlPrevia) {
    setUrlPrevia(urlInicial);
    setUrl(urlInicial);
  }
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const { confirm, dialog } = useConfirm();

  function elegir(archivo: File | undefined) {
    if (!archivo) return;
    setError(null);
    startTransition(async () => {
      try {
        const imagen = await fotoCuadrada(archivo, LADO_FOTO_PERFIL);
        const formData = new FormData();
        formData.set("imagen", imagen);
        const res = await subir(formData);
        if (res.ok) setUrl(res.url);
        else setError(res.error);
      } catch {
        setError("No pudimos leer esa imagen. Probá con otra.");
      } finally {
        if (input.current) input.current.value = "";
      }
    });
  }

  async function sacar() {
    const ok = await confirm({
      title: "¿Quitar tu foto?",
      description: "Vas a volver a aparecer con tus iniciales.",
      confirmLabel: "Quitar",
    });
    if (!ok) return;
    setError(null);
    startTransition(async () => {
      const res = await quitar();
      if (res.ok) setUrl(null);
      else setError(res.error);
    });
  }

  return (
    <div className={`flex flex-col items-center gap-2 ${compacto ? "" : "lg:items-start"}`}>
      {dialog}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => elegir(e.target.files?.[0])}
      />
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={pending}
        aria-label={url ? "Cambiar foto de perfil" : "Poner foto de perfil"}
        title={url ? "Cambiar foto" : "Poner foto"}
        className="group relative rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-light"
      >
        <Avatar url={url} nombre={nombre} className={className} claseIniciales={claseIniciales} />
        <span className="absolute -bottom-0.5 -right-0.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-surface bg-blue text-ink transition-transform group-hover:scale-110">
          {pending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Camera className="h-3 w-3" />}
        </span>
      </button>
      {!compacto && (
        <div className="flex items-center gap-3 text-xs font-bold">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={pending}
            className="text-blue-light hover:underline disabled:opacity-60"
          >
            {url ? "Cambiar foto" : "Poner foto"}
          </button>
          {url && (
            <button
              type="button"
              onClick={sacar}
              disabled={pending}
              className="flex items-center gap-1 text-muted hover:text-danger disabled:opacity-60"
            >
              <Trash2 className="h-3 w-3" />
              Quitar
            </button>
          )}
        </div>
      )}
      {error && <p role="alert" className="max-w-56 text-center text-xs text-danger">{error}</p>}
    </div>
  );
}
