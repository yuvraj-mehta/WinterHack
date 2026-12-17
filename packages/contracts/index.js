import Ajv from "ajv";
const ajv = new Ajv();
const time = { type: "string", pattern: "^([01][0-9]|2[0-3]):(00|15|30|45)$" };
const fields = {
  appliance: {
    enum: [
      "Geyser",
      "Washing machine",
      "Water pump",
      "Room heater",
      "EV charger",
    ],
  },
  powerWatts: { type: "integer", minimum: 50, maximum: 10000 },
  durationMinutes: {
    type: "integer",
    multipleOf: 15,
    minimum: 15,
    maximum: 240,
  },
  earliestStart: time,
  preferredStart: time,
  deadline: time,
  flexibility: { enum: ["flexible", "essential", "deferrable"] },
  priority: { enum: ["normal", "high"] },
};
export const schema = {
  type: "object",
  properties: {
    ...fields,
    maxShiftMinutes: {
      type: "integer",
      minimum: 0,
      maximum: 1440,
      multipleOf: 15,
    },
  },
  additionalProperties: false,
  required: Object.keys(fields),
};
const check = ajv.compile(schema);
export const slot = (s) => Number(s.slice(0, 2)) * 4 + Number(s.slice(3)) / 15;
export const clock = (i) =>
  String(Math.floor(i / 4)).padStart(2, "0") +
  ":" +
  String((i % 4) * 15).padStart(2, "0");
export function valid(a) {
  return (
    check(a) &&
    a.earliestStart <= a.preferredStart &&
    slot(a.preferredStart) + a.durationMinutes / 15 <= slot(a.deadline)
  );
}
export const settings = ajv.compile({
  type: "object",
  additionalProperties: false,
  properties: {
    size: { enum: [6, 48, 500] },
    temperature: { type: "integer", minimum: -5, maximum: 25 },
    limit: { type: "integer", minimum: 1, maximum: 2000 },
    buffer: { type: "integer", minimum: 0, maximum: 10 },
    participation: { type: "integer", minimum: 0, maximum: 100 },
    seed: { type: "integer", minimum: 0, maximum: 100000 },
  },
  required: ["size", "temperature", "limit", "participation", "seed"],
});
