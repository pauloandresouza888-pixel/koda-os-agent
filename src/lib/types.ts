import type { PermissionsMap } from "@/db/schema";

export type ProjectDTO = {
  id: string;
  name: string;
  slug: string;
  description: string;
  category: string;
  localPath: string | null;
  isActive: boolean;
  fileCount?: number;
  createdAt: string;
  updatedAt: string;
};

export type WorkspaceFileDTO = {
  id: string;
  projectId: string;
  path: string;
  language: string;
  content: string;
  previousContent: string | null;
  sizeBytes: number;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
};

export type ThreadDTO = {
  id: string;
  projectId: string;
  title: string;
  status: string;
  targetApp: string;
  autonomyMode: string;
  executionMode: string;
  createdAt: string;
  updatedAt: string;
};

export type MessageDTO = {
  id: string;
  threadId: string;
  role: "user" | "assistant" | "system";
  content: string;
  inputSource: string;
  runId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
};

export type ToolCallDTO = {
  id: string;
  runId: string;
  threadId: string;
  stepOrder: number;
  toolName: string;
  category: string;
  title: string;
  description: string;
  riskLevel: "low" | "medium" | "high";
  requiresApproval: boolean;
  status:
    | "pending"
    | "awaiting_approval"
    | "running"
    | "dispatched"
    | "completed"
    | "rejected"
    | "failed"
    | "cancelled";
  args: Record<string, unknown>;
  output: string | null;
  diffPreview: string | null;
  affectedFilePath: string | null;
  durationMs: number | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
};

export type AgentRunDTO = {
  id: string;
  threadId: string;
  projectId: string;
  prompt: string;
  planSummary: string;
  engine: string;
  executionMode: string;
  status: string;
  error: string | null;
  startedAt: string;
  completedAt: string | null;
  toolCalls: ToolCallDTO[];
};

export type BridgeDeviceDTO = {
  id: string;
  name: string;
  hostname: string;
  os: string;
  arch: string;
  bridgeVersion: string;
  tokenPrefix: string;
  isRevoked: boolean;
  isOnline: boolean;
  safeRootDir: string | null;
  cpuPercent: number;
  ramPercent: number;
  ramTotalGb: number;
  gpuName: string | null;
  gpuPercent: number;
  activeWindow: string | null;
  latestScreenshot: string | null;
  detectedApps: Array<{ slug: string; name: string; path: string; version?: string }>;
  lastSeenAt: string | null;
  createdAt: string;
};

export type ManagedAppDTO = {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  executableWindows: string | null;
  executableMac: string | null;
  executableLinux: string | null;
  bridgeCapability: string;
  accentColor: string;
  iconKey: string;
  isInstalled: boolean;
  isPinned: boolean;
  version: string | null;
  quickPrompts: string[];
};

export type MacroDTO = {
  id: string;
  name: string;
  voiceTrigger: string;
  description: string;
  category: string;
  promptTemplate: string;
  targetApp: string;
  stepsPreview: string[];
  isFavorite: boolean;
  runCount: number;
  lastRunAt: string | null;
};

export type AppSettingsDTO = {
  id: string;
  aiProvider: string;
  aiModel: string;
  hasApiKey: boolean;
  apiKeyMasked: string | null;
  ollamaUrl: string;
  defaultAutonomy: string;
  voiceEnabled: boolean;
  voiceAutoSend: boolean;
  voiceTtsReply: boolean;
  voiceWakeWord: string;
  voiceLanguage: string;
  permissions: PermissionsMap;
  updatedAt: string;
};

export type AuditLogDTO = {
  id: string;
  action: string;
  actor: string;
  target: string | null;
  riskLevel: string;
  status: string;
  details: string | null;
  createdAt: string;
};

export type ThreadDetailDTO = {
  thread: ThreadDTO;
  messages: MessageDTO[];
  runs: AgentRunDTO[];
  files: WorkspaceFileDTO[];
};
