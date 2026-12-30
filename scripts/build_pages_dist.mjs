import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(".");
const OUT_DIR = path.join(ROOT, "dist-pages");
const OLD_URL = "https://phdseo.github.io";
const NEW_URL = "https://dr-s.pages.dev";

const SKIP_DIRS = new Set([".git", ".github", "dist-pages", "scripts", "new-site", "node_modules"]);
const SKIP_FILES = new Set([".DS_Store", ".gitignore", "README.md", "SEO-POSTS.md", "_config.yml"]);
const TEXT_EXTS = new Set([".html", ".xml", ".txt"]);

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

function copyAndTransform(srcDir, dstDir) {
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      const nextSrc = path.join(srcDir, entry.name);
      const nextDst = path.join(dstDir, entry.name);
      fs.mkdirSync(nextDst, { recursive: true });
      copyAndTransform(nextSrc, nextDst);
      continue;
    }

    if (SKIP_FILES.has(entry.name)) continue;
    const srcFile = path.join(srcDir, entry.name);
    const dstFile = path.join(dstDir, entry.name);
    const ext = path.extname(entry.name).toLowerCase();

    if (TEXT_EXTS.has(ext)) {
      let content = fs.readFileSync(srcFile, "utf8");
      content = content.replace(
        /<!-- LEGACY_REDIRECT_FALLBACK_START -->[\s\S]*?<!-- LEGACY_REDIRECT_FALLBACK_END -->\s*/g,
        ""
      );
      content = content.replaceAll(OLD_URL, NEW_URL);
      if (srcFile === path.join(ROOT, "index.html")) {
        content = content.replace(
          `"sameAs": ["${NEW_URL}/"]`,
          `"sameAs": ["${OLD_URL}/"]`
        );
      }
      fs.writeFileSync(dstFile, content, "utf8");
    } else {
      fs.copyFileSync(srcFile, dstFile);
    }
  }
}

copyAndTransform(ROOT, OUT_DIR);
console.log(`Built Cloudflare Pages output in ${OUT_DIR} for ${NEW_URL}`);
