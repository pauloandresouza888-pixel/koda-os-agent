export type DiffLine = {
  type: "context" | "add" | "remove";
  oldLine?: number;
  newLine?: number;
  content: string;
};

export function computeLineDiff(
  beforeText: string | null | undefined,
  afterText: string
): DiffLine[] {
  if (!beforeText) {
    return afterText.split("\n").map((line, i) => ({
      type: "add" as const,
      newLine: i + 1,
      content: line,
    }));
  }

  const a = beforeText.split("\n");
  const b = afterText.split("\n");

  // Keep diff fast for very large files
  if (a.length * b.length > 250000) {
    const out: DiffLine[] = [];
    a.slice(0, 60).forEach((line, i) =>
      out.push({ type: "remove", oldLine: i + 1, content: line })
    );
    b.slice(0, 120).forEach((line, i) =>
      out.push({ type: "add", newLine: i + 1, content: line })
    );
    return out;
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint16Array[] = Array.from({ length: m + 1 }, () =>
    new Uint16Array(n + 1)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const result: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      result.push({ type: "context", oldLine: i + 1, newLine: j + 1, content: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      result.push({ type: "remove", oldLine: i + 1, content: a[i] });
      i++;
    } else {
      result.push({ type: "add", newLine: j + 1, content: b[j] });
      j++;
    }
  }
  while (i < m) {
    result.push({ type: "remove", oldLine: i + 1, content: a[i] });
    i++;
  }
  while (j < n) {
    result.push({ type: "add", newLine: j + 1, content: b[j] });
    j++;
  }
  return result;
}

export function formatUnifiedDiff(
  filePath: string,
  beforeText: string | null | undefined,
  afterText: string
): string {
  const lines = computeLineDiff(beforeText, afterText);
  const header = [`--- a/${filePath}`, `+++ b/${filePath}`];
  const body = lines.slice(0, 120).map((l) => {
    if (l.type === "add") return `+ ${l.content}`;
    if (l.type === "remove") return `- ${l.content}`;
    return `  ${l.content}`;
  });
  if (lines.length > 120) {
    body.push(`... (+${lines.length - 120} linhas)`);
  }
  return [...header, ...body].join("\n");
}

export function detectLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".lua") || lower.endsWith(".luau")) return "lua";
  if (lower.endsWith(".html") || lower.endsWith(".htm")) return "html";
  if (lower.endsWith(".css")) return "css";
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "typescript";
  if (lower.endsWith(".js") || lower.endsWith(".jsx") || lower.endsWith(".mjs"))
    return "javascript";
  if (lower.endsWith(".cs")) return "csharp";
  if (lower.endsWith(".gd")) return "gdscript";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".ps1")) return "powershell";
  if (lower.endsWith(".sh")) return "bash";
  if (lower.endsWith(".bat") || lower.endsWith(".cmd")) return "batch";
  if (lower.endsWith(".toml") || lower.endsWith(".yaml") || lower.endsWith(".yml"))
    return "yaml";
  return "text";
}

export function sanitizeWorkspacePath(raw: string): string {
  const cleaned = raw
    .replaceAll("\\", "/")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/")
    .trim();
  const segments = cleaned.split("/").filter((s) => s && s !== "." && s !== "..");
  return segments.join("/") || "novo-arquivo.txt";
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
