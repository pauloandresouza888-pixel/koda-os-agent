import { db } from "@/db";
import {
  agentRuns,
  appSettings,
  auditLogs,
  bridgeDevices,
  DEFAULT_PERMISSIONS,
  messages,
  threads,
  toolCalls,
  workspaceFiles,
} from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { hashToken, newId, safeEqualHex } from "@/lib/crypto";
import type {
  AgentRunDTO,
  AppSettingsDTO,
  BridgeDeviceDTO,
  MessageDTO,
  ThreadDetailDTO,
  ThreadDTO,
  ToolCallDTO,
  WorkspaceFileDTO,
} from "@/lib/types";
import { asc, desc, eq } from "drizzle-orm";

export const BRIDGE_ONLINE_WINDOW_MS = 30_000;

export function isBridgeOnline(lastSeenAt: Date | null | undefined, isRevoked = false): boolean {
  if (isRevoked || !lastSeenAt) return false;
  return Date.now() - lastSeenAt.getTime() <= BRIDGE_ONLINE_WINDOW_MS;
}

export function serializeBridgeDevice(
  row: typeof bridgeDevices.$inferSelect
): BridgeDeviceDTO {
  return {
    id: row.id,
    name: row.name,
    hostname: row.hostname,
    os: row.os,
    arch: row.arch,
    bridgeVersion: row.bridgeVersion,
    tokenPrefix: row.tokenPrefix,
    isRevoked: row.isRevoked,
    isOnline: isBridgeOnline(row.lastSeenAt, row.isRevoked),
    safeRootDir: row.safeRootDir,
    cpuPercent: row.cpuPercent,
    ramPercent: row.ramPercent,
    ramTotalGb: row.ramTotalGb,
    gpuName: row.gpuName,
    gpuPercent: row.gpuPercent,
    activeWindow: row.activeWindow,
    latestScreenshot: row.latestScreenshot,
    detectedApps: Array.isArray(row.detectedApps) ? row.detectedApps : [],
    lastSeenAt: row.lastSeenAt ? row.lastSeenAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function serializeSettings(
  row: typeof appSettings.$inferSelect
): AppSettingsDTO {
  return {
    id: row.id,
    aiProvider: row.aiProvider,
    aiModel: row.aiModel,
    hasApiKey: Boolean(row.apiKeyEncrypted),
    apiKeyMasked: row.apiKeyMasked,
    ollamaUrl: row.ollamaUrl,
    defaultAutonomy: row.defaultAutonomy,
    voiceEnabled: row.voiceEnabled,
    voiceAutoSend: row.voiceAutoSend,
    voiceTtsReply: row.voiceTtsReply,
    voiceWakeWord: row.voiceWakeWord,
    voiceLanguage: row.voiceLanguage,
    permissions: row.permissions ?? DEFAULT_PERMISSIONS,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function getActiveSettingsRow() {
  await ensureSeeded();
  const rows = await db
    .select()
    .from(appSettings)
    .where(eq(appSettings.id, "default"))
    .limit(1);
  if (rows[0]) return rows[0];
  const [created] = await db
    .insert(appSettings)
    .values({
      id: "default",
      permissions: DEFAULT_PERMISSIONS,
    })
    .returning();
  return created;
}

export async function getOnlineBridgeDevice() {
  await ensureSeeded();
  const devices = await db
    .select()
    .from(bridgeDevices)
    .where(eq(bridgeDevices.isRevoked, false))
    .orderBy(desc(bridgeDevices.lastSeenAt));
  return devices.find((d) => isBridgeOnline(d.lastSeenAt, d.isRevoked)) ?? null;
}

export async function authenticateBridgeRequest(req: Request) {
  const auth = req.headers.get("authorization") || "";
  const match = auth.match(/^Bearer\s+(.+)$/i);
  if (!match) return null;
  const rawToken = match[1].trim();
  if (!rawToken || rawToken.length < 16) return null;
  const digest = hashToken(rawToken);
  const candidates = await db
    .select()
    .from(bridgeDevices)
    .where(eq(bridgeDevices.isRevoked, false));
  for (const dev of candidates) {
    if (safeEqualHex(dev.tokenHash, digest)) {
      return dev;
    }
  }
  return null;
}

export async function logAudit(entry: {
  action: string;
  actor?: string;
  target?: string;
  riskLevel?: string;
  status?: string;
  details?: string;
}) {
  try {
    await db.insert(auditLogs).values({
      id: newId("aud"),
      action: entry.action,
      actor: entry.actor ?? "user",
      target: entry.target ?? null,
      riskLevel: entry.riskLevel ?? "low",
      status: entry.status ?? "ok",
      details: entry.details ?? null,
    });
  } catch {
    // Audit logging should never crash user flow
  }
}

export async function getThreadDetail(threadId: string): Promise<ThreadDetailDTO | null> {
  await ensureSeeded();
  const [threadRow] = await db
    .select()
    .from(threads)
    .where(eq(threads.id, threadId))
    .limit(1);
  if (!threadRow) return null;

  const [msgRows, runRows, tcRows, fileRows] = await Promise.all([
    db
      .select()
      .from(messages)
      .where(eq(messages.threadId, threadId))
      .orderBy(asc(messages.createdAt)),
    db
      .select()
      .from(agentRuns)
      .where(eq(agentRuns.threadId, threadId))
      .orderBy(asc(agentRuns.startedAt)),
    db
      .select()
      .from(toolCalls)
      .where(eq(toolCalls.threadId, threadId))
      .orderBy(asc(toolCalls.stepOrder), asc(toolCalls.createdAt)),
    db
      .select()
      .from(workspaceFiles)
      .where(eq(workspaceFiles.projectId, threadRow.projectId))
      .orderBy(asc(workspaceFiles.path)),
  ]);

  const tcByRun = new Map<string, ToolCallDTO[]>();
  for (const tc of tcRows) {
    const dto: ToolCallDTO = {
      id: tc.id,
      runId: tc.runId,
      threadId: tc.threadId,
      stepOrder: tc.stepOrder,
      toolName: tc.toolName,
      category: tc.category,
      title: tc.title,
      description: tc.description,
      riskLevel: (tc.riskLevel as ToolCallDTO["riskLevel"]) || "low",
      requiresApproval: tc.requiresApproval,
      status: tc.status as ToolCallDTO["status"],
      args: (tc.args as Record<string, unknown>) || {},
      output: tc.output,
      diffPreview: tc.diffPreview,
      affectedFilePath: tc.affectedFilePath,
      durationMs: tc.durationMs,
      startedAt: tc.startedAt ? tc.startedAt.toISOString() : null,
      completedAt: tc.completedAt ? tc.completedAt.toISOString() : null,
      createdAt: tc.createdAt.toISOString(),
    };
    const list = tcByRun.get(tc.runId) ?? [];
    list.push(dto);
    tcByRun.set(tc.runId, list);
  }

  const thread: ThreadDTO = {
    id: threadRow.id,
    projectId: threadRow.projectId,
    title: threadRow.title,
    status: threadRow.status,
    targetApp: threadRow.targetApp,
    autonomyMode: threadRow.autonomyMode,
    executionMode: threadRow.executionMode,
    createdAt: threadRow.createdAt.toISOString(),
    updatedAt: threadRow.updatedAt.toISOString(),
  };

  const serializedMsgs: MessageDTO[] = msgRows.map((m) => ({
    id: m.id,
    threadId: m.threadId,
    role: m.role as MessageDTO["role"],
    content: m.content,
    inputSource: m.inputSource,
    runId: m.runId,
    metadata: (m.metadata as Record<string, unknown>) ?? null,
    createdAt: m.createdAt.toISOString(),
  }));

  const serializedRuns: AgentRunDTO[] = runRows.map((r) => ({
    id: r.id,
    threadId: r.threadId,
    projectId: r.projectId,
    prompt: r.prompt,
    planSummary: r.planSummary,
    engine: r.engine,
    executionMode: r.executionMode,
    status: r.status,
    error: r.error,
    startedAt: r.startedAt.toISOString(),
    completedAt: r.completedAt ? r.completedAt.toISOString() : null,
    toolCalls: tcByRun.get(r.id) ?? [],
  }));

  const serializedFiles: WorkspaceFileDTO[] = fileRows.map((f) => ({
    id: f.id,
    projectId: f.projectId,
    path: f.path,
    language: f.language,
    content: f.content,
    previousContent: f.previousContent,
    sizeBytes: f.sizeBytes,
    updatedBy: f.updatedBy,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  }));

  return {
    thread,
    messages: serializedMsgs,
    runs: serializedRuns,
    files: serializedFiles,
  };
}
