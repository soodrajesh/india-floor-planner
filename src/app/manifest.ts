import type { MetadataRoute } from "next";

/** Lets phones install HomeSketch to the home screen and open it full-screen, like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HomeSketch India",
    short_name: "HomeSketch",
    description: "Plan Indian homes with BHK templates, sq ft measurements, Vastu hints and furniture.",
    start_url: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#e8eaed",
    theme_color: "#fbbf24",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
