import type { Metadata } from "next";
import { Bebas_Neue, Inter } from "next/font/google";
import { DotBackground } from "@/components/DotBackground";
import "./globals.css";

const bebasNeue = Bebas_Neue({
  variable: "--font-bebas-neue",
  weight: "400",
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Turnos de Antropometría | Profesor Ramiro Paz",
  description:
    "Reservá tu turno de antropometría con el Profesor Ramiro Paz en menos de un minuto.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="es"
      className={`${bebasNeue.variable} ${inter.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <DotBackground />
        {children}
      </body>
    </html>
  );
}
