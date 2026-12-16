"use client";

import { DiffViewer } from "@/components/DiffViewer";
import { useKoda } from "@/components/KodaProvider";
import { formatBytes } from "@/lib/diff";
import {
  copyTextToClipboard,
  isEmbeddedFrame,
  triggerBlobDownload,
} from "@/lib/download";
import type { WorkspaceFileDTO } from "@/lib/types";
import {
  Check,
  Copy,
  Download,
  FileCode2,
  FolderPlus,
  GitCompare,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

export default function FilesPage() {
  const { activeProject, notify, refreshBootstrap, launchPromptAsNewThread } = useKoda();
  const activeProjectId = activeProject?.id ?? null;
  const [files, setFiles] = useState<WorkspaceFileDTO[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});
  const [mode, setMode] = useState<"editor" | "diff">("editor");
  const [query, setQuery] = useState("");
  const [newPath, setNewPath] = useState("");
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const uploadRef = useRef<HTMLInputElement>(null);

  const loadFiles = useCallback(async () => {
    if (!activeProjectId) return;
    const res = await fetch(
      `/api/files?projectId=${encodeURIComponent(activeProjectId)}`,
      { cache: "no-store" }
    );
    if (!res.ok) return;
    const data = await res.json();
    const list = (data.files ?? []) as WorkspaceFileDTO[];
    setFiles(list);
    setSelectedId((prev) =>
      prev && list.some((f) => f.id === prev) ? prev : list[0]?.id ?? null
    );
  }, [activeProjectId]);

  useEffect(() => {
    if (!activeProjectId) return;
    let active = true;
    fetch(`/api/files?projectId=${encodeURIComponent(activeProjectId)}`, {
      cache: "no-store",
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data) return;
        const list = (data.files ?? []) as WorkspaceFileDTO[];
        setFiles(list);
        setSelectedId((prev) =>
          prev && list.some((f) => f.id === prev) ? prev : list[0]?.id ?? null
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [activeProjectId]);

  const activeFile = useMemo(
    () => files.find((f) => f.id === selectedId) ?? null,
    [files, selectedId]
  );

  const draft = activeFile
    ? draftEdits[activeFile.id] ?? activeFile.content
    : "";
  const setDraft = (next: string) => {
    if (!activeFile) return;
    setDraftEdits((prev) => ({ ...prev, [activeFile.id]: next }));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.path.toLowerCase().includes(q));
  }, [files, query]);

  const isDirty = activeFile ? draft !== activeFile.content : false;

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject?.id || !newPath.trim()) return;
    const res = await fetch("/api/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId: activeProject.id,
        path: newPath.trim(),
        content: "",
      }),
    });
    if (!res.ok) {
      notify("Erro ao criar arquivo.", "error");
      return;
    }
    const { file } = await res.json();
    setNewPath("");
    setCreating(false);
    await loadFiles();
    await refreshBootstrap();
    setSelectedId(file.id);
    notify(`Arquivo criado: ${file.path}`, "success");
  }

  async function handleSave() {
    if (!activeFile || saving) return;
    setSaving(true);
    const res = await fetch(`/api/files/${encodeURIComponent(activeFile.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: draft }),
    });
    setSaving(false);
    if (!res.ok) {
      notify("Erro ao salvar.", "error");
      return;
    }
    setDraftEdits((prev) => {
      const next = { ...prev };
      delete next[activeFile.id];
      return next;
    });
    await loadFiles();
    notify(`Salvo: ${activeFile.path}`, "success");
  }

  async function handleDelete(file: WorkspaceFileDTO) {
    const res = await fetch(`/api/files/${encodeURIComponent(file.id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      notify("Erro ao excluir arquivo.", "error");
      return;
    }
    await loadFiles();
    await refreshBootstrap();
    notify(`Excluído: ${file.path}`, "info");
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    if (!activeProject?.id) return;
    const list = Array.from(e.target.files || []).slice(0, 15);
    let imported = 0;
    for (const f of list) {
      if (f.size > 300_000) continue;
      const text = await f.text();
      const rel =
        (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      const res = await fetch("/api/files", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: activeProject.id,
          path: rel,
          content: text,
        }),
      });
      if (res.ok) imported++;
    }
    e.target.value = "";
    await loadFiles();
    await refreshBootstrap();
    notify(`${imported} arquivo(s) importado(s) do seu PC.`, "success");
  }

  function handleDownload(file: WorkspaceFileDTO) {
    const filename = file.path.split("/").pop() || "arquivo.txt";
    triggerBlobDownload(file.content, filename, "application/octet-stream");
    if (isEmbeddedFrame()) {
      notify(
        `Download enviado: ${filename}. Se a prévia bloquear, clique em Copiar.`,
        "info"
      );
    } else {
      notify(`Baixando ${filename}`, "success");
    }
  }

  return (
    <div className="flex h-full w-full min-w-0 flex-col overflow-hidden bg-[#09090B] md:flex-row">
      {/* File Tree Sidebar */}
      <aside className="flex max-h-60 w-full shrink-0 flex-col border-b border-[#222630] bg-[#0F1115] md:max-h-none md:w-68 md:border-b-0 md:border-r">
        <div className="border-b border-[#222630] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <h1 className="text-[13.5px] font-semibold text-[#F4F4F5]">
              Arquivos
            </h1>
            <div className="flex items-center gap-1">
              <input
                ref={uploadRef}
                type="file"
                multiple
                onChange={handleUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => uploadRef.current?.click()}
                className="rounded-md border border-[#262B36] bg-[#161920] p-1.5 text-[#A1A1AA] hover:text-white cursor-pointer"
                title="Importar arquivos do notebook"
              >
                <Upload className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCreating((v) => !v)}
                className="flex items-center gap-1 rounded-md bg-[#10B981] px-2 py-1 text-[11.5px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Novo</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-[#262B36] bg-[#09090B] px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-[#52525B]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar arquivos..."
              className="flex-1 bg-transparent text-[12px] text-[#F4F4F5] placeholder-[#52525B] outline-none"
            />
          </div>

          {creating && (
            <form onSubmit={handleCreate} className="flex items-center gap-1.5">
              <input
                autoFocus
                value={newPath}
                onChange={(e) => setNewPath(e.target.value)}
                placeholder="src/script.lua"
                className="min-w-0 flex-1 rounded-md border border-[#262B36] bg-[#09090B] px-2 py-1 font-mono text-[11.5px] text-[#F4F4F5] outline-none focus:border-[#10B981]"
              />
              <button
                type="submit"
                className="rounded-md bg-[#10B981] px-2 py-1 text-[11px] font-semibold text-[#042116] cursor-pointer"
              >
                OK
              </button>
            </form>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <div className="px-3 py-8 text-center text-[12px] text-[#71717A]">
              <FolderPlus className="mx-auto mb-2 h-6 w-6 text-[#3F3F46]" />
              Nenhum arquivo encontrado.
            </div>
          ) : (
            filtered.map((f) => (
              <div
                key={f.id}
                className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 transition ${
                  activeFile?.id === f.id
                    ? "bg-[#1E222B] text-[#F4F4F5]"
                    : "text-[#A1A1AA] hover:bg-[#161920] hover:text-[#F4F4F5]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedId(f.id)}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                >
                  <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
                  <span className="truncate font-mono text-[12px]">{f.path}</span>
                </button>
                <span className="shrink-0 font-mono text-[10px] text-[#52525B] tabular-nums group-hover:hidden">
                  {formatBytes(f.sizeBytes)}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDelete(f)}
                  className="hidden shrink-0 rounded p-1 text-[#71717A] hover:text-[#EF4444] group-hover:block cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))
          )}
        </div>

        <div className="border-t border-[#222630] px-3 py-2 font-mono text-[10.5px] text-[#52525B] truncate">
          {activeProject?.localPath || "Workspace local"}
        </div>
      </aside>

      {/* Code Editor Area */}
      <section className="flex min-w-0 flex-1 flex-col">
        {!activeFile ? (
          <div className="grid flex-1 place-items-center text-[13px] text-[#71717A]">
            Selecione ou crie um arquivo para editar.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222630] bg-[#0F1115] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="truncate font-mono text-[13px] font-medium text-[#F4F4F5]">
                  {activeFile.path}
                </span>
                <span className="rounded border border-[#262B36] bg-[#161920] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#71717A]">
                  {activeFile.language}
                </span>
                {isDirty && (
                  <span className="h-2 w-2 rounded-full bg-[#F59E0B]" title="Alterações não salvas" />
                )}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    void launchPromptAsNewThread(
                      `Revise e melhore o arquivo ${activeFile.path} adicionando comentários claros e otimizações.`
                    )
                  }
                  className="flex items-center gap-1.5 rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-2.5 py-1.5 text-[12px] font-medium text-[#34D399] hover:bg-[#10B981]/15 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Melhorar com KODA</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode((m) => (m === "editor" ? "diff" : "editor"))}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium cursor-pointer ${
                    mode === "diff"
                      ? "border-[#3B82F6]/40 bg-[#3B82F6]/10 text-[#93C5FD]"
                      : "border-[#262B36] bg-[#161920] text-[#A1A1AA] hover:text-white"
                  }`}
                >
                  <GitCompare className="h-3.5 w-3.5" />
                  <span>Diff</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(draft);
                    if (ok) {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1400);
                    }
                  }}
                  className="rounded-lg border border-[#262B36] bg-[#161920] p-1.5 text-[#A1A1AA] hover:text-white cursor-pointer"
                  title="Copiar"
                >
                  {copied ? (
                    <Check className="h-4 w-4 text-[#10B981]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleDownload(activeFile)}
                  className="rounded-lg border border-[#262B36] bg-[#161920] p-1.5 text-[#A1A1AA] hover:text-white cursor-pointer"
                  title="Baixar"
                >
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  disabled={!isDirty || saving}
                  onClick={() => void handleSave()}
                  className="flex items-center gap-1.5 rounded-lg bg-[#10B981] px-3 py-1.5 text-[12px] font-semibold text-[#042116] hover:bg-[#34D399] disabled:bg-[#262B36] disabled:text-[#52525B] cursor-pointer disabled:cursor-not-allowed"
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>{saving ? "Salvando..." : "Salvar"}</span>
                </button>
              </div>
            </div>

            {mode === "diff" ? (
              <div className="min-h-0 flex-1">
                <DiffViewer
                  filePath={activeFile.path}
                  beforeText={activeFile.previousContent}
                  afterText={draft}
                />
              </div>
            ) : (
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
                    e.preventDefault();
                    if (isDirty) void handleSave();
                  }
                }}
                spellCheck={false}
                className="min-h-0 flex-1 resize-none bg-[#09090B] p-5 font-mono text-[13px] leading-[1.65] text-[#E4E4E7] outline-none"
              />
            )}
          </>
        )}
      </section>
    </div>
  );
}
