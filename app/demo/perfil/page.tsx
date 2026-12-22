import { Avatar } from "@/components/FotoPerfil";
import { InterruptorFotosCompartidas } from "@/components/progreso/InterruptorFotosCompartidas";
import { Portada } from "@/components/ritmo/Portada";
import { TarjetaRami } from "@/components/ritmo/Sesion";
import { SobreProfe } from "@/components/ritmo/SobreProfe";
import { fechaCorta } from "@/lib/fecha";
import { inicioDeSemana } from "@/lib/resumen-semanal";
import { ALUMNO_DEMO, META_DEMO, hoyDemo, mover } from "../datos";

/** El perfil resumido: el real suma contraseña, cuestionario, ayuda y novedades. */
export default function PerfilDemo() {
  const inicio = mover(inicioDeSemana(hoyDemo()), -7);
  const datos = [
    ["Nombre y apellido", ALUMNO_DEMO.nombre],
    ["Mail", ALUMNO_DEMO.email],
    ["Período", `${fechaCorta(inicio)} al ${fechaCorta(mover(inicio, 27))}`],
    ["Semana actual", "2 de 4"],
    ["Entrenamientos por semana", String(META_DEMO)],
  ];
  return (
    <>
      <Portada>
        <div className="relative flex items-center gap-4">
          <Avatar url={null} nombre={ALUMNO_DEMO.nombre} className="h-20 w-20 text-2xl" claseIniciales="bg-night text-ink" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-5xl uppercase leading-[0.9] lg:text-6xl">{ALUMNO_DEMO.nombre}</h1>
            <p className="mt-1 truncate text-sm">{ALUMNO_DEMO.email}</p>
          </div>
          <SobreProfe />
        </div>
      </Portada>
      <div className="grid items-start gap-6 lg:grid-cols-2">
      <section className="rounded-2xl bg-surface p-5">
        <h2 className="font-display text-3xl uppercase leading-none tracking-tight text-ink">Tu plan</h2>
        <dl className="mt-3">
          {datos.map(([etiqueta, valor]) => (
            <div key={etiqueta} className="flex justify-between gap-4 border-t border-surface-high py-3 text-sm">
              <dt className="text-muted">{etiqueta}</dt>
              <dd className="text-right font-bold text-ink">{valor}</dd>
            </div>
          ))}
        </dl>
      </section>
      <div className="flex flex-col gap-6">
      <TarjetaRami titulo="Para este período">
        Vamos por la segunda semana. Priorizá la técnica y anotá los kilos así vemos el progreso.
      </TarjetaRami>
      <section className="rounded-2xl bg-surface p-5">
        <h2 className="mb-3 font-display text-3xl uppercase leading-none tracking-tight text-ink">Privacidad</h2>
        <InterruptorFotosCompartidas compartidasInicial />
      </section>
      </div>
      </div>
    </>
  );
}
