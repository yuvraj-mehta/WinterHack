import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const p = await browser.newPage();
  const { img, ...report } = await p.evaluate(
    async (src) => {
      const v = document.createElement("video");
      v.src = src;
      v.muted = true;
      v.playbackRate = 2;
      const c = document.createElement("canvas");
      c.width = 960;
      c.height = 1080;
      const ctx = c.getContext("2d");
      const sample = document.createElement("canvas");
      sample.width = 96;
      sample.height = 54;
      const s = sample.getContext("2d", { willReadFrequently: true });
      let n = 0,
        frames = 0,
        blank = 0,
        dual = 0,
        last = -1;
      const check = (_, meta) => {
        const t = meta.mediaTime;
        if (last !== t) {
          s.drawImage(v, 0, 0, 96, 54);
          const pixels = s.getImageData(0, 0, 96, 54).data;
          let lit = 0;
          for (let i = 0; i < pixels.length; i += 4)
            if (pixels[i] > 180 && pixels[i + 1] > 180 && pixels[i + 2] > 180)
              lit++;
          if (lit < 300) blank++;
          frames++;
          if (
            s.getImageData(30, 4, 1, 1).data[0] > 190 &&
            s.getImageData(80, 4, 1, 1).data[0] < 100
          )
            dual++;
          if (n < 8 && t >= [5, 23, 34, 40, 46, 60, 78, 102][n]) {
            ctx.drawImage(v, (n % 2) * 480, Math.floor(n / 2) * 270, 480, 270);
            n++;
          }
          last = t;
        }
        if (!v.ended) v.requestVideoFrameCallback(check);
      };
      v.requestVideoFrameCallback(check);
      await v.play();
      await new Promise((resolve, reject) => {
        v.onended = resolve;
        v.onerror = reject;
      });
      return {
        frames,
        blank,
        dual,
        duration: v.currentTime,
        audio: v.webkitAudioDecodedByteCount,
        img: c.toDataURL(),
      };
    },
    "data:video/webm;base64," +
      readFileSync(process.env.DEMO_VIDEO || ".local/Watt-When.webm").toString(
        "base64",
      ),
  );
  writeFileSync(
    ".local/frames-final.png",
    Buffer.from(img.split(",")[1], "base64"),
  );
  console.log(report);
  assert.equal(report.blank, 0);
  assert(
    report.dual > 0 &&
      report.frames > 40 &&
      report.duration < 180 &&
      report.audio > 0,
  );
} finally {
  await browser.close();
}
