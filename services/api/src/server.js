import express from "express";
import { randomBytes, createHash } from "node:crypto";
import { LambdaClient, InvokeCommand } from "@aws-sdk/client-lambda";
import { read, save, storage } from "./store.js";
import { profiles, defaults } from "../../../packages/fixtures/index.js";
import { valid, settings, slot } from "../../../packages/contracts/index.js";
const app = express(),
  api = express.Router();
const quotas = new Map();
api.use((req, res, next) => {
  const now = Date.now();
  const key = req.ip + "-" + (req.path === "/interpret" ? "ai" : "requests");
  if (!quotas.has(key) || quotas.get(key).end < now)
    quotas.set(key, { count: 0, end: now + 60000 });
  if (quotas.size > 2000)
    for (const [k, v] of quotas) if (v.end < now) quotas.delete(k);
  if (++quotas.get(key).count > (req.path === "/interpret" ? 8 : 150))
    return res.sendStatus(429);
  next();
});
const lambda = new LambdaClient({ maxAttempts: 1 });
async function invoke(name, input) {
  const fn = process.env[name],
    signal = AbortSignal.timeout(input.op === "interpret" ? 5000 : 8000);
  if (fn) {
    const r = await lambda.send(
      new InvokeCommand({
        FunctionName: fn,
        Payload: Buffer.from(JSON.stringify(input)),
      }),
      { abortSignal: signal },
    );
    if (r.FunctionError) throw Error();
    return JSON.parse(Buffer.from(r.Payload).toString());
  }
  const r = await fetch(
    "http://127.0.0.1:" + (name === "INTELLIGENCE" ? 4001 : 4002),
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(input),
      signal,
    },
  );
  if (!r.ok) throw Error();
  return r.json();
}
const hash = (s) => createHash("sha256").update(s).digest("hex");
const fresh = () => ({
  config: { ...defaults },
  changes: {},
  locks: {},
  receipts: [],
});
function jobsFor(d) {
  const jobs = profiles(d.config)
    .filter((j) => d.changes[j.id] !== null)
    .map((j) => ({ ...j, ...d.changes[j.id] }));
  for (const [id, a] of Object.entries(d.changes))
    if (a && !jobs.some((j) => j.id === id))
      jobs.push({ ...a, id, home: id.split("-")[0], participates: true });
  const debt = new Map();
  for (const j of jobs) {
    const lock = d.locks[j.id];
    if (lock)
      debt.set(
        j.home,
        (debt.get(j.home) || 0) + Math.abs(lock.start - slot(j.preferredStart)),
      );
  }
  return jobs.map((j) => ({
    ...j,
    debt: debt.get(j.home) || 0,
    lock: d.locks[j.id]?.start ?? null,
    decision: d.locks[j.id]?.action,
  }));
}
async function compute(d) {
  const jobs = jobsFor(d),
    config = d.config;
  const forecast = await invoke("INTELLIGENCE", { op: "forecast", config });
  const plan = await invoke("SCHEDULER", { jobs, config, base: forecast.base });
  return {
    rev: d.rev,
    config,
    jobs,
    forecast,
    plan,
    storage,
    compute: process.env.SCHEDULER ? "AWS Lambda" : "Local Node",
    bedrock: process.env.AI_ENABLED === "1" || !!process.env.BEDROCK_MODEL,
  };
}
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (process.env.WEB_ORIGIN) {
    res.set({
      "Access-Control-Allow-Origin": process.env.WEB_ORIGIN,
      "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
      "Access-Control-Allow-Headers": "Authorization,Content-Type",
    });
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "16kb" }));
app.get("/health", (_, res) => res.json({ storage }));
app.use("/api/v1", api);
api.post("/demos", async (req, res) => {
  const token = randomBytes(32).toString("hex");
  const d = {
    ...fresh(),
    id: hash(token),
    ttl: Math.floor(Date.now() / 1000) + 86400,
    rev: 1,
  };
  const state = await compute(d);
  if (!(await save(d))) throw Error();
  res.json({ ...state, token });
});
api.use(async (req, res, next) => {
  const token = req.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  const d = token && (await read(hash(token)));
  if (!d || d.ttl < Date.now() / 1000) return res.sendStatus(401);
  req.demo = d;
  next();
});
api.get("/state", async (req, res) => res.json(await compute(req.demo)));
api.get("/society", async (req, res) => {
  const {
    config,
    plan: { metrics, curves },
  } = await compute(req.demo);
  res.json({ config, metrics, curves });
});
api.get("/metrics", async (req, res) =>
  res.json((await compute(req.demo)).plan.metrics),
);
api.get("/households/:id", (req, res) =>
  res.json(jobsFor(req.demo).filter((j) => j.home === req.params.id)),
);
api.post("/forecast", async (req, res) =>
  res.json((await compute(req.demo)).forecast),
);
api.post("/weather", async (req, res) =>
  res.json(await invoke("INTELLIGENCE", { op: "weather" })),
);
api.post("/interpret", async (req, res) => {
  const text = req.body?.text;
  if (typeof text !== "string" || text.length > 500 || !text.trim())
    return res.sendStatus(400);
  try {
    res.json(await invoke("INTELLIGENCE", { op: "interpret", text }));
  } catch {
    res.json({ manual: true });
  }
});
api.post("/simulations", async (req, res) => {
  if (!settings(req.body)) return res.sendStatus(400);
  res.json(await compute({ ...fresh(), config: req.body }));
});
async function mutate(req, res) {
  const d = req.demo,
    b = req.body || {},
    before = d.rev;
  if (typeof b.key !== "string" || !/^[-\w]{1,64}$/.test(b.key))
    return res.sendStatus(400);
  if (d.receipts.includes(b.key)) return res.json(await compute(d));
  if (b.rev !== before) return res.sendStatus(409);
  if (req.path === "/demos/reset") Object.assign(d, fresh());
  else if (req.path === "/plans") {
    if (!settings(b.config)) return res.sendStatus(400);
    Object.assign(d, fresh(), { config: b.config });
  } else {
    const jobs = jobsFor(d),
      job = jobs.find((j) => j.id === b.id);
    if (req.method === "PUT") {
      if (
        !valid(b.job) ||
        !/^H[1-9]\d{0,2}$/.test(req.params.id) ||
        Number(req.params.id.slice(1)) > d.config.size ||
        (job && job.home !== req.params.id) ||
        (!job && jobs.filter((j) => j.home === req.params.id).length >= 8)
      )
        return res.sendStatus(400);
      const id =
        job?.id || req.params.id + "-" + randomBytes(4).toString("hex");
      d.changes[id] = b.job;
      delete d.locks[id];
    } else {
      if (
        !job ||
        Number(req.params.id) !== before ||
        !["accept", "keep", "unlock"].includes(b.action) ||
        job.flexibility === "essential" ||
        !job.participates
      )
        return res.sendStatus(400);
      if (b.action === "unlock") delete d.locks[b.id];
      else {
        if (job.lock != null) return res.sendStatus(409);
        const { plan } = await compute(d);
        if (b.action === "accept" && plan.unresolved.includes(b.id))
          return res.sendStatus(422);
        d.locks[b.id] = {
          action: b.action,
          start:
            b.action === "keep" ? slot(job.preferredStart) : plan.starts[b.id],
        };
      }
    }
  }
  d.rev++;
  d.receipts = [...d.receipts.slice(-49), b.key];
  const state = await compute(d);
  if (!(await save(d, before))) return res.sendStatus(409);
  console.log(
    JSON.stringify({
      revision: d.rev,
      size: d.config.size,
      storage,
      feasible: state.plan.feasible,
    }),
  );
  res.json(state);
}
api.post(["/plans", "/demos/reset", "/plans/:id/decisions"], mutate);
api.put("/households/:id/appliances", mutate);
app.use((err, req, res, next) => {
  res
    .status(err.status || 503)
    .json({ error: "Unable to complete request. Check services and retry." });
});
app.listen(
  Number(process.env.PORT || 4000),
  process.env.AWS_LAMBDA_FUNCTION_NAME ? "0.0.0.0" : "127.0.0.1",
);
