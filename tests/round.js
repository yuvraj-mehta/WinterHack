import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "chrome" });
try {
  for (const width of [390, 1400]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } });
    p.setDefaultTimeout(10000);
    await p.goto("http://127.0.0.1:5173");
    const close = p.getByRole("button", { name: "Close round & replan" });
    await p.getByText(/0 expired · 14 pending/).waitFor();
    p.once("dialog", (d) => d.dismiss());
    await close.click();
    await p.getByText(/0 expired · 14 pending/).waitFor();
    p.once("dialog", (d) => d.accept());
    await close.click();
    await p.getByText(/0 decisions · 14 expired/).waitFor();
    await p.reload();
    await p.getByText(/0 decisions · 14 expired/).waitFor();
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    console.log(width, "round cancel, close, persistence and layout passed");
    await p.close();
  }
} finally {
  await browser.close();
}
