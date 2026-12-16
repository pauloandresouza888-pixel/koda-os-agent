import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export type PermissionsMap = {
  filesRead: "allow" | "ask" | "deny";
  filesWrite: "allow" | "ask" | "deny";
  filesDelete: "allow" | "ask" | "deny";
  terminal: "allow" | "ask" | "deny";
  appsLaunch: "allow" | "ask" | "deny";
  blenderScript: "allow" | "ask" | "deny";
  robloxSync: "allow" | "ask" | "deny";
  guiControl: "allow" | "ask" | "deny";
  screenCapture: "allow" | "ask" | "deny";
};

export const DEFAULT_PERMISSIONS: PermissionsMap = {
  filesRead: "allow",
  filesWrite: "allow",
  filesDelete: "ask",
  terminal: "ask",
  appsLaunch: "ask",
  blenderScript: "allow",
  robloxSync: "allow",
  guiControl: "ask",
  screenCapture: "ask",
};

export const projects = pgTable("projects", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description").notNull(),
  category: text("category").notNull().default("code"),
  localPath: text("local_path"),
  isActive: boolean("is_active").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const workspaceFiles = pgTable(
  "workspace_files",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    path: text("path").notNull(),
    language: text("language").notNull().default("text"),
    content: text("content").notNull(),
    previousContent: text("previous_content"),
    sizeBytes: integer("size_bytes").notNull().default(0),
    updatedBy: text("updated_by").notNull().default("user"),
    createdAt: timestamp("created_at").notNull().defaultNow(),
    updatedAt: timestamp("updated_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("workspace_files_project_path_idx").on(
      table.projectId,
      table.path
    ),
  ]
);

export const threads = pgTable("threads", {
  id: text("id").primaryKey(),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  status: text("status").notNull().default("idle"),
  targetApp: text("target_app").notNull().default("auto"),
  autonomyMode: text("autonomy_mode").notNull().default("ask"),
  executionMode: text("execution_mode").notNull().default("sandbox"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const messages = pgTable("messages", {
  id: text("id").primaryKey(),
  threadId: text("thread_id")
    .notNull()
    .references(() => threads.id, { onDelete: "cascade" }),
  role: text("role").notNull(),
  content: text("content").notNull(),
  inputSource: text("input_source").notNull().default("text"),
  runId: text("run_id"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const agentRuns = pgTable("agent_runs", {
  id: text("id").primaryKey(),
  threadId: text("thread_id")
    .notNull()
    .references(() => threads.id, { onDelete: "cascade" }),
  projectId: text("project_id")
    .notNull()
    .references(() => projects.id, { onDelete: "cascade" }),
  prompt: text("prompt").notNull(),
  planSummary: text("plan_summary").notNull(),
  engine: text("engine").notNull().default("koda-codex-v2"),
  executionMode: text("execution_mode").notNull().default("sandbox"),
  status: text("status").notNull().default("running"),
  error: text("error"),
  startedAt: timestamp("started_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
});

export const toolCalls = pgTable("tool_calls", {
  id: text("id").primaryKey(),
  runId: text("run_id")
    .notNull()
    .references(() => agentRuns.id, { onDelete: "cascade" }),
  threadId: text("thread_id")
    .notNull()
    .references(() => threads.id, { onDelete: "cascade" }),
  stepOrder: integer("step_order").notNull(),
  toolName: text("tool_name").notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  riskLevel: text("risk_level").notNull().default("low"),
  requiresApproval: boolean("requires_approval").notNull().default(false),
  status: text("status").notNull().default("pending"),
  args: jsonb("args").$type<Record<string, unknown>>().notNull().default({}),
  output: text("output"),
  diffPreview: text("diff_preview"),
  affectedFilePath: text("affected_file_path"),
  durationMs: integer("duration_ms"),
  startedAt: timestamp("started_at"),
  completedAt: timestamp("completed_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const bridgeDevices = pgTable("bridge_devices", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  hostname: text("hostname").notNull(),
  os: text("os").notNull().default("Windows 11"),
  arch: text("arch").notNull().default("x64"),
  bridgeVersion: text("bridge_version").notNull().default("2.4.0"),
  tokenHash: text("token_hash").notNull().unique(),
  tokenEncrypted: text("token_encrypted").notNull(),
  tokenPrefix: text("token_prefix").notNull(),
  isRevoked: boolean("is_revoked").notNull().default(false),
  safeRootDir: text("safe_root_dir"),
  cpuPercent: integer("cpu_percent").notNull().default(0),
  ramPercent: integer("ram_percent").notNull().default(0),
  ramTotalGb: integer("ram_total_gb").notNull().default(16),
  gpuName: text("gpu_name"),
  gpuPercent: integer("gpu_percent").notNull().default(0),
  activeWindow: text("active_window"),
  latestScreenshot: text("latest_screenshot"),
  detectedApps: jsonb("detected_apps")
    .$type<Array<{ slug: string; name: string; path: string; version?: string }>>()
    .notNull()
    .default([]),
  lastSeenAt: timestamp("last_seen_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const managedApps = pgTable("managed_apps", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  category: text("category").notNull().default("system"),
  description: text("description").notNull(),
  executableWindows: text("executable_windows"),
  executableMac: text("executable_mac"),
  executableLinux: text("executable_linux"),
  bridgeCapability: text("bridge_capability").notNull(),
  accentColor: text("accent_color").notNull().default("#3B82F6"),
  iconKey: text("icon_key").notNull().default("box"),
  isInstalled: boolean("is_installed").notNull().default(false),
  isPinned: boolean("is_pinned").notNull().default(true),
  version: text("version"),
  quickPrompts: jsonb("quick_prompts").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const macros = pgTable("macros", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  voiceTrigger: text("voice_trigger").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull().default("produtividade"),
  promptTemplate: text("prompt_template").notNull(),
  targetApp: text("target_app").notNull().default("auto"),
  stepsPreview: jsonb("steps_preview").$type<string[]>().notNull().default([]),
  isFavorite: boolean("is_favorite").notNull().default(false),
  runCount: integer("run_count").notNull().default(0),
  lastRunAt: timestamp("last_run_at"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});

export const appSettings = pgTable("app_settings", {
  id: text("id").primaryKey(),
  aiProvider: text("ai_provider").notNull().default("builtin"),
  aiModel: text("ai_model").notNull().default("koda-codex-v2"),
  apiKeyEncrypted: text("api_key_encrypted"),
  apiKeyMasked: text("api_key_masked"),
  ollamaUrl: text("ollama_url").notNull().default("http://127.0.0.1:11434"),
  defaultAutonomy: text("default_autonomy").notNull().default("ask"),
  voiceEnabled: boolean("voice_enabled").notNull().default(true),
  voiceAutoSend: boolean("voice_auto_send").notNull().default(false),
  voiceTtsReply: boolean("voice_tts_reply").notNull().default(false),
  voiceWakeWord: text("voice_wake_word").notNull().default("ei koda"),
  voiceLanguage: text("voice_language").notNull().default("pt-BR"),
  permissions: jsonb("permissions")
    .$type<PermissionsMap>()
    .notNull()
    .default(DEFAULT_PERMISSIONS),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const auditLogs = pgTable("audit_logs", {
  id: text("id").primaryKey(),
  action: text("action").notNull(),
  actor: text("actor").notNull().default("user"),
  target: text("target"),
  riskLevel: text("risk_level").notNull().default("low"),
  status: text("status").notNull().default("ok"),
  details: text("details"),
  createdAt: timestamp("created_at").notNull().defaultNow(),
});
