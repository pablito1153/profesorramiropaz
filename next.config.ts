import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.1.71"],
  experimental: {
    serverActions: {
      // Fotos/videos de ejercicios ya llegan comprimidos del cliente (WebP /
      // MP4), pero necesitan más que el 1MB por default para no cortarse.
      bodySizeLimit: "25mb",
    },
  },
};

export default nextConfig;