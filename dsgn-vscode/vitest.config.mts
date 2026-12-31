import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: { alias: { "@dsgn/core": at("../dsgn-mcp/src/core"), zod: at("node_modules/zod"), "image-size/fromFile": at("node_modules/image-size/dist/esm/fromFile.js") } },
});
