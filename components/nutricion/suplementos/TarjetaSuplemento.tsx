import Link from "next/link";
import { ImagenSuplemento } from "./ImagenSuplemento";
import { nombreCortoFamilia } from "./familia";

export type SuplementoResumido = {
  slug: string;
  titulo: string;
  categoria: string;
  resumen: string;
  imagenUrl: string | null;
};

/** Tarjeta de la guía: imagen, nombre, primera oración de la ficha y familia. */
export function TarjetaSuplemento({ suplemento, compacta = false }: { suplemento: SuplementoResumido; compacta?: boolean }) {
  return (
    <Link
      prefetch={false}
      href={`/nutricion/suplementacion/${suplemento.slug}`}
      className="group flex flex-col overflow-hidden rounded-lg border border-surface-high bg-surface outline-none transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-verde-light focus-visible:ring-2 focus-visible:ring-verde-light motion-reduce:hover:translate-y-0"
    >
      <ImagenSuplemento
        src={suplemento.imagenUrl}
        categoria={suplemento.categoria}
        alt=""
        sizes={compacta ? "(max-width: 640px) 50vw, 12rem" : "(max-width: 640px) 100vw, 20rem"}
        className="aspect-[4/3] w-full"
      />
      <span className="flex flex-1 flex-col gap-1.5 p-3.5">
        <span className="text-[0.6875rem] font-bold uppercase tracking-wide text-celeste-light">
          {nombreCortoFamilia(suplemento.categoria)}
        </span>
        <span className={`font-extrabold leading-tight text-ink ${compacta ? "text-sm" : "text-base sm:text-lg"}`}>
          {suplemento.titulo}
        </span>
        {!compacta && <span className="line-clamp-2 text-sm text-body">{suplemento.resumen}</span>}
      </span>
    </Link>
  );
}
