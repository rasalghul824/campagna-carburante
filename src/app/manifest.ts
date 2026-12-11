import type { MetadataRoute } from "next";

/** Permette di "aggiungere alla schermata Home" l'app sul telefono dei dipendenti. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Campagna Carburante · Taz Petroli",
    short_name: "Carburante",
    description: "Registro rifornimenti per targa e punto vendita",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#14532d",
    lang: "it",
    icons: [
      { src: "/icona.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icona-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icona-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
