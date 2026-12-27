import { NextRequest, NextResponse } from "next/server";
import { verifyAdminToken } from "@/lib/auth/verifyAdmin";
import { spawn } from "child_process";
import path from "path";
import os from "os";
import { randomUUID } from "crypto";
import fs from "fs/promises";
import { createWriteStream, existsSync } from "fs";
import { createGzip } from "zlib";

export async function POST(req: NextRequest) {
  try {
    await verifyAdminToken(req);

    const dbUrl = process.env.DATABASE_URL;
    if (!dbUrl) {
      return NextResponse.json({ error: "DATABASE_URL not set" }, { status: 500 });
    }

    const parsed = new URL(dbUrl);
    const pgHost = parsed.hostname;
    const pgPort = parsed.port || "5432";
    const pgUser = decodeURIComponent(parsed.username || "vaultr");
    const pgPassword = decodeURIComponent(parsed.password || "");
    const pgDatabase = parsed.pathname.slice(1) || "vaultr_db";
    const sslMode = parsed.searchParams.get("sslmode");
    const sslParam = parsed.searchParams.get("ssl")?.trim().toLowerCase();
    const sslRootCert = parsed.searchParams.get("sslrootcert");
    const sslCert = parsed.searchParams.get("sslcert");
    const sslKey = parsed.searchParams.get("sslkey");

    const mapSslParamToMode = (value?: string): string | undefined => {
      if (!value) return undefined;
      if (value === "true" || value === "1" || value === "require") {
        return "verify-full";
      }
      if (value === "no-verify") {
        return "require";
      }
      if (value === "verify-full" || value === "verify-ca" || value === "prefer" || value === "allow") {
        return value;
      }
      if (value === "false" || value === "0" || value === "disable") {
        return "disable";
      }
      return undefined;
    };

    const resolvedSslMode = sslMode || mapSslParamToMode(sslParam);
    const requiresCertVerification =
      resolvedSslMode === "verify-full" || resolvedSslMode === "verify-ca";
    const explicitRootCert = sslRootCert || process.env.PGSSLROOTCERT || undefined;
    const systemRootCert = ["/etc/ssl/certs/ca-certificates.crt", "/etc/ssl/cert.pem"].find((p) =>
      existsSync(p)
    );
    const extraCaCertPath = process.env.NODE_EXTRA_CA_CERTS;
    const hasExtraCaCert = Boolean(extraCaCertPath && existsSync(extraCaCertPath));

    let tempCombinedCaPath: string | null = null;
    let resolvedSslRootCert: string | undefined = explicitRootCert;

    if (!explicitRootCert && requiresCertVerification) {
      if (systemRootCert && hasExtraCaCert && extraCaCertPath) {
        const [systemPem, extraPem] = await Promise.all([
          fs.readFile(systemRootCert, "utf8"),
          fs.readFile(extraCaCertPath, "utf8"),
        ]);
        tempCombinedCaPath = path.join(os.tmpdir(), `vaultr-pg-ca-${randomUUID()}.pem`);
        await fs.writeFile(tempCombinedCaPath, `${systemPem.trimEnd()}\n\n${extraPem.trimStart()}`, {
          mode: 0o600,
        });
        resolvedSslRootCert = tempCombinedCaPath;
      } else {
        resolvedSslRootCert = systemRootCert || (hasExtraCaCert ? extraCaCertPath : undefined);
      }
    }

    if (!sslMode && (sslParam === "true" || sslParam === "1" || sslParam === "require") && !resolvedSslRootCert) {
      if (tempCombinedCaPath) {
        await fs.unlink(tempCombinedCaPath).catch(() => {});
      }
      return NextResponse.json(
        {
          error:
            "Cannot verify PostgreSQL TLS certificate for backup: configure sslmode/sslrootcert in DATABASE_URL or set PGSSLROOTCERT.",
        },
        { status: 500 }
      );
    }

    const backupsDir = path.join(process.cwd(), "backups");
    await fs.mkdir(backupsDir, { recursive: true });

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const filename = `backup-${timestamp}.sql.gz`;
    const filepath = path.join(backupsDir, filename);
    const tempPath = path.join(backupsDir, `${filename}.tmp`);

    try {
      await new Promise((resolve, reject) => {
        const pgDumpEnv: NodeJS.ProcessEnv = {
          ...process.env,
          PGHOST: pgHost,
          PGPORT: pgPort,
          PGUSER: pgUser,
          PGPASSWORD: pgPassword,
          PGDATABASE: pgDatabase,
          ...(resolvedSslMode ? { PGSSLMODE: resolvedSslMode } : {}),
          ...(resolvedSslRootCert ? { PGSSLROOTCERT: resolvedSslRootCert } : {}),
          ...(sslCert ? { PGSSLCERT: sslCert } : {}),
          ...(sslKey ? { PGSSLKEY: sslKey } : {}),
        };
        const pgDump = spawn("pg_dump", ["--no-owner", "--no-privileges"], {
          env: pgDumpEnv,
        });

        const gzip = createGzip();
        const outStream = createWriteStream(tempPath);
        let settled = false;
        let streamFinished = false;
        let pgDumpCode: number | null = null;
        let stderrOutput = "";

        const fail = (err: unknown) => {
          if (settled) return;
          settled = true;
          try { pgDump.kill(); } catch {}
          gzip.destroy();
          outStream.destroy();
          reject(err);
        };

        const tryResolve = () => {
          if (settled) return;
          if (streamFinished && pgDumpCode === 0) {
            settled = true;
            resolve(true);
          }
        };

        pgDump.stdout.pipe(gzip).pipe(outStream);

        pgDump.stderr.on("data", (data) => {
          stderrOutput += data.toString();
        });

        pgDump.on("error", (err: NodeJS.ErrnoException) => {
          if (err.code === "ENOENT") {
            fail(new Error("pg_dump binary is not installed in the runtime environment."));
            return;
          }
          fail(err);
        });
        gzip.on("error", fail);
        outStream.on("error", fail);
        outStream.on("finish", () => {
          streamFinished = true;
          tryResolve();
        });

        pgDump.on("close", (code) => {
          if (code !== 0) {
            fail(new Error(stderrOutput.trim() || `pg_dump exited with code ${code}`));
            return;
          }
          pgDumpCode = code;
          tryResolve();
        });
      });

      await fs.rename(tempPath, filepath);
    } catch (err) {
      await fs.unlink(tempPath).catch(() => {});
      throw err;
    } finally {
      if (tempCombinedCaPath) {
        await fs.unlink(tempCombinedCaPath).catch(() => {});
      }
    }

    return NextResponse.json({ success: true, file: filename });
  } catch (error: any) {
    if (error instanceof Response) return error;
    console.error("Backup failed:", error);
    return NextResponse.json({ error: error.message || "Failed to create backup" }, { status: 500 });
  }
}

export async function GET(req: NextRequest) {
  try {
    await verifyAdminToken(req);

    const backupsDir = path.join(process.cwd(), "backups");
    
    try {
      await fs.access(backupsDir);
    } catch {
      return NextResponse.json({ backups: [] });
    }

    const files = await fs.readdir(backupsDir);
    const backups = [];

    for (const file of files) {
      if (file.endsWith(".sql.gz")) {
        const stats = await fs.stat(path.join(backupsDir, file));
        backups.push({
          name: file,
          size: stats.size,
          createdAt: stats.birthtime,
        });
      }
    }

    // Sort newest first
    backups.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());

    return NextResponse.json({ backups });
  } catch (error: any) {
    if (error instanceof Response) return error;
    console.error("Failed to list backups:", error);
    return NextResponse.json({ error: error.message || "Failed to list backups" }, { status: 500 });
  }
}
