import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 900 } });
  p.setDefaultTimeout(11000);
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  await p.goto(process.env.TEST_WEB || "http://127.0.0.1:5173");
  await button("Keep 07:00").waitFor();
  assert.equal(await button("Accept").count(), 0);
  await button("Society").click();
  await button("Create resident link").click();
  const guest = await browser.newPage();
  await guest.goto(await p.getByLabel("Resident link").inputValue());
  await guest.getByText("My schedule").waitFor();
  p.once("dialog", (d) => d.accept());
  await button("Revoke this link").click();
  await p.getByLabel("Resident link").waitFor({ state: "detached" });
  await guest.reload();
  await guest
    .getByRole("heading", { name: /Invitation expired/ })
    .waitFor({ timeout: 10000 });
  // Exercise the planner's recovery UI even when CI has no model login.
  await p.route("**/api/v1/state", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), localModel: true },
    });
  });
  await p.reload();
  await button("Smart planner").click();
  await button("Draft with AI").waitFor();
  const draft = {
    appliance: "Geyser",
    powerWatts: 1500,
    durationMinutes: 30,
    deadline: "08:00",
    preferredStart: "07:30",
    earliestStart: "06:00",
    priority: "normal",
    flexibility: "flexible",
  };
  let i = 0;
  await p.route("**/interpret", (route) =>
    route.fulfill({
      json:
        ++i === 2
          ? { manual: true, reason: "timeout" }
          : {
              provider: "Fixture",
              draft,
              additional: [{ ...draft, appliance: "Water pump" }],
              reviewPower: i === 1,
            },
    }),
  );
  const prompt = p.getByLabel("Describe your routine");
  await prompt.fill("sample");
  await button("Draft with AI").click();
  await button("Confirm displayed watts").waitFor();
  const save = button("Save all 2 & plan");
  assert(await save.isDisabled());
  await button("Confirm displayed watts").click();
  assert(await save.isEnabled());
  await p.getByLabel("Power (W)").nth(1).fill("625");
  await prompt.fill("retry sample");
  await button("Draft with AI").click();
  await p.getByText(/Draft timed out/).waitFor();
  assert(await save.isDisabled());
  assert.equal(await p.getByLabel("Power (W)").nth(1).inputValue(), "625");
  await button("Retry draft").click();
  await p.getByText(/Draft ready/).waitFor();
  assert(await save.isEnabled());
  console.log(
    "Power confirmation, timeout, multi-draft preservation and retry passed",
  );
  console.log("Unchanged time and invitation revocation passed");
} finally {
  await browser.close();
}
