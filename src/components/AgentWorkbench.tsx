"use client";

import { InspectorPane } from "@/components/InspectorPane";
import { AppGlyph, KodaMark } from "@/components/KodaLogo";
import { useKoda } from "@/components/KodaProvider";
import { MarkdownLite } from "@/components/MarkdownLite";
import type {
  AgentRunDTO,
  ThreadDetailDTO,
  ToolCallDTO,
  WorkspaceFileDTO,
} from "@/lib/types";
import {
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  Mic,
  MicOff,
  Paperclip,
  ShieldAlert,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type SpeechRecInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
};

const STARTER_CARDS = [
  {
    id: "blender",
    label: "Blender 3D",
    icon: "blender",
    color: "#EA7600",
    targetApp: "blender",
    projectId: "proj_blender_katana",
    title: "Modelar katana cyberpunk",
    prompt:
      "Modelar uma espada cyberpunk no Blender com lâmina emissiva esmeralda e exportar em FBX",
  },
  {
    id: "roblox",
    label: "Roblox Studio",
    icon: "roblox",
    color: "#00A2FF",
    targetApp: "roblox",
    projectId: "proj_roblox_obby",
    title: "Moedas + Obby em Luau",
    prompt:
      "Criar sistema de moedas, leaderstats, loja e pista Obby de 18 fases no Roblox Studio",
  },
  {
    id: "game",
    label: "Jogo Jogável",
    icon: "game",
    color: "#10B981",
    targetApp: "game",
    projectId: "proj_nave_arcade",
    title: "Criar jogo arcade espacial",
    prompt:
      "Programar um jogo arcade espacial jogável em HTML5 Canvas com placar e ondas de inimigos",
  },
  {
    id: "pc",
    label: "PC & Arquivos",
    icon: "system",
    color: "#3B82F6",
    targetApp: "system",
    projectId: "proj_meu_notebook",
    title: "Organizar meus Downloads",
    prompt:
      "Organize minha pasta Downloads por tipo de arquivo sem sobrescrever nada",
  },
];

function riskBadge(risk: ToolCallDTO["riskLevel"]) {
  if (risk === "high")
    return "border-[#EF4444]/30 bg-[#EF4444]/10 text-[#FCA5A5]";
  if (risk === "medium")
    return "border-[#F59E0B]/30 bg-[#F59E0B]/10 text-[#FDE68A]";
  return "border-[#262B36] bg-[#161920] text-[#71717A]";
}

function riskLabel(risk: ToolCallDTO["riskLevel"]) {
  if (risk === "high") return "Elevado";
  if (risk === "medium") return "Moderado";
  return "Seguro";
}

function ToolCallCard({
  tc,
  onInspect,
  onApprove,
  onReject,
  onApproveAll,
  busy,
  executionMode,
}: {
  tc: ToolCallDTO;
  onInspect: (tc: ToolCallDTO) => void;
  onApprove: () => void;
  onReject: () => void;
  onApproveAll: () => void;
  busy: boolean;
  executionMode: string;
}) {
  const [expanded, setExpanded] = useState(tc.status === "awaiting_approval");

  const statusIcon = () => {
    switch (tc.status) {
      case "completed":
        return <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />;
      case "running":
      case "dispatched":
        return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#10B981]" />;
      case "awaiting_approval":
        return <ShieldAlert className="h-4 w-4 shrink-0 text-[#F59E0B]" />;
      case "failed":
      case "rejected":
      case "cancelled":
        return <XCircle className="h-4 w-4 shrink-0 text-[#EF4444]" />;
      default:
        return <Clock className="h-4 w-4 shrink-0 text-[#52525B]" />;
    }
  };

  const isWaiting = tc.status === "awaiting_approval";

  return (
    <div
      className={`overflow-hidden rounded-xl border transition ${
        isWaiting
          ? "border-[#F59E0B]/45 bg-[#F59E0B]/[0.05]"
          : "border-[#222630] bg-[#111318]"
      }`}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-white/[0.02] cursor-pointer"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          {statusIcon()}
          <span className="shrink-0 rounded border border-[#262B36] bg-[#161920] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#A1A1AA]">
            {tc.category}
          </span>
          <span className="truncate text-[12.5px] font-medium text-[#F4F4F5]">
            {tc.title}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`hidden rounded-full border px-2 py-0.5 text-[10px] font-medium sm:inline-block ${riskBadge(
              tc.riskLevel
            )}`}
          >
            {riskLabel(tc.riskLevel)}
          </span>
          {tc.durationMs !== null && tc.durationMs !== undefined && (
            <span className="font-mono text-[10.5px] text-[#71717A] tabular-nums">
              {tc.durationMs}ms
            </span>
          )}
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-[#71717A]" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5 text-[#71717A]" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-[#222630] bg-[#0B0D11] px-3 py-2.5 space-y-2">
          <p className="text-[12px] text-[#A1A1AA]">{tc.description}</p>
          {typeof tc.args?.command === "string" && (
            <pre className="overflow-x-auto rounded-lg border border-[#222630] bg-[#09090B] px-2.5 py-1.5 font-mono text-[11.5px] text-[#34D399]">
              $ {tc.args.command}
            </pre>
          )}
          {tc.output && (
            <pre className="max-h-44 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#222630] bg-[#09090B] p-2.5 font-mono text-[11px] leading-relaxed text-[#D4D4D8]">
              {tc.output}
            </pre>
          )}
          {tc.affectedFilePath && (
            <button
              type="button"
              onClick={() => onInspect(tc)}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#262B36] bg-[#161920] px-2 py-1 text-[11px] font-medium text-[#60A5FA] hover:bg-[#1E222B] cursor-pointer"
            >
              <ExternalLink className="h-3 w-3" />
              <span>Abrir {tc.affectedFilePath} no Inspetor</span>
            </button>
          )}
        </div>
      )}

      {isWaiting && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F59E0B]/25 bg-[#1B150B]/70 px-3 py-2.5">
          <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-[#FDE68A]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#F59E0B]" />
            Aguardando aprovação ({executionMode === "bridge" ? "PC Real" : "Sandbox"})
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={onReject}
              className="rounded-lg border border-[#EF4444]/40 px-2.5 py-1 text-[11.5px] font-medium text-[#FCA5A5] hover:bg-[#EF4444]/15 disabled:opacity-50 cursor-pointer"
            >
              Recusar
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onApproveAll}
              className="rounded-lg border border-[#2B3140] bg-[#161920] px-2.5 py-1 text-[11.5px] font-medium text-[#E4E4E7] hover:bg-[#1E222B] disabled:opacity-50 cursor-pointer"
            >
              Aprovar Tudo
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onApprove}
              className="rounded-lg bg-[#10B981] px-3 py-1 text-[11.5px] font-semibold text-[#042116] hover:bg-[#34D399] disabled:opacity-50 cursor-pointer"
            >
              {busy ? "Executando..." : "Aprovar Etapa"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AgentWorkbench() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const threadParam = searchParams.get("thread");
  const newParam = searchParams.get("new");

  const {
    activeProject,
    projects,
    onlineDevice,
    settings,
    inspectorOpen,
    setInspectorTab,
    setSelectedFilePath,
    refreshBootstrap,
    selectProject,
    notify,
    speak,
  } = useKoda();

  const [detail, setDetail] = useState<ThreadDetailDTO | null>(null);
  const [projectFiles, setProjectFiles] = useState<WorkspaceFileDTO[]>([]);
  const [prompt, setPrompt] = useState("");
  const [targetApp, setTargetApp] = useState("auto");
  const [autonomyOverride, setAutonomyOverride] = useState<
    "ask" | "semi" | "auto" | null
  >(null);
  const autonomyMode: "ask" | "semi" | "auto" =
    autonomyOverride ??
    ((settings?.defaultAutonomy as "ask" | "semi" | "auto" | undefined) ?? "ask");
  const setAutonomyMode = (v: "ask" | "semi" | "auto") => setAutonomyOverride(v);
  const [sending, setSending] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<
    Array<{ name: string; content: string }>
  >([]);

  // Voice state
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const voiceSupported = true;
  const recognitionRef = useRef<SpeechRecInstance | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const activeProjectId = activeProject?.id ?? null;

  const loadThread = useCallback(async (id: string) => {
    const res = await fetch(`/api/threads/${encodeURIComponent(id)}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = (await res.json()) as ThreadDetailDTO;
    setDetail(data);
    setProjectFiles(data.files);
  }, []);

  const loadProjectFiles = useCallback(async (pid: string) => {
    const res = await fetch(`/api/files?projectId=${encodeURIComponent(pid)}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = await res.json();
    setProjectFiles(data.files ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      if (!active) return;
      if (threadParam) {
        void loadThread(threadParam);
      } else {
        setDetail(null);
        if (activeProjectId) {
          void loadProjectFiles(activeProjectId);
        }
      }
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [threadParam, newParam, activeProjectId, loadThread, loadProjectFiles]);

  // Listen to global emergency stop
  useEffect(() => {
    const onStopped = () => {
      if (detail?.thread.id) void loadThread(detail.thread.id);
    };
    window.addEventListener("koda:runs-stopped", onStopped);
    return () => window.removeEventListener("koda:runs-stopped", onStopped);
  }, [detail?.thread.id, loadThread]);

  // Poll while a run is actively running/dispatched to real PC bridge
  const isRunActive = useMemo(
    () =>
      detail?.runs.some(
        (r) =>
          r.status === "running" ||
          r.toolCalls.some((tc) => tc.status === "dispatched" || tc.status === "running")
      ) ?? false,
    [detail?.runs]
  );

  useEffect(() => {
    if (!isRunActive || !detail?.thread.id) return;
    const id = setInterval(() => {
      void loadThread(detail.thread.id);
    }, 2000);
    return () => clearInterval(id);
  }, [isRunActive, detail?.thread.id, loadThread]);

  const submitPrompt = useCallback(
    async (
      rawText: string,
      opts?: {
        source?: "text" | "voice" | "macro";
        forceNew?: boolean;
        overrideProjectId?: string;
        overrideTargetApp?: string;
      }
    ) => {
      const text = rawText.trim();
      if (!text || sending) return;
      const pid = opts?.overrideProjectId || detail?.thread.projectId || activeProject?.id;
      if (!pid) return;

      setSending(true);
      setPrompt("");
      setInterimText("");
      const filesToSend = attachedFiles;
      setAttachedFiles([]);

      try {
        const useExisting = detail?.thread.id && !opts?.forceNew;
        const url = useExisting
          ? `/api/threads/${encodeURIComponent(detail.thread.id)}/messages`
          : "/api/threads";
        const body = useExisting
          ? {
              prompt: text,
              inputSource: opts?.source ?? "text",
              targetApp: opts?.overrideTargetApp ?? targetApp,
              autonomyMode,
              attachedFiles: filesToSend,
            }
          : {
              projectId: pid,
              prompt: text,
              inputSource: opts?.source ?? "text",
              targetApp: opts?.overrideTargetApp ?? targetApp,
              autonomyMode,
              attachedFiles: filesToSend,
            };

        const res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          notify(err.error || "Erro ao enviar comando.", "error");
          return;
        }
        const updated = (await res.json()) as ThreadDetailDTO;
        setDetail(updated);
        setProjectFiles(updated.files);
        await refreshBootstrap();

        if (!useExisting && updated.thread.id) {
          router.replace(`/?thread=${encodeURIComponent(updated.thread.id)}`);
        }

        // Auto-focus inspector on created artifact
        const lastRun = updated.runs[updated.runs.length - 1];
        const createdHtml = lastRun?.toolCalls.find(
          (tc) => tc.affectedFilePath?.endsWith(".html")
        );
        const createdFile = [...(lastRun?.toolCalls ?? [])]
          .reverse()
          .find((tc) => tc.affectedFilePath);
        if (createdHtml) {
          setSelectedFilePath(createdHtml.affectedFilePath);
          setInspectorTab("preview");
        } else if (createdFile?.affectedFilePath) {
          setSelectedFilePath(createdFile.affectedFilePath);
        }

        const lastAssistant = [...updated.messages]
          .reverse()
          .find((m) => m.role === "assistant");
        if (lastAssistant) speak(lastAssistant.content);

        setTimeout(
          () => streamEndRef.current?.scrollIntoView({ behavior: "smooth" }),
          120
        );
      } finally {
        setSending(false);
      }
    },
    [
      activeProject?.id,
      attachedFiles,
      autonomyMode,
      detail?.thread.id,
      detail?.thread.projectId,
      notify,
      refreshBootstrap,
      router,
      sending,
      setInspectorTab,
      setSelectedFilePath,
      speak,
      targetApp,
    ]
  );

  // Voice Recognition toggle
  const toggleVoice = useCallback(() => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      setInterimText("");
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecInstance;
      webkitSpeechRecognition?: new () => SpeechRecInstance;
    };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) {
      notify(
        "Seu navegador não suporta reconhecimento de voz nativo. Use Chrome ou Edge.",
        "warn"
      );
      return;
    }

    const rec = new Ctor();
    rec.lang = settings?.voiceLanguage || "pt-BR";
    rec.continuous = false;
    rec.interimResults = true;

    let finalTranscript = "";
    rec.onresult = (ev) => {
      let interim = "";
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const res = ev.results[i];
        const chunk = res[0]?.transcript || "";
        if (res.isFinal) finalTranscript += chunk + " ";
        else interim += chunk;
      }
      setInterimText(interim);
      if (finalTranscript.trim()) {
        setPrompt(finalTranscript.trim());
      }
    };
    rec.onerror = (ev) => {
      setListening(false);
      setInterimText("");
      if (ev.error === "not-allowed") {
        notify("Permissão de microfone negada pelo navegador.", "error");
      } else if (ev.error !== "no-speech" && ev.error !== "aborted") {
        notify(`Erro de voz: ${ev.error}`, "warn");
      }
    };
    rec.onend = () => {
      setListening(false);
      setInterimText("");
      const spoken = finalTranscript.trim();
      if (spoken && settings?.voiceAutoSend) {
        void submitPrompt(spoken, { source: "voice" });
      }
    };

    recognitionRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  }, [
    listening,
    notify,
    settings?.voiceAutoSend,
    settings?.voiceLanguage,
    submitPrompt,
  ]);

  // Alt+V push-to-talk hotkey
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey && e.key.toLowerCase() === "v") {
        e.preventDefault();
        toggleVoice();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleVoice]);

  async function handleApproval(
    runId: string,
    decision: "approve" | "reject",
    toolCallId?: string,
    approveAll = false
  ) {
    setApprovingId(toolCallId || runId);
    try {
      const res = await fetch(`/api/runs/${encodeURIComponent(runId)}/approve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision, toolCallId, approveAll }),
      });
      if (!res.ok) {
        notify("Erro ao processar decisão.", "error");
        return;
      }
      const updated = (await res.json()) as ThreadDetailDTO;
      setDetail(updated);
      setProjectFiles(updated.files);
      await refreshBootstrap();
      notify(
        decision === "approve"
          ? approveAll
            ? "Todas as etapas aprovadas."
            : "Etapa aprovada e executada."
          : "Etapa recusada.",
        decision === "approve" ? "success" : "warn"
      );
    } finally {
      setApprovingId(null);
    }
  }

  function handleAttachFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const list = Array.from(e.target.files || []).slice(0, 5);
    for (const file of list) {
      if (file.size > 150_000) {
        notify(`Arquivo "${file.name}" excede 150 KB.`, "warn");
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        setAttachedFiles((prev) => [
          ...prev.filter((p) => p.name !== file.name),
          { name: file.name, content: String(reader.result || "") },
        ]);
      };
      reader.readAsText(file);
    }
    e.target.value = "";
  }

  const runsById = useMemo(() => {
    const m = new Map<string, AgentRunDTO>();
    for (const r of detail?.runs ?? []) m.set(r.id, r);
    return m;
  }, [detail?.runs]);

  const currentProject = useMemo(() => {
    const pid = detail?.thread.projectId || activeProject?.id;
    return projects.find((p) => p.id === pid) ?? activeProject;
  }, [activeProject, detail?.thread.projectId, projects]);

  return (
    <div className="flex h-full min-w-0 flex-1 overflow-hidden">
      {/* Center Agent Canvas */}
      <section className="flex min-w-0 flex-1 flex-col bg-[#09090B]">
        {detail && (
          <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-[#222630] bg-[#0B0D11] px-4">
            <div className="flex min-w-0 items-center gap-2">
              <h1 className="truncate text-[13px] font-semibold text-[#F4F4F5]">
                {detail.thread.title}
              </h1>
              <span className="hidden rounded border border-[#262B36] bg-[#161920] px-1.5 py-0.5 font-mono text-[10px] text-[#A1A1AA] sm:inline-block">
                {detail.thread.executionMode === "bridge" ? "PC Real" : "Sandbox"}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-2 font-mono text-[10.5px] text-[#71717A] tabular-nums">
              <span>{currentProject?.name}</span>
            </div>
          </div>
        )}

        {/* Scrollable Feed or Hero */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
          {!detail ? (
            <div className="mx-auto flex h-full max-w-[740px] flex-col items-center justify-center py-6">
              <div className="relative mb-5 h-24 w-24 overflow-hidden rounded-full border border-[#262B36] bg-[#09090B] shadow-[0_0_50px_rgba(16,185,129,0.16)]">
                <img
                  src="/images/koda-core.png"
                  alt="KODA AI Core"
                  className="h-full w-full object-cover"
                />
              </div>

              <h1 className="text-center text-[24px] font-semibold tracking-[-0.02em] text-[#F4F4F5] sm:text-[28px]">
                O que vamos criar ou controlar no seu PC?
              </h1>
              <p className="mt-2 max-w-[520px] text-center text-[13.5px] leading-relaxed text-[#A1A1AA]">
                Fale em português ou digite. O KODA programa jogos, escreve scripts{" "}
                <span className="font-mono text-[12.5px] text-[#E4E4E7]">bpy</span> no Blender,
                sincroniza{" "}
                <span className="font-mono text-[12.5px] text-[#E4E4E7]">Luau</span> no Roblox
                Studio, edita seus arquivos e abre programas do notebook com sua aprovação.
              </p>

              <div className="mt-7 grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
                {STARTER_CARDS.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={async () => {
                      const exists = projects.some((p) => p.id === card.projectId);
                      if (exists) await selectProject(card.projectId);
                      void submitPrompt(card.prompt, {
                        forceNew: true,
                        overrideProjectId: exists ? card.projectId : undefined,
                        overrideTargetApp: card.targetApp,
                      });
                    }}
                    className="group flex flex-col items-start rounded-xl border border-[#222630] bg-[#0F1115] p-4 text-left transition hover:border-[#3B4252] hover:bg-[#161920] cursor-pointer"
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="flex items-center gap-2 text-[11.5px] font-medium text-[#A1A1AA]">
                        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#262B36] bg-[#161920]">
                          <AppGlyph
                            iconKey={card.icon}
                            className="h-3.5 w-3.5"
                            color={card.color}
                          />
                        </span>
                        {card.label}
                      </span>
                      <ArrowUp className="h-3.5 w-3.5 rotate-45 text-[#52525B] transition group-hover:text-[#10B981]" />
                    </div>
                    <div className="mt-2.5 text-[13.5px] font-semibold text-[#F4F4F5]">
                      {card.title}
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#71717A]">
                      {card.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="mx-auto max-w-[780px] space-y-6 pb-4">
              {detail.messages.map((msg) => {
                if (msg.role === "user") {
                  const attached = Array.isArray(msg.metadata?.attachedFiles)
                    ? (msg.metadata.attachedFiles as string[])
                    : [];
                  return (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl border border-[#262B36] bg-[#161920] px-4 py-3 text-[14px] leading-[1.55] text-[#F4F4F5]">
                        <div className="flex items-start gap-2">
                          {msg.inputSource === "voice" && (
                            <span
                              className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-[#10B981]/15 px-1.5 py-0.5 text-[10px] font-medium text-[#34D399]"
                              title="Enviado por voz"
                            >
                              <Mic className="h-2.5 w-2.5" />
                              Voz
                            </span>
                          )}
                          <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                        </div>
                        {attached.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {attached.map((name) => (
                              <span
                                key={name}
                                className="inline-flex items-center gap-1 rounded border border-[#2B3140] bg-[#0F1115] px-2 py-0.5 font-mono text-[10.5px] text-[#A1A1AA]"
                              >
                                <Paperclip className="h-2.5 w-2.5" />
                                {name}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }

                const linkedRun = msg.runId ? runsById.get(msg.runId) : undefined;
                return (
                  <div key={msg.id} className="flex items-start gap-3">
                    <KodaMark className="mt-0.5 h-6 w-6 shrink-0" />
                    <div className="min-w-0 flex-1 space-y-3">
                      <MarkdownLite content={msg.content} />
                      {linkedRun && linkedRun.toolCalls.length > 0 && (
                        <div className="space-y-2 pt-1">
                          <div className="flex items-center justify-between text-[11px] font-medium text-[#71717A]">
                            <span>
                              Plano de execução · {linkedRun.toolCalls.length} etapa(s)
                            </span>
                            <span className="font-mono text-[10px] text-[#52525B]">
                              {linkedRun.engine}
                            </span>
                          </div>
                          {linkedRun.toolCalls.map((tc) => (
                            <ToolCallCard
                              key={tc.id}
                              tc={tc}
                              executionMode={linkedRun.executionMode}
                              busy={
                                approvingId === tc.id || approvingId === linkedRun.id
                              }
                              onInspect={(step) => {
                                if (step.affectedFilePath) {
                                  setSelectedFilePath(step.affectedFilePath);
                                  setInspectorTab(
                                    step.affectedFilePath.endsWith(".html")
                                      ? "preview"
                                      : "code"
                                  );
                                }
                              }}
                              onApprove={() =>
                                void handleApproval(linkedRun.id, "approve", tc.id)
                              }
                              onApproveAll={() =>
                                void handleApproval(linkedRun.id, "approve", tc.id, true)
                              }
                              onReject={() =>
                                void handleApproval(linkedRun.id, "reject", tc.id)
                              }
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}

              {sending && (
                <div className="flex items-center gap-3 text-[13px] text-[#A1A1AA]">
                  <KodaMark className="h-6 w-6 shrink-0" />
                  <Loader2 className="h-4 w-4 animate-spin text-[#10B981]" />
                  <span>Planejando etapas e preparando código...</span>
                </div>
              )}
              <div ref={streamEndRef} />
            </div>
          )}
        </div>

        {/* Pinned Voice + Prompt Composer */}
        <div className="shrink-0 bg-gradient-to-t from-[#09090B] via-[#09090B] to-transparent px-4 pb-4 pt-2 sm:px-6">
          <div className="mx-auto max-w-[780px]">
            <div className="rounded-2xl border border-[#262B36] bg-[#161920] p-2.5 shadow-xl transition focus-within:border-[#10B981]/55">
              {/* Live Voice Bar */}
              {listening && (
                <div className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-[#10B981]/30 bg-[#10B981]/[0.08] px-3 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-5 items-center gap-0.5">
                      {[0, 0.12, 0.24, 0.08, 0.3, 0.18].map((delay, i) => (
                        <span
                          key={i}
                          className="h-4 w-0.5 rounded-full bg-[#10B981] animate-voice-bar"
                          style={{ animationDelay: `${delay}s` }}
                        />
                      ))}
                    </div>
                    <span className="truncate text-[12px] font-medium text-[#A7F3D0]">
                      {interimText || "Ouvindo em pt-BR... fale seu comando"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={toggleVoice}
                    className="shrink-0 rounded-md bg-[#10B981]/20 px-2 py-1 text-[11px] font-medium text-[#D1FAE5] hover:bg-[#10B981]/30 cursor-pointer"
                  >
                    Parar
                  </button>
                </div>
              )}

              {/* Attached files pills */}
              {attachedFiles.length > 0 && (
                <div className="mb-2 flex flex-wrap gap-1.5 px-1">
                  {attachedFiles.map((f) => (
                    <span
                      key={f.name}
                      className="inline-flex items-center gap-1.5 rounded-md border border-[#2B3140] bg-[#0F1115] px-2 py-0.5 font-mono text-[11px] text-[#D4D4D8]"
                    >
                      <Paperclip className="h-3 w-3 text-[#71717A]" />
                      {f.name}
                      <button
                        type="button"
                        onClick={() =>
                          setAttachedFiles((prev) =>
                            prev.filter((x) => x.name !== f.name)
                          )
                        }
                        className="text-[#71717A] hover:text-white cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void submitPrompt(prompt);
                  }
                }}
                placeholder="Fale (Alt+V) ou digite o que o KODA deve fazer... Ex: 'Cria um obby no Roblox Studio'"
                className="max-h-40 w-full resize-none bg-transparent px-1.5 py-1 text-[14px] leading-relaxed text-[#F4F4F5] placeholder-[#71717A] outline-none"
              />

              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#222630]/80 pt-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={targetApp}
                    onChange={(e) => setTargetApp(e.target.value)}
                    aria-label="Programa alvo"
                    className="h-7 rounded-lg border border-[#262B36] bg-[#0F1115] px-2 text-[11.5px] font-medium text-[#D4D4D8] outline-none hover:border-[#3B4252]"
                  >
                    <option value="auto">Alvo: Auto</option>
                    <option value="blender">Blender 3D</option>
                    <option value="roblox">Roblox Studio</option>
                    <option value="game">Jogo HTML5</option>
                    <option value="godot">Godot</option>
                    <option value="unity">Unity</option>
                    <option value="system">PC / Arquivos</option>
                  </select>

                  <select
                    value={autonomyMode}
                    onChange={(e) =>
                      setAutonomyMode(e.target.value as "ask" | "semi" | "auto")
                    }
                    aria-label="Modo de autonomia"
                    className="h-7 rounded-lg border border-[#262B36] bg-[#0F1115] px-2 text-[11.5px] font-medium text-[#D4D4D8] outline-none hover:border-[#3B4252]"
                  >
                    <option value="ask">Pedir aprovação</option>
                    <option value="semi">Semi-autônomo</option>
                    <option value="auto">Autônomo</option>
                  </select>

                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept=".py,.lua,.luau,.js,.ts,.tsx,.html,.css,.json,.md,.txt,.cs,.gd,.ps1,.sh,.bat"
                    onChange={handleAttachFiles}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#262B36] bg-[#0F1115] text-[#A1A1AA] hover:border-[#3B4252] hover:text-white cursor-pointer"
                    title="Anexar arquivo de código do seu PC"
                    aria-label="Anexar arquivo"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={toggleVoice}
                    disabled={!voiceSupported}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition cursor-pointer disabled:opacity-40 ${
                      listening
                        ? "voice-orb-active border-[#10B981] bg-[#10B981] text-[#042116]"
                        : "border-[#2B3140] bg-[#0F1115] text-[#D4D4D8] hover:border-[#10B981]/60 hover:text-[#34D399]"
                    }`}
                    title={
                      voiceSupported
                        ? listening
                          ? "Parar de ouvir"
                          : "Falar comando por voz (Alt+V)"
                        : "Voz indisponível neste navegador"
                    }
                    aria-label="Comando de voz"
                  >
                    {listening ? (
                      <MicOff className="h-4 w-4" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!prompt.trim() || sending}
                    onClick={() => void submitPrompt(prompt)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#10B981] text-[#042116] transition hover:bg-[#34D399] disabled:bg-[#262B36] disabled:text-[#52525B] cursor-pointer disabled:cursor-not-allowed"
                    title="Enviar comando (Enter)"
                    aria-label="Enviar"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ArrowUp className="h-4 w-4" strokeWidth={2.4} />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <p className="mt-1.5 text-center text-[11px] text-[#52525B]">
              {onlineDevice
                ? `Conectado a ${onlineDevice.hostname} · Ações de risco elevado sempre exigem sua confirmação.`
                : "Modo Sandbox ativo · Arquivos são salvos no workspace. Conecte a Ponte do PC para controlar programas reais."}
            </p>
          </div>
        </div>
      </section>

      {/* Right Live Inspector Pane */}
      {inspectorOpen && (
        <div className="hidden h-full w-[360px] shrink-0 lg:block xl:w-[410px] 2xl:w-[460px]">
          <InspectorPane
            files={projectFiles}
            runs={detail?.runs ?? []}
            projectId={currentProject?.id ?? null}
            projectCategory={currentProject?.category ?? "code"}
            onFilesChanged={async () => {
              if (detail?.thread.id) await loadThread(detail.thread.id);
              else if (currentProject?.id) await loadProjectFiles(currentProject.id);
              await refreshBootstrap();
            }}
            onQuickPrompt={(p, app) =>
              void submitPrompt(p, { overrideTargetApp: app })
            }
          />
        </div>
      )}
    </div>
  );
}
