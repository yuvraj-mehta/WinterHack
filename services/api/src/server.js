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
  const lane =
    req.path === "/revision"
      ? "sync"
      : req.path === "/interpret"
        ? "ai"
        : req.path === "/demos"
          ? "create"
          : "requests";
  const key = req.ip + "-" + lane;
  if (!quotas.has(key) || quotas.get(key).end < now)
    quotas.set(key, { count: 0, end: now + 60000 });
  if (quotas.size > 2000)
    for (const [k, v] of quotas) if (v.end < now) quotas.delete(k);
  if (
    ++quotas.get(key).count >
    { sync: 1200, ai: 8, create: 25, requests: 450 }[lane]
  )
    return res.set("Retry-After", "5").sendStatus(429);
  next();
});
const lambda = new LambdaClient({ maxAttempts: 1 });
async function invoke(name, input) {
  const fn = process.env[name],
    signal = AbortSignal.timeout(input.op === "interpret" ? 5000 : 3200);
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
  consent: {},
  epoch: randomBytes(16).toString("hex"),
});
function jobsFor(d) {
  const original = profiles(d.config);
  const jobs = original
    .filter((j) => d.changes[j.id] !== null)
    .map((j) => ({ ...j, ...d.changes[j.id] }));
  for (const [id, a] of Object.entries(d.changes))
    if (a && !jobs.some((j) => j.id === id))
      jobs.push({
        ...a,
        id,
        home: id.split("-")[0],
        participates: original.find((j) => j.home === id.split("-")[0])
          .participates,
      });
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
    participates: d.consent?.[j.home] ?? j.participates,
    debt: debt.get(j.home) || 0,
    lock: d.locks[j.id]?.start ?? null,
    decision: d.locks[j.id]?.action,
  }));
}
async function compute(d, prior, home) {
  const jobs = jobsFor(d),
    config = d.config;
  const forecast =
    prior ?? (await invoke("INTELLIGENCE", { op: "forecast", config }));
  const plan = await invoke("SCHEDULER", {
    jobs,
    config,
    pinned: d.pinned,
    ...forecast,
  });
  if (home) {
    const ids = new Set(jobs.filter((j) => j.home === home).map((j) => j.id));
    plan.starts = Object.fromEntries(
      Object.entries(plan.starts).filter(([id]) => ids.has(id)),
    );
    plan.unresolved = plan.unresolved.filter((id) => ids.has(id));
  }

  return {
    rev: d.rev,
    scenario: d.epoch || "legacy",
    config,
    home,
    jobs: home ? jobs.filter((j) => j.home === home) : jobs,
    forecast,
    plan,
    storage,
    compute: process.env.SCHEDULER ? "AWS Lambda" : "Local Node",
    bedrock: !home && enabled(),
  };
}
const enabled = () =>
  process.env.AI_ENABLED === "1" &&
  /^[a-f0-9]{64}$/.test(process.env.AI_KEY_HASH || "");
async function reserveCall() {
  const day = Math.floor(Date.now() / 86400000),
    id = "quota-" + day,
    old = await read(id);
  if (old?.rev >= 20) return false;
  return save(
    { id, ttl: (day + 2) * 86400, rev: (old?.rev || 0) + 1 },
    old?.rev,
  );
}
app.disable("x-powered-by");
app.use((req, res, next) => {
  res.set("Cache-Control", "no-store");
  if (process.env.WEB_ORIGIN) {
    res.set({
      "Access-Control-Allow-Origin": process.env.WEB_ORIGIN,
      "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
      "Access-Control-Allow-Headers": "Authorization,Content-Type,X-Demo-Key",
    });
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "16kb" }));
app.get("/health", (_, res) => res.json({ storage }));
app.use("/api/v1", api);
api.post("/demos", async (req, res) => {
  if (process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.HOST_KEY_HASH) {
    if (
      !process.env.HOST_KEY_HASH ||
      !req.body?.access ||
      typeof req.body.access !== "string" ||
      hash(req.body.access) !== process.env.HOST_KEY_HASH
    )
      return res.sendStatus(403);
  }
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
  if (d.parent) {
    const parent = await read(d.parent);
    if (
      !parent ||
      parent.ttl < Date.now() / 1000 ||
      d.epoch !== (parent.epoch || "legacy")
    )
      return res.sendStatus(401);
    if (
      ![
        "/revision",
        "/state",
        "/interpret",
        "/alternatives",
        "/consent",
        "/households/" + d.home + "/appliances",
        "/plans/" + parent.rev + "/decisions",
      ].includes(req.path) &&
      !/^\/plans\/\d+\/decisions$/.test(req.path)
    ) {
      return res.sendStatus(403);
    }
    req.home = d.home;
    req.demo = parent;
  } else req.demo = d;
  next();
});
api.get("/revision", (req, res) => res.json({ rev: req.demo.rev }));
api.post("/invites", async (req, res) => {
  const home = req.body?.home,
    d = req.demo;
  if (req.body?.rev !== d.rev) return res.sendStatus(409);
  if (!jobsFor(d).some((j) => j.home === home)) return res.sendStatus(400);
  const code = randomBytes(32).toString("hex");
  if (
    !(await save({
      id: hash(code),
      rev: 1,
      parent: d.id,
      ttl: d.ttl,
      epoch: d.epoch || "legacy",
      home,
    }))
  )
    throw Error();
  res.json({ code });
});
api.post("/alternatives", async (req, res) => {
  const jobs = jobsFor(req.demo),
    job = jobs.find((j) => j.id === req.body?.id);
  if (req.body?.rev !== req.demo.rev) return res.sendStatus(409);
  if (
    !job ||
    (req.home && job.home !== req.home) ||
    job.lock != null ||
    !job.participates ||
    job.flexibility === "essential"
  )
    return res.sendStatus(403);
  const config = req.demo.config;
  res.json(
    await invoke("SCHEDULER", {
      config,
      jobs,
      compare: job.id,
      pinned: req.demo.pinned,
      ...(await invoke("INTELLIGENCE", { op: "forecast", config })),
    }),
  );
});
api.get("/state", async (req, res) =>
  res.json(await compute(req.demo, null, req.home)),
);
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
    const paid = !!req.get("X-Demo-Key");
    if (paid) {
      if (
        req.home ||
        !enabled() ||
        hash(req.get("X-Demo-Key")) !== process.env.AI_KEY_HASH
      )
        return res.sendStatus(403);
      if (!(await reserveCall())) return res.sendStatus(429);
    }
    res.json(await invoke("INTELLIGENCE", { op: "interpret", text, paid }));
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
  const signature = hash(JSON.stringify([req.home, req.method, req.path, b]));
  const receipt = d.receipts.find((x) => x.key === b.key);
  if (receipt)
    return receipt.signature === signature
      ? res.json(await compute(d, null, req.home))
      : res.sendStatus(409);
  let prior, pinned;
  const receipts = d.receipts;
  if (b.rev !== before) return res.sendStatus(409);
  if (req.path === "/demos/reset") Object.assign(d, fresh());
  else if (req.path === "/plans") {
    if (!settings(b.config)) return res.sendStatus(400);
    Object.assign(d, fresh(), { config: b.config });
  } else {
    const jobs = jobsFor(d),
      job = jobs.find((j) => j.id === b.id);
    if (
      req.home &&
      ((job && job.home !== req.home) ||
        (req.path === "/consent" && b.home !== req.home))
    )
      return res.sendStatus(403);
    if (req.path === "/consent") {
      if (typeof b.optIn !== "boolean" || !jobs.some((j) => j.home === b.home))
        return res.sendStatus(400);
      d.consent ??= {};
      d.consent[b.home] = b.optIn;
      if (!b.optIn)
        for (const j of jobs) if (j.home === b.home) delete d.locks[j.id];
    } else if (req.method === "PUT") {
      if (
        !valid(b.job) ||
        (b.id != null && !job) ||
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
        !["accept", "keep", "unlock", "choose"].includes(b.action) ||
        job.flexibility === "essential" ||
        !job.participates
      )
        return res.sendStatus(400);
      if (b.action === "unlock") delete d.locks[b.id];
      else {
        if (job.lock != null) return res.sendStatus(409);
        if (b.action === "accept" || b.action === "choose") {
          const { plan, forecast } = await compute(d);
          prior = forecast;
          if (b.start === plan.starts[b.id] && plan.feasible)
            pinned = plan.starts;
          if (b.action === "accept" && b.start !== plan.starts[b.id])
            return res.sendStatus(409);
          if (b.action === "accept" && plan.unresolved.includes(b.id))
            return res.sendStatus(422);
        }
        if (
          b.action === "choose" &&
          (!Number.isInteger(b.start) ||
            b.start < slot(job.earliestStart) ||
            b.start + job.durationMinutes / 15 > slot(job.deadline) ||
            Math.abs(b.start - slot(job.preferredStart)) * 15 >
              (job.maxShiftMinutes ?? 1440))
        )
          return res.sendStatus(400);
        d.locks[b.id] = {
          action: b.action,
          start: b.action === "keep" ? slot(job.preferredStart) : b.start,
        };
      }
    }
  }
  if (pinned) d.pinned = pinned;
  else delete d.pinned;
  d.rev++;
  d.receipts = [...receipts.slice(-49), { key: b.key, signature }];
  const state = await compute(d, prior, req.home);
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
api.post(
  ["/consent", "/plans", "/demos/reset", "/plans/:id/decisions"],
  mutate,
);
api.put("/households/:id/appliances", mutate);
app.use((err, req, res, next) => {
  res
    .status(err.status || 503)
    .json({ error: "Unable to complete request. Check services and retry." });
});
export const server = app.listen(
  Number(process.env.PORT || 4000),
  process.env.AWS_LAMBDA_FUNCTION_NAME ? "0.0.0.0" : "127.0.0.1",
);
