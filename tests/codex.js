import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  p.setDefaultTimeout(100000);
  await p.goto("http://127.0.0.1:5173");
  const click = (name) => p.getByRole("button", { name, exact: true }).click();
  await click("Smart planner");
  await click("Try Hinglish");
  let writes = 0;
  p.on("request", (r) => {
    if (r.method() === "PUT") writes++;
  });
  for (const [text, expected] of [
    [null, ["Geyser", 2000, 30, "07:30"]],
    [
      "Run my washing machine for one hour between 8 AM and 11 AM at 500 watts",
      ["Washing machine", 500, 60, "11:00"],
    ],
  ]) {
    if (text) await p.getByLabel("Describe your routine").fill(text);
    const response = p.waitForResponse((r) => r.url().endsWith("/interpret"));
    await click("Draft with AI");
    const result = await (await response).json();
    console.log(result);
    assert.equal(result.provider, "Codex CLI");
    const d = result.draft;
    assert.deepEqual(
      [d.appliance, d.powerWatts, d.durationMinutes, d.deadline],
      expected,
    );
    await p.getByText(/Draft ready/).waitFor();
    assert.equal(
      await p.getByLabel("Power (W)").inputValue(),
      String(d.powerWatts),
    );
    assert.equal(writes, 0);
  }
  await click("Save & plan");
  await p.getByText("My schedule").waitFor();
  assert.equal(writes, 1);
  await click("Smart planner");
  const prompt = p.getByLabel("Describe your routine");
  await prompt.fill(
    "Use my 1.5 kW room heater for 30 minutes between 6 AM and 8 AM.",
  );
  await click("Draft with AI");
  await p.getByText(/Draft ready/).waitFor();
  assert.equal(await p.getByLabel("Power (W)").inputValue(), "1500");
  assert.equal(
    await p.locator("input[type=time]").nth(2).inputValue(),
    "08:00",
  );
  await prompt.fill("I need hot water.");
  assert(await p.getByText("Save & plan").isDisabled());
  await click("Draft with AI");
  await p.getByText(/No complete draft/).waitFor();
  assert(await p.getByText("Save & plan").isDisabled());
  await prompt.fill(
    "Run my geyser for 30 minutes by 7:30 am and washing machine for 60 minutes by 10 am.",
  );
  const response = p.waitForResponse((r) => r.url().endsWith("/interpret"));
  await click("Draft with AI");
  const batch = await (await response).json();
  assert.equal(batch.provider, "Codex CLI");
  assert.equal(batch.additional[0].earliestStart, "09:00");
  assert.equal(batch.additional[0].appliance, "Washing machine");
  assert.equal(batch.additional[0].deadline, "10:00");
  const save = p.getByText("Save all 2 & plan");
  await save.waitFor();
  assert(await save.isDisabled());
  await p.getByLabel("Power (W)").nth(1).fill("500");
  const saved = p.waitForResponse((r) => r.request().method() === "PUT");
  await save.click();
  const next = await (await saved).json();
  assert.equal(next.jobs.filter((j) => j.home === "H2").length, 6);
  assert.equal(writes, 2);
  console.log(
    "Live English, Hinglish, heater, stale save guard and two-appliance batch passed",
  );
} finally {
  await browser.close();
}
