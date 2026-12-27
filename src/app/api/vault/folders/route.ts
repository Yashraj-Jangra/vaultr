export const runtime = "nodejs";

/**
 * /api/vault/folders
 *
 * GET    — list all folders for the current user (items + custom empty folders) with counts
 * POST   — create a new folder (adds to user_profiles.custom_folders)
 * PATCH  — rename a folder (updates items & user_profiles.custom_folders)
 * DELETE — delete a folder (updates/trashes items & removes from user_profiles.custom_folders)
 */

import { NextRequest, NextResponse } from "next/server";
import { verifyUserToken } from "@/lib/auth/verifyUser";
import { db } from "@/db";
import { vaultItems, userProfiles } from "@/db/schema";
import { eq, and, isNotNull, sql, or, isNull } from "drizzle-orm";
import { z } from "zod";

const CreateFolderSchema = z.object({
  name: z.string().min(1).max(100),
});

const RenameFolderSchema = z.object({
  from: z.string().min(1).max(100),
  to: z.string().min(1).max(100),
});

const DeleteFolderSchema = z.object({
  name: z.string().min(1).max(100),
  disposition: z.enum(["uncategorize", "trash"]).default("uncategorize"),
});

function normalizeFolderPath(raw: string): { path: string; segments: string[] } | { error: string } {
  const segments = raw
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);

  if (segments.length === 0) {
    return { error: "Folder path cannot be empty" };
  }
  if (segments.some((s) => s === "." || s === "..")) {
    return { error: "Folder path contains invalid traversal segment" };
  }
  if (segments.length > 3) {
    return { error: "Folder paths can have at most 3 levels (e.g. Work/Projects/Alpha)" };
  }
  return { path: segments.join("/"), segments };
}

type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

function cleanCustomFolderList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return Array.from(
    new Set(
      raw.filter((f): f is string => typeof f === "string" && f.trim().length > 0)
    )
  ).sort();
}

async function getStoredCustomFolders(userId: string): Promise<string[]> {
  const profile = await db
    .select({ customFolders: userProfiles.customFolders })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .limit(1);

  return cleanCustomFolderList(profile[0]?.customFolders);
}

async function mutateStoredCustomFolders(
  tx: DbTx,
  userId: string,
  updater: (current: string[]) => string[]
): Promise<string[]> {
  await tx
    .insert(userProfiles)
    .values({ userId, customFolders: [] })
    .onConflictDoNothing({ target: userProfiles.userId });

  const locked = await tx
    .select({ customFolders: userProfiles.customFolders })
    .from(userProfiles)
    .where(eq(userProfiles.userId, userId))
    .for("update")
    .limit(1);

  const current = cleanCustomFolderList(locked[0]?.customFolders);
  const nextUnique = cleanCustomFolderList(updater(current));

  await tx
    .update(userProfiles)
    .set({ customFolders: nextUnique })
    .where(eq(userProfiles.userId, userId));

  return nextUnique;
}

// ── GET: list folders with counts (including empty custom folders) ─────────────
export async function GET(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);

    // 1. Get active item folder counts
    const rows = await db
      .select({
        folder: vaultItems.folder,
        count: sql<number>`cast(count(*) as integer)`,
      })
      .from(vaultItems)
      .where(
        and(
          eq(vaultItems.userId, user.id),
          isNotNull(vaultItems.folder),
          isNull(vaultItems.deletedAt)
        )
      )
      .groupBy(vaultItems.folder);

    const folderMap = new Map<string, number>();
    rows.forEach((r) => {
      if (r.folder) folderMap.set(r.folder, r.count);
    });

    // 2. Get user custom folders
    const customList = await getStoredCustomFolders(user.id);
    customList.forEach((cf) => {
      if (cf && typeof cf === "string") {
        const parts = cf.split("/").filter(Boolean);
        for (let i = 1; i <= parts.length; i++) {
          const path = parts.slice(0, i).join("/");
          if (!folderMap.has(path)) {
            folderMap.set(path, 0);
          }
        }
      }
    });

    const folders = Array.from(folderMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name));

    return NextResponse.json({ folders });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[GET /api/vault/folders]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// ── POST: create a new empty folder ────────────────────────────────────────────
export async function POST(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const parsed = CreateFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    const normalized = normalizeFolderPath(parsed.data.name);
    if ("error" in normalized) {
      return NextResponse.json({ error: normalized.error }, { status: 422 });
    }

    const fullPath = normalized.path;
    const newPaths: string[] = [];
    for (let i = 1; i <= normalized.segments.length; i++) {
      newPaths.push(normalized.segments.slice(0, i).join("/"));
    }

    const updatedCustom = await db.transaction((tx) =>
      mutateStoredCustomFolders(tx, user.id, (current) => [...current, ...newPaths])
    );

    return NextResponse.json({ success: true, folder: fullPath, customFolders: updatedCustom });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[POST /api/vault/folders]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// ── PATCH: rename a folder (including all subfolders) ──────────────────────────
export async function PATCH(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const parsed = RenameFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    const from = parsed.data.from;
    const normTo = normalizeFolderPath(parsed.data.to);
    if ("error" in normTo) {
      return NextResponse.json({ error: normTo.error }, { status: 422 });
    }

    const to = normTo.path;

    if (from === to) {
      return NextResponse.json({ updated: 0 });
    }

    const fromPrefix = `${from}/`;
    // 1-indexed for Postgres substring: extracts the '/' prefix and nested path (e.g. from 'Work/Project', extracts '/Project' to concatenate with '${to}')
    const fromLen = from.length + 1;

    const { updatedCount, uniqueCustom } = await db.transaction(async (tx) => {
      // Lock user_profiles before vault_items to match the vault-wipe lock order
      // and prevent concurrent folder/wipe deadlocks.
      const unique = await mutateStoredCustomFolders(tx, user.id, (currentCustom) =>
        currentCustom.map((f) => {
          if (f === from) return to;
          if (f.startsWith(fromPrefix)) return `${to}/${f.slice(fromPrefix.length)}`;
          return f;
        })
      );

      const updated = await tx
        .update(vaultItems)
        .set({
          folder: sql`CASE 
            WHEN ${vaultItems.folder} = ${from} THEN ${to}::text
            WHEN starts_with(${vaultItems.folder}, ${fromPrefix}) THEN ${to} || substring(${vaultItems.folder} from ${fromLen})
            ELSE ${vaultItems.folder}
          END`,
          updatedAt: sql`GREATEST(NOW(), COALESCE(${vaultItems.updatedAt}, to_timestamp(0)) + interval '1 millisecond')`,
        })
        .where(
          and(
            eq(vaultItems.userId, user.id),
            or(
              eq(vaultItems.folder, from),
              sql<boolean>`starts_with(${vaultItems.folder}, ${fromPrefix})`
            )
          )
        )
        .returning({ id: vaultItems.id });

      return { updatedCount: updated.length, uniqueCustom: unique };
    });

    return NextResponse.json({ updated: updatedCount, to, customFolders: uniqueCustom });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[PATCH /api/vault/folders]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

// ── DELETE: delete a folder (including all subfolders) ─────────────────────────
export async function DELETE(req: NextRequest) {
  try {
    const user = await verifyUserToken(req);
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const parsed = DeleteFolderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten().fieldErrors },
        { status: 422 }
      );
    }

    const name = parsed.data.name;
    const { disposition } = parsed.data;
    const namePrefix = `${name}/`;

    const { updatedCount, uniqueCustom } = await db.transaction(async (tx) => {
      // Lock user_profiles before vault_items to match the vault-wipe lock order
      // and prevent concurrent folder/wipe deadlocks.
      const unique = await mutateStoredCustomFolders(tx, user.id, (currentCustom) =>
        currentCustom.filter((f) => f !== name && !f.startsWith(namePrefix))
      );

      const monotonicUpdatedAt = sql`GREATEST(NOW(), COALESCE(${vaultItems.updatedAt}, to_timestamp(0)) + interval '1 millisecond')`;
      const updatePayload =
        disposition === "trash"
          ? { deletedAt: new Date(), updatedAt: monotonicUpdatedAt }
          : { folder: null, updatedAt: monotonicUpdatedAt };

      const updated = await tx
        .update(vaultItems)
        .set(updatePayload)
        .where(
          and(
            eq(vaultItems.userId, user.id),
            or(
              eq(vaultItems.folder, name),
              sql<boolean>`starts_with(${vaultItems.folder}, ${namePrefix})`
            )
          )
        )
        .returning({ id: vaultItems.id });

      return { updatedCount: updated.length, uniqueCustom: unique };
    });

    return NextResponse.json({ updated: updatedCount, disposition, customFolders: uniqueCustom });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[DELETE /api/vault/folders]", err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
