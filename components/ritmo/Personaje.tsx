"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Ejercicio } from "@/lib/personaje";
import type { EscenaPersonaje } from "./personaje-escena";

const YA_LO_TOCO = "rp-personaje-tocado";
const RADIANES_POR_PIXEL = 0.012;

type Conexion = { saveData?: boolean; effectiveType?: string };

/** El modelo pesa unos 2 MB: con ahorro de datos, conexión lenta o "reducir movimiento" no se baja. */
function convieneElModelo(): boolean {
  const conexion = (navigator as Navigator & { connection?: Conexion }).connection;
  if (conexion?.saveData || /2g|3g/.test(conexion?.effectiveType ?? "")) return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * El personaje de RP haciendo el ejercicio del día sobre las diagonales del
 * logo. Primero se ve una imagen quieta y, cuando baja, la reemplaza el modelo
 * 3D: se gira arrastrándolo y salta al tocarlo. Es un adorno, así que no recibe
 * foco ni se anuncia; si el modelo no carga, queda la imagen.
 */
export function Personaje({ ejercicio }: { ejercicio: Ejercicio }) {
  const marcoRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const escenaRef = useRef<EscenaPersonaje | null>(null);
  const dedoRef = useRef<{ inicio: number; x: number; hora: number; velocidad: number; recorrido: number } | null>(null);
  const [listo, setListo] = useState(false);
  const [pista, setPista] = useState(false);

  useEffect(() => {
    const marco = marcoRef.current;
    const canvas = canvasRef.current;
    if (!marco || !canvas || !convieneElModelo()) return;

    let vivo = true;
    let aLaVista = true;
    const andar = () => escenaRef.current?.andar(aLaVista && !document.hidden);
    const medida = new ResizeObserver(() => escenaRef.current?.medir(marco.clientHeight));
    const vista = new IntersectionObserver(([entrada]) => {
      aLaVista = entrada.isIntersecting;
      andar();
    });

    const cargar = async () => {
      const { crearEscena } = await import("./personaje-escena");
      if (!vivo) return;
      const escena = await crearEscena(canvas, ejercicio);
      if (!vivo) return escena.destruir();
      escenaRef.current = escena;
      escena.medir(marco.clientHeight);
      medida.observe(marco);
      vista.observe(marco);
      document.addEventListener("visibilitychange", andar);
      setListo(true);
      try {
        setPista(!localStorage.getItem(YA_LO_TOCO));
      } catch {
        // Sin almacenamiento no se muestra la pista.
      }
    };
    cargar().catch((error) => console.warn("No se pudo mostrar el personaje 3D", error));

    return () => {
      vivo = false;
      medida.disconnect();
      vista.disconnect();
      document.removeEventListener("visibilitychange", andar);
      escenaRef.current?.destruir();
      escenaRef.current = null;
    };
  }, [ejercicio]);

  const agarrar = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!escenaRef.current || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dedoRef.current = { inicio: e.timeStamp, x: e.clientX, hora: e.timeStamp, velocidad: 0, recorrido: 0 };
    escenaRef.current.girar(0);
  };
  const mover = (e: PointerEvent<HTMLCanvasElement>) => {
    const dedo = dedoRef.current;
    if (!dedo) return;
    const dx = e.clientX - dedo.x;
    const dt = Math.max(e.timeStamp - dedo.hora, 1) / 1000;
    dedo.velocidad = dedo.velocidad * 0.6 + ((dx * RADIANES_POR_PIXEL) / dt) * 0.4;
    dedo.recorrido += Math.abs(dx);
    dedo.x = e.clientX;
    dedo.hora = e.timeStamp;
    escenaRef.current?.girar(dx * RADIANES_POR_PIXEL);
  };
  const soltar = (e: PointerEvent<HTMLCanvasElement>) => {
    const dedo = dedoRef.current;
    dedoRef.current = null;
    if (!dedo) return;
    const seFrenoAntes = e.timeStamp - dedo.hora > 80;
    escenaRef.current?.soltar(e.type === "pointercancel" || seFrenoAntes ? 0 : dedo.velocidad);
    if (e.type === "pointercancel") return;
    if (dedo.recorrido < 8 && e.timeStamp - dedo.inicio < 500) escenaRef.current?.reaccionar();
    setPista(false);
    try {
      localStorage.setItem(YA_LO_TOCO, "1");
    } catch {
      // La pista vuelve a salir la próxima vez.
    }
  };

  return (
    <div className="personaje">
      <div className="personaje-franjas">
        <i />
        <i />
        <i />
      </div>
      <div ref={marcoRef} className={`personaje-marco ${listo ? "personaje-listo" : ""}`}>
        {/* Se ve un instante, hasta que carga el modelo: no hace falta optimizarla más. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/personaje/${ejercicio}.webp`} alt="" fetchPriority="high" decoding="async" />
        <canvas ref={canvasRef} onPointerDown={agarrar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar} />
        {pista && <span className="personaje-pista">Tocalo o giralo</span>}
      </div>
    </div>
  );
}
