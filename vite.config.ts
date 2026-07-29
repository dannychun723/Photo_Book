import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { readFileSync } from "fs";
const { version } = JSON.parse(readFileSync("./package.json", "utf-8")) as { version: string };

// Force Chrome regardless of system default or the shell used to start Vite
process.env.BROWSER = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(version),
  },
  server: {
    port: process.env.PORT ? parseInt(process.env.PORT) : 5174,
    open: true,
  },
});
