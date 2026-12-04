import path from "node:path";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const repositoryRoot = path.resolve(import.meta.dirname, "../..");

export default defineConfig(({ command, mode }) => {
  if (command !== "serve") {
    return { plugins: [react()] };
  }

  const { API_PORT } = loadEnv(mode, repositoryRoot, "");
  if (!API_PORT) {
    throw new Error("API_PORT is missing. Copy .env.example to .env in the repository root.");
  }

  return {
    plugins: [react()],
    server: {
      proxy: {
        "/api": `http://localhost:${API_PORT}`,
      },
    },
  };
});
