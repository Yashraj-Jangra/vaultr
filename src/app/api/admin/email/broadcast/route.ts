export const runtime = "nodejs";

import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/auth/verifyAdmin";
import { createTransporter, WRAPPER, getBrandLogoAttachment } from "@/lib/emailTemplates";
import { db } from "@/db";
import { user, emailLogs } from "@/db/schema";
import { auditLog } from "@/lib/auditLog";
import { safeError } from "@/lib/safeError";

const EMAIL_BATCH_SIZE = 5;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHeaderName(value: string): string {
  return value.replace(/[\r\n"<>]/g, "").trim();
}

export async function POST(req: NextRequest) {
  try {
    const adminUser = await verifyAdminToken(req);
    let body: { fromProfileId?: unknown; subject?: unknown; message?: unknown };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
    }

    const fromProfileId = typeof body?.fromProfileId === "string" ? body.fromProfileId : undefined;
    const subject = typeof body?.subject === "string" ? body.subject.trim() : "";
    const message = typeof body?.message === "string" ? body.message : "";

    if (!subject || !message.trim()) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const conn = await createTransporter();
    if (!conn) {
      return NextResponse.json({ error: "SMTP settings not configured!" }, { status: 500 });
    }

    let fromAddress = conn.fromAddress;
    if (fromProfileId) {
      const profile = conn.smtp.profiles?.find((p: any) => p.id === fromProfileId);
      if (profile) {
        fromAddress = `"${sanitizeHeaderName(String(profile.name || ""))}" <${String(profile.email || "")}>`;
      }
    }

    const safeHtmlSubject = escapeHtml(subject);
    const safeHtmlMessage = escapeHtml(message);
    const htmlBody = WRAPPER(`
      <h2 style="margin:0 0 10px;font-size:20px;color:#111827;font-weight:600;letter-spacing:-0.015em;">${safeHtmlSubject}</h2>
      <div style="background-color:#f9fafb;border:1px solid #e5e7eb;border-radius:10px;padding:18px 20px;margin-bottom:16px;">
        <p style="margin:0;font-size:14px;color:#1f2937;line-height:1.6;white-space:pre-wrap;">${safeHtmlMessage}</p>
      </div>`);
    const attachments = getBrandLogoAttachment();

    // Fetch recipients and dispatch in bounded concurrent batches
    const allUsers = await db.select().from(user);
    const recipients = allUsers.filter((u): u is typeof u & { email: string } => Boolean(u.email));
    const results: Array<{ email: string; status: "sent" | "failed"; error?: string }> = [];

    for (let i = 0; i < recipients.length; i += EMAIL_BATCH_SIZE) {
      const chunk = recipients.slice(i, i + EMAIL_BATCH_SIZE);
      const chunkResults = await Promise.all(
        chunk.map(async (u) => {
          try {
            await conn.transporter.sendMail({
              from: fromAddress,
              to: u.email,
              subject,
              html: htmlBody,
              text: message,
              attachments,
            });

            try {
              await db.insert(emailLogs).values({
                recipient: u.email,
                subject,
                status: "sent",
              });
            } catch (logErr) {
              console.error("[admin/email/broadcast] sent log insert failed:", logErr);
            }

            return { email: u.email, status: "sent" as const };
          } catch (e: any) {
            try {
              await db.insert(emailLogs).values({
                recipient: u.email,
                subject,
                status: "failed",
                error: e?.message || "Unknown SMTP error",
              });
            } catch (logErr) {
              console.error("[admin/email/broadcast] failure log insert failed:", logErr);
            }
            return { email: u.email, status: "failed" as const, error: e?.message || "Send failed" };
          }
        })
      );
      results.push(...chunkResults);
    }

    // System audit log
    auditLog({
      ts: new Date().toISOString(),
      event: "email.broadcast",
      uid: adminUser.id,
      email: adminUser.email ?? undefined,
      meta: { subject, count: recipients.length },
    });

    return NextResponse.json({ success: true, count: recipients.length, results });
  } catch (err) {
    if (err instanceof Response) return err;
    console.error("[admin/email/broadcast POST]", err);
    return NextResponse.json({ error: safeError(err) }, { status: 500 });
  }
}
