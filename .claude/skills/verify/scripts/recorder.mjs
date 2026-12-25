// Runs steps, watches the pages for hidden problems, and collects results + screenshots.
import { mkdirSync } from "node:fs";
import path from "node:path";

const stripAnsi = (s) => s.replace(/\x1b\[[0-9;]*m/g, "");

export class Recorder {
  results = []; // { flow, step, status: "pass" | "fail" | "skip", detail?, shot? }
  flowStatus = new Map();
  problems = []; // found by the page watchers since the last step ended
  shots = 0;

  constructor({ out, baseURL, browser }) {
    Object.assign(this, { out, baseURL, browser });
    mkdirSync(path.join(out, "failures"), { recursive: true });
    mkdirSync(path.join(out, "screens"), { recursive: true });
  }

  /** A separate visitor (own cookies). Every page is watched and kept on localhost. */
  async visitor(options = {}) {
    const context = await this.browser.newContext({ baseURL: this.baseURL, locale: "he-IL", timezoneId: "Asia/Jerusalem", viewport: { width: 1280, height: 900 }, ...options });
    context.setDefaultTimeout(10_000);
    await context.route("**/*", (route) => {
      const url = new URL(route.request().url());
      if (url.origin === this.baseURL || ["data:", "blob:"].includes(url.protocol)) return route.continue();
      this.problems.push(`request outside the test site was blocked: ${url.origin}${url.pathname}`);
      return route.abort();
    });
    const page = await context.newPage();
    page.on("dialog", (d) => d.accept().catch(() => {}));
    page.on("pageerror", (e) => this.problems.push(`JavaScript error: ${e.message}`));
    // ERR_INTERNET_DISCONNECTED appears only when a step takes the browser offline on purpose.
    page.on("console", (m) => m.type() === "error" && !m.text().includes("ERR_INTERNET_DISCONNECTED") && this.problems.push(`console error: ${m.text()}`));
    page.on("response", (r) => r.status() >= 500 && this.problems.push(`HTTP ${r.status()} from ${r.request().method()} ${new URL(r.url()).pathname}`));
    return page;
  }

  /**
   * A flow is a list of steps that build on each other: after a failed step the rest are skipped,
   * and so are the flows that need it. `fn` gets step(name, page, action).
   */
  async flow(name, { needs = [] }, fn) {
    console.log(`\n${name}`);
    const blockedBy = needs.find((n) => this.flowStatus.get(n) !== "pass");
    if (blockedBy) {
      this.add(name, "(whole flow)", "skip", `needs "${blockedBy}"`);
      this.flowStatus.set(name, "skip");
      return;
    }
    let broken = false;
    const step = async (title, page, action) => {
      if (broken) return this.add(name, title, "skip", "an earlier step failed");
      try {
        await action();
      } catch (e) {
        broken = true;
        const shot = await this.failureShot(page);
        this.add(name, title, "fail", [stripAnsi(e.message), ...this.takeProblems()].join("\n"), shot, page.url());
        return;
      }
      const problems = this.takeProblems();
      if (problems.length) this.add(name, title, "fail", problems.join("\n"), await this.failureShot(page), page.url());
      else this.add(name, title, "pass");
    };
    await fn(step);
    this.flowStatus.set(name, broken ? "fail" : "pass");
  }

  takeProblems() {
    return [...new Set(this.problems.splice(0))];
  }

  async failureShot(page) {
    const file = `failures/${String(++this.shots).padStart(2, "0")}.png`;
    // Not fullPage: dialogs and the cart are fixed to the viewport, and this is what the user saw.
    return page.screenshot({ path: path.join(this.out, file) }).then(() => file, () => undefined);
  }

  /** A picture of a good state, for a visual check afterwards. */
  screen(page, name) {
    return page.screenshot({ path: path.join(this.out, "screens", `${name}.png`), fullPage: true });
  }

  add(flow, step, status, detail, shot, url) {
    this.results.push({ flow, step, status, detail, shot, url });
    console.log(`  ${{ pass: "✓", fail: "✗", skip: "–" }[status]} ${step}${status === "pass" ? "" : `: ${detail.split("\n")[0]}`}`);
  }

  fail(flow, step, detail) {
    this.add(flow, step, "fail", detail);
  }

  report() {
    const count = (s) => this.results.filter((r) => r.status === s).length;
    const summary = `${count("pass")} passed, ${count("fail")} failed, ${count("skip")} skipped`;
    const lines = ["# Verify report", "", summary, ""];
    const failures = this.results.filter((r) => r.status === "fail");
    if (failures.length) lines.push("## Failures", "");
    for (const f of failures) {
      lines.push(`### ${f.flow} → ${f.step}`, "");
      if (f.url) lines.push(`Page: \`${f.url.replace(this.baseURL, "")}\``, "");
      lines.push("```", f.detail.slice(0, 2500), "```", "");
      if (f.shot) lines.push(`![${f.step}](${f.shot})`, "");
    }
    lines.push("## All steps", "", "| | Flow | Step |", "|---|---|---|");
    for (const r of this.results) lines.push(`| ${r.status} | ${r.flow} | ${r.step}${r.status === "skip" ? ` (${r.detail})` : ""} |`);
    return { markdown: lines.join("\n") + "\n", summary, failed: failures.length };
  }
}
