import { db } from "@/db";
import { bridgeDevices, managedApps } from "@/db/schema";
import { ensureSeeded } from "@/db/seed";
import { authenticateBridgeRequest } from "@/lib/server-helpers";
import { eq } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const heartbeatSchema = z.object({
  hostname: z.string().trim().max(120).optional(),
  os: z.string().trim().max(120).optional(),
  arch: z.string().trim().max(40).optional(),
  bridgeVersion: z.string().trim().max(40).optional(),
  safeRootDir: z.string().trim().max(260).nullable().optional(),
  cpuPercent: z.number().min(0).max(100).optional(),
  ramPercent: z.number().min(0).max(100).optional(),
  ramTotalGb: z.number().min(1).max(1024).optional(),
  gpuName: z.string().trim().max(120).optional(),
  gpuPercent: z.number().min(0).max(100).optional(),
  activeWindow: z.string().trim().max(200).optional(),
  detectedApps: z
    .array(
      z.object({
        slug: z.string().max(60),
        name: z.string().max(100),
        path: z.string().max(400),
        version: z.string().max(60).optional(),
      })
    )
    .max(60)
    .optional(),
});

export async function POST(req: Request) {
  try {
    await ensureSeeded();
    const device = await authenticateBridgeRequest(req);
    if (!device) {
      return Response.json({ error: "Token da Ponte inválido." }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const parsed = heartbeatSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Payload de heartbeat inválido." }, { status: 400 });
    }

    const d = parsed.data;
    await db
      .update(bridgeDevices)
      .set({
        hostname: d.hostname ?? device.hostname,
        os: d.os ?? device.os,
        arch: d.arch ?? device.arch,
        bridgeVersion: d.bridgeVersion ?? device.bridgeVersion,
        safeRootDir:
          d.safeRootDir !== undefined ? d.safeRootDir : device.safeRootDir,
        cpuPercent:
          d.cpuPercent !== undefined ? Math.round(d.cpuPercent) : device.cpuPercent,
        ramPercent:
          d.ramPercent !== undefined ? Math.round(d.ramPercent) : device.ramPercent,
        ramTotalGb:
          d.ramTotalGb !== undefined ? Math.round(d.ramTotalGb) : device.ramTotalGb,
        gpuName: d.gpuName ?? device.gpuName,
        gpuPercent:
          d.gpuPercent !== undefined ? Math.round(d.gpuPercent) : device.gpuPercent,
        activeWindow: d.activeWindow ?? device.activeWindow,
        detectedApps: d.detectedApps ?? device.detectedApps,
        lastSeenAt: new Date(),
      })
      .where(eq(bridgeDevices.id, device.id));

    if (d.detectedApps && d.detectedApps.length > 0) {
      const slugs = new Set(d.detectedApps.map((a) => a.slug));
      const allApps = await db.select().from(managedApps);
      for (const app of allApps) {
        const installed = slugs.has(app.slug);
        if (app.isInstalled !== installed) {
          await db
            .update(managedApps)
            .set({ isInstalled: installed })
            .where(eq(managedApps.id, app.id));
        }
      }
    }

    return Response.json({ ok: true, serverTime: new Date().toISOString() });
  } catch (err) {
    console.error("[POST /api/bridge/heartbeat]", err);
    return Response.json({ error: "Erro no heartbeat." }, { status: 500 });
  }
}
