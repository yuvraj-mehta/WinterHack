import assert from "node:assert/strict";
import { chromium } from "playwright-core";
export async function run(
  browser,
  scene = async (_, __, act) => act?.(),
  dynamo = true,
) {
  const started = performance.now();
  const open = async (url = "http://127.0.0.1:5173") => {
    const p = await browser.newPage({
      viewport: { width: 1400, height: 1010 },
    });
    p.setDefaultTimeout(21000);
    if (dynamo)
      await p.route("**/api/v1/**", (r) =>
        r.continue({ url: r.request().url().replace(":5173/", ":4010/") }),
      );
    await p.goto(url);
    await p.getByText("My schedule").waitFor();
    return p;
  };
  const host = await open(),
    click = (p, name) =>
      p.getByRole("button", { name, exact: true }).first().click(),
    home = (i) => host.getByLabel("Household").selectOption("H" + i);
  const six = async () => {
    for (const action of [
      "Simulator",
      "6 homes",
      "Run simulation",
      "Apply scenario",
    ])
      await click(host, action);
    await host.getByText("Saved peak · 18 kW").waitFor();
  };
  const choice = async (i, accept = true) => {
    await home(i);
    await click(host, accept ? "Accept" : "Keep 07:00");
    await host
      .getByText(accept ? "Accepted" : "Kept", { exact: true })
      .waitFor();
  };
  await six();
  await scene(
    host,
    "On a cold Delhi morning, six families need hot water before school and work. Six lit windows mean eighteen kilowatts against a ten kilowatt limit.",
  );
  await scene(
    host,
    "Moving everyone to the quietest half hour still overloads the building.",
    async () => {
      await host.getByLabel("Compare schedule").selectOption("naive");
      await host
        .locator(".graph")
        .evaluate((e) => e.scrollIntoView({ block: "center" }));
    },
  );
  await scene(
    host,
    "Staggering in pairs would fit ten kilowatts. But the residents decide.",
    () => host.getByLabel("Compare schedule").selectOption("proposed"),
  );
  await host.getByLabel("Compare schedule").selectOption("confirmed");
  await host.evaluate(() => scrollTo(0, 0));
  await scene(
    host,
    "Three homes agree to move. The saved peak falls to twelve, still above the limit.",
    async () => {
      for (const i of [1, 2, 4]) {
        await choice(i);
        await host.waitForTimeout(220);
      }
    },
  );
  await home(5);
  await click(host, "Society");
  await click(host, "Create resident link");
  const link = await host.getByLabel("Resident link").inputValue();
  const guest = await open(link);
  assert.equal(await guest.getByLabel("Household").count(), 0);
  await click(host, "Overview");
  const monitor = await openMonitor();
  async function openMonitor() {
    const m = await browser.newPage({storageState:await host.context().storageState()});
    if (dynamo)
      await m.route("**/api/v1/**", (r) =>
        r.continue({ url: r.request().url().replace(":5173/", ":4010/") }),
      );
    await m.setViewportSize({ width: 1400, height: 1010 });
    await m.goto("http://127.0.0.1:5173");
    await m.getByText("Saved peak · 12 kW").waitFor();
    return m;
  }
  await guest.setViewportSize({ width: 420, height: 1010 });
  await host.route("**/revision", (route) =>
    route.fulfill({ json: { rev: 5 } }),
  );
  await guest.getByText("Saved peak · 12 kW").waitFor();
  await scene(
    guest,
    "In her own session, the fifth resident checks what a thirty minute shift means for her neighbours.",
    async () => {
      await click(guest, "Compare times");
      await guest.locator(".choices").waitFor();
      await guest.evaluate(() => scrollTo(0, 180));
      await guest.screenshot({ path: ".local/resident.png", fullPage: true });
    },
    monitor,
  );
  let keys = [];
  await guest.route("**/decisions", async (r) => {
    keys.push(r.request().postDataJSON().key);
    if (keys.length > 1) return r.fallback();
    const result = await r.fetch({
      url: dynamo
        ? r.request().url().replace(":5173/", ":4010/")
        : r.request().url(),
    });
    assert.equal(result.status(), 200);
    await r.abort();
  });
  await scene(
    guest,
    "She chooses six thirty. Watch the operator view. One response gets lost, but her decision survives and the saved peak falls to ten kilowatts.",
    async () => {
      await guest.evaluate(() => scrollTo(0, 0));
      await click(guest, "Accept");
      await guest.getByText("Saved peak · 10 kW").waitFor();
    },
    monitor,
  );
  await monitor.getByText("Saved peak · 10 kW").waitFor({ timeout: 21000 });
  await monitor.close();
  assert.equal(keys.length, 2);
  assert.equal(keys[0], keys[1]);
  await guest.getByText(/revision\s*6/).waitFor();
  await scene(
    host,
    "This older tab tries to keep seven. The server rejects the stale revision and reloads her decision.",
    async () => {
      const response = host.waitForResponse((r) =>
        r.url().endsWith("/decisions"),
      );
      await click(host, "Keep 07:00");
      assert.equal((await response).status(), 409);
      await host.getByText(/This plan changed/).waitFor();
      await host.getByText("Saved peak · 10 kW").waitFor();
    },
  );
  await host.unroute("**/revision");
  await scene(
    host,
    "The AWS SDK writes conditionally to Dynamo DB Local. Refresh shows revision six and the saved ten kilowatt peak.",
    async () => {
      await host.reload();
      await home(5);
      await host.getByText("Accepted", { exact: true }).waitFor();
      await host
        .getByText(
          dynamo ? /DynamoDB Local · revision\s*6/ : /SQLite · revision\s*6/,
        )
        .waitFor();
    },
  );
  await click(host, "Edit Geyser");
  await click(guest, "Reconsider");
  await host.getByText(/updated by another session/).waitFor();
  await host.getByText(/This appliance changed elsewhere/).waitFor();
  assert(await host.getByText("Save & plan").isDisabled());
  await click(host, "Use saved settings");
  await click(host, "Cancel");
  await guest.close();
  await six();
  await scene(
    host,
    "Now start over. Three homes insist on seven. Watt When keeps every refusal.",
    async () => {
      for (const i of [1, 2, 3]) {
        await choice(i, false);
        await host.waitForTimeout(300);
      }
    },
  );
  await host.getByText(/Fixed demand exceeds/).waitFor();
  await scene(
    host,
    "Even the new proposal reaches twelve. The warning stays visible. No appliances are controlled.",
    () => host.getByLabel("Compare schedule").selectOption("proposed"),
  );
  await scene(
    host,
    "We also replayed fourteen days of Mathura meter readings to check the forecast separately.",
    async () => {
      await click(host, "Impact");
      await host
        .getByLabel("Replay day")
        .evaluate((e) => e.scrollIntoView({ block: "center" }));
      await host.getByLabel("Replay day").fill("8");
    },
  );
  await six();
  await click(host, "Society");
  await host
    .locator(".apartments")
    .evaluate((e) => e.scrollIntoView({ block: "center" }));
  await scene(
    host,
    "Back in the six home example, each lit window is a running geyser. Compare seven o'clock before and after coordination.",
    async () => {
      await click(host, "Proposed");
      assert.equal(
        await host.locator(".apartments [aria-pressed=true]").count(),
        2,
      );
    },
  );
  await click(host, "Overview");
  for (const i of [1, 2, 4]) await choice(i);
  await home(5);
  await scene(
    host,
    "Four voluntary changes. All six heating runs scheduled by seven thirty. The same energy, with a saved peak of ten kilowatts.",
    async () => {
      await choice(5);
      await host.getByText("Saved peak · 10 kW").waitFor();
    },
  );
  host.once("dialog", (d) => d.accept());
  await click(host, "Reset demo");
  await host.getByText("Saved peak · 85.2 kW").waitFor();
  await click(host, "Smart planner");
  await host.locator("textarea").fill("geyser 30 min 6:30 se 7:15 tak");
  await click(host, "Fill from text");
  await host.waitForFunction(
    () => document.querySelectorAll("input[type=time]")[1]?.value === "06:45",
  );
  await click(host, "Cancel");
  await click(host, "Simulator");
  await host.route("**/weather", (r) => r.abort());
  await click(host, "Use Delhi weather");
  await host.getByText(/Weather unavailable/).waitFor();
  await host.close();
  console.log(
    "Passed",
    dynamo ? "DynamoDB Local" : "SQLite",
    Math.round(performance.now() - started),
    "ms",
  );
}
if (process.argv[1].endsWith("rehearse.js")) {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (let i = 0; i < 3; i++)
      for (const db of [true, false]) await run(browser, undefined, db);
  } finally {
    await browser.close();
  }
}
