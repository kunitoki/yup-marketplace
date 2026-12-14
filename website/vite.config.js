import { createReadStream, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { defineConfig } from "vite";

const root = resolve(import.meta.dirname, "src");

// Once deployed, the pages read the index that sits next to them, in index/v1. While developing it
// is the one of YUP_INDEX, or the one `just index` built, or the sample of dev-index.
const builtIndex = resolve(import.meta.dirname, "../build/site/index");
const indexDir = process.env.YUP_INDEX
    ? resolve(process.env.YUP_INDEX)
    : existsSync(join(builtIndex, "v1/modules.json")) ? builtIndex : resolve(import.meta.dirname, "dev-index");

const contentTypes = { ".json": "application/json", ".md": "text/markdown; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg" };

function serveIndex() {
    const middleware = (req, res, next) => {
        const path = decodeURIComponent((req.url ?? "").split("?")[0]);
        if (!path.startsWith("/index/"))
            return next();

        const file = join(indexDir, normalize(path.slice("/index/".length)));

        if (!file.startsWith(indexDir) || !existsSync(file) || !statSync(file).isFile()) {
            res.statusCode = 404;
            return res.end("not found");
        }

        res.setHeader("Content-Type", contentTypes[extname(file)] ?? "application/octet-stream");
        createReadStream(file).pipe(res);
    };

    return {
        name: "marketplace-index",
        configureServer: (server) => void server.middlewares.use(middleware),
        configurePreviewServer: (server) => void server.middlewares.use(middleware),
    };
}

export default defineConfig({
    root,
    base: "./",
    plugins: [serveIndex()],
    build: {
        outDir: resolve(import.meta.dirname, "dist"),
        emptyOutDir: true,
    },
});
