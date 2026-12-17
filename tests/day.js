import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 900 } });
  p.setDefaultTimeout(12500);
  await p.addInitScript(() => {
    window.Notification = class {
      static async requestPermission() {
        return "granted";
      }
      constructor() {
        window.notified = true;
      }
    };
  });
  await p.goto("http://127.0.0.1:5173");
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await click("Enable browser alerts");
  await click("Available as backup");
  await p
    .getByText(/Backup volunteer/)
    .first()
    .waitFor();
  await click("Stop volunteering");
  await p
    .getByText(/Ask me first/)
    .first()
    .waitFor();
  await click("Simulator");
  await click("6 homes");
  await click("Run simulation");
  await click("Apply scenario");
  await p.getByText(/Plan for/).waitFor();
  await p.waitForFunction(() => window.notified === true);
  await click("Accept");
  await click("Reconfirm shift");
  await p.getByText("Reconfirmed", { exact: true }).waitFor();
  p.once("dialog", (d) => d.accept());
  await click("I can’t make this shift");
  await p.getByText("Withdrawn", { exact: true }).waitFor();
  await p.reload();
  await p.getByText("Withdrawn", { exact: true }).waitFor();
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  console.log(
    "Mobile backup, ask-first, reconfirm, withdrawal and reload passed",
  );
} finally {
  await browser.close();
}
