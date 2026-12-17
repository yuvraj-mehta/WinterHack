import test from "node:test";
import assert from "node:assert/strict";
import {
  interpret,
  failureReason,
} from "../services/intelligence/src/drafts.js";
import { handler } from "../services/intelligence/src/handler.js";
const routine = {
  appliance: "Geyser",
  durationMinutes: 30,
  deadline: "07:00",
  preferredStart: "",
  earliestStart: "",
  powerWatts: 0,
};
test("same draft rules for Codex and simulated Bedrock, including invalid power and corrections", async () => {
  process.env.BEDROCK_MODEL = "mock";
  for (const [text, rows, expected] of [
    [
      "Run my 1,500 W room heater for 30 minutes between 6 AM and 8 AM.",
      [{ ...routine, appliance: "Room heater", powerWatts: 500 }],
      [1500, 30, "08:00", true],
    ],
    [
      "Run the geyser for 30 minutes by 7 am. Correction: make that 45 minutes by 8 am instead.",
      [routine],
      [2000, 45, "08:00", false],
    ],
    ["Geyser 0 W by 7 am", [routine], null],
    ["Geyser -2000 W by 7 am", [routine], null],
    ["Geyser 1,50 W by 7 am", [routine], null],
    ["Geyser 30 minutes by 7 am or 45 minutes by 8 am", [routine], null],
    [
      "Geyser by 7 am; washer 500 W by 9 am; water pump 750 W by 10 am",
      [
        routine,
        { ...routine, appliance: "Washing machine", powerWatts: 500 },
        { ...routine, appliance: "Water pump", powerWatts: 750 },
      ],
      [2000, 30, "07:00", false],
    ],
  ]) {
    const input = { routines: rows };
    const local = await interpret(text, "Codex CLI", async () => input);
    const bedrock = await handler(
      { op: "interpret", text, paid: true },
      {
        testClient: {
          send: async (command) => {
            assert.equal(
              JSON.parse(command.input.messages[0].content[0].text).length,
              rows.length,
            );
            return {
              output: {
                message: { content: [{ toolUse: { name: "draft", input } }] },
              },
            };
          },
        },
      },
    );
    if (!expected) {
      assert.equal(local.manual, true, text);
      assert.deepEqual(local, bedrock);
      continue;
    }
    assert.deepEqual({ ...local, provider: "Amazon Bedrock" }, bedrock);
    assert.deepEqual(
      [
        local.draft.powerWatts,
        local.draft.durationMinutes,
        local.draft.deadline,
        local.reviewPower,
      ],
      expected,
    );
    assert.equal(local.additional.length, rows.length - 1);
  }
});
test("provider errors are categorized without echoing inputs", () => {
  for (const [message, expected] of [
    ["Timeout", "timeout"],
    ["429 Too Many Requests", "limit"],
    ["401 unauthorized", "login"],
    ["unreachable", "unavailable"],
  ])
    assert.equal(failureReason(Error(message)), expected);
});
