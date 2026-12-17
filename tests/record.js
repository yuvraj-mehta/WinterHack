import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage({ viewport: { width: 1400, height: 1090 } });
  p.setDefaultTimeout(6000);
  const film = await browser.newPage();
  await film.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1400;
    canvas.height = 1180;
    const ctx = canvas.getContext("2d");
    setInterval(() => {
      ctx.fillStyle = "#142958";
      ctx.fillRect(0, 1179, 1, 1);
    }, 100);
    const media = new MediaRecorder(canvas.captureStream(10), {
      mimeType: "video/webm;codecs=vp9",
      videoBitsPerSecond: 3500000,
    });
    const chunks = [];
    media.ondataavailable = (e) => chunks.push(e.data);
    window.done = new Promise(
      (resolve) =>
        (media.onstop = () => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(new Blob(chunks, { type: "video/webm" }));
        }),
    );
    window.frame = async ({ img, caption }) => {
      const pic = new Image();
      pic.src = "data:image/png;base64," + img;
      await pic.decode();
      ctx.drawImage(pic, 0, 0);
      ctx.fillStyle = "#142958";
      ctx.fillRect(0, 1090, 1400, 90);
      ctx.fillStyle = "white";
      ctx.textAlign = "center";
      ctx.font = "bold 25px system-ui";
      ctx.fillText(caption, 700, 1144, 1340);
      if (media.state === "inactive") media.start();
    };
    window.finish = () => {
      media.stop();
      return window.done;
    };
  });
  const snap = async (caption, ms = 4400) => {
    await p.waitForTimeout(400);
    const img = (await p.screenshot()).toString("base64");
    await film.evaluate((args) => window.frame(args), { img, caption });
    await p.waitForTimeout(ms);
  };
  await p.route("**/api/v1/**", (r) =>
    r.continue({ url: r.request().url().replace(":5173/", ":4010/") }),
  );
  await p.goto("http://127.0.0.1:5173");
  await p.getByText("My schedule").waitFor();
  const click = (name) =>
    p.getByRole("button", { name, exact: true }).first().click();
  await snap(
    "48 simulated homes in Delhi. A cold morning puts 7 AM demand above the society limit.",
  );
  await p.getByLabel("Compare schedule").selectOption("naive");
  await snap("If everyone picks their own quietest slot, the peak gets worse.");
  await p.getByLabel("Compare schedule").selectOption("proposed");
  await snap(
    "Watt When staggers flexible loads. Essential heating stays in place.",
  );
  await click("Accept");
  await p.getByText("Accepted", { exact: true }).first().waitFor();
  await p.getByLabel("Compare schedule").selectOption("confirmed");
  await snap(
    "Home 2 accepts a geyser slot. Saved choices are tracked separately from proposals.",
  );
  await click("Impact");
  await p.getByText("DynamoDB Local", { exact: true }).waitFor();
  await snap(
    "AWS SDK for JavaScript saves a revision in DynamoDB Local. The backtest uses historical data.",
    5600,
  );
  await click("Simulator");
  await click("6 homes");
  await click("Run simulation");
  await p.getByText("Simulation preview").waitFor();
  await snap(
    "Zoom in on six 2 kW geysers. All six households want a 30-minute run at 7 AM.",
  );
  await click("Apply scenario");
  await click("Society");
  await snap(
    "Staggering in pairs lowers the proposed peak from 18 to 10 kW. Total energy stays the same.",
  );
  await click("Overview");
  for (const i of [1, 2, 3]) {
    await p.getByLabel("Household").selectOption("H" + i);
    await click("Keep 07:00");
    await p.getByText("Kept", { exact: true }).waitFor();
    await snap(
      i === 3
        ? "Three fixed requests exceed the limit. Watt When reports the overload and respects each choice."
        : "Home " +
            i +
            " keeps its preferred time. Remaining recommendations adjust.",
      i === 3 ? 6200 : 3000,
    );
  }
  await click("Society");
  await snap(
    "The remaining peak is visible. This is decision support on simulated loads, with no device control.",
    5100,
  );
  await p.screenshot({ path: ".local/final-scene.png" });
  const result = await film.evaluate(() => window.finish());
  writeFileSync(
    ".local/Watt-When.webm",
    Buffer.from(result.split(",")[1], "base64"),
  );
  const playback = await film.evaluate(async (src) => {
    const v = document.createElement("video");
    v.src = src;
    v.muted = true;
    await v.play();
    return [v.videoWidth, v.videoHeight];
  }, result);
  console.log("Playback", playback);
} finally {
  await browser.close();
}
