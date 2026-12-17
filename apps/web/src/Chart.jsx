import React, { useState } from "react";
import { clock } from "../../../packages/contracts/index.js";
export const names = {
  original: "Preferred",
  proposed: "Coordinated",
  naive: "Same advice",
  confirmed: "Saved choices",
};
export const fmt = (v) => Number(v.toFixed(1));
export default function Chart({ state }) {
  const [mode, set] = useState(state.rev ? "confirmed" : "proposed"),
    [day, toggle] = useState(false),
    [cursor, hover] = useState(null);
  const {
    plan: { target },
    plan: { curves, metrics },
  } = state;
  const start = day ? 0 : 20,
    end = day ? 96 : 48;
  const top =
    Math.ceil(Math.max(target, metrics.original.peak, metrics[mode].peak) / 4) *
    4;
  const X = (i) => 42 + ((i - start) * 610) / (end - start),
    Y = (v) => 206 - (180 * v) / top;
  const path = (key) =>
    Array.from(
      { length: end - start },
      (_, i) =>
        (i ? "L" : "M") +
        X(i + start) +
        " " +
        Y(curves[key][i + start] / 1000) +
        " H" +
        X(i + start + 1),
    ).join(" ");
  return (
    <section className="panel graph">
      <div className="flex items-center justify-between">
        <h2>Society demand</h2>
        <select
          aria-label="Chart period"
          value={day ? "day" : "morning"}
          onChange={(e) => {
            toggle(e.target.value === "day");
            hover(null);
          }}
        >
          <option value="morning">Morning</option>
          <option value="day">Full day</option>
        </select>
      </div>
      <div className="legend">
        <span>Preferred</span>
        <select
          aria-label="Compare schedule"
          value={mode}
          onChange={(e) => set(e.target.value)}
        >
          {["proposed", "naive", "confirmed"].map((k) => (
            <option key={k} value={k}>
              {names[k]}
            </option>
          ))}
        </select>
        <span>Limit · {target} kW</span>
      </div>
      <svg
        role="img"
        aria-label={
          "Preferred peak " +
          fmt(metrics.original.peak) +
          " kW, " +
          names[mode] +
          " peak " +
          fmt(metrics[mode].peak) +
          " kW"
        }
        viewBox="0 0 670 245"
        onPointerLeave={() => hover(null)}
        onPointerMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          hover(
            Math.max(
              start,
              Math.min(
                end - 1,
                Math.floor(
                  start +
                    ((((e.clientX - r.left) / r.width) * 670 - 42) / 610) *
                      (end - start),
                ),
              ),
            ),
          );
        }}
      >
        <defs>
          {["#ff845a", "#356dff"].map((color, i) => (
            <linearGradient key={i} id={"g" + i} x2="0" y2="100%">
              <stop stopColor={color} stopOpacity=".27" />
              <stop offset="1" stopColor={color} stopOpacity=".015" />
            </linearGradient>
          ))}
        </defs>
        {[0, 1, 2, 3, 4].map((n) => (
          <g key={n}>
            <text x="30" y={Y((n * top) / 4) + 4} textAnchor="end">
              {(n * top) / 4}
            </text>
            <path d={"M42 " + Y((n * top) / 4) + "H652"} stroke="#e7ecf4" />
          </g>
        ))}
        {Array.from({ length: day ? 7 : 8 }, (_, i) => {
          const h = day ? 4 * i : i + 5;
          return (
            <text key={i} x={X(h * 4)} textAnchor="middle" y="231">
              {h % 12 || 12} {h >= 12 && h < 24 ? "PM" : "AM"}
            </text>
          );
        })}
        {["original", mode].map((k, i) => (
          <g key={k}>
            <path d={path(k) + " V206H42Z"} fill={"url(#g" + i + ")"} />
            <path
              d={path(k)}
              stroke={i ? "#2965ef" : "#ef865e"}
              strokeWidth="2.8"
              fill="none"
              strokeLinejoin="round"
            />
          </g>
        ))}
        <path
          d={"M42 " + Y(target) + "H652"}
          stroke="#8190aa"
          strokeWidth="1.6"
          strokeDasharray="6 5"
        />
        {cursor != null && (
          <g>
            <path d={"M" + X(cursor) + " 25V206"} stroke="#43557a" />
            <rect
              x={Math.min(X(cursor), 430)}
              y="2"
              width="224"
              height="26"
              rx="6"
              fill="#142755"
            />
            <text
              x={Math.min(X(cursor), 430) + 10}
              y="20"
              style={{ fill: "white" }}
            >
              {clock(cursor)} · {fmt(curves.original[cursor] / 1000)} →{" "}
              {fmt(curves[mode][cursor] / 1000)} kW
            </text>
          </g>
        )}
      </svg>
      <div className="stats">
        {[
          ["Preferred peak", metrics.original.peak],
          [names[mode] + " peak", metrics[mode].peak],
          ["Above limit", metrics[mode].overMinutes],
        ].map(([s, n], i) => (
          <div key={s}>
            {s}
            <strong>
              {fmt(n)} <small>{i === 2 ? "min" : "kW"}</small>
            </strong>
          </div>
        ))}
      </div>
    </section>
  );
}
