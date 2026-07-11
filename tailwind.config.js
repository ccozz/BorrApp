/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./app.js"],
  corePlugins: {
    // Keep the existing CSS reset authoritative so this build is visually neutral.
    preflight: false,
  },
  theme: {
    extend: {
      colors: {
        bg: "#0b1220",
        panel: "rgba(15, 23, 42, 0.9)",
        "panel-border": "rgba(148, 163, 184, 0.16)",
        text: "#e5eefb",
        muted: "#94a3b8",
        accent: "#f59e0b",
        "accent-2": "#fb7185",
        good: "#86efac",
        bad: "#fca5a5",
        line: "rgba(148, 163, 184, 0.14)",
      },
    },
  },
};
