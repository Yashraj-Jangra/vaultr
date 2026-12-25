export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/auth/verifyAdmin";
import { db } from "@/db";
import { sql } from "drizzle-orm";
import * as schema from "@/db/schema";
import { clampPagination, redactRow } from "@/lib/adminDbSafety";

// Map URL slugs to actual Drizzle table objects
const tableMap: Record<string, any> = {
  "vault_items": schema.vaultItems,
  "user_profiles": schema.userProfiles,
  "audit_logs": schema.auditLogs,
  "support_tickets": schema.supportTickets,
  "ticket_messages": schema.ticketMessages,
  "email_logs": schema.emailLogs,
  "config_system": schema.configSystem,
  "user": schema.user,
  "session": schema.session,
  "account": schema.account,
};

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ table: string }> }
) {
  try {
    await verifyAdminToken(req);
    const { table } = await params;

    const dbTable = tableMap[table];
    if (!dbTable) {
      return NextResponse.json({ error: "Table not found or not exposed" }, { status: 404 });
    }

    const url = new URL(req.url);
    const { limit, offset } = clampPagination(
      url.searchParams.get("limit"),
      url.searchParams.get("offset")
    );

    // Dynamic query using drizzle
    // Due to dynamic typing, we use SQL count for total and raw select for data

    // To get a quick count:
    const countRes = await db.execute(sql`SELECT COUNT(*) as count FROM ${dbTable}`);
    const total = Number((countRes as any).rows?.[0]?.count ?? 0);

    // To get the rows with sensitive token/credential columns redacted
    const rawRows = await db.select().from(dbTable).limit(limit).offset(offset);
    const rows = rawRows.map((row: Record<string, unknown>) => redactRow(table, row));

    return NextResponse.json({ rows, total, limit, offset });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error(`[admin/database GET]`, err);
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
