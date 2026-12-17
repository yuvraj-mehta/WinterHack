import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  for (const width of [1400, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 940 } });
    p.on("pageerror", (e) => console.error(e));
    p.setDefaultTimeout(7000);
    await p.goto("http://127.0.0.1:5173");
    const click = async (name) =>
      p.getByRole("button", { name, exact: true }).first().click();
    await p.getByText("My schedule").waitFor();
    await p.screenshot({ path: ".local/" + width + ".png", fullPage: true });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await click("Keep 07:00");
    await p.getByText("Kept", { exact: true }).first().waitFor();
    await p.reload();
    await click("Reconsider");
    await click("Edit Geyser");
    await click("Save & plan");
    await click("Simulator");
    await click("6 homes");
    await click("Run simulation");
    await click("Apply scenario");
    await p.getByText("6 homes", { exact: false }).first().waitFor();
    await click("Society");
    await p.getByText("18 kW", { exact: true }).first().waitFor();
    await click("Impact");
    await p.getByText("Independent winter backtest").waitFor();
    await p.getByLabel("Replay day").fill("13");
    await p.getByText(/2021-02-18/).waitFor();
    await click("18°C");
    const fits = async () =>
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await fits();
    await click("Society");
    await click("Proposed");
    await p.locator(".apartments button").nth(4).click();
    await click("Compare times");
    await p.locator(".choices").waitFor();
    await fits();
    await click("Edit Geyser");
    await p.getByLabel(/Maximum shift/).fill("0");
    await click("Save & plan");
    await p.getByText("My schedule").waitFor();
    await click("Keep 07:00");
    await p.getByText("Kept", { exact: true }).waitFor();
    await fits();
    console.log(width, "passed");
  }
} finally {
  await browser.close();
}
