import { chromium } from "playwright-core";
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { run } from "./rehearse.js";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--autoplay-policy=no-user-gesture-required"],
});
try {
  const film = await browser.newPage();
  await film.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1920;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d");
    const audio = new AudioContext(),
      dest = audio.createMediaStreamDestination();
    await audio.resume();
    const stream = canvas.captureStream(10);
    stream.addTrack(dest.stream.getAudioTracks()[0]);
    const recorder = new MediaRecorder(stream, {
      mimeType: "video/webm;codecs=vp9,opus",
      videoBitsPerSecond: 3800000,
    });
    const chunks = [];
    recorder.ondataavailable = (e) => chunks.push(e.data);
    const done = new Promise(
      (resolve) =>
        (recorder.onstop = () => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.readAsDataURL(new Blob(chunks, { type: "video/webm" }));
        }),
    );
    window.finish = () => {
      recorder.stop();
      return done;
    };
    window.draw = async ({ img, title, caption, voice }) => {
      const pic = new Image();
      pic.src = "data:image/jpeg;base64," + img;
      await pic.decode();
      ctx.fillStyle = "#112550";
      ctx.fillRect(0, 0, 1920, 1080);
      ctx.drawImage(pic, 520, 35);
      ctx.fillStyle = "#9accff";
      ctx.font = "bold 25px system-ui";
      ctx.fillText("WATT WHEN   /   DEMO", 48, 112);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 42px system-ui";
      ctx.fillText(title, 48, 237, 420);
      ctx.font = "31px system-ui";
      let y = 320,
        line = "";
      for (const word of caption.split(" ")) {
        if (ctx.measureText(line + word).width > 418) {
          ctx.fillText(line, 48, y);
          y += 47;
          line = "";
        }
        line += word + " ";
      }
      ctx.fillText(line, 48, y);
      ctx.fillStyle = "#aacbff";
      ctx.font = "24px system-ui";
      ctx.fillText("Simulated homes · Delhi", 48, 936);
      ctx.fillText("AWS SDK · DynamoDB Local", 48, 980);
      if (recorder.state === "inactive") recorder.start();
      if (voice) {
        const node = audio.createBufferSource();
        node.buffer = await audio.decodeAudioData(
          Uint8Array.from(atob(voice), (x) => x.charCodeAt(0)).buffer,
        );
        node.connect(dest);
        node.start();
        return node.buffer.duration * 1000;
      }
    };
  });
  let n = 0;
  await run(browser, async (p, caption, act) => {
    const title = [
      "07:00 rush",
      "Second peak",
      "The proposal",
      "Three approvals",
      "Home 5",
      "Lost response",
      "Conflict · 409",
      "After refresh",
      "Fresh scenario",
      "Still over limit",
      "Forecast test",
      "Inside the society",
      "The saved plan",
    ][n++];
    const file = ".local/scene-" + process.pid + "-" + n;
    execFileSync("say", [
      "-v",
      "Samantha",
      "-r",
      "160",
      "-o",
      file + ".aiff",
      caption,
    ]);
    execFileSync("afconvert", [
      "-f",
      "WAVE",
      "-d",
      "LEI16",
      file + ".aiff",
      file + ".wav",
    ]);
    const frame = async (voice) =>
      film.evaluate((a) => window.draw(a), {
        img: (await p.screenshot({ type: "jpeg", quality: 92 })).toString(
          "base64",
        ),
        title,
        caption,
        voice,
      });
    const duration = await frame(
      readFileSync(file + ".wav").toString("base64"),
    );
    const end = Date.now() + duration + 550;
    const action = (async () => {
      await p.waitForTimeout(450);
      await act?.();
    })();
    while (Date.now() < end) {
      await frame();
      await p.waitForTimeout(110);
    }
    await action;
    console.log(title, duration);
  });
  const result = await film.evaluate(() => window.finish());
  writeFileSync(
    ".local/Watt-When.webm",
    Buffer.from(result.split(",")[1], "base64"),
  );
  console.log(
    await film.evaluate(async (src) => {
      const v = document.createElement("video");
      v.src = src;
      v.muted = true;
      v.playbackRate = 4;
      await v.play();
      await new Promise((resolve, reject) => {
        v.onended = resolve;
        v.onerror = reject;
      });
      return [
        v.videoWidth,
        v.videoHeight,
        v.currentTime,
        v.webkitAudioDecodedByteCount,
      ];
    }, result),
  );
} finally {
  await browser.close();
}
