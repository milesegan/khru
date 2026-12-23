import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { transformWithOxc, type Plugin } from "vite";
import { defineConfig } from "vitest/config";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";

function inlineThemeInit(): Plugin {
  const file = fileURLToPath(
    new URL("./src/lib/theme-init.ts", import.meta.url),
  );
  return {
    name: "inline-theme-init",
    async transformIndexHtml(html) {
      const { code } = await transformWithOxc(
        await readFile(file, "utf8"),
        file,
      );
      return html.replace(
        "<!-- theme-init -->",
        () => `<script>${code}</script>`,
      );
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    tailwindcss(),
    inlineThemeInit(),
  ],
  build: {
    rolldownOptions: {
      input: {
        index: fileURLToPath(new URL("./index.html", import.meta.url)),
        sw: fileURLToPath(new URL("./service-worker/sw.ts", import.meta.url)),
      },
      output: {
        entryFileNames: (chunk) =>
          chunk.name === "sw" ? "sw.js" : "assets/[name]-[hash].js",
      },
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/local-storage.ts", "./src/test/setup.ts"],
    css: true,
  },
});
