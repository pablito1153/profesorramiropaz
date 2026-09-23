"use client";

import { useId, useRef, useState, useTransition } from "react";
import { AnimatePresence } from "framer-motion";
import { AlertCircle, Camera, Check, Images, Loader2, Lock, Upload, Users } from "lucide-react";
import { POSES, agruparTomas, fechaTomaLegible, type FotoProgreso, type Pose } from "@/lib/fotos-progreso";
import { comprimirImagen } from "@/lib/media-client";
import { estiloGradienteTarjeta, RGB_CELESTE } from "@/lib/gradiente-tarjeta";
import { useConfirm } from "@/components/useConfirm";
import { SuccessToast } from "@/components/SuccessToast";
import { HojaInferior } from "@/components/HojaInferior";
import { SiluetaPose } from "@/components/progreso/SiluetaPose";
import { GaleriaTomas } from "@/components/progreso/GaleriaTomas";
import { ComparadorTomas } from "@/components/progreso/ComparadorTomas";
import { cambiarPrivacidadFotosAction, eliminarFotoProgresoAction, subirFotoProgresoAction } from "./actions";
import { GuiaFotos } from "./GuiaFotos";

/**
 * Fotos de progreso del alumno: guía para sacarlas siempre igual y carga de
 * una toma (una foto por pose y por día; subir otra la reemplaza) sobre las
 * siluetas. Las fotos no se muestran en la tarjeta: se ven en el modal "Ver
 * mis tomas", junto con el comparador. El alumno elige si su profe las ve.
 */
export function FotosProgreso({
  fotosIniciales,
  compartidasInicial,
  hoy,
}: {
  fotosIniciales: FotoProgreso[];
  compartidasInicial: boolean;
  hoy: string;
}) {
  const [fotos, setFotos] = useState(fotosIniciales);
  const [fecha, setFecha] = useState(hoy);
  const [subiendo, setSubiendo] = useState<Pose | null>(null);
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ titulo: string; descripcion: string } | null>(null);
  const [galeriaAbierta, setGaleriaAbierta] = useState(false);
  const [compartidas, setCompartidas] = useState(compartidasInicial);
  const [guardandoPrivacidad, startTransition] = useTransition();
  const etiquetaPrivacidadId = useId();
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

  function cambiarPrivacidad() {
    const nuevo = !compartidas;
    setCompartidas(nuevo);
    setError(null);
    startTransition(async () => {
      const res = await cambiarPrivacidadFotosAction(nuevo);
      if (!res.ok) {
        setCompartidas(!nuevo);
        setError(res.error);
      }
    });
  }

  return (
    <section className="flex flex-col gap-5 rounded-lg bg-surface p-5" style={estiloGradienteTarjeta(1, 1, RGB_CELESTE)}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Camera className="h-5 w-5 text-celeste-light" />
            <h2 className="text-lg font-bold text-ink">Fotos de progreso</h2>
          </div>
          <GuiaFotos />
        </div>

        {/* Con el interruptor apagado el profe no las ve (el servidor ni se las
            manda): la sección queda como registro personal. */}
        <div className="flex items-center justify-between gap-3 rounded-lg bg-surface-high/60 px-3 py-2.5">
          <div className="flex min-w-0 items-start gap-2">
            {compartidas ? (
              <Users className="mt-0.5 h-4 w-4 shrink-0 text-celeste-light" />
            ) : (
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted" />
            )}
            <div className="flex flex-col">
              <span id={etiquetaPrivacidadId} className="text-sm font-bold text-ink">
                Compartir con mi profe
              </span>
              <span className="text-xs text-muted">
                {compartidas
                  ? "Tus fotos las ven vos y tu profe."
                  : "Solo las ves vos: tu profe no tiene acceso."}{" "}
                Las podés borrar cuando quieras.
              </span>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={compartidas}
            aria-labelledby={etiquetaPrivacidadId}
            onClick={cambiarPrivacidad}
            disabled={guardandoPrivacidad}
            className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-celeste-light disabled:opacity-60 ${
              compartidas ? "bg-celeste" : "bg-surface-high ring-1 ring-inset ring-muted/40"
            }`}
          >
            <span
              className={`inline-block h-5 w-5 rounded-full bg-ink shadow transition-transform duration-200 ${
                compartidas ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        </div>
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

        {/* Sólo siluetas: las fotos se ven en "Ver mis tomas". Si la pose ya
            tiene foto en la fecha elegida, se marca como cargada. */}
        <div className="grid grid-cols-3 gap-2">
          {POSES.map(({ pose, etiqueta }) => {
            const cargada = Boolean(tomaDelDia?.fotos[pose]);
            const cargando = subiendo === pose;
            return (
              <div key={pose} className="flex flex-col gap-2">
                <div
                  className={`relative flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg border ${
                    cargada ? "border-celeste-light/50 text-celeste-light/70" : "border-dashed border-surface-high text-muted/40"
                  }`}
                >
                  <SiluetaPose pose={pose} className="h-4/5 w-full" />
                  {cargada && (
                    <span className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-full bg-celeste px-1.5 py-0.5 text-[0.625rem] font-bold text-ink">
                      <Check className="h-3 w-3" />
                      Cargada
                    </span>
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
                  aria-label={`${cargada ? "Reemplazar" : "Subir"} foto de ${etiqueta.toLowerCase()}`}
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

      <button
        type="button"
        onClick={() => setGaleriaAbierta(true)}
        disabled={tomas.length === 0}
        className="flex items-center justify-center gap-2 rounded-lg border border-celeste-light/40 px-4 py-3 text-sm font-bold text-celeste-light outline-none transition-colors hover:bg-celeste-light/10 focus-visible:ring-2 focus-visible:ring-celeste-light disabled:border-surface-high disabled:text-muted disabled:hover:bg-transparent"
      >
        <Images className="h-4 w-4" />
        {tomas.length === 0 ? "Todavía no subiste ninguna toma" : `Ver mis tomas (${tomas.length})`}
      </button>

      <HojaInferior abierto={galeriaAbierta} etiqueta="Tus tomas" onCerrar={() => setGaleriaAbierta(false)}>
        <div className="flex flex-col gap-5">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.08em] text-celeste-light">Fotos de progreso</p>
            <h2 className="font-display text-2xl uppercase leading-none tracking-tight text-ink">Tus tomas</h2>
          </div>
          {tomas.length === 0 ? (
            <p className="text-sm text-muted">Ya no quedan tomas guardadas.</p>
          ) : (
            <>
              {tomas.length >= 2 && (
                <div className="flex flex-col gap-3">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-body">Comparar</h3>
                  <ComparadorTomas tomas={tomas} />
                </div>
              )}
              <GaleriaTomas tomas={tomas} onEliminar={eliminar} eliminandoId={eliminandoId} />
            </>
          )}
        </div>
      </HojaInferior>

      <AnimatePresence>
        {toast && <SuccessToast titulo={toast.titulo} descripcion={toast.descripcion} onClose={() => setToast(null)} />}
      </AnimatePresence>
      {dialog}
    </section>
  );
}
