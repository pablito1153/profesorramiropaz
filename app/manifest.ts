import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Entrenamientos — Profesor Ramiro Paz",
    short_name: "Entrenamientos",
    description:
      "Registrá tus entrenamientos y seguí tu rutina del Profesor Ramiro Paz.",
    start_url: "/entrenamientos",
    scope: "/",
    display: "standalone",
    background_color: "#060d19",
    theme_color: "#1657ee",
    icons: [
      { src: "/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/512",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
