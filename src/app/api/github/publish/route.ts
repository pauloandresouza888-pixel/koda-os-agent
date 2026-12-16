import {
  collectRepoFiles,
  readWorkflowYaml,
  type RepoFileEntry,
} from "@/lib/repo-files";
import { logAudit } from "@/lib/server-helpers";
import fs from "node:fs";
import { z } from "zod";

export const dynamic = "force-dynamic";

const publishSchema = z.object({
  token: z.string().trim().min(10, "Informe um token válido do GitHub.").max(300),
  repoName: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9._-]{1,80}$/,
      "Nome do repositório deve usar apenas letras, números, ponto, hífen ou underscore."
    ),
  description: z.string().trim().max(260).optional(),
  isPrivate: z.boolean().default(false),
  updateIfExists: z.boolean().default(true),
  includeWorkflow: z.boolean().default(true),
  defaultServerUrl: z.string().trim().max(260).optional(),
});

type GitHubErrorPayload = {
  message?: string;
  errors?: Array<{ message?: string }>;
};

async function ghFetch<T>(
  token: string,
  endpoint: string,
  init?: RequestInit,
  timeoutMs = 45_000
): Promise<{ ok: boolean; status: number; data: T; errorText: string }> {
  const res = await fetch(`https://api.github.com${endpoint}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "KODA-OS-Agent/2.4",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  const text = await res.text();
  let parsed: unknown = {};
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    parsed = { message: text };
  }

  const errObj = parsed as GitHubErrorPayload;
  const details = Array.isArray(errObj.errors)
    ? errObj.errors.map((e) => e.message).filter(Boolean).join("; ")
    : "";
  const errorText = [errObj.message, details].filter(Boolean).join(" — ") || `HTTP ${res.status}`;

  return { ok: res.ok, status: res.status, data: parsed as T, errorText };
}

function isProtectedPreviewUrl(raw: string): boolean {
  try {
    const u = new URL(raw);
    return u.hostname.endsWith(".e2b.app") || u.hostname.endsWith(".e2b.dev");
  } catch {
    return false;
  }
}

function getFileBuffer(
  entry: RepoFileEntry,
  defaultServerUrl?: string
): Buffer {
  const raw = fs.readFileSync(entry.absolutePath);
  if (
    defaultServerUrl &&
    /^https?:\/\//i.test(defaultServerUrl) &&
    !isProtectedPreviewUrl(defaultServerUrl) &&
    entry.relativePath === "desktop/main.js"
  ) {
    const clean = defaultServerUrl.replace(/\/+$/, "").replaceAll('"', "");
    const updated = raw
      .toString("utf8")
      .replace(
        'const DEFAULT_URL = process.env.KODA_URL || "http://127.0.0.1:3000";',
        `const DEFAULT_URL = process.env.KODA_URL || "${clean}";`
      );
    return Buffer.from(updated, "utf8");
  }
  return raw;
}

async function uploadBlobsAndCommit(params: {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  parentSha: string;
  files: RepoFileEntry[];
  commitMessage: string;
  defaultServerUrl?: string;
  existingBlobCache?: Map<string, string>;
}) {
  const { token, owner, repo, branch, parentSha, files, defaultServerUrl } = params;
  const cache = params.existingBlobCache ?? new Map<string, string>();
  const treeItems: Array<{
    path: string;
    mode: "100644" | "100755";
    type: "blob";
    sha: string;
  }> = [];

  const uploadOne = async (f: RepoFileEntry, timeoutMs: number) => {
    const cached = cache.get(f.relativePath);
    if (cached) {
      return { path: f.relativePath, mode: f.mode, type: "blob" as const, sha: cached };
    }
    const buf = getFileBuffer(f, defaultServerUrl);
    const blobRes = await ghFetch<{ sha: string }>(
      token,
      `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/blobs`,
      {
        method: "POST",
        body: JSON.stringify({
          content: buf.toString("base64"),
          encoding: "base64",
        }),
      },
      timeoutMs
    );
    if (!blobRes.ok || !blobRes.data?.sha) {
      throw new Error(`Falha ao enviar ${f.relativePath}: ${blobRes.errorText}`);
    }
    cache.set(f.relativePath, blobRes.data.sha);
    return {
      path: f.relativePath,
      mode: f.mode,
      type: "blob" as const,
      sha: blobRes.data.sha,
    };
  };

  const LARGE_BYTES = 1024 * 1024;
  const smallFiles = files.filter((f) => f.sizeBytes <= LARGE_BYTES);
  const largeFiles = files.filter((f) => f.sizeBytes > LARGE_BYTES);

  const BATCH_SIZE = 8;
  for (let i = 0; i < smallFiles.length; i += BATCH_SIZE) {
    const slice = smallFiles.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(slice.map((f) => uploadOne(f, 45_000)));
    treeItems.push(...results);
  }

  for (const f of largeFiles) {
    treeItems.push(await uploadOne(f, 90_000));
  }

  const treeRes = await ghFetch<{ sha: string }>(
    token,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees`,
    {
      method: "POST",
      body: JSON.stringify({ tree: treeItems }),
    }
  );
  if (!treeRes.ok || !treeRes.data?.sha) {
    throw new Error(`Falha ao criar árvore Git: ${treeRes.errorText}`);
  }

  const commitRes = await ghFetch<{ sha: string }>(
    token,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/commits`,
    {
      method: "POST",
      body: JSON.stringify({
        message: params.commitMessage,
        tree: treeRes.data.sha,
        parents: [parentSha],
      }),
    }
  );
  if (!commitRes.ok || !commitRes.data?.sha) {
    throw new Error(`Falha ao criar commit: ${commitRes.errorText}`);
  }

  const refRes = await ghFetch<{ ref: string }>(
    token,
    `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/refs/heads/${encodeURIComponent(branch)}`,
    {
      method: "PATCH",
      body: JSON.stringify({
        sha: commitRes.data.sha,
        force: true,
      }),
    }
  );

  return { refRes, commitSha: commitRes.data.sha, cache };
}

export async function GET() {
  try {
    const files = collectRepoFiles({ includeWorkflow: true });
    const totalBytes = files.reduce((acc, f) => acc + f.sizeBytes, 0);
    return Response.json({
      fileCount: files.length,
      totalBytes,
      hasDesktopApp: files.some((f) => f.relativePath === "desktop/main.js"),
      hasWorkflow: files.some(
        (f) => f.relativePath === ".github/workflows/build-windows.yml"
      ),
      excludedSecrets: [".env", ".env.*", "node_modules", ".next", ".git"],
    });
  } catch (err) {
    console.error("[GET /api/github/publish]", err);
    return Response.json(
      { error: "Erro ao inspecionar arquivos do repositório." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = publishSchema.safeParse(body);
    if (!parsed.success) {
      const firstErr =
        parsed.error.issues[0]?.message || "Dados inválidos para publicação.";
      return Response.json({ error: firstErr }, { status: 400 });
    }

    const {
      token,
      repoName,
      description,
      isPrivate,
      updateIfExists,
      includeWorkflow,
      defaultServerUrl,
    } = parsed.data;

    // 1. Identify authenticated GitHub user
    const userRes = await ghFetch<{ login: string }>(token, "/user");
    if (!userRes.ok || !userRes.data?.login) {
      return Response.json(
        {
          error:
            userRes.status === 401
              ? "Token do GitHub inválido ou expirado. Gere um novo token e tente novamente."
              : `Não foi possível autenticar no GitHub: ${userRes.errorText}`,
        },
        { status: userRes.status === 401 ? 401 : 400 }
      );
    }
    const owner = userRes.data.login;

    // 2. Create repository (or load existing)
    let branch = "main";
    let repoUrl = `https://github.com/${owner}/${repoName}`;
    const createRes = await ghFetch<{
      html_url: string;
      default_branch: string;
    }>(token, "/user/repos", {
      method: "POST",
      body: JSON.stringify({
        name: repoName,
        description:
          description ||
          "KODA OS Agent — IA estilo Codex por voz e texto com App Windows, Blender, Roblox Studio e Ponte Local.",
        private: isPrivate,
        auto_init: true,
      }),
    });

    if (createRes.ok && createRes.data?.html_url) {
      repoUrl = createRes.data.html_url;
      branch = createRes.data.default_branch || "main";
    } else if (createRes.status === 422 && updateIfExists) {
      const existingRes = await ghFetch<{
        html_url: string;
        default_branch: string;
      }>(token, `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}`);
      if (!existingRes.ok) {
        return Response.json(
          {
            error: `O repositório '${repoName}' já existe e não pôde ser acessado: ${existingRes.errorText}`,
          },
          { status: 400 }
        );
      }
      repoUrl = existingRes.data.html_url;
      branch = existingRes.data.default_branch || "main";
    } else if (createRes.status === 403) {
      return Response.json(
        {
          error:
            "Seu token não tem permissão para criar repositórios. Use um token Classic com as caixas 'repo' e 'workflow' marcadas.",
        },
        { status: 403 }
      );
    } else {
      return Response.json(
        { error: `Erro ao criar repositório no GitHub: ${createRes.errorText}` },
        { status: 400 }
      );
    }

    // 3. Get HEAD commit SHA (retry briefly if auto_init just ran)
    let parentSha = "";
    for (let attempt = 0; attempt < 5; attempt++) {
      const refGet = await ghFetch<{ object?: { sha?: string } }>(
        token,
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repoName)}/git/ref/heads/${encodeURIComponent(branch)}`
      );
      if (refGet.ok && refGet.data?.object?.sha) {
        parentSha = refGet.data.object.sha;
        break;
      }
      await new Promise((r) => setTimeout(r, 900));
    }

    if (!parentSha) {
      return Response.json(
        {
          error:
            "O repositório foi encontrado mas está vazio sem branch inicial. Marque 'Add a README file' no GitHub ou escolha um nome novo.",
        },
        { status: 400 }
      );
    }

    // 4. Upload all files & update ref
    const files = collectRepoFiles({ includeWorkflow });
    let workflowSkipped = false;
    let uploadedCount = files.length;

    const firstTry = await uploadBlobsAndCommit({
      token,
      owner,
      repo: repoName,
      branch,
      parentSha,
      files,
      commitMessage: "feat: publicar KODA OS Agent + App Windows (Electron) e workflow .exe",
      defaultServerUrl,
    });

    if (!firstTry.refRes.ok) {
      const msg = firstTry.refRes.errorText.toLowerCase();
      if (
        includeWorkflow &&
        (firstTry.refRes.status === 422 || firstTry.refRes.status === 403) &&
        msg.includes("workflow")
      ) {
        // Retry automatically without .github/workflows/* using cached blob SHAs
        const withoutWf = files.filter(
          (f) => !f.relativePath.startsWith(".github/workflows/")
        );
        const retry = await uploadBlobsAndCommit({
          token,
          owner,
          repo: repoName,
          branch,
          parentSha,
          files: withoutWf,
          commitMessage: "feat: publicar KODA OS Agent + App Windows (Electron)",
          defaultServerUrl,
          existingBlobCache: firstTry.cache,
        });
        if (!retry.refRes.ok) {
          return Response.json(
            { error: `Erro ao finalizar push no GitHub: ${retry.refRes.errorText}` },
            { status: 400 }
          );
        }
        workflowSkipped = true;
        uploadedCount = withoutWf.length;
      } else {
        return Response.json(
          { error: `Erro ao atualizar branch '${branch}': ${firstTry.refRes.errorText}` },
          { status: 400 }
        );
      }
    }

    await logAudit({
      action: "GITHUB_PUBLICADO",
      actor: "user",
      target: `${owner}/${repoName}`,
      riskLevel: "medium",
      status: "ok",
      details: `${uploadedCount} arquivo(s) enviados para branch ${branch}${workflowSkipped ? " (workflow ignorado por falta de escopo)" : ""}.`,
    });

    return Response.json({
      ok: true,
      owner,
      repoName,
      branch,
      repoUrl,
      actionsUrl: `${repoUrl}/actions`,
      newWorkflowUrl: `${repoUrl}/new/${encodeURIComponent(branch)}?filename=.github/workflows/build-windows.yml`,
      filesUploaded: uploadedCount,
      workflowSkipped,
      workflowYaml: workflowSkipped ? readWorkflowYaml() : null,
    });
  } catch (err) {
    console.error("[POST /api/github/publish]", err instanceof Error ? err.message : err);
    return Response.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Erro inesperado ao publicar no GitHub.",
      },
      { status: 500 }
    );
  }
}
