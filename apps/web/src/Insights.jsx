import React, { useState } from "react";
import history from "./history.json";
import sweep from "./sweep.json";
import { clock, slot } from "../../../packages/contracts/index.js";
export function Windows({ state: { jobs, plan, config }, choose }) {
  const [i, set] = useState(28),
    [mode, toggle] = useState("confirmed");
  const active = new Set(
    jobs
      .filter((j) => {
        const s =
          mode === "confirmed"
            ? (j.lock ?? slot(j.preferredStart))
            : plan.starts[j.id];
        return s <= i && i < s + j.durationMinutes / 15;
      })
      .map((j) => j.home),
  );
  return (
    <section className="panel tower">
      <h2>Inside the society · {clock(i)} IST</h2>
      <div className="actions">
        {["confirmed", "proposed"].map((k) => (
          <button
            key={k}
            className={k === mode ? "blue" : ""}
            onClick={() => toggle(k)}
          >
            {k === "confirmed" ? "Saved" : "Proposed"}
          </button>
        ))}
      </div>
      <div className="meter">
        <span
          style={{
            width:
              Math.min(
                100,
                plan.curves[mode][i] / Math.max(1, plan.target * 10),
              ) + "%",
            background:
              plan.curves[mode][i] > plan.target * 1000 ? "#db6540" : "#16a389",
          }}
        />
      </div>
      <p>
        {plan.target} kW target ·{" "}
        {jobs.filter((j) => j.decision && j.decision !== "expired").length}{" "}
        saved decisions ·{" "}
        {
          jobs.filter(
            (j) =>
              j.lock == null && plan.starts[j.id] !== slot(j.preferredStart),
          ).length
        }{" "}
        shifts awaiting approval
      </p>
      <label className="slider">
        {active.size} homes running appliances · {plan.curves[mode][i] / 1000}{" "}
        kW including background
        <input
          type="range"
          min="0"
          max="95"
          value={i}
          onChange={(e) => set(+e.target.value)}
        />
      </label>
      <div
        className="apartments"
        style={{
          gridTemplateColumns: config.size === 6 ? "repeat(3,1fr)" : undefined,
        }}
      >
        {Array.from({ length: config.size }, (_, n) => "H" + (n + 1)).map(
          (h) => (
            <button
              key={h}
              aria-pressed={active.has(h)}
              onClick={() => choose(h)}
            >
              {h}
            </button>
          ),
        )}
      </div>
    </section>
  );
}
export function Replay() {
  const [index, set] = useState(0),
    [temp, select] = useState(6);
  const day = history.replay[index],
    colors = {
      actual: "#172d55",
      predicted: "#255ada",
      daily: "#a55000",
      weekly: "#757b8d",
    };
  const max = Math.max(...Object.keys(colors).flatMap((k) => day[k]));
  return (
    <div className="gridmain">
      <section className="panel">
        <h2>Mathura · Meter replay</h2>
        <label className="slider">
          {day.date} · Mean W per reporting meter · scale 0–{max} W
          <input
            aria-label="Replay day"
            type="range"
            min="0"
            max="13"
            value={index}
            onChange={(e) => set(+e.target.value)}
          />
        </label>
        <svg
          viewBox="0 0 570 180"
          role="img"
          aria-label="Daily measured and predicted mean power"
        >
          <path d="M0 0V160H570" fill="none" stroke="#b5bfce" />
          {Object.entries(colors).map(([k, color]) => (
            <polyline
              key={k}
              points={day[k]
                .map((v, i) => i * 6 + "," + (160 - (155 * v) / max))
                .join(" ")}
              stroke={color}
              fill="none"
              strokeWidth={k === "actual" ? 3 : 2}
              strokeDasharray={
                ["daily", "weekly"].includes(k) ? "5 4" : undefined
              }
            />
          ))}
          {[0, 6, 12, 18].map((t) => (
            <text key={t} x={t * 24} y={178} fontSize="13">
              {clock(t * 4)}
            </text>
          ))}
        </svg>
        <div className="actions">
          {Object.entries(colors).map(([k, c]) => (
            <b style={{ color: c }} key={k}>
              {k}
            </b>
          ))}
        </div>
        <p>
          Prior day WAPE {history.dailyWape.toFixed(2)}% · Model peak timing
          error {history.peakMinutes.toFixed(1)} min across 14 days.
        </p>
      </section>
      <section className="panel">
        <h2>Participation test</h2>
        <p>
          Across {sweep.paired.count} jointly feasible scenarios, nearest first
          fit averaged {sweep.paired.first} minutes shifted. Watt When averaged{" "}
          {sweep.paired.ours}. Both use identical inputs.
        </p>
        <p>
          48 simulated homes · 65 kW · 20 seeds per row. Mean peaks and total
          minutes shifted. Fits count days under target.
        </p>
        <div className="actions">
          {[6, 18].map((t) => (
            <button
              className={t === temp ? "blue" : ""}
              key={t}
              onClick={() => select(t)}
            >
              {t}°C
            </button>
          ))}
        </div>
        {sweep.rows
          .filter((r) => r.temperature === temp)
          .map((r) => (
            <div className="datum" key={r.participation}>
              <b>{r.participation}%</b> {r.before} → {r.peak} kW · {r.minutes}{" "}
              min · {r.fit}/20
            </div>
          ))}
        <p>
          All 50 requests met deadlines in each trial. In seven repeated
          six-home mornings, carrying prior shifts into the next tie-break
          changed the worst cumulative shift from{" "}
          {Math.max(...sweep.staticWeek)} to {Math.max(...sweep.rotating)} min.
          This is a simulation.
        </p>
      </section>
    </div>
  );
}
