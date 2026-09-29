import Image from "next/image";
import { IconoFamilia } from "./familia";

/**
 * Imagen de una ficha de suplemento. Sin imagen cargada, un degradé verde con
 * el ícono de su familia: la guía se ve completa aunque falten fotos.
 */
export function ImagenSuplemento({
  src,
  categoria,
  alt,
  sizes,
  priority = false,
  className = "",
}: {
  src: string | null;
  categoria: string;
  alt: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div className={`relative overflow-hidden bg-surface-high ${className}`}>
      {src ? (
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_30%_20%,rgb(63_107_76_/_45%),transparent_65%)]"
        >
          <IconoFamilia categoria={categoria} className="h-10 w-10 text-verde-light/70" />
        </div>
      )}
    </div>
  );
}
