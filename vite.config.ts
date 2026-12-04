import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Vite ayarı: React eklentisi + göreli yollar (build klasörü her yerden açılabilsin)
export default defineConfig({
  plugins: [react()],
  base: "./",
});
