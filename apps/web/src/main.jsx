import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Zap,
  LayoutDashboard,
  Building2,
  SlidersHorizontal,
  ChartNoAxesColumn,
  Plus,
  Flame,
  WashingMachine,
  Droplets,
  Pencil,
  ShieldCheck,
  Sparkles,
  ChevronRight,
  Clock3,
  RotateCcw,
  MapPin,
  Check,
  Snowflake,
  Plug,
} from "lucide-react";
import Sky from "./Sky.jsx";
import Chart, { fmt, names } from "./Chart.jsx";
import { geyser } from "../../../packages/fixtures/index.js";
import { schema, clock, valid } from "../../../packages/contracts/index.js";
import history from "./history.json";
import "./style.css";
const tabs = ["Overview", "Appliances", "Society", "Simulator", "Impact"];
async function request(path, body, method = body ? "POST" : "GET") {
  const r = await fetch((import.meta.env.VITE_API || "") + "/api/v1/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + localStorage.wattToken,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(18000),
  });
  if (!r.ok) throw Error(String(r.status));
  const data = await r.json();
  if (data.token) localStorage.wattToken = data.token;
  return data;
}
function App() {
  const [s, state] = useState(null),
    [page, show] = useState(0),
    [home, select] = useState("H2"),
    [busy, wait] = useState(false),
    [error, notify] = useState(""),
    [edit, setEdit] = useState(null),
    [text, say] = useState(""),
    [config, change] = useState({}),
    [preview, see] = useState(null),
    [weather, report] = useState("");
  async function perform(fn) {
    if (busy) return;
    wait(true);
    notify("");
    try {
      await fn();
    } catch (e) {
      if (e.message === "409") {
        notify("This plan changed. Review the latest schedule.");
        try {
          state(await request("state"));
        } catch {
          notify("Please reload to reconnect.");
        }
      } else if (e.message === "401") {
        delete localStorage.wattToken;
        location.reload();
      } else
        notify(
          "Could not complete that request. Check the services and try again.",
        );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    perform(async () => {
      const data = localStorage.wattToken
        ? await request("state")
        : await request("demos", {});
      state(data);
      change(data.config);
    });
  }, []);
  function go(i) {
    show(i);
    notify("");
    setEdit(null);
    see(null);
    change(s.config);
    report("");
    window.scrollTo(0, 0);
  }
  function mutate(path, body = {}, method = "POST") {
    return perform(async () => {
      const data = await request(
        path,
        { ...body, rev: s.rev, key: crypto.randomUUID() },
        method,
      );
      state(data);
      if (method === "PUT") show(1);
      setEdit(null);
      say("");
      if (["plans", "demos/reset"].includes(path)) {
        select("H2");
        go(0);
        change(data.config);
      }
    });
  }
  if (!s)
    return (
      <main>
        {error ? (
          <button onClick={() => location.reload()}>{error} Reload</button>
        ) : (
          "Preparing your winter plan…"
        )}
      </main>
    );
  const { jobs, plan, forecast, config: c } = s;
  const mine = jobs.filter((j) => j.home === home),
    metrics = plan.metrics;
  const chosen = jobs.filter((j) => j.lock != null).length;
  const title = [
    "Your energy plan",
    "My appliances",
    "Society overview",
    "Winter simulator",
    "Impact & evidence",
  ][page];
  function planner(j) {
    setEdit(j || { ...geyser });
    say("");
    notify("");
    show(5);
    window.scrollTo(0, 0);
  }
  const input = (k, v) => setEdit({ ...edit, [k]: v });
  const list = (
    <section className="panel list">
      <div className="flex items-center justify-between">
        <h2>My schedule</h2>
        <button className="link" onClick={() => planner()}>
          <Plus /> Add appliance
        </button>
      </div>
      {mine.map((j) => {
        const Icon =
          {
            "Washing machine": WashingMachine,
            "Room heater": Flame,
            "EV charger": Zap,
          }[j.appliance] || Droplets;
        const essential = j.flexibility === "essential",
          missing = plan.unresolved.includes(j.id),
          fixed = essential || !j.participates;
        const start = plan.starts[j.id];
        const decide = (action) =>
          mutate("plans/" + s.rev + "/decisions", { action, id: j.id });
        return (
          <article key={j.id}>
            <div
              className={
                "icon " +
                (essential ? "orange" : Icon === WashingMachine ? "purple" : "")
              }
            >
              <Icon />
            </div>
            <div className="grow">
              <div className="flex items-center justify-between">
                <b>{j.appliance}</b>
                <button
                  aria-label={"Edit " + j.appliance}
                  onClick={() => planner(j)}
                >
                  <Pencil />
                </button>
              </div>
              <p>
                {j.powerWatts / 1000} kW · {j.durationMinutes} min · by{" "}
                {j.deadline}
              </p>
              <div className="time">
                <Clock3 />
                {clock(start)} – {clock(start + j.durationMinutes / 15)}{" "}
                <em>
                  {essential
                    ? "Essential"
                    : fixed
                      ? "Fixed"
                      : j.decision === "keep"
                        ? "Kept"
                        : j.decision
                          ? "Accepted"
                          : missing
                            ? "Unresolved"
                            : "Suggested"}
                </em>
              </div>
              {page === 1 && (
                <p>
                  Preferred {j.preferredStart} ·{" "}
                  {missing
                    ? "No room within the limit"
                    : fixed
                      ? "Excluded from scheduling"
                      : "Chosen around demand and your deadline"}
                </p>
              )}
              {!fixed && (
                <div className="actions">
                  {j.decision ? (
                    <button onClick={() => decide("unlock")}>Reconsider</button>
                  ) : (
                    <>
                      {!missing && (
                        <button
                          className="blue"
                          onClick={() => decide("accept")}
                        >
                          <Check /> Accept
                        </button>
                      )}
                      <button onClick={() => decide("keep")}>
                        Keep {j.preferredStart}
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </section>
  );
  return (
    <>
      <header>
        <div className="wrap row">
          <button className="brand" onClick={() => go(0)}>
            <i>
              <Zap fill="white" />
            </i>
            Watt<span>When</span>
          </button>
          <nav>
            {tabs.map((t, i) => {
              const I = [
                LayoutDashboard,
                Plug,
                Building2,
                SlidersHorizontal,
                ChartNoAxesColumn,
              ][i];
              return (
                <button
                  key={t}
                  className={page === i ? "active" : ""}
                  onClick={() => go(i)}
                >
                  <I />
                  {t}
                </button>
              );
            })}
          </nav>
          <label className="house">
            <span>{home}</span>
            <select
              aria-label="Household"
              value={home}
              onChange={(e) => {
                select(e.target.value);
                go(page === 5 ? 1 : page);
              }}
            >
              {Array.from({ length: c.size }, (_, i) => (
                <option key={i} value={"H" + (i + 1)}>
                  Home {i + 1}
                </option>
              ))}
            </select>
          </label>
        </div>
      </header>
      <main className="wrap">
        <div className="row heading">
          <div>
            <h1>{edit ? "Smart planner" : title}</h1>
            <p>
              <MapPin /> Gulmohar Heights, Delhi <span>·</span> {c.size} homes{" "}
              <span>·</span> Simulated
            </p>
          </div>
          {!edit && (
            <button className="primary" onClick={() => planner()}>
              <Sparkles />
              Smart planner
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {busy && <aside role="status">Updating…</aside>}
        <fieldset disabled={busy}>
          {!plan.feasible && page !== 3 && (
            <p role="alert">
              {plan.fixedOver
                ? "Fixed demand exceeds the limit."
                : "Some requests could not fit."}{" "}
              The proposal still exceeds {c.limit} kW. Your decisions are
              preserved.
            </p>
          )}
          {page === 0 && (
            <div className="hero">
              <Sky />
              <div className="copy">
                <div className="eyebrow">
                  <Snowflake /> WINTER MORNING <span>•</span> {c.temperature}°C
                </div>
                <h2>
                  {metrics.original.overMinutes
                    ? "A busy morning ahead"
                    : "A quieter morning ahead"}
                </h2>
                <p>
                  Preferred demand peaks at{" "}
                  <b>{fmt(metrics.original.peak)} kW</b> around{" "}
                  {clock(
                    plan.curves.original.indexOf(
                      Math.max(...plan.curves.original),
                    ),
                  )}{" "}
                  IST. <br />
                  The proposed peak is <b>{fmt(metrics.proposed.peak)} kW</b>.
                </p>
                <button onClick={() => go(3)}>
                  Explore simulator <ChevronRight />
                </button>
              </div>
            </div>
          )}
          {page === 0 && (
            <div className="gridmain">
              <div>
                <Chart state={s} />
                <button className="note" onClick={() => go(2)}>
                  <ShieldCheck />
                  {chosen} saved choices · projected peak{" "}
                  {fmt(metrics.confirmed.peak)} kW <ChevronRight />
                </button>
              </div>
              {list}
            </div>
          )}
          {page === 1 && <div className="narrow">{list}</div>}
          {(page === 2 || page === 4) && (
            <div className="gridmain">
              <Chart state={s} />
              <section className="panel">
                <h2>Compare the plans</h2>
                {Object.entries(names).map(([k, n]) => (
                  <div className="datum" key={k}>
                    {n}
                    <b>{fmt(metrics[k].peak)} kW</b>
                  </div>
                ))}
                <p>
                  {chosen} decisions saved. Undecided homes use preferred times
                  in the saved curve. Same advice sends each flexible load to
                  its lowest background window independently.
                </p>
                <div className="datum">
                  Energy in every plan<b>{fmt(metrics.original.kWh)} kWh</b>
                </div>
                <p>
                  Daily simulated totals. All limits include the operator’s
                  reserve.
                </p>
              </section>
            </div>
          )}
          {page === 2 && (
            <section className="panel mt-5">
              <h2>Household timeline</h2>
              <p>
                Choose a simulated household to manage its decisions. Times in
                IST.
              </p>
              <div className="timeline">
                {jobs.map((j) => (
                  <button
                    key={j.id}
                    onClick={() => {
                      select(j.home);
                      go(1);
                    }}
                  >
                    <b>
                      {j.home} · {j.appliance}
                    </b>
                    <span>
                      {j.preferredStart} → {clock(plan.starts[j.id])}
                    </span>
                    {j.decision
                      ? "Saved"
                      : plan.unresolved.includes(j.id)
                        ? "Unresolved"
                        : j.flexibility === "essential" || !j.participates
                          ? "Fixed"
                          : "Proposed"}{" "}
                    <ChevronRight />
                  </button>
                ))}
              </div>
            </section>
          )}
          {page === 4 && (
            <div className="gridmain mt-5">
              <section className="panel">
                <h2>Forecast checks</h2>
                <p>{forecast.source} · 15-minute intervals</p>
                {forecast.evaluation && (
                  <p>
                    14 simulated holdout days · {fmt(forecast.evaluation.wape)}%
                    weighted absolute percentage error (WAPE).
                  </p>
                )}
                <h3>Independent winter backtest</h3>
                <p>
                  Mathura · 5–18 February 2021 · {history.selected} eligible
                  meters, at least {history.min} per interval. Temperature
                  excluded.
                </p>
                <div className="datum">
                  Model WAPE<b>{fmt(history.wape)}%</b>
                </div>
                <div className="datum">
                  Prior week WAPE<b>{fmt(history.weeklyWape)}%</b>
                </div>
                <p>
                  <a href="https://doi.org/10.7910/DVN/GOCHJH">
                    CEEW meter data
                  </a>{" "}
                  · Historical results do not measure scheduling impact.
                </p>
              </section>
              <section className="panel">
                <h2>Execution details</h2>
                {Object.entries({
                  Computation: s.compute,
                  Storage: s.storage,
                  Revision: s.rev,
                  Bedrock: s.bedrock ? "Configured" : "Manual entry",
                  Unresolved: plan.unresolved.length,
                  "Total time shifted": plan.shift + " min",
                }).map(([k, v]) => (
                  <div className="datum" key={k}>
                    {k}
                    <b>{v}</b>
                  </div>
                ))}
              </section>
            </div>
          )}
          {page === 3 && (
            <div className="gridmain">
              <section className="panel">
                <h2>Scenario settings</h2>
                <p>
                  Preview a fresh society without affecting your saved choices.
                </p>
                <div className="actions">
                  {[6, 48, 500].map((n) => (
                    <button
                      key={n}
                      className={config.size === n ? "blue" : ""}
                      onClick={() => {
                        change({
                          ...config,
                          size: n,
                          participation: n === 6 ? 100 : 80,
                          limit: n === 6 ? 10 : n === 48 ? 65 : 650,
                        });
                        see(null);
                        report("");
                      }}
                    >
                      {n} homes
                    </button>
                  ))}
                </div>
                {config.size === 6 ? (
                  <p>
                    Reference scenario · six 2 kW geysers, fixed background and
                    a 07:30 deadline.
                  </p>
                ) : (
                  <>
                    <button
                      className="link mt-4"
                      onClick={() =>
                        perform(async () => {
                          try {
                            const w = await request("weather", {});
                            change({
                              ...config,
                              temperature: Math.min(
                                25,
                                Math.max(-5, w.temperature),
                              ),
                            });
                            report(
                              "Open-Meteo · " +
                                w.time +
                                " IST · " +
                                w.temperature +
                                "°C",
                            );
                            see(null);
                          } catch {
                            report(
                              "Weather unavailable. Using the scenario temperature.",
                            );
                          }
                        })
                      }
                    >
                      Use Delhi weather
                    </button>{" "}
                    <p>
                      {weather} <a href="https://open-meteo.com">Open-Meteo</a>
                    </p>
                  </>
                )}
                {[
                  ["temperature", "Morning temperature", -5, 25, "°C"],
                  [
                    "limit",
                    "Planning limit",
                    1,
                    config.size === 6 ? 25 : config.size === 48 ? 150 : 1500,
                    " kW",
                  ],
                  ["participation", "Participation target", 0, 100, "%"],
                ].map(([k, label, min, max, u]) =>
                  config.size === 6 && k === "temperature" ? null : (
                    <label key={k} className="slider">
                      {label} · {config[k]}
                      {u}
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={config[k]}
                        onChange={(e) => {
                          change({ ...config, [k]: +e.target.value });
                          see(null);
                          report("");
                        }}
                      />
                    </label>
                  ),
                )}
                <button
                  className="primary"
                  onClick={() =>
                    perform(async () =>
                      see(await request("simulations", config)),
                    )
                  }
                >
                  Run simulation
                </button>
                {preview && (
                  <>
                    <p>
                      {preview.plan.feasible
                        ? "Within the planning limit"
                        : "Unresolved overload"}{" "}
                      · Applying replaces this demo’s edits and decisions.
                    </p>
                    <button
                      className="link"
                      onClick={() => mutate("plans", { config })}
                    >
                      Apply scenario <ChevronRight />
                    </button>
                  </>
                )}
              </section>
              <div>
                <h3>{preview ? "Simulation preview" : "Current society"}</h3>
                <Chart state={preview || s} />
              </div>
            </div>
          )}
          {edit && (
            <section className="panel narrow">
              <h2>{edit.id ? "Edit appliance" : "Add an appliance"}</h2>
              <p>
                {s.bedrock
                  ? "Enter a routine for Bedrock to interpret. Verify every field before saving."
                  : "Manual mode · Bedrock is not connected. Enter your routine below."}
              </p>
              {s.bedrock && (
                <>
                  <textarea
                    maxLength={500}
                    placeholder="I need my geyser for 30 min between 6 and 7:30 AM"
                    value={text}
                    onChange={(e) => say(e.target.value)}
                  />
                  <button
                    className="link"
                    onClick={() =>
                      perform(async () => {
                        const r = await request("interpret", { text });
                        if (r.draft) setEdit({ ...edit, ...r.draft });
                        else
                          notify(
                            "Could not interpret. Please use the fields below.",
                          );
                      })
                    }
                  >
                    Fill from text
                  </button>
                </>
              )}
              <div className="inputs">
                {Object.entries(schema.properties).map(([k, r]) => (
                  <label key={k}>
                    {{
                      powerWatts: "Power (W)",
                      durationMinutes: "Duration (minutes)",
                      earliestStart: "Earliest start",
                      preferredStart: "Preferred start",
                    }[k] || k}
                    {r.enum ? (
                      <select
                        value={edit[k]}
                        onChange={(e) => input(k, e.target.value)}
                      >
                        {r.enum.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={r.pattern ? "time" : "number"}
                        step={r.pattern ? 900 : r.multipleOf || 1}
                        value={edit[k]}
                        onChange={(e) =>
                          input(k, r.pattern ? e.target.value : +e.target.value)
                        }
                      />
                    )}
                  </label>
                ))}
              </div>
              {!valid(
                Object.fromEntries(
                  Object.keys(geyser).map((k) => [k, edit[k]]),
                ),
              ) && (
                <p role="alert">
                  Use 15-minute steps, 50–10,000 W and 15–240 minutes. The
                  preferred run must fit the window.
                </p>
              )}
              <p>
                Saving recalculates suggestions and clears this appliance’s
                previous choice.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={
                    !valid(
                      Object.fromEntries(
                        Object.keys(geyser).map((k) => [k, edit[k]]),
                      ),
                    )
                  }
                  onClick={async () => {
                    const job = Object.fromEntries(
                      Object.keys(geyser).map((k) => [k, edit[k]]),
                    );
                    await mutate(
                      "households/" + home + "/appliances",
                      { job, id: edit.id },
                      "PUT",
                    );
                  }}
                >
                  Save & plan
                </button>
                <button onClick={() => go(1)}>Cancel</button>
              </div>
            </section>
          )}
        </fieldset>
        <footer>
          Simulation only · No appliances controlled
          <button
            onClick={() => {
              if (
                confirm(
                  "Restore the original demo and clear this session’s changes?",
                )
              )
                mutate("demos/reset");
            }}
          >
            <RotateCcw /> Reset demo
          </button>
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
