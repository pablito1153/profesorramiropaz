"use client";

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import type { Escena3D } from "./estudio";

const RADIANES_POR_PIXEL = 0.012;

type Conexion = { saveData?: boolean; effectiveType?: string };

/** Los modelos pesan: con ahorro de datos, conexión lenta o "reducir movimiento" no se bajan. */
function convieneElModelo(): boolean {
  const conexion = (navigator as Navigator & { connection?: Conexion }).connection;
  if (conexion?.saveData || /2g|3g/.test(conexion?.effectiveType ?? "")) return false;
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Un modelo 3D sobre la cuadrícula de evaluación postural, para las portadas. Si
 * tarda en cargar se ve `quieto`, y cuando llega la escena lo reemplaza: se gira arrastrando y hace
 * algo al tocarla. Es un adorno, así que no recibe foco ni se anuncia; si no
 * carga, queda lo quieto.
 */
export function Modelo3D({
  crear,
  quieto,
  pista,
  recuerdo,
  alMostrar,
  className = "",
}: {
  /** Arma la escena en ese canvas. Si cambia, se arma de nuevo: que sea siempre la misma función. */
  crear: (canvas: HTMLCanvasElement) => Promise<Escena3D>;
  quieto: ReactNode;
  /** Lo que invita a tocarlo, hasta que lo toca por primera vez. */
  pista: string;
  /** Con qué nombre se guarda que ya lo tocó. */
  recuerdo: string;
  /** Avisa cuando ya se ve el modelo. Que sea siempre la misma función. */
  alMostrar?: () => void;
  className?: string;
}) {
  const marcoRef = useRef<HTMLDivElement>(null);
  const lienzoRef = useRef<HTMLDivElement>(null);
  const escenaRef = useRef<Escena3D | null>(null);
  const dedoRef = useRef<{ inicio: number; x: number; hora: number; velocidad: number; recorrido: number } | null>(null);
  const [listo, setListo] = useState(false);
  const [sinModelo, setSinModelo] = useState(false);
  const [conPista, setConPista] = useState(false);

  useEffect(() => {
    const marco = marcoRef.current;
    const lienzo = lienzoRef.current;
    if (!marco || !lienzo) return;
    if (!convieneElModelo()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- depende de la conexión y de las preferencias del dispositivo
      setSinModelo(true);
      return;
    }

    // Cada escena estrena su canvas: al salir devuelve el contexto 3D y ese canvas ya no sirve para otra.
    const canvas = document.createElement("canvas");
    lienzo.append(canvas);

    let vivo = true;
    let aLaVista = true;
    const andar = () => escenaRef.current?.andar(aLaVista && !document.hidden);
    const medir = () => escenaRef.current?.medir(marco.clientWidth, marco.clientHeight);
    const medida = new ResizeObserver(medir);
    const vista = new IntersectionObserver(([entrada]) => {
      aLaVista = entrada.isIntersecting;
      andar();
    });

    const cargar = async () => {
      const escena = await crear(canvas);
      if (!vivo) return escena.destruir();
      escenaRef.current = escena;
      medir();
      medida.observe(marco);
      vista.observe(marco);
      document.addEventListener("visibilitychange", andar);
      setListo(true);
      alMostrar?.();
      try {
        setConPista(!localStorage.getItem(recuerdo));
      } catch {
        // Sin almacenamiento no se muestra la pista.
      }
    };
    cargar().catch((error) => {
      console.warn("No se pudo mostrar el modelo 3D", error);
      if (vivo) setSinModelo(true);
    });

    return () => {
      vivo = false;
      medida.disconnect();
      vista.disconnect();
      document.removeEventListener("visibilitychange", andar);
      escenaRef.current?.destruir();
      escenaRef.current = null;
      canvas.remove();
      setListo(false);
    };
  }, [crear, recuerdo, alMostrar]);

  const agarrar = (e: PointerEvent<HTMLDivElement>) => {
    if (!escenaRef.current || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dedoRef.current = { inicio: e.timeStamp, x: e.clientX, hora: e.timeStamp, velocidad: 0, recorrido: 0 };
    escenaRef.current.girar(0);
  };
  const mover = (e: PointerEvent<HTMLDivElement>) => {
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
  const soltar = (e: PointerEvent<HTMLDivElement>) => {
    const dedo = dedoRef.current;
    dedoRef.current = null;
    if (!dedo) return;
    const seFrenoAntes = e.timeStamp - dedo.hora > 80;
    escenaRef.current?.soltar(e.type === "pointercancel" || seFrenoAntes ? 0 : dedo.velocidad);
    if (e.type === "pointercancel") return;
    if (dedo.recorrido < 8 && e.timeStamp - dedo.inicio < 500) {
      const marco = e.currentTarget.getBoundingClientRect();
      escenaRef.current?.tocar(((e.clientX - marco.left) / marco.width) * 2 - 1, 1 - ((e.clientY - marco.top) / marco.height) * 2);
    }
    setConPista(false);
    try {
      localStorage.setItem(recuerdo, "1");
    } catch {
      // La pista vuelve a salir la próxima vez.
    }
  };

  return (
    <div className={`personaje ${className}`}>
      <div className="personaje-cuadricula" />
      <div ref={marcoRef} className={`personaje-marco ${listo ? "personaje-listo" : sinModelo ? "personaje-sin-modelo" : ""}`}>
        <div className="personaje-quieto">{quieto}</div>
        <div
          ref={lienzoRef}
          className="personaje-lienzo font-display"
          onPointerDown={agarrar}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
        />
        {conPista && <span className="personaje-pista">{pista}</span>}
      </div>
    </div>
  );
}

/** Lo que se ve un instante, hasta que carga el modelo: no hace falta optimizarla más. */
export function ImagenQuieta({ src }: { src: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" fetchPriority="high" decoding="async" className="h-full w-full" />;
}
