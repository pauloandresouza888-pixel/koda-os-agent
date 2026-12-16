import { db } from "@/db";
import {
  agentRuns,
  bridgeDevices,
  projects,
  threads,
  workspaceFiles,
} from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import {
  getActiveSettingsRow,
  serializeBridgeDevice,
  serializeSettings,
} from "@/lib/server-helpers";
import { asc, desc, eq, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSeeded();

    const [projectRows, fileCounts, threadRows, deviceRows, settingsRow, pendingRows] =
      await Promise.all([
        db.select().from(projects).orderBy(asc(projects.createdAt)),
        db
          .select({
            projectId: workspaceFiles.projectId,
            count: sql<number>`count(*)::int`,
          })
          .from(workspaceFiles)
          .groupBy(workspaceFiles.projectId),
        db.select().from(threads).orderBy(desc(threads.updatedAt)).limit(40),
        db
          .select()
          .from(bridgeDevices)
          .where(eq(bridgeDevices.isRevoked, false))
          .orderBy(desc(bridgeDevices.lastSeenAt), asc(bridgeDevices.createdAt)),
        getActiveSettingsRow(),
        db
          .select({ id: agentRuns.id })
          .from(agentRuns)
          .where(eq(agentRuns.status, "awaiting_approval")),
      ]);

    const countMap = new Map(fileCounts.map((r) => [r.projectId, Number(r.count)]));

    return Response.json({
      projects: projectRows.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        category: p.category,
        localPath: p.localPath,
        isActive: p.isActive,
        fileCount: countMap.get(p.id) ?? 0,
        createdAt: p.createdAt.toISOString(),
        updatedAt: p.updatedAt.toISOString(),
      })),
      threads: threadRows.map((t) => ({
        id: t.id,
        projectId: t.projectId,
        title: t.title,
        status: t.status,
        targetApp: t.targetApp,
        autonomyMode: t.autonomyMode,
        executionMode: t.executionMode,
        createdAt: t.createdAt.toISOString(),
        updatedAt: t.updatedAt.toISOString(),
      })),
      devices: deviceRows.map(serializeBridgeDevice),
      settings: serializeSettings(settingsRow),
      pendingApprovals: pendingRows.length,
    });
  } catch (err) {
    console.error("[GET /api/bootstrap]", err);
    return Response.json(
      { error: "Erro ao carregar estado inicial do KODA." },
      { status: 500 }
    );
  }
}
