export const runtime = "nodejs";

/**
 * /api/vault/stream
 *
 * Server-Sent Events endpoint for real-time vault updates.
 * Clients connect once on mount and receive push notifications when their
 * vault data changes. On receiving a 'vault_changed' event, the client
 * re-fetches from /api/vault/items.
 *
 * This implementation uses a simple polling approach under the hood
 * (checks for changes every 3s) and pushes SSE diffs to the client.
 * This keeps zero extra infrastructure (no WebSocket server needed).
 */

import { NextRequest } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { vaultItems } from "@/db/schema";
import { eq, max, count, sql } from "drizzle-orm";

const POLL_INTERVAL_MS = 3_000;
const PING_INTERVAL_MS = 25_000;
const MAX_STREAM_TTL_MS = 5 * 60 * 1000; // 5 minutes max connection lifetime

export async function GET(req: NextRequest) {
  let user: { id: string };
  try {
    user = await verifyUserToken(req);
  } catch {
    return new Response("Unauthorized", { status: 401 });
  }

  const encoder = new TextEncoder();

  async function fetchVaultSignature(): Promise<string> {
    const [result] = await db
      .select({
        latestUpdate: max(vaultItems.updatedAt),
        latestCreate: max(vaultItems.createdAt),
        totalCount: count(),
        rowDigest: sql<string>`md5(COALESCE(string_agg(${vaultItems.id}::text || ':' || COALESCE(extract(epoch from ${vaultItems.updatedAt})::text, '0') || ':' || COALESCE(extract(epoch from ${vaultItems.deletedAt})::text, ''), ',' ORDER BY ${vaultItems.id}), ''))`,
      })
      .from(vaultItems)
      .where(eq(vaultItems.userId, user.id));

    const upd = result?.latestUpdate ? new Date(result.latestUpdate).getTime() : 0;
    const crt = result?.latestCreate ? new Date(result.latestCreate).getTime() : 0;
    const cnt = Number(result?.totalCount ?? 0);
    const digest = result?.rowDigest ?? "";
    return `${upd}:${crt}:${cnt}:${digest}`;
  }

  let lastSignature = await fetchVaultSignature().catch(() => "0:0:0:");

  const stream = new ReadableStream({
    async start(controller) {
      if (req.signal.aborted) {
        try { controller.close(); } catch { /* ignore */ }
        return;
      }

      function send(data: unknown) {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
        } catch { /* client disconnected */ }
      }

      // Send initial ping to confirm connection
      send({ type: "connected" });

      // Poll for inserts, updates, imports, and hard deletions every 3 seconds
      const interval = setInterval(async () => {
        try {
          const sig = await fetchVaultSignature();
          if (sig !== lastSignature) {
            lastSignature = sig;
            send({ type: "vault_changed" });
          }
        } catch { /* db error — silently skip this tick */ }
      }, POLL_INTERVAL_MS);

      // Keep-alive ping every 25 seconds (prevents proxy timeouts)
      const keepAlive = setInterval(() => {
        send({ type: "ping" });
      }, PING_INTERVAL_MS);

      // Max connection lifetime to prevent zombie intervals
      const maxTtl = setTimeout(() => {
        clearInterval(interval);
        clearInterval(keepAlive);
        send({ type: "stream_timeout" });
        try { controller.close(); } catch { /* ignore */ }
      }, MAX_STREAM_TTL_MS);

      // Clean up when client disconnects
      req.signal.addEventListener("abort", () => {
        clearInterval(interval);
        clearInterval(keepAlive);
        clearTimeout(maxTtl);
        try { controller.close(); } catch { /* ignore */ }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type":  "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      "Connection":    "keep-alive",
      "X-Accel-Buffering": "no", // Disable nginx buffering for SSE
    },
  });
}
