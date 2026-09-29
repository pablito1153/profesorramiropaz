import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "RP Entrenamiento",
    short_name: "RP Entrena",
    description:
      "Registrá tus entrenamientos y seguí tu rutina del Profesor Ramiro Paz.",
    start_url: "/entrenamientos",
    scope: "/",
    display: "standalone",
    background_color: "#060d19",
    theme_color: "#c91725",
    icons: [
      { src: "/icons/192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
