import esbuild from "esbuild";

const shared = {
  bundle: true,
  minify: true,
  outdir: "dist",
  alias: { "@dsgn/core": "../dsgn-mcp/src/core" },
  nodePaths: ["node_modules"],
  define: { "process.env.NODE_ENV": '"production"' },
  logLevel: "info",
};

await esbuild.build({ ...shared, entryPoints: ["src/extension.ts"], platform: "node", format: "cjs", external: ["vscode"] });
await esbuild.build({ ...shared, entryPoints: { webview: "src/webview/main.tsx" }, platform: "browser", format: "iife", loader: { ".ttf": "file" }, assetNames: "[name]" });
