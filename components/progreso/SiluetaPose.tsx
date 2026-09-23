import type { Pose } from "@/lib/fotos-progreso";

/**
 * Silueta de guía de cada pose (public/progreso/*.svg), usada como máscara
 * para teñirla con el color de texto de quien la contiene (`bg-current`):
 * así se pinta con los tokens de la app en vez del gris del archivo.
 */
export function SiluetaPose({ pose, className = "" }: { pose: Pose; className?: string }) {
  const mascara = `url(/progreso/${pose}.svg)`;
  return (
    <span
      aria-hidden="true"
      className={`block bg-current ${className}`}
      style={{
        maskImage: mascara,
        WebkitMaskImage: mascara,
        maskRepeat: "no-repeat",
        WebkitMaskRepeat: "no-repeat",
        maskPosition: "center",
        WebkitMaskPosition: "center",
        maskSize: "contain",
        WebkitMaskSize: "contain",
      }}
    />
  );
}
