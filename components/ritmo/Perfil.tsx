import type { ReactNode } from "react";
import { Portada } from "./Portada";
import { SobreProfe } from "./SobreProfe";

/** La portada del Perfil: la foto grande en la diagonal del logo y el nombre. */
export function PortadaPerfil({ nombre, email, foto }: { nombre: string; email: string; foto: ReactNode }) {
  return (
    <Portada
      fondo={
        <div className="personaje">
          <div className="personaje-franjas">
            <i />
            <i />
            <i />
          </div>
        </div>
      }
      className="lg:min-h-80"
    >
      <div className="relative hidden justify-end lg:flex">
        <SobreProfe />
      </div>
      <div className="relative flex flex-col gap-5 pt-6 lg:flex-row lg:items-center lg:gap-12 lg:pl-4 lg:pt-0">
        {foto}
        <div className="min-w-0">
          <h1 className="font-display text-6xl uppercase leading-[0.88] [overflow-wrap:anywhere] lg:text-7xl">{nombre}</h1>
          <p className="mt-2 truncate text-base text-ink/90">{email}</p>
        </div>
      </div>
    </Portada>
  );
}

/** Una parte del Perfil. Sólo la destacada va en recuadro; las demás se separan con una línea. */
export function SeccionPerfil({
  id,
  titulo,
  destacada = false,
  children,
}: {
  id?: string;
  titulo: string;
  destacada?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      className={`flex scroll-mt-4 flex-col gap-4 ${destacada ? "rounded-2xl bg-surface p-5 lg:p-6" : "border-t border-surface-high pt-6"}`}
    >
      <h2 className="font-display text-3xl uppercase leading-none text-ink">{titulo}</h2>
      {children}
    </section>
  );
}

/** Los datos de una sección, uno por renglón. */
export function DatosPerfil({ datos }: { datos: { etiqueta: string; valor: string }[] }) {
  return (
    <dl>
      {datos.map(({ etiqueta, valor }) => (
        <div key={etiqueta} className="flex justify-between gap-4 border-t border-surface-high py-3 text-base first:border-t-0 first:pt-0">
          <dt className="shrink-0 text-muted">{etiqueta}</dt>
          <dd className="min-w-0 text-right font-bold tabular-nums text-ink [overflow-wrap:anywhere]">{valor}</dd>
        </div>
      ))}
    </dl>
  );
}
