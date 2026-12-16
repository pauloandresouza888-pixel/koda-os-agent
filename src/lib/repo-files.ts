import fs from "node:fs";
import path from "node:path";

export type RepoFileEntry = {
  relativePath: string;
  absolutePath: string;
  sizeBytes: number;
  mode: "100644" | "100755";
};

const IGNORED_DIRS = new Set([
  "node_modules",
  ".next",
  ".git",
  "out",
  "build",
  "dist",
  ".turbo",
  ".vercel",
  "__pycache__",
  ".venv",
  "tmp",
]);

const IGNORED_FILES = new Set([
  ".env",
  "next-env.d.ts",
  ".DS_Store",
  "Thumbs.db",
]);

const MAX_FILE_BYTES = 20 * 1024 * 1024; // 20 MB

function isIgnoredFile(name: string): boolean {
  if (IGNORED_FILES.has(name)) return true;
  if (name.startsWith(".env.") && name !== ".env.example") return true;
  if (name.endsWith(".log") || name.endsWith(".tsbuildinfo")) return true;
  if (name.endsWith(".pyc") || name.endsWith(".pyo")) return true;
  return false;
}

export function collectRepoFiles(options?: {
  includeWorkflow?: boolean;
}): RepoFileEntry[] {
  const root = process.cwd();
  const includeWorkflow = options?.includeWorkflow !== false;
  const out: RepoFileEntry[] = [];

  function walk(dirAbs: string, dirRel: string) {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const abs = path.join(dirAbs, entry.name);
      const rel = dirRel ? `${dirRel}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        if (IGNORED_DIRS.has(entry.name)) continue;
        if (!includeWorkflow && rel === ".github/workflows") continue;
        walk(abs, rel);
        continue;
      }

      if (!entry.isFile()) continue;
      if (isIgnoredFile(entry.name)) continue;
      if (!includeWorkflow && rel.startsWith(".github/workflows/")) continue;

      let stat: fs.Stats;
      try {
        stat = fs.statSync(abs);
      } catch {
        continue;
      }
      if (stat.size > MAX_FILE_BYTES) continue;

      out.push({
        relativePath: rel,
        absolutePath: abs,
        sizeBytes: stat.size,
        mode: rel.endsWith(".sh") ? "100755" : "100644",
      });
    }
  }

  walk(root, "");
  out.sort((a, b) => a.relativePath.localeCompare(b.relativePath));
  return out;
}

export function readWorkflowYaml(): string | null {
  try {
    const p = path.join(process.cwd(), ".github", "workflows", "build-windows.yml");
    if (!fs.existsSync(p)) return null;
    return fs.readFileSync(p, "utf8");
  } catch {
    return null;
  }
}
