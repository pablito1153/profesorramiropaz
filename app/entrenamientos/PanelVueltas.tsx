"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { CopyCheck, Hourglass } from "lucide-react";
import type { DetalleEjercicio } from "@/lib/borrador-sesion";
import type { EjercicioPlanificado, UltimoRegistroEjercicio } from "@/lib/rutinas";
import { nombreDeGrupo } from "@/lib/agrupamiento";
import { formatearReloj } from "@/lib/bloques-cronometrados";
import { descansoEntreVueltas, serieHecha, serieQueSigue, vueltasDe } from "@/lib/recorrido-sesion";
import { claveDeSerie, claveRecordDeHoy, kilosSugeridosDeTodas, pesoDeLaUltimaVez, type ValoresCargados } from "@/lib/registro-serie";
import { BloqueRpe } from "@/components/BloqueRpe";
import { DOS_COLUMNAS, type AmpliarMedia, type CambiarDetalle } from "./CuerpoEjercicio";
import { EditorSerie, type CambiarValor } from "./EditorSerie";
import { EncabezadoEjercicio } from "./EncabezadoEjercicio";
import { GuiaEjercicio } from "./GuiaEjercicio";

/**
 * Una biserie, triserie o circuito, contada como se entrena: vuelta por vuelta.
 * Cada vuelta es una barra y cada ejercicio un disco (A, B, C) que se le carga:
 * la barra seguida es "sin parar" y el corte azul entre barra y barra, el
 * descanso. Están todas las vueltas a la vista y editables.
 *
 * Cada casillero se monta UNA vez y no se desmonta: el día se envía leyendo el DOM.
 */
export function PanelVueltas({
  ejercicios,
  activoId,
  ultimosRegistros,
  valores,
  detalleEjercicio,
  delProfeDe,
  accion,
  onElegirEjercicio,
  onMarcarSerie,
  onCambiarValor,
  onCambiarDetalle,
  onAmpliarMedia,
}: {
  ejercicios: EjercicioPlanificado[];
  /** El que toca ahora, o el que se eligió para ver. */
  activoId: string;
  ultimosRegistros: Record<string, UltimoRegistroEjercicio>;
  valores: ValoresCargados;
  detalleEjercicio: Record<string, DetalleEjercicio>;
  delProfeDe: (ejercicio: EjercicioPlanificado) => number | null;
  accion?: ReactNode;
  onElegirEjercicio: (ejercicioId: string) => void;
  onMarcarSerie: (ejercicio: EjercicioPlanificado, numeroSerie: number, hecha: boolean) => void;
  onCambiarValor: CambiarValor;
  onCambiarDetalle: CambiarDetalle;
  onAmpliarMedia: AmpliarMedia;
}) {
  const vueltas = vueltasDe(ejercicios, valores);
  const todoHecho = vueltas.every((v) => v.hecha);
  const descanso = formatearReloj(descansoEntreVueltas(ejercicios) * 1000);
  const activo = ejercicios.find((e) => e.id === activoId) ?? ejercicios[0];
  const serieActiva = serieQueSigue(activo, valores);

  // Al tocar un nombre, el tablero rojo puede quedar en otra vuelta: se lo acerca.
  const raiz = useRef<HTMLDivElement>(null);
  const [tocado, setTocado] = useState<{ id: string } | null>(null);
  useEffect(() => {
    if (tocado) raiz.current?.querySelector("[data-serie-abierta]")?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [tocado]);

  const cargas = new Map(
    ejercicios.map((ej) => {
      const anteriores = ultimosRegistros[ej.ejercicioId]?.series ?? [];
      const delProfe = delProfeDe(ej);
      return [
        ej.id,
        {
          anteriores,
          delProfe,
          sugeridos: kilosSugeridosDeTodas({ ejercicio: ej, valores, anteriores, delProfe }),
          record: claveRecordDeHoy(ej, valores, ultimosRegistros[ej.ejercicioId]?.mejorPeso ?? null),
        },
      ];
    }),
  );
  const porCargar = [...cargas.values()]
    .flatMap((c) => Object.entries(c.sugeridos))
    .filter((par): par is [string, number] => par[1] !== null && !valores[par[0]]?.peso);

  const guia = (chica: boolean) => (
    <GuiaEjercicio
      key={activo.id}
      ejercicio={activo}
      ultimoRegistro={ultimosRegistros[activo.ejercicioId]}
      chica={chica}
      onAmpliarMedia={onAmpliarMedia}
    />
  );

  return (
    <div ref={raiz} className="@container flex flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h3 className="font-display text-[2.125rem] leading-none text-ink">
          {nombreDeGrupo(ejercicios.length)}, {vueltas.length} {vueltas.length === 1 ? "vuelta" : "vueltas"}
        </h3>
        <p className="text-base font-medium leading-snug text-body">Un ejercicio atrás del otro. Descansás al cerrar la vuelta.</p>
      </div>

      <div className={DOS_COLUMNAS}>
        {/* Con lugar, el ejercicio elegido se explica al lado y acompaña mientras se bajan las vueltas. */}
        <div className="hidden min-w-0 @min-[38rem]:block">
          <div className="sticky top-32 flex flex-col gap-6">
            <EncabezadoEjercicio ejercicio={activo} />
            {guia(false)}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <ol className="flex flex-col">
            {vueltas.map((vuelta, i) => (
              <li key={vuelta.numero}>
                <h4 className="vuelta-titulo font-display text-2xl leading-none" data-hecha={vuelta.hecha || undefined}>
                  Vuelta {vuelta.numero}
                  {vuelta.hecha && <span className="sr-only">, hecha</span>}
                </h4>
                <ol className="series">
                  {vuelta.pasos.map(({ ejercicio: ej, letra }) => {
                    const carga = cargas.get(ej.id)!;
                    const actual = ej.id === activo.id && vuelta.numero === serieActiva;
                    return (
                      <EditorSerie
                        key={ej.id}
                        ejercicio={ej}
                        numeroSerie={vuelta.numero}
                        valores={valores}
                        hecha={serieHecha(ej.id, vuelta.numero, valores)}
                        actual={actual}
                        record={carga.record}
                        sugeridoDe={(bajada) => carga.sugeridos[claveDeSerie(ej.id, vuelta.numero, bajada)] ?? null}
                        ultimaVezDe={(bajada) => pesoDeLaUltimaVez(carga.anteriores, vuelta.numero, bajada)}
                        delProfe={vuelta.numero === 1 ? carga.delProfe : null}
                        enVuelta={{
                          letra,
                          onElegir: () => {
                            onElegirEjercicio(ej.id);
                            setTocado({ id: ej.id });
                          },
                        }}
                        onCambiarValor={onCambiarValor}
                        onMarcar={(si) => onMarcarSerie(ej, vuelta.numero, si)}
                        // En el celular, cómo se hace va pegado a lo que se está haciendo.
                        pie={actual ? <div className="@min-[38rem]:hidden">{guia(true)}</div> : null}
                      />
                    );
                  })}
                </ol>
                {i < vueltas.length - 1 && (
                  <p className="vuelta-descanso" data-hecha={vuelta.hecha || undefined}>
                    <Hourglass aria-hidden="true" className="h-4 w-4" strokeWidth={2.75} />
                    Descanso <span className="font-display text-lg leading-none tabular-nums">{descanso}</span>
                  </p>
                )}
              </li>
            ))}
          </ol>

          {porCargar.length > 1 && (
            <button
              type="button"
              onClick={() => porCargar.forEach(([clave, kilos]) => onCambiarValor(clave, "peso", String(kilos)))}
              className="flex min-h-12 w-fit items-center gap-2 rounded-lg text-left font-semibold text-body outline-none transition-colors hover:text-ink focus-visible:ring-2 focus-visible:ring-ink"
            >
              <CopyCheck className="h-5 w-5 shrink-0" />
              Completar los kilos que faltan
            </button>
          )}
          {accion}

          <div className="mt-2 flex flex-col">
            <h4 className="pb-3 font-display text-2xl leading-none text-ink">¿Cómo te fue?</h4>
            {ejercicios.map((ej, i) => {
              const detalle = detalleEjercicio[ej.id] ?? { rpe: null, comentario: "" };
              return (
                <BloqueRpe
                  key={ej.id}
                  ejercicioId={ej.id}
                  titulo={ej.nombre}
                  // Al terminar se abre sólo el primero: los tres juntos tapan el botón de seguir.
                  hecho={todoHecho && i === 0}
                  rpe={detalle.rpe}
                  comentario={detalle.comentario}
                  onCambiarRpe={(valor) => onCambiarDetalle(ej.id, "rpe", valor)}
                  onCambiarComentario={(valor) => onCambiarDetalle(ej.id, "comentario", valor)}
                  ficha={detalle.ficha ?? null}
                  onCambiarFicha={(valor) => onCambiarDetalle(ej.id, "ficha", valor)}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
