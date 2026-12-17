import React, { useEffect, useState, useRef } from "react";
import { clock } from "../../../packages/contracts/index.js";
const format = (date) =>
  new Date(date).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
export function Inbox({ state, alerts, setAlerts, open }) {
  const [now, tick] = useState(Date.now);
  const [notice, message] = useState("");
  const seen = useRef("");
  const offers = Object.entries(state.pending).sort(
    (a, b) => a[1].until - b[1].until,
  );
  const earliest = offers[0]?.[1].until;
  const seconds = Math.max(0, Math.ceil((earliest - now) / 1000));
  const signature = offers
    .map(([id, v]) => id + "-" + v.start + "-" + v.until)
    .join(",");
  useEffect(() => {
    if (!earliest) return;
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [earliest]);
  useEffect(() => {
    if (alerts && signature && signature !== seen.current) {
      try {
        const alert = new Notification("Watt When · New request", {
          body: "Review a proposed shift in your day plan.",
          tag: "watt-when",
        });
        alert.onclick = () => window.focus();
      } catch {
        message("Browser alerts unavailable. Check this inbox.");
        setAlerts(false);
      }
    }
    seen.current = signature;
  }, [signature, alerts, setAlerts]);
  async function subscribe() {
    message("");
    if (alerts) {
      setAlerts(false);
      return;
    }
    try {
      if (
        !window.Notification ||
        (await Notification.requestPermission()) !== "granted"
      )
        throw Error();
      setAlerts(true);
    } catch {
      message("Alerts unavailable. Keep this page open to see requests.");
    }
  }
  return (
    <section className="panel mb-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>Plan for {state.day.date} · IST</strong>
        <span>
          {state.closed
            ? "Plan closed"
            : "Changes until " + format(state.day.freeze)}
        </span>
      </div>
      {state.closed ? (
        <p>
          Unanswered requests stayed at the preferred time. Start a fresh
          scenario for another day.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <b aria-live="polite">Inbox · {offers.length} pending</b>
            {earliest && (
              <span>
                {seconds
                  ? "Next reply due in " +
                    Math.floor(seconds / 60) +
                    "m " +
                    (seconds % 60) +
                    "s"
                  : "Checking cutoff…"}
              </span>
            )}
            <button className="link" onClick={subscribe}>
              {alerts ? "Disable alerts" : "Enable browser alerts"}
            </button>
          </div>
          {earliest && (
            <div className="actions">
              {offers.slice(0, 3).map(([id, v]) => (
                <button key={id} onClick={() => open(id.split("-")[0])}>
                  Review {id.split("-")[0]} ·{" "}
                  {state.jobs.find((j) => j.id === id)?.appliance} ·{" "}
                  {clock(v.start)}
                </button>
              ))}
            </div>
          )}
          <small>
            {notice ||
              (alerts
                ? "Alerts are best effort while this tab is open."
                : "Alerts are optional and require this tab to stay open.")}
          </small>
        </>
      )}
    </section>
  );
}
export function Exposure({ state: { risk: r, config, plan, closed } }) {
  return (
    <section className="panel mt-5">
      <h2>What if plans change?</h2>
      <p>
        {r.confirmed} of {r.shifted} shifts reconfirmed · {r.volunteers} backup
        homes among {r.available} flexible homes with unchanged slots
      </p>
      <p>
        Building capacity {config.limit} kW · planning target {plan.target} kW ·
        extra buffer {r.buffer} kW
      </p>
      {r.shifted > 0 && (
        <>
          <p>
            Highest projected peak if accepted runs return to their usual times
          </p>
          <div className="actions">
            {[
              ["One missed", r.one],
              ["Up to two missed", r.two],
            ]
              .slice(0, r.shifted)
              .map(([name, kw]) => (
                <strong key={name} className="reason">
                  {name} · {kw} kW ·{" "}
                  {kw > config.limit
                    ? "over capacity"
                    : kw > plan.target
                      ? "above target"
                      : "within target"}
                </strong>
              ))}
          </div>
        </>
      )}
      {!closed &&
        r.available === 0 &&
        plan.metrics.confirmed.peak > plan.target && (
          <p role="status">
            No flexible backup slots remain. Keep preferred times and review the
            remaining gap with residents.
          </p>
        )}
      <small>
        Simulated demand. Reconfirmation does not verify appliance use.
      </small>
    </section>
  );
}
