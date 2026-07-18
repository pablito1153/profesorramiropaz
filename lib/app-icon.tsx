/**
 * Ícono compartido por app/icon.tsx, app/apple-icon.tsx y app/icons/[size] —
 * monograma "RP" en el azul de marca, generado por código para no depender
 * de archivos de imagen. El tamaño de fuente es una fracción del lienzo
 * para dejar margen de sobra alrededor (zona segura de íconos maskable).
 */
export function AppIconMark({ size }: { size: number }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "#1657ee",
      }}
    >
      <div
        style={{
          display: "flex",
          fontSize: size * 0.42,
          fontWeight: 700,
          color: "#f2f5fb",
          letterSpacing: "-0.02em",
        }}
      >
        RP
      </div>
    </div>
  );
}
