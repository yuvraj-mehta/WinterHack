import { splitRoutines } from "../../intelligence/src/routines.js";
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
    signal = AbortSignal.timeout(
      input.local ? 95000 : input.op === "interpret" ? 11000 : 3200,
    );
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
import { nextDay, risk } from "./day.js";
const fresh = () => ({
  day: nextDay(),
  backup: {},
  closed: false,
  pending: {},
  generations: {},
  revoked: [],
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
    backup: !!d.backup?.[j.id],
    reconfirmed: !!d.locks[j.id]?.reconfirmed,
    decision: d.locks[j.id]?.action,
  }));
}
// Only pending, changed slots get a response deadline. Preserve deadlines on unrelated approvals.
function track(d, state) {
  const pending = {};
  const minutes = Math.max(
    1,
    Math.min(
      120,
      Number.isFinite(Number(process.env.RESPONSE_MINUTES))
        ? Number(process.env.RESPONSE_MINUTES)
        : 15,
    ),
  );
  for (const j of state.jobs) {
    const start = state.plan.starts[j.id];
    if (d.closed || j.lock != null || start === slot(j.preferredStart))
      continue;
    const previous = d.pending?.[j.id];
    pending[j.id] =
      previous?.start === start
        ? previous
        : { start, until: Date.now() + minutes * 60000 };
  }
  for (const item of Object.values(pending))
    item.until = Math.min(item.until, d.day.freeze);
  d.pending = pending;
  state.pending = pending;
}
function scope(state, home) {
  if (!home) return state;
  state.home = home;
  state.bedrock = false;
  state.localModel = false;
  state.jobs = state.jobs.filter((j) => j.home === home);
  const ids = new Set(state.jobs.map((j) => j.id));
  const visible = (obj) =>
    Object.fromEntries(Object.entries(obj).filter(([id]) => ids.has(id)));
  state.plan.starts = visible(state.plan.starts);
  state.plan.unresolved = state.plan.unresolved.filter((id) => ids.has(id));
  state.pending = visible(state.pending);
  return state;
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
  return scope(
    {
      day: d.day,
      closed: !!d.closed,
      risk: risk(jobs, plan, config),
      pending: d.pending || {},
      rev: d.rev,
      scenario: d.epoch || "legacy",
      config,
      home,
      jobs,
      forecast,
      plan,
      storage,
      compute: process.env.SCHEDULER ? "AWS Lambda" : "Local Node",
      localModel: !home && localEnabled(),
      bedrock: !home && enabled(),
    },
    home,
  );
}
const localEnabled = () =>
  process.env.WATT_CODEX === "1" &&
  !process.env.INTELLIGENCE &&
  !process.env.AWS_LAMBDA_FUNCTION_NAME;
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
  d.day.freeze = Math.min(d.day.freeze, d.ttl * 1000 - 60000);
  const state = await compute(d);
  track(d, state);
  if (!(await save(d))) throw Error();
  res.json({ ...state, token });
});
// Process expired rounds on the first poll/read/write after cutoff, even after a restart.
async function expireRound(d, force = false) {
  const due = Object.entries(d.pending || {}).filter(
    ([, v]) => force || v.until <= Date.now(),
  );
  if (!due.length) return false;
  const ids = new Set(due.map(([id]) => id));
  for (const j of jobsFor(d))
    if (ids.has(j.id) && j.lock == null)
      d.locks[j.id] = { action: "expired", start: slot(j.preferredStart) };
  delete d.pinned;
  for (const id of ids) delete d.pending[id];
  d.floor = ++d.rev;
  const state = await compute(d);
  track(d, state);
  return state;
}
api.use(async (req, res, next) => {
  const token = req.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  const d = token && (await read(hash(token)));
  if (!d || d.ttl < Date.now() / 1000) return res.sendStatus(401);
  if (d.parent) {
    const parent = await read(d.parent);
    if (
      !parent ||
      parent.revoked?.includes(d.id) ||
      (parent.generations?.[d.home] ?? 0) !== (d.generation ?? 0) ||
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
  const session = req.demo;
  const legacy = !session.day;
  if (legacy) {
    session.day = nextDay();
    session.day.freeze = Math.min(
      session.day.freeze,
      session.ttl * 1000 - 60000,
    );
  }
  const freeze = !session.closed && Date.now() >= session.day.freeze;
  if (
    freeze ||
    legacy ||
    !session.pending ||
    Object.values(session.pending).some((item) => item.until <= Date.now())
  ) {
    const before = session.rev;
    if (freeze) {
      for (const j of jobsFor(session))
        if (j.participates && j.lock == null && j.flexibility !== "essential")
          session.locks[j.id] = {
            action: session.pending?.[j.id] ? "expired" : "fixed",
            start: slot(j.preferredStart),
          };
      session.pending = {};
      session.closed = true;
      delete session.pinned;
      session.floor = ++session.rev;
    } else if (legacy || !session.pending) {
      session.floor = ++session.rev;
      track(session, await compute(session));
    } else await expireRound(session);
    if (!(await save(session, before))) {
      const latest = await read(session.id);
      if (!latest || latest.epoch !== session.epoch) return res.sendStatus(409);
      req.demo = latest;
    }
  }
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
      generation: d.generations?.[home] ?? 0,
      ttl: d.ttl,
      epoch: d.epoch || "legacy",
      home,
    }))
  )
    throw Error();
  res.json({ code, linkId: hash(code) });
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
    const local = req.body.local === true;
    if (!local && !paid && splitRoutines(text).length !== 1)
      return res.json({ manual: true, reason: "split" });
    if (local && (req.home || !localEnabled() || paid))
      return res.sendStatus(403);
    if (paid) {
      if (
        req.home ||
        !enabled() ||
        hash(req.get("X-Demo-Key")) !== process.env.AI_KEY_HASH
      )
        return res.sendStatus(403);
      if (!(await reserveCall())) return res.sendStatus(429);
    }
    res.json(
      await invoke("INTELLIGENCE", { op: "interpret", text, paid, local }),
    );
  } catch {
    res.json({ manual: true });
  }
});
api.post("/simulations", async (req, res) => {
  if (!settings(req.body)) return res.sendStatus(400);
  res.json(await compute({ ...fresh(), config: req.body }));
});
async function mutate(req, res, attempt = 0) {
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
  const accepting =
    req.path === "/plans/" + b.rev + "/decisions" &&
    b.action === "accept" &&
    Number.isInteger(b.rev);
  // Only an unbroken sequence of exact approvals can share a proposal.
  if (
    b.rev !== before &&
    !(accepting && d.pinned && b.rev >= (d.floor ?? 1) && b.rev < before)
  )
    return res.sendStatus(409);
  if (
    (d.closed || Date.now() >= d.day.freeze) &&
    !["/plans", "/demos/reset", "/invites/revoke"].includes(req.path)
  )
    return res.sendStatus(409);
  if (req.path === "/invites/revoke") {
    if (!jobsFor(d).some((j) => j.home === b.home)) return res.sendStatus(400);
    if (b.linkId != null) {
      if (!/^[a-f0-9]{64}$/.test(b.linkId)) return res.sendStatus(400);
      const link = await read(b.linkId);
      if (
        !link ||
        link.home !== b.home ||
        link.parent !== d.id ||
        link.epoch !== (d.epoch || "legacy")
      )
        return res.sendStatus(400);
      d.revoked ??= [];
      if (d.revoked.length >= 500) return res.sendStatus(409);
      d.revoked.push(link.id);
    } else {
      d.generations ??= {};
      d.generations[b.home] = (d.generations[b.home] ?? 0) + 1;
    }
    d.floor = ++d.rev;
    d.receipts = [...receipts.slice(-49), { key: b.key, signature }];
    if (!(await save(d, before))) return res.sendStatus(409);
    return res.json(await compute(d));
  }
  if (req.path === "/round/close") {
    const state = await expireRound(d, true);
    if (!state) return res.sendStatus(409);
    d.receipts = [...receipts.slice(-49), { key: b.key, signature }];
    if (!(await save(d, before))) return res.sendStatus(409);
    return res.json(state);
  }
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
        for (const j of jobs)
          if (j.home === b.home) {
            delete d.locks[j.id];
            if (d.backup) delete d.backup[j.id];
          }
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
      const extra = b.additional ?? [];
      if (
        !Array.isArray(extra) ||
        extra.length > 2 ||
        extra.some((a) => !valid(a)) ||
        jobs.filter((j) => j.home === req.params.id).length +
          extra.length +
          Number(!job) >
          8
      )
        return res.sendStatus(400);
      for (const [index, item] of [b.job, ...extra].entries()) {
        const id =
          index === 0 && job
            ? job.id
            : req.params.id + "-" + randomBytes(8).toString("hex");
        d.changes[id] = item;
        delete d.locks[id];
        if (d.backup) delete d.backup[id];
        delete d.pending[id];
      }
    } else {
      if (
        !job ||
        Number(req.params.id) !== b.rev ||
        ![
          "accept",
          "keep",
          "unlock",
          "choose",
          "reconfirm",
          "withdraw",
          "backup",
          "ask",
        ].includes(b.action) ||
        job.flexibility === "essential" ||
        !job.participates
      )
        return res.sendStatus(400);
      if (["reconfirm", "withdraw"].includes(b.action)) {
        if (
          job.lock == null ||
          job.lock === slot(job.preferredStart) ||
          job.lock !== b.start
        )
          return res.sendStatus(409);
        if (b.action === "reconfirm") {
          d.locks[b.id].reconfirmed = true;
          pinned = d.pinned;
        } else {
          d.locks[b.id] = {
            action: "withdrawn",
            start: slot(job.preferredStart),
          };
          if (d.backup) delete d.backup[b.id];
        }
      } else if (["backup", "ask"].includes(b.action)) {
        if (job.lock != null) return res.sendStatus(409);
        d.backup ??= {};
        d.backup[b.id] = b.action === "backup";
        pinned = d.pinned;
      } else if (b.action === "unlock") delete d.locks[b.id];
      else {
        if (job.lock != null) return res.sendStatus(409);
        if (b.action === "accept" || b.action === "choose") {
          const { plan, forecast } =
            d.pinned && accepting
              ? { plan: { starts: d.pinned, feasible: true, unresolved: [] } }
              : await compute(d);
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
  d.day.freeze = Math.min(d.day.freeze, d.ttl * 1000 - 60000);
  if (pinned) d.pinned = pinned;
  else delete d.pinned;
  d.rev++;
  d.receipts = [...receipts.slice(-49), { key: b.key, signature }];
  if (!accepting || !pinned) d.floor = d.rev;
  const state = await compute(d, prior);
  track(d, state);
  if (!(await save(d, before))) {
    if (!accepting || attempt >= 12) return res.sendStatus(409);
    await new Promise((resolve) =>
      setTimeout(resolve, Math.random() * Math.min(250, 20 * 2 ** attempt)),
    );
    const latest = await read(d.id);
    if (
      !latest ||
      latest.closed ||
      Date.now() >= latest.day.freeze ||
      latest.epoch !== d.epoch ||
      latest.ttl < Date.now() / 1000 ||
      Object.values(latest.pending || {}).some(
        (item) => item.until <= Date.now(),
      )
    )
      return res.sendStatus(409);
    req.demo = latest;
    return mutate(req, res, attempt + 1);
  }
  console.log(
    JSON.stringify({
      revision: d.rev,
      size: d.config.size,
      storage,
      feasible: state.plan.feasible,
    }),
  );
  res.json(scope(state, req.home));
}
const write = (req, res) => mutate(req, res);
api.post(
  [
    "/invites/revoke",
    "/round/close",
    "/consent",
    "/plans",
    "/demos/reset",
    "/plans/:id/decisions",
  ],
  write,
);
api.put("/households/:id/appliances", write);
app.use((err, req, res, next) => {
  res
    .status(err.status || 503)
    .json({ error: "Unable to complete request. Check services and retry." });
});
export const server = app.listen(
  Number(process.env.PORT || 4000),
  process.env.AWS_LAMBDA_FUNCTION_NAME ? "0.0.0.0" : "127.0.0.1",
);
