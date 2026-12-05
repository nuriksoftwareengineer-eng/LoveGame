import { defineConfig } from "vite";

// GitHub Pages сайтты /lovegames/ ішкі жолымен береді.
// Жергілікті dev кезінде "/" қолданылады.
export default defineConfig({
  base: process.env.BASE_PATH || "/",
});
