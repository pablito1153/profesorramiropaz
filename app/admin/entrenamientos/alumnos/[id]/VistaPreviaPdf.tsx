"use client";

import { useEffect, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";

/**
 * Vista previa del PDF ya generado. Un <iframe> con PDF no se ve en el celular
 * (Android no lo muestra e iOS sólo enseña la primera página), así que las
 * páginas se dibujan con pdf.js, una por una y sólo cuando se acercan a la
 * pantalla: un período largo puede tener más de 70 páginas.
 */

const PROPORCION_A4 = 297 / 210;

function PaginaVista({ doc, numero }: { doc: PDFDocumentProxy; numero: number }) {
  const caja = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [dibujada, setDibujada] = useState(false);

  useEffect(() => {
    const el = caja.current;
    if (!el || dibujada) return;
    let cancelado = false;
    const observador = new IntersectionObserver(
      async ([entrada]) => {
        if (!entrada.isIntersecting) return;
        observador.disconnect();
        try {
          const pagina = await doc.getPage(numero);
          if (cancelado || !canvas.current || !caja.current) return;
          const base = pagina.getViewport({ scale: 1 });
          const densidad = Math.min(window.devicePixelRatio || 1, 2);
          const escala = (caja.current.clientWidth * densidad) / base.width;
          const viewport = pagina.getViewport({ scale: escala });
          canvas.current.width = Math.floor(viewport.width);
          canvas.current.height = Math.floor(viewport.height);
          await pagina.render({ canvas: canvas.current, viewport }).promise;
          if (!cancelado) setDibujada(true);
        } catch {
          // una página que no se pudo dibujar queda en blanco; el PDF descargado es el que vale
        }
      },
      { rootMargin: "700px 0px" },
    );
    observador.observe(el);
    return () => {
      cancelado = true;
      observador.disconnect();
    };
  }, [doc, numero, dibujada]);

  return (
    <div
      ref={caja}
      className="relative w-full overflow-hidden rounded-md bg-white shadow-[0_0_0_1px_rgb(255_255_255/0.06)]"
      style={{ aspectRatio: `1 / ${PROPORCION_A4}` }}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
      <span className="pointer-events-none absolute bottom-2 right-3 rounded-full bg-black/60 px-2 py-0.5 text-[0.65rem] font-bold text-white">
        {numero}
      </span>
    </div>
  );
}

export function VistaPreviaPdf({ blob }: { blob: Blob }) {
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let cancelado = false;
    let abierto: PDFDocumentProxy | null = null;
    (async () => {
      try {
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
        const datos = new Uint8Array(await blob.arrayBuffer());
        abierto = await pdfjs.getDocument({ data: datos }).promise;
        if (cancelado) {
          void abierto.destroy();
          return;
        }
        setDoc(abierto);
      } catch {
        if (!cancelado) setError(true);
      }
    })();
    return () => {
      cancelado = true;
      void abierto?.destroy();
    };
  }, [blob]);

  if (error) {
    return (
      <p className="rounded-lg bg-surface p-4 text-sm text-body">
        No pudimos mostrar la vista previa en este dispositivo, pero el PDF está listo: tocá «Descargar PDF».
      </p>
    );
  }
  if (!doc) return <p className="py-10 text-center text-sm text-muted">Preparando la vista previa…</p>;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-center text-xs font-bold uppercase tracking-wide text-muted">
        {doc.numPages} {doc.numPages === 1 ? "página" : "páginas"}
      </p>
      {Array.from({ length: doc.numPages }, (_, i) => (
        <PaginaVista key={i} doc={doc} numero={i + 1} />
      ))}
    </div>
  );
}
