"use client";

import { BlenderViewport } from "@/components/BlenderViewport";
import { DiffViewer } from "@/components/DiffViewer";
import { useKoda } from "@/components/KodaProvider";
import { formatBytes } from "@/lib/diff";
import {
  copyTextToClipboard,
  isEmbeddedFrame,
  triggerBlobDownload,
} from "@/lib/download";
import type { AgentRunDTO, WorkspaceFileDTO } from "@/lib/types";
import {
  Camera,
  Check,
  Code2,
  Copy,
  Download,
  Eye,
  FileCode2,
  FolderTree,
  GitCompare,
  Monitor,
  Play,
  Plus,
  RotateCw,
  Save,
  Terminal,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

type TerminalEntry = {
  id: string;
  cmd?: string;
  text: string;
  tone?: "normal" | "ok" | "warn" | "err";
};

export function InspectorPane({
  files,
  runs,
  projectId,
  projectCategory,
  onFilesChanged,
  onQuickPrompt,
}: {
  files: WorkspaceFileDTO[];
  runs: AgentRunDTO[];
  projectId: string | null;
  projectCategory: string;
  onFilesChanged: () => Promise<void>;
  onQuickPrompt: (prompt: string, targetApp?: string) => void;
}) {
  const {
    inspectorTab,
    setInspectorTab,
    selectedFilePath,
    setSelectedFilePath,
    onlineDevice,
    notify,
  } = useKoda();

  const [codeMode, setCodeMode] = useState<"editor" | "diff">("editor");
  const [draftByFile, setDraftByFile] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [iframeKey, setIframeKey] = useState(0);

  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFilePath, setNewFilePath] = useState("");

  const [termInput, setTermInput] = useState("");
  const [termLogs, setTermLogs] = useState<TerminalEntry[]>([
    {
      id: "boot",
      text: "KODA Console v2.4 — Digite 'help', 'ls', 'tree' ou 'status'.",
      tone: "ok",
    },
  ]);
  const termEndRef = useRef<HTMLDivElement>(null);

  const activeFile = useMemo(() => {
    if (files.length === 0) return null;
    if (selectedFilePath) {
      const found = files.find((f) => f.path === selectedFilePath);
      if (found) return found;
    }
    return files[0];
  }, [files, selectedFilePath]);

  const draftContent = activeFile
    ? draftByFile[activeFile.id] ?? activeFile.content
    : "";
  const setDraftContent = (val: string) => {
    if (!activeFile) return;
    setDraftByFile((prev) => ({ ...prev, [activeFile.id]: val }));
  };

  const htmlGameFile = useMemo(
    () =>
      files.find((f) => f.path === "index.html" || f.path.endsWith(".html")) ??
      null,
    [files]
  );

  const luaFiles = useMemo(
    () => files.filter((f) => f.path.endsWith(".lua") || f.path.endsWith(".luau")),
    [files]
  );

  const pyBlenderFile = useMemo(
    () =>
      files.find(
        (f) =>
          f.path.endsWith(".py") &&
          (f.content.includes("import bpy") || projectCategory === "blender")
      ) ?? null,
    [files, projectCategory]
  );

  const previewKind = useMemo(() => {
    if (
      activeFile?.path.endsWith(".html") ||
      (projectCategory === "game" && htmlGameFile)
    ) {
      return "html-game";
    }
    if (htmlGameFile && !pyBlenderFile && luaFiles.length === 0) {
      return "html-game";
    }
    if (
      projectCategory === "roblox" ||
      activeFile?.path.endsWith(".lua") ||
      luaFiles.length > 0
    ) {
      return "roblox";
    }
    if (projectCategory === "blender" || pyBlenderFile) {
      return "blender";
    }
    return "desktop";
  }, [
    activeFile?.path,
    htmlGameFile,
    luaFiles.length,
    projectCategory,
    pyBlenderFile,
  ]);

  const runToolLogs = useMemo(() => {
    const out: TerminalEntry[] = [];
    for (const r of runs) {
      for (const tc of r.toolCalls) {
        if (!tc.output) continue;
        out.push({
          id: tc.id,
          cmd: `[${tc.toolName}] ${tc.title}`,
          text: tc.output,
          tone:
            tc.status === "failed" || tc.status === "rejected"
              ? "err"
              : tc.status === "completed"
              ? "normal"
              : "warn",
        });
      }
    }
    return out;
  }, [runs]);

  useEffect(() => {
    if (inspectorTab === "terminal") {
      termEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [inspectorTab, termLogs.length, runToolLogs.length]);

  const isDirty = activeFile ? draftContent !== activeFile.content : false;

  async function handleSaveFile() {
    if (!activeFile || saving) return;
    setSaving(true);
    const res = await fetch(`/api/files/${encodeURIComponent(activeFile.id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: draftContent }),
    });
    setSaving(false);
    if (!res.ok) {
      notify("Erro ao salvar arquivo.", "error");
      return;
    }
    setDraftByFile((prev) => {
      const next = { ...prev };
      delete next[activeFile.id];
      return next;
    });
    await onFilesChanged();
    setIframeKey((k) => k + 1);
    notify(`Salvo: ${activeFile.path}`, "success");
  }

  function handleDownloadFile(file: WorkspaceFileDTO) {
    const filename = file.path.split("/").pop() || "arquivo.txt";
    triggerBlobDownload(file.content, filename, "application/octet-stream");
    if (isEmbeddedFrame()) {
      notify(
        `Download enviado: ${filename}. Se a prévia bloquear, use o botão Copiar.`,
        "info"
      );
    } else {
      notify(`Baixando ${filename}`, "success");
    }
  }

  async function handleCreateFile(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId || !newFilePath.trim()) return;
    const res = await fetch("/api/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        projectId,
        path: newFilePath.trim(),
        content: "",
      }),
    });
    if (!res.ok) {
      notify("Erro ao criar arquivo.", "error");
      return;
    }
    const { file } = await res.json();
    setNewFilePath("");
    setNewFileOpen(false);
    await onFilesChanged();
    setSelectedFilePath(file.path);
    setInspectorTab("code");
  }

  async function handleDeleteFile(file: WorkspaceFileDTO) {
    const res = await fetch(`/api/files/${encodeURIComponent(file.id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      notify("Erro ao remover arquivo.", "error");
      return;
    }
    if (selectedFilePath === file.path) setSelectedFilePath(null);
    await onFilesChanged();
    notify(`Removido: ${file.path}`, "info");
  }

  async function handleTerminalSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cmd = termInput.trim();
    if (!cmd || !projectId) return;
    setTermInput("");
    if (cmd.toLowerCase() === "clear") {
      setTermLogs([]);
      return;
    }
    const res = await fetch("/api/terminal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, command: cmd }),
    });
    const data = await res.json().catch(() => ({ output: "Erro no console." }));
    setTermLogs((prev) => [
      ...prev,
      {
        id: `${Date.now()}`,
        cmd: `$ ${cmd}`,
        text: data.output || "",
        tone: "normal",
      },
    ]);
  }

  const tabs: Array<{ id: typeof inspectorTab; label: string; icon: typeof Eye }> = [
    { id: "preview", label: "Preview", icon: Eye },
    { id: "code", label: "Código", icon: Code2 },
    { id: "terminal", label: "Terminal", icon: Terminal },
    { id: "files", label: "Arquivos", icon: FolderTree },
  ];

  return (
    <aside className="flex h-full w-full flex-col border-l border-[#222630] bg-[#0F1115]">
      {/* Segmented Header */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-[#222630] px-2">
        <div className="flex items-center gap-0.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = inspectorTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setInspectorTab(t.id)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-[#1E222B] text-[#F4F4F5]"
                    : "text-[#71717A] hover:bg-[#161920] hover:text-[#D4D4D8]"
                }`}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
        <span className="hidden pr-1 font-mono text-[10px] text-[#52525B] 2xl:inline">
          INSPETOR
        </span>
      </div>

      {/* Tab Body */}
      <div className="min-h-0 flex-1 overflow-hidden">
        {/* PREVIEW TAB */}
        {inspectorTab === "preview" && (
          <div className="flex h-full flex-col overflow-y-auto p-3.5">
            {previewKind === "html-game" && htmlGameFile && (
              <div className="flex h-full min-h-[380px] flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1.5 text-[12px] font-medium text-[#F4F4F5]">
                    <span className="h-2 w-2 rounded-full bg-[#10B981]" />
                    Sandbox Jogável · {htmlGameFile.path}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setIframeKey((k) => k + 1)}
                      className="flex items-center gap-1 rounded-md border border-[#262B36] bg-[#161920] px-2 py-1 text-[11px] text-[#A1A1AA] hover:text-white cursor-pointer"
                    >
                      <RotateCw className="h-3 w-3" />
                      <span>Reiniciar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadFile(htmlGameFile)}
                      className="rounded-md border border-[#262B36] bg-[#161920] p-1 text-[#A1A1AA] hover:text-white cursor-pointer"
                      title="Baixar HTML"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="min-h-0 flex-1 overflow-hidden rounded-xl border border-[#222630] bg-[#07090E]">
                  <iframe
                    key={iframeKey}
                    title="Preview do jogo KODA"
                    srcDoc={htmlGameFile.content}
                    sandbox="allow-scripts"
                    className="h-full w-full border-0"
                  />
                </div>
              </div>
            )}

            {previewKind === "blender" && (
              <div className="space-y-3">
                <BlenderViewport scriptName={pyBlenderFile?.path} />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onQuickPrompt(
                        `Execute o script ${pyBlenderFile?.path || "scripts/espada_cyberpunk.py"} no Blender e exporte em FBX`,
                        "blender"
                      )
                    }
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1E222B] border border-[#2B3140] px-3 py-2 text-[12px] font-medium text-[#F4F4F5] hover:border-[#EA7600]/60 cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 text-[#EA7600]" />
                    <span>Rodar no Blender</span>
                  </button>
                  {pyBlenderFile && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedFilePath(pyBlenderFile.path);
                        setInspectorTab("code");
                      }}
                      className="flex items-center gap-1.5 rounded-lg border border-[#222630] bg-[#161920] px-3 py-2 text-[12px] text-[#A1A1AA] hover:text-white cursor-pointer"
                    >
                      <Code2 className="h-3.5 w-3.5" />
                      <span>Ver bpy</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {previewKind === "roblox" && (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-xl border border-[#222630] aspect-[16/10] bg-[#111318]">
                  <img
                    src="/images/preview-roblox-studio.png"
                    alt="Prévia do Roblox Studio"
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute left-2.5 top-2.5 rounded-md border border-white/10 bg-[#09090B]/80 px-2 py-1 font-mono text-[10px] text-[#D4D4D8] backdrop-blur-xs">
                    <span className="text-[#00A2FF]">●</span> Roblox Studio · Luau Sync
                  </div>
                </div>

                <div className="rounded-xl border border-[#222630] bg-[#12151B] p-3">
                  <div className="mb-2 text-[10.5px] font-medium uppercase tracking-[0.06em] text-[#71717A]">
                    Explorer (DataModel)
                  </div>
                  <div className="space-y-1 font-mono text-[11.5px]">
                    <div className="text-[#A1A1AA]">▾ Workspace</div>
                    <div className="pl-4 text-[#71717A]">◦ KodaObbyGalaxia</div>
                    <div className="text-[#A1A1AA]">▾ ServerScriptService</div>
                    {luaFiles.map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => {
                          setSelectedFilePath(f.path);
                          setInspectorTab("code");
                        }}
                        className="flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 pl-4 text-left text-[#34D399] hover:bg-[#1E222B] cursor-pointer"
                      >
                        <FileCode2 className="h-3 w-3 shrink-0" />
                        <span className="truncate">{f.path.split("/").pop()}</span>
                      </button>
                    ))}
                    <div className="text-[#A1A1AA]">▾ ReplicatedStorage</div>
                    <div className="pl-4 text-[#71717A]">◦ KodaEventos / ComprarItem</div>
                  </div>
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const res = await fetch("/api/bridge/download?file=roblox&inline=1", {
                          cache: "no-store",
                        });
                        if (!res.ok) throw new Error("fail");
                        const text = await res.text();
                        triggerBlobDownload(text, "KodaSync.lua", "application/octet-stream");
                        notify(
                          isEmbeddedFrame()
                            ? "Download enviado: KodaSync.lua. Se não baixar, clique em Copiar ou abra Ponte do PC."
                            : "Baixando KodaSync.lua",
                          "success"
                        );
                      } catch {
                        notify("Erro ao baixar KodaSync.lua.", "error");
                      }
                    }}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#00A2FF]/35 bg-[#00A2FF]/10 px-3 py-2 text-[12px] font-medium text-[#7DD3FC] hover:bg-[#00A2FF]/15 cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Baixar KodaSync.lua</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch("/api/bridge/download?file=roblox&inline=1", {
                        cache: "no-store",
                      });
                      if (!res.ok) return;
                      const ok = await copyTextToClipboard(await res.text());
                      notify(
                        ok ? "Código de KodaSync.lua copiado!" : "Abra Ponte do PC para copiar.",
                        ok ? "success" : "warn"
                      );
                    }}
                    className="rounded-lg border border-[#00A2FF]/30 bg-[#00A2FF]/5 px-2.5 text-[#7DD3FC] hover:bg-[#00A2FF]/15 cursor-pointer"
                    title="Copiar código de KodaSync.lua"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            )}

            {previewKind === "desktop" && (
              <div className="space-y-3">
                <div className="relative flex aspect-[16/10] flex-col items-center justify-center overflow-hidden rounded-xl border border-[#222630] bg-[#09090B] text-center">
                  {onlineDevice?.latestScreenshot ? (
                    <img
                      src={onlineDevice.latestScreenshot}
                      alt="Tela capturada do notebook"
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <div className="px-6">
                      <Monitor className="mx-auto h-8 w-8 text-[#3F3F46]" strokeWidth={1.5} />
                      <p className="mt-2.5 text-[13px] font-medium text-[#D4D4D8]">
                        {onlineDevice
                          ? `Conectado a ${onlineDevice.hostname}`
                          : "Tela do Notebook (Ponte Offline)"}
                      </p>
                      <p className="mt-1 text-[11.5px] leading-relaxed text-[#71717A]">
                        {onlineDevice
                          ? "Clique abaixo para capturar um quadro da sua tela atual."
                          : "Execute o koda_bridge.py no seu notebook para ver a tela e controlar programas reais."}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onQuickPrompt(
                        "Capture a tela atual do meu notebook para revisarmos.",
                        "system"
                      )
                    }
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#2B3140] bg-[#161920] px-3 py-2 text-[12px] font-medium text-[#F4F4F5] hover:bg-[#1E222B] cursor-pointer"
                  >
                    <Camera className="h-3.5 w-3.5 text-[#10B981]" />
                    <span>Capturar Tela</span>
                  </button>
                  <Link
                    href="/bridge"
                    className="flex items-center justify-center rounded-lg border border-[#222630] bg-[#12151B] px-3 py-2 text-[12px] text-[#A1A1AA] hover:text-white"
                  >
                    Configurar Ponte
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        {/* CODE / DIFF TAB */}
        {inspectorTab === "code" && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-[#222630] bg-[#12151B] px-2.5 py-2">
              <select
                value={activeFile?.path ?? ""}
                onChange={(e) => setSelectedFilePath(e.target.value)}
                className="min-w-0 flex-1 rounded-md border border-[#262B36] bg-[#0F1115] px-2 py-1 font-mono text-[11.5px] text-[#F4F4F5] outline-none"
              >
                {files.length === 0 && <option value="">Sem arquivos</option>}
                {files.map((f) => (
                  <option key={f.id} value={f.path}>
                    {f.path}
                  </option>
                ))}
              </select>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    setCodeMode((m) => (m === "editor" ? "diff" : "editor"))
                  }
                  className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                    codeMode === "diff"
                      ? "border-[#10B981]/40 bg-[#10B981]/10 text-[#34D399]"
                      : "border-[#262B36] bg-[#0F1115] text-[#A1A1AA] hover:text-white"
                  }`}
                  title="Alternar Editor / Diff"
                >
                  <GitCompare className="h-3 w-3" />
                  <span>Diff</span>
                </button>
                {activeFile && (
                  <>
                    <button
                      type="button"
                      onClick={async () => {
                        const ok = await copyTextToClipboard(draftContent);
                        if (ok) {
                          setCopied(true);
                          setTimeout(() => setCopied(false), 1400);
                        }
                      }}
                      className="rounded-md border border-[#262B36] bg-[#0F1115] p-1 text-[#A1A1AA] hover:text-white cursor-pointer"
                      title="Copiar código"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadFile(activeFile)}
                      className="rounded-md border border-[#262B36] bg-[#0F1115] p-1 text-[#A1A1AA] hover:text-white cursor-pointer"
                      title="Baixar arquivo"
                    >
                      <Download className="h-3.5 w-3.5" />
                    </button>
                    {codeMode === "editor" && isDirty && (
                      <button
                        type="button"
                        onClick={() => void handleSaveFile()}
                        disabled={saving}
                        className="flex items-center gap-1 rounded-md bg-[#10B981] px-2 py-1 text-[11px] font-semibold text-[#042116] hover:bg-[#34D399] cursor-pointer"
                      >
                        <Save className="h-3 w-3" />
                        <span>{saving ? "..." : "Salvar"}</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {!activeFile ? (
              <div className="grid flex-1 place-items-center p-6 text-center text-[12.5px] text-[#71717A]">
                Nenhum arquivo neste projeto ainda.
              </div>
            ) : codeMode === "diff" ? (
              <div className="min-h-0 flex-1">
                <DiffViewer
                  filePath={activeFile.path}
                  beforeText={activeFile.previousContent}
                  afterText={draftContent}
                />
              </div>
            ) : (
              <textarea
                value={draftContent}
                onChange={(e) => setDraftContent(e.target.value)}
                spellCheck={false}
                className="min-h-0 flex-1 resize-none bg-[#09090B] p-3.5 font-mono text-[12px] leading-[1.6] text-[#E4E4E7] outline-none"
              />
            )}
          </div>
        )}

        {/* TERMINAL TAB */}
        {inspectorTab === "terminal" && (
          <div className="flex h-full flex-col bg-[#09090B]">
            <div className="flex-1 overflow-y-auto p-3 font-mono text-[11.5px] leading-[1.55] space-y-2.5">
              {[...termLogs, ...runToolLogs].map((entry) => (
                <div key={entry.id}>
                  {entry.cmd && (
                    <div className="text-[#10B981] font-medium">{entry.cmd}</div>
                  )}
                  <pre
                    className={`whitespace-pre-wrap break-words ${
                      entry.tone === "err"
                        ? "text-[#F87171]"
                        : entry.tone === "warn"
                        ? "text-[#FBBF24]"
                        : entry.tone === "ok"
                        ? "text-[#34D399]"
                        : "text-[#A1A1AA]"
                    }`}
                  >
                    {entry.text}
                  </pre>
                </div>
              ))}
              <div ref={termEndRef} />
            </div>
            <form
              onSubmit={handleTerminalSubmit}
              className="flex items-center gap-2 border-t border-[#222630] bg-[#0F1115] px-3 py-2"
            >
              <span className="font-mono text-[12px] text-[#10B981]">$</span>
              <input
                value={termInput}
                onChange={(e) => setTermInput(e.target.value)}
                placeholder="ls, tree, cat README.md, status, help..."
                className="flex-1 bg-transparent font-mono text-[12px] text-[#F4F4F5] placeholder-[#52525B] outline-none"
              />
            </form>
          </div>
        )}

        {/* FILES TAB */}
        {inspectorTab === "files" && (
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between border-b border-[#222630] px-3 py-2">
              <span className="font-mono text-[11px] text-[#71717A] tabular-nums">
                {files.length} arquivo(s)
              </span>
              <button
                type="button"
                onClick={() => setNewFileOpen((v) => !v)}
                className="flex items-center gap-1 rounded-md border border-[#262B36] bg-[#161920] px-2 py-1 text-[11px] font-medium text-[#D4D4D8] hover:text-white cursor-pointer"
              >
                <Plus className="h-3 w-3" />
                <span>Novo</span>
              </button>
            </div>
            {newFileOpen && (
              <form
                onSubmit={handleCreateFile}
                className="flex items-center gap-1.5 border-b border-[#222630] bg-[#12151B] p-2"
              >
                <input
                  autoFocus
                  value={newFilePath}
                  onChange={(e) => setNewFilePath(e.target.value)}
                  placeholder="scripts/novo.py"
                  className="flex-1 rounded border border-[#262B36] bg-[#09090B] px-2 py-1 font-mono text-[11.5px] text-[#F4F4F5] outline-none focus:border-[#10B981]"
                />
                <button
                  type="submit"
                  className="rounded bg-[#10B981] px-2 py-1 text-[11px] font-semibold text-[#042116] cursor-pointer"
                >
                  Criar
                </button>
              </form>
            )}
            <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
              {files.map((f) => (
                <div
                  key={f.id}
                  className={`group flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-[12px] transition ${
                    activeFile?.id === f.id
                      ? "bg-[#1E222B] text-[#F4F4F5]"
                      : "text-[#A1A1AA] hover:bg-[#161920] hover:text-[#F4F4F5]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFilePath(f.path);
                      setInspectorTab("code");
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                  >
                    <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#71717A]" />
                    <span className="truncate font-mono text-[11.5px]">{f.path}</span>
                  </button>
                  <span className="shrink-0 font-mono text-[10px] text-[#52525B] tabular-nums group-hover:hidden">
                    {formatBytes(f.sizeBytes)}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDeleteFile(f)}
                    className="hidden shrink-0 rounded p-1 text-[#71717A] hover:bg-[#262B36] hover:text-[#EF4444] group-hover:block cursor-pointer"
                    title="Remover arquivo"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
            <div className="border-t border-[#222630] p-2.5">
              <Link
                href="/files"
                className="block rounded-lg border border-[#222630] bg-[#161920] py-1.5 text-center text-[11.5px] font-medium text-[#A1A1AA] hover:text-white"
              >
                Abrir explorador completo →
              </Link>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
