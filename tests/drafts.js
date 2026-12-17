import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const h = await browser.newPage(),
    g = await browser.newPage();
  for (const p of [h, g]) p.setDefaultTimeout(24000);
  const click = (p, name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await h.goto("http://127.0.0.1:5173");
  await click(h, "Society");
  await click(h, "Create resident link");
  await g.goto(await h.getByLabel("Resident link").inputValue());
  await click(g, "Edit Geyser");
  await g.getByLabel("Power (W)").fill("1750");
  await h.getByLabel("Household").selectOption("H20");
  await click(h, "Overview");
  await click(h, "Keep 07:00");
  await g.getByText(/updated by another session/).waitFor();
  assert.equal(await g.getByLabel("Power (W)").inputValue(), "1750");
  await h.getByLabel("Household").selectOption("H2");
  await click(h, "Edit Geyser");
  await h.getByLabel("Power (W)").fill("1900");
  await click(h, "Save & plan");
  await g.getByText(/This appliance changed elsewhere/).waitFor();
  assert(await g.getByText("Save & plan").isDisabled());
  await click(g, "Continue with my draft");
  let attempts = 0;
  await g.route("**/appliances", (route) =>
    ++attempts === 1 ? route.fulfill({ status: 429 }) : route.continue(),
  );
  await click(g, "Save & plan");
  await g.getByText(/1.75 kW/).waitFor();
  assert.equal(attempts, 2);
  await h.getByText(/1.75 kW/).waitFor();
  h.once("dialog", (d) => d.accept());
  await click(h, "Reset demo");
  await h.getByText(/revision 5/).waitFor();
  await g.reload();
  await g.getByText(/Invitation expired/).waitFor();
  await click(g, "Leave session");
  await g.getByText("Society control room").waitFor();
  console.log(
    "Draft preservation, conflict, throttled save, reset and exit passed",
  );
} finally {
  await browser.close();
}
