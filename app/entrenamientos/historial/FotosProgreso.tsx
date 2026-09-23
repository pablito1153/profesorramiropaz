"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence } from "framer-motion";
import { AlertCircle, Camera, Loader2, Lock, Upload } from "lucide-react";
import { POSES, agruparTomas, fechaTomaLegible, type FotoProgreso, type Pose } from "@/lib/fotos-progreso";
import { comprimirImagen } from "@/lib/media-client";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import { useConfirm } from "@/components/useConfirm";
import { SuccessToast } from "@/components/SuccessToast";
import { SiluetaPose } from "@/components/progreso/SiluetaPose";
import { GaleriaTomas } from "@/components/progreso/GaleriaTomas";
import { VisorFoto } from "@/components/progreso/VisorFoto";
import { ComparadorTomas } from "@/components/progreso/ComparadorTomas";
import { eliminarFotoProgresoAction, subirFotoProgresoAction } from "./actions";
import { GuiaFotos } from "./GuiaFotos";

/**
 * Fotos de progreso del alumno: guía para sacarlas siempre igual, carga de
 * una toma (una foto por pose y por día; subir otra la reemplaza), las tomas
 * anteriores y un comparador. Las ven sólo el alumno y su profe.
 */
export function FotosProgreso({ fotosIniciales, hoy }: { fotosIniciales: FotoProgreso[]; hoy: string }) {
  const [fotos, setFotos] = useState(fotosIniciales);
  const [fecha, setFecha] = useState(hoy);
  const [subiendo, setSubiendo] = useState<Pose | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ titulo: string; descripcion: string } | null>(null);
  const [ampliada, setAmpliada] = useState<FotoProgreso | null>(null);
  const inputs = useRef<Partial<Record<Pose, HTMLInputElement | null>>>({});
  const { confirm, dialog } = useConfirm();

  const tomas = agruparTomas(fotos);
  const tomaDelDia = tomas.find((toma) => toma.fecha === fecha);

  async function elegirArchivo(pose: Pose, archivo: File | undefined) {
    if (!archivo) return;
    setError(null);

    if (tomaDelDia?.fotos[pose]) {
      const ok = await confirm({
        title: "Reemplazar foto",
        description: "Ese día ya tiene una foto en esta pose. La nueva va a reemplazar a la anterior.",
        confirmLabel: "Reemplazar",
      });
      if (!ok) return;
    }

    setSubiendo(pose);
    try {
      const comprimida = await comprimirImagen(archivo, 1200, 0.8);
      const datos = new FormData();
      datos.set("pose", pose);
      datos.set("fecha", fecha);
      datos.set("imagen", comprimida, `${pose}.webp`);
      const res = await subirFotoProgresoAction(datos);
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setFotos((previas) => [
        ...previas.filter((f) => !(f.fecha === res.foto.fecha && f.pose === res.foto.pose)),
        res.foto,
      ]);
      setToast({
        titulo: "Foto guardada",
        descripcion: `${POSES.find((p) => p.pose === pose)?.etiqueta} · ${fechaTomaLegible(res.foto.fecha)}`,
      });
    } catch {
      setError("No pudimos leer esa imagen. Probá con otra o sacala de nuevo.");
    } finally {
      setSubiendo(null);
    }
  }

  async function eliminar(foto: FotoProgreso) {
    const ok = await confirm({
      title: "Borrar foto",
      description: "Se borra para siempre, también para tu profe.",
      confirmLabel: "Borrar",
    });
    if (!ok) return;

    setEliminandoId(foto.id);
    setError(null);
    const res = await eliminarFotoProgresoAction(foto.id);
    setEliminandoId(null);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setFotos((previas) => previas.filter((f) => f.id !== foto.id));
    setToast({ titulo: "Foto borrada", descripcion: "Se quitó de tus tomas." });
  }

  return (
    <section className="flex flex-col gap-5 rounded-lg bg-surface p-5" style={estiloGradienteTarjeta(1, 1, RGB_CELESTE)}>
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-celeste-light" />
            <h2 className="text-lg font-bold text-ink">Fotos de progreso</h2>
          </div>
          <GuiaFotos />
        </div>
        <p className="flex items-start gap-2 text-xs text-muted">
          <Lock className="mt-px h-3.5 w-3.5 shrink-0" />
          Tus fotos las ven solo vos y tu profe. Las podés borrar cuando quieras.
        </p>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold uppercase tracking-wide text-body">Nueva toma</h3>
          <label className="flex items-center gap-2 text-xs font-bold text-muted">
            Fecha
            <input
              type="date"
              value={fecha}
              max={hoy}
              onChange={(event) => event.target.value && setFecha(event.target.value)}
              className="rounded-md bg-surface-high px-2 py-1.5 text-sm text-ink outline-none [color-scheme:dark] focus:ring-2 focus:ring-celeste-light"
            />
          </label>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 rounded-md bg-danger/10 px-3 py-2.5 text-sm text-danger">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </div>
        )}

        <div className="grid grid-cols-3 gap-2">
          {POSES.map(({ pose, etiqueta }) => {
            const actual = tomaDelDia?.fotos[pose];
            const cargando = subiendo === pose;
            return (
              <div key={pose} className="flex flex-col gap-2">
                <div className="relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg border border-dashed border-surface-high text-muted/40">
                  {actual?.url ? (
                    <button
                      type="button"
                      onClick={() => setAmpliada(actual)}
                      aria-label={`Ver en grande la foto de ${etiqueta.toLowerCase()}`}
                      className="absolute inset-0 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-celeste-light"
                    >
                      <Image src={actual.url} alt="" fill unoptimized sizes="33vw" className="object-cover" />
                    </button>
                  ) : (
                    <SiluetaPose pose={pose} className="h-4/5 w-full" />
                  )}
                  {cargando && (
                    <span className="absolute inset-0 flex items-center justify-center bg-night/60">
                      <Loader2 className="h-6 w-6 animate-spin text-celeste-light" />
                    </span>
                  )}
                </div>
                <input
                  ref={(el) => {
                    inputs.current[pose] = el;
                  }}
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  tabIndex={-1}
                  onChange={(event) => {
                    const archivo = event.target.files?.[0];
                    event.target.value = "";
                    void elegirArchivo(pose, archivo);
                  }}
                />
                <button
                  type="button"
                  disabled={subiendo !== null}
                  onClick={() => inputs.current[pose]?.click()}
                  aria-label={`${actual ? "Reemplazar" : "Subir"} foto de ${etiqueta.toLowerCase()}`}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-celeste px-2 py-2.5 text-xs font-bold text-ink outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-celeste-light disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {etiqueta}
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {tomas.length >= 2 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-bold uppercase tracking-wide text-body">Comparar</h3>
          <ComparadorTomas tomas={tomas} />
        </div>
      )}

      {tomas.length > 0 && (
        <div className="flex flex-col gap-3">
          <h3 className="text-sm font-bold uppercase tracking-wide text-body">Tus tomas</h3>
          <GaleriaTomas tomas={tomas} onEliminar={eliminar} eliminandoId={eliminandoId} />
        </div>
      )}

      <AnimatePresence>
        {toast && <SuccessToast titulo={toast.titulo} descripcion={toast.descripcion} onClose={() => setToast(null)} />}
      </AnimatePresence>
      <VisorFoto
        foto={ampliada}
        onCerrar={() => setAmpliada(null)}
        eliminando={ampliada ? eliminandoId === ampliada.id : false}
        onEliminar={(foto) => {
          setAmpliada(null);
          void eliminar(foto);
        }}
      />
      {dialog}
    </section>
  );
}
