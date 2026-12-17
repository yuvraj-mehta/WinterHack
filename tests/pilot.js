import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ offline: true });
  await page.goto(new URL("../docs/pilot.html", import.meta.url).href);
  await page.getByText("Record observation").click();
  assert(await page.locator("#save").isDisabled());
  await page.getByLabel(/Adult participant/).check();
  for (const el of await page.locator("select").all())
    await el.selectOption({ index: 1 });
  await page.getByLabel("Made a choice").check();
  await page.locator("input[name=seconds]").fill("42");
  await page.getByLabel("Added an appliance unaided").check();
  await page.getByText("Record observation").click();
  assert.match(await page.locator("#summary").textContent(), /1 accepted/);
  assert.match(
    await page.locator("#summary").textContent(),
    /Median add time 42 s/,
  );
  const done = page.waitForEvent("download");
  await page.locator("#save").click();
  const download = await done;
  assert.equal(await download.failure(), null);
  await download.delete();
  await page.locator("#undo").click();
  assert(await page.locator("#save").isDisabled());
  console.log("Offline pilot form passed with disposable test input");
} finally {
  await browser.close();
}
