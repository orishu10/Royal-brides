// Runs the real site against a throwaway database, clicks through the main flows,
// and writes .data/verify/report.md with a screenshot of every failure.
//
//   node .claude/skills/verify/scripts/verify.mjs [--skip-build]
//
// Exit code: 0 = all passed, 1 = something failed, 2 = could not run.
//
// Production safety, by construction (keep it this way):
//   - There is no option or variable to choose a database. Each run creates its own Postgres in a
//     temp folder, on a random localhost port, and deletes it afterwards.
//   - The app gets a clean environment: nothing from the shell except PATH/HOME, and every name found
//     in .env* files is overridden (Next.js would otherwise load them). No Resend, R2 or Turnstile keys.
//   - The browser may only talk to the local server; any other request is blocked and reported.
import { execFileSync, spawn } from "node:child_process";
import { chownSync, existsSync, mkdirSync, mkdtempSync, openSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir, userInfo } from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import { runFlows } from "./flows.mjs";
import { Recorder } from "./recorder.mjs";

const ROOT = path.resolve(import.meta.dirname, "../../../..");
const OUT = path.join(ROOT, ".data/verify");
const skipBuild = process.argv.includes("--skip-build");
process.chdir(ROOT);

const cleanups = [];
let cleaned = false;
function cleanup() {
  if (cleaned) return;
  cleaned = true;
  for (const fn of cleanups.reverse()) {
    try {
      fn();
    } catch (e) {
      console.error("cleanup:", e.message);
    }
  }
}
for (const sig of ["SIGINT", "SIGTERM"]) {
  process.on(sig, () => {
    cleanup();
    process.exit(2);
  });
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

/** Folder with initdb/pg_ctl: on PATH, or where Debian/Ubuntu and Homebrew put it. */
function postgresBin() {
  const versions = (dir, sub) =>
    existsSync(dir) ? readdirSync(dir).sort((a, b) => b.localeCompare(a, "en", { numeric: true })).map((v) => path.join(dir, v, sub)) : [];
  const candidates = [
    ...(process.env.PATH ?? "").split(path.delimiter),
    ...versions("/usr/lib/postgresql", "bin"),
    ...versions("/opt/homebrew/opt", "bin").filter((d) => d.includes("/postgresql")),
    ...versions("/usr/local/opt", "bin").filter((d) => d.includes("/postgresql")),
  ];
  const found = candidates.find((d) => existsSync(path.join(d, "initdb")) && existsSync(path.join(d, "pg_ctl")));
  if (!found) throw new Error("Postgres server programs (initdb, pg_ctl) not found. Install Postgres 16+ locally (apt: postgresql, brew: postgresql@16).");
  return found;
}

async function startPostgres() {
  const bin = postgresBin();
  const port = await freePort();
  const dir = mkdtempSync(path.join(tmpdir(), "rb-verify-pg-"));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  // Postgres refuses to run as root, so there (cloud containers) use the "postgres" system user.
  const asRoot = userInfo().uid === 0;
  if (asRoot) {
    const id = (flag) => Number(execFileSync("id", [flag, "postgres"], { encoding: "utf8" }));
    chownSync(dir, id("-u"), id("-g"));
  }
  const pg = (cmd, args) => {
    const full = path.join(bin, cmd);
    const [c, a] = asRoot ? ["runuser", ["-u", "postgres", "--", full, ...args]] : [full, args];
    return execFileSync(c, a, { cwd: dir, stdio: ["ignore", "ignore", "inherit"] });
  };
  const data = path.join(dir, "data");
  pg("initdb", ["-D", data, "-U", "verify", "-A", "trust", "-E", "UTF8", "--locale=C", "--no-sync"]);
  cleanups.push(() => existsSync(path.join(data, "postmaster.pid")) && pg("pg_ctl", ["-D", data, "-m", "immediate", "-w", "stop"]));
  pg("pg_ctl", ["-D", data, "-w", "-l", path.join(dir, "log"), "-o", `-p ${port} -k ${dir} -c listen_addresses=127.0.0.1 -c fsync=off`, "start"]);
  return `postgres://verify@127.0.0.1:${port}/postgres`;
}

/** The only environment the app ever sees. */
function appEnv(databaseUrl, port) {
  const ours = {
    DATABASE_URL: databaseUrl,
    APP_URL: `http://localhost:${port}`,
    SESSION_SECRET: "verify-only-verify-only-verify-only-0000",
    CRON_SECRET: "verify-only-cron-secret-0000",
    ADMIN_NOTIFY_EMAIL: "manager@example.com",
    CONTACT_EMAIL: "contact@example.com",
    LOCAL_EMAIL_DIR: path.join(OUT, "emails"),
    LOCAL_UPLOAD_DIR: path.join(OUT, "uploads"),
    NEXT_TELEMETRY_DISABLED: "1",
  };
  const blank = ["RESEND_API_KEY", "MAINTAINER_EMAIL", "TURNSTILE_SECRET_KEY", "NEXT_PUBLIC_TURNSTILE_SITE_KEY", "R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"];
  for (const file of readdirSync(ROOT).filter((f) => f.startsWith(".env"))) {
    for (const m of readFileSync(path.join(ROOT, file), "utf8").matchAll(/^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=/gm)) blank.push(m[1]);
  }
  // An empty value still counts as "set", so Next.js does not replace it from a .env file.
  return { ...Object.fromEntries(blank.map((k) => [k, ""])), PATH: process.env.PATH, HOME: process.env.HOME, ...ours };
}

async function startServer(env, port) {
  const logFile = path.join(OUT, "server.log");
  const log = openSync(logFile, "w");
  const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"], { env, stdio: ["ignore", log, log] });
  cleanups.push(() => child.kill("SIGKILL"));
  for (let i = 0; i < 120; i++) {
    if (child.exitCode !== null) break;
    const ok = await fetch(`http://127.0.0.1:${port}/api/health`).then((r) => r.ok, () => false);
    if (ok) return logFile;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`the site did not start:\n${readFileSync(logFile, "utf8").slice(-3000)}`);
}

async function main() {
  if (!existsSync("node_modules/next")) throw new Error("dependencies are missing – run: npm ci");
  if (skipBuild && !existsSync(".next/BUILD_ID")) throw new Error("--skip-build needs an earlier build");
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });

  console.log("• starting a throwaway database");
  const databaseUrl = await startPostgres();
  const port = await freePort();
  const env = appEnv(databaseUrl, port);
  const node = (args) => execFileSync(process.execPath, args, { env, stdio: ["ignore", "pipe", "pipe"], encoding: "utf8" });
  const tsx = "node_modules/tsx/dist/cli.mjs";
  const admin = { email: "manager@example.com", password: "Verify-Password-1" };
  node([tsx, "scripts/migrate.ts"]);
  node([tsx, "scripts/create-admin.ts", admin.email, "manager", "מנהלת בדיקה", admin.password]);

  if (!skipBuild) {
    console.log("• building the site");
    node(["node_modules/next/dist/bin/next", "build"]);
  }
  console.log(`• running the site on ${env.APP_URL}`);
  const logFile = await startServer(env, port);

  const browser = await chromium.launch();
  const rec = new Recorder({ out: OUT, baseURL: env.APP_URL, browser });
  try {
    await runFlows(rec, { admin, cronSecret: env.CRON_SECRET, emailDir: env.LOCAL_EMAIL_DIR, uploadDir: env.LOCAL_UPLOAD_DIR, deleteBride: (email) => node([tsx, "--conditions=react-server", "scripts/delete-bride.ts", email, "--confirm"]) });
  } finally {
    await browser.close();
  }

  // Errors the pages may have hidden from the user.
  const serverErrors = readFileSync(logFile, "utf8").split("\n").filter((l) => /"level":"error"|⨯|\[email\].*failed/.test(l));
  if (serverErrors.length) rec.fail("Server log", "no server errors during the run", serverErrors.slice(0, 5).join("\n"));

  const report = rec.report();
  writeFileSync(path.join(OUT, "report.md"), report.markdown);
  console.log(`\n${report.summary}\nReport: ${path.join(OUT, "report.md")}`);
  return report.failed ? 1 : 0;
}

main()
  .catch((e) => {
    console.error(`\nCould not run: ${e.message}`);
    if (e.stdout || e.stderr) console.error(`${e.stdout ?? ""}${e.stderr ?? ""}`.slice(-4000));
    return 2;
  })
  .then((code) => {
    cleanup();
    process.exit(code);
  });
