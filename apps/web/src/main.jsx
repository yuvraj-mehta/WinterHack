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
import { Windows, Replay } from "./Insights.jsx";
import Sky from "./Sky.jsx";
import Chart, { fmt, names } from "./Chart.jsx";
import { geyser } from "../../../packages/fixtures/index.js";
import {
  slot,
  schema,
  clock,
  valid,
} from "../../../packages/contracts/index.js";
import history from "./history.json";
import "./style.css";
const tabs = ["Overview", "Appliances", "Society", "Simulator", "Impact"];
const fragment = location.hash.slice(1);
if (/^resident=[a-f0-9]{64}$/.test(fragment)) {
  sessionStorage.resident = fragment.slice(9);
  window.history.replaceState(null, "", location.pathname);
}
const token = () => sessionStorage.resident || localStorage.wattToken;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const afterPeak = (j, plan, start) =>
  Math.max(
    ...plan.curves.confirmed.map((v, i) => {
      const active = (t) => Number(i >= t && i < t + j.durationMinutes / 15);
      return (
        v + j.powerWatts * (active(start) - active(slot(j.preferredStart)))
      );
    }),
  ) / 1000;
async function request(
  path,
  body,
  method = body ? "POST" : "GET",
  key,
  attempt = 0,
) {
  const r = await fetch((import.meta.env.VITE_API || "") + "/api/v1/" + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token(),
      ...(key ? { "X-Demo-Key": key } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(body?.local ? 98000 : 18000),
  });
  if (r.status === 429 && path !== "revision" && attempt < 2) {
    await pause(
      Math.min(
        6000,
        Math.max(
          Number(r.headers.get("retry-after")) * 1000 || 0,
          750 * 2 ** attempt,
        ),
      ) +
        Math.random() * 700,
    );
    return request(path, body, method, key, attempt + 1);
  }
  if (!r.ok) throw Error(String(r.status));
  const data = await r.json();
  if (data.token) localStorage.wattToken = data.token;
  return data;
}
import { Inbox, Exposure } from "./Day.jsx";
function App() {
  const [alerts, setAlerts] = useState(false);
  const [retry, setRetry] = useState(false),
    [checkPower, setCheckPower] = useState(false);
  const [additional, setAdditional] = useState([]),
    [blocked, block] = useState(false);
  function promptChanged(value) {
    say(value);
    block(true);
    note("");
    setRetry(false);
  }
  const [modelNote, note] = useState("");
  const [conflict, flag] = useState(null),
    [expired, expire] = useState(false),
    [access, gate] = useState(false);
  const [link, invite] = useState(""),
    [options, compare] = useState(null),
    [s, state] = useState(null),
    [page, show] = useState(0),
    [home, select] = useState("H2"),
    [busy, wait] = useState(false),
    [error, notify] = useState(""),
    [edit, setEdit] = useState(null),
    [text, say] = useState(""),
    [config, change] = useState({}),
    [preview, see] = useState(null),
    [weather, report] = useState("");
  function reload(data, remote = false) {
    const keep = remote && edit && data.scenario === s?.scenario;
    if (keep) {
      const previous = s.jobs.find((j) => j.id === edit.id),
        latest = data.jobs.find((j) => j.id === edit.id);
      if (
        previous &&
        JSON.stringify({ ...previous, debt: 0 }) !==
          JSON.stringify({ ...latest, debt: 0 })
      )
        flag(latest);
    } else flag(null);
    state(data);
    select(
      (old) =>
        data.home || (Number(old.slice(1)) <= data.config.size ? old : "H2"),
    );
    if (!keep) {
      setEdit(null);
      say("");
    }
    compare(null);
    see(null);
    change(data.config);
    invite("");
    report("");
    if (!keep) show((i) => (i === 5 ? 1 : i));
  }
  useEffect(() => {
    if (!s || busy || expired) return;
    let live = true,
      timer,
      failures = 0,
      idle = 0,
      running = false;
    function schedule(ms) {
      clearTimeout(timer);
      if (live) timer = setTimeout(check, ms * (1 + Math.random() * 0.25));
    }
    async function check() {
      if (!live || (document.hidden && !alerts) || running) return;
      running = true;
      try {
        if ((await request("revision")).rev !== s.rev) {
          const data = await request("state");
          if (live) {
            reload(data, true);
            notify("Plan updated by another session. Review the latest times.");
          }
        } else if (live && failures) notify("");
        failures = 0;
      } catch (e) {
        if (live) {
          if (e.message === "401") {
            expire(true);
            setEdit(null);
            say("");
            return;
          }
          failures++;
          notify("Sync paused. Retrying…");
        }
      } finally {
        running = false;
        schedule(
          failures
            ? Math.min(60000, 4000 * 2 ** failures)
            : ++idle < 5
              ? 4000
              : 15000,
        );
      }
    }
    function visible() {
      if (!document.hidden) {
        idle = 0;
        schedule(600);
      } else if (!alerts) clearTimeout(timer);
    }
    document.addEventListener("visibilitychange", visible);
    schedule(3100);
    return () => {
      live = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [s, busy, !!edit, expired, alerts]);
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
          reload(await request("state"), true);
        } catch {
          notify("Please reload to reconnect.");
        }
      } else if (e.message === "403" && !s) {
        gate(true);
        notify("Enter a valid operator code or open a resident invitation.");
      } else if (e.message === "401") {
        if (sessionStorage.resident) {
          expire(true);
          setEdit(null);
          say("");
          notify(
            "Invitation expired or scenario replaced. Open a fresh invitation.",
          );
          return;
        }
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
      const data = token()
        ? await request("state")
        : await request("demos", {});
      reload(data);
    });
  }, []);
  function go(i) {
    compare(null);
    invite("");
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
      const payload = { ...body, rev: s.rev, key: crypto.randomUUID() };
      let data;
      try {
        data = await request(path, payload, method);
      } catch (e) {
        if (Number(e.message) && Number(e.message) < 500) throw e;
        data = await request(path, payload, method);
      }
      reload(data);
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
  if (expired)
    return (
      <main className="panel narrow">
        <h1>Invitation expired or scenario replaced</h1>
        <p>Open a fresh invitation from your operator or leave this session.</p>
        <button
          className="primary"
          onClick={() => {
            delete sessionStorage.resident;
            location.replace(location.pathname);
          }}
        >
          Leave session
        </button>
      </main>
    );
  if (access && !s)
    return (
      <main className="panel narrow">
        <h1>Operator access</h1>
        <p>{error}</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const access = e.target.elements.access.value;
            perform(async () => reload(await request("demos", { access })));
          }}
        >
          <input
            name="access"
            aria-label="Operator code"
            type="password"
            required
          />
          <button disabled={busy} className="primary">
            Start society
          </button>
        </form>
      </main>
    );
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
  const chosen = jobs.filter(
    (j) => j.lock != null && j.decision !== "expired",
  ).length;
  const outstanding = Object.entries(s.pending || {}).sort(
    (a, b) => a[1].until - b[1].until,
  );
  const expiredCount = jobs.filter((j) => j.decision === "expired").length;
  const title = [
    "Your energy plan",
    "My appliances",
    "Society overview",
    "Winter simulator",
    "Impact & evidence",
  ][page];
  function planner(j) {
    setCheckPower(false);
    setRetry(false);
    block(false);
    setAdditional([]);
    note("");
    flag(null);
    setEdit(j || { ...geyser });
    say("");
    notify("");
    show(5);
    window.scrollTo(0, 0);
  }
  const input = (k, v) => setEdit({ ...edit, [k]: v });
  const list = (
    <fieldset disabled={s.closed} className="panel list">
      <div className="flex items-center justify-between">
        <h2>My schedule</h2>
        <button className="link" onClick={() => planner()}>
          <Plus /> Add appliance
        </button>
      </div>
      <p>
        {home} · {mine[0]?.participates ? "Participating" : "Opted out"} ·{" "}
        <button
          className="link"
          onClick={() => {
            if (
              !mine[0]?.participates ||
              confirm("Opt out and return this home to preferred times?")
            )
              mutate("consent", { home, optIn: !mine[0]?.participates });
          }}
        >
          {mine[0]?.participates ? "Opt out" : "Opt in"}
        </button>
      </p>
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
          mutate("plans/" + s.rev + "/decisions", { action, id: j.id, start });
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
                      : j.decision === "expired"
                        ? "Expired · preferred"
                        : j.decision === "withdrawn"
                          ? "Withdrawn"
                          : j.decision === "fixed"
                            ? "Preferred"
                            : j.decision === "keep"
                              ? "Kept"
                              : j.decision
                                ? "Accepted"
                                : missing
                                  ? "Unresolved"
                                  : start === slot(j.preferredStart)
                                    ? "No shift needed"
                                    : "Suggested"}
                </em>
              </div>
              {start !== slot(j.preferredStart) && (
                <p>
                  From {j.preferredStart} ·{" "}
                  {Math.abs(start - slot(j.preferredStart)) * 15} min{" "}
                  {start < slot(j.preferredStart) ? "earlier" : "later"} ·{" "}
                  {j.powerWatts / 1000} kW shifted
                </p>
              )}
              {s.pending?.[j.id] && (
                <p>
                  Reply by{" "}
                  {new Date(s.pending[j.id].until).toLocaleTimeString("en-IN", {
                    timeZone: "Asia/Kolkata",
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}{" "}
                  IST or keep {j.preferredStart} automatically.
                </p>
              )}
              {s.home && !fixed && !j.decision && !missing && (
                <div className="reason">
                  <b>
                    {j.appliance === "Geyser" ? "Heating" : "Run"} finishes at{" "}
                    {clock(start + j.durationMinutes / 15)}
                  </b>
                  <p>
                    {start === slot(j.preferredStart)
                      ? "Your preferred start fits this proposal."
                      : afterPeak(j, plan, start) > metrics.confirmed.peak
                        ? "This move alone raises demand. Wait for other homes to respond or compare alternatives."
                        : afterPeak(j, plan, start) === metrics.confirmed.peak
                          ? "The peak stays the same until more households respond."
                          : "This shift reduces the building peak."}{" "}
                    With your approval alone, the saved building peak goes from{" "}
                    {fmt(metrics.confirmed.peak)} to{" "}
                    {fmt(afterPeak(j, plan, start))} kW.
                  </p>
                </div>
              )}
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
                    <>
                      {j.lock !== slot(j.preferredStart) && (
                        <>
                          {j.reconfirmed ? (
                            <strong>Reconfirmed</strong>
                          ) : (
                            <button onClick={() => decide("reconfirm")}>
                              Reconfirm shift
                            </button>
                          )}
                          <button
                            onClick={() => {
                              if (
                                confirm(
                                  "Return to your usual time and request a replacement?",
                                )
                              )
                                decide("withdraw");
                            }}
                          >
                            I can’t make this shift
                          </button>
                        </>
                      )}
                      <button onClick={() => decide("unlock")}>
                        Reconsider
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        onClick={() =>
                          perform(async () =>
                            compare({
                              id: j.id,
                              rows: await request("alternatives", {
                                id: j.id,
                                rev: s.rev,
                              }),
                            }),
                          )
                        }
                      >
                        Compare times
                      </button>
                      {!missing && start !== slot(j.preferredStart) && (
                        <button
                          className="blue"
                          onClick={() => decide("accept")}
                        >
                          <Check /> Accept
                        </button>
                      )}
                      {!missing && start === slot(j.preferredStart) && (
                        <>
                          <p>
                            {j.backup
                              ? "Backup volunteer · You still approve each change."
                              : "Ask me first · Your usual time fits. Keep it to lock this slot."}
                          </p>
                          {j.maxShiftMinutes !== 0 && (
                            <button
                              onClick={() =>
                                decide(j.backup ? "ask" : "backup")
                              }
                            >
                              {j.backup
                                ? "Stop volunteering"
                                : "Available as backup"}
                            </button>
                          )}
                        </>
                      )}
                      <button onClick={() => decide("keep")}>
                        Keep {j.preferredStart}
                      </button>
                    </>
                  )}
                </div>
              )}
              {options?.id === j.id && (
                <div className="choices">
                  <p>
                    Choose to lock a time. Each row shows saved peak, then the
                    new proposal and other homes asked to move.
                  </p>
                  {options.rows.map((r) => (
                    <button
                      key={r.start}
                      onClick={() =>
                        mutate("plans/" + s.rev + "/decisions", {
                          id: j.id,
                          start: r.start,
                          action:
                            r.start === slot(j.preferredStart)
                              ? "keep"
                              : "choose",
                        })
                      }
                    >
                      <b>{clock(r.start)}</b> · {fmt(r.saved)} → {fmt(r.peak)}{" "}
                      kW · {r.others} homes · {r.over} min over
                    </button>
                  ))}
                </div>
              )}
            </div>
          </article>
        );
      })}
    </fieldset>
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
              if (s.home && i === 3) return null;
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
            {!s.home ? (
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
            ) : (
              <b>Resident</b>
            )}
          </label>
        </div>
      </header>
      <main className="wrap">
        <div className="row heading">
          <div>
            <h1>
              {edit
                ? "Smart planner"
                : s.home && page === 0
                  ? "My morning routine"
                  : page === 0
                    ? "Society control room"
                    : title}
            </h1>
            <p>
              <MapPin /> Gulmohar Heights, Delhi <span>·</span> {c.size} homes{" "}
              <span>·</span> Simulated
            </p>
          </div>
          {!edit && !s.closed && (
            <button className="primary" onClick={() => planner()}>
              <Sparkles />
              Smart planner
            </button>
          )}
        </div>
        {error && <p role="alert">{error}</p>}
        {busy && <aside role="status">Updating…</aside>}
        <fieldset disabled={busy}>
          {s.day && (page === 0 || page === 1) && (
            <Inbox
              state={s}
              alerts={alerts}
              setAlerts={setAlerts}
              open={(h) => {
                select(h);
                go(1);
              }}
            />
          )}
          {!plan.feasible && page !== 3 && (
            <p role="alert">
              {plan.fixedOver
                ? "Fixed demand exceeds the limit."
                : "Some requests could not fit."}{" "}
              The proposal still exceeds {plan.target} kW. Your decisions are
              preserved.
            </p>
          )}
          {page === 0 && s.home && (
            <div className="resident">
              <div>{list}</div>
              <section className="panel summary">
                <h2>My building</h2>
                <strong>
                  Projected peak · {fmt(metrics.confirmed.peak)} kW
                </strong>
                <p>
                  Target {plan.target} kW · {metrics.confirmed.overMinutes} min
                  over
                </p>
                <p>
                  Your choices apply to {home} only. Undecided appliances stay
                  at their preferred time.
                </p>
                <p>Simulated · revision {s.rev}</p>
              </section>
            </div>
          )}
          {page === 0 && !s.home && (
            <div className="hero">
              <Sky />
              <div className="copy">
                <div className="eyebrow">
                  <Snowflake /> WINTER MORNING <span>•</span> {c.temperature}°C
                </div>
                <h2>Projected peak · {fmt(metrics.confirmed.peak)} kW</h2>
                <p>
                  {metrics.confirmed.overMinutes} min over {plan.target} kW ·
                  Undecided runs stay at preferred times.
                  <br />
                  If all agree, the peak is{" "}
                  <b>{fmt(metrics.proposed.peak)} kW</b> · {plan.moved} runs
                  shifted.
                </p>
                <button onClick={() => go(s.home ? 1 : 3)}>
                  {s.home ? "Review my routine" : "Explore simulator"}{" "}
                  <ChevronRight />
                </button>
              </div>
            </div>
          )}
          {page === 0 && !s.home && (
            <div className="gridmain">
              <div>
                <Windows
                  state={s}
                  choose={(h) => {
                    select(h);
                    go(1);
                  }}
                />
                <Exposure state={s} />
                <section className="panel mt-5">
                  <h2>Resident responses</h2>
                  <p>
                    {chosen} decisions · {expiredCount} expired ·{" "}
                    {outstanding.length} pending
                  </p>
                  <p>
                    {Math.max(0, metrics.confirmed.peak - plan.target).toFixed(
                      3,
                    )}{" "}
                    kW above target · Silent homes keep their preferred time.
                  </p>
                  {outstanding.length > 0 && (
                    <>
                      <p>
                        Next cutoff{" "}
                        {new Date(outstanding[0][1].until).toLocaleTimeString(
                          "en-IN",
                          { timeZone: "Asia/Kolkata" },
                        )}{" "}
                        IST. Replacement shifts require approval.
                      </p>
                      <div className="actions">
                        {outstanding.map(([id, item]) => (
                          <button
                            key={id}
                            onClick={() => {
                              select(id.split("-")[0]);
                              go(1);
                            }}
                          >
                            {id.split("-")[0]} · {clock(item.start)}
                          </button>
                        ))}
                      </div>
                      <button
                        className="link mt-4"
                        onClick={() => {
                          if (
                            confirm(
                              "End this round? Unanswered shifts will stay at preferred times. Other homes may receive new requests.",
                            )
                          )
                            mutate("round/close");
                        }}
                      >
                        Close round & replan
                      </button>
                    </>
                  )}
                </section>
                <button className="note" onClick={() => go(2)}>
                  <ShieldCheck />
                  {chosen} {s.home ? "home" : "society"} choices · {s.storage} ·
                  revision {s.rev} <ChevronRight />
                </button>
              </div>
              {list}
            </div>
          )}
          {page === 0 && !s.home && (
            <div className="mt-5">
              <Chart state={s} />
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
                  {c.limit} kW capacity · {plan.reserve} W synthetic reserve ·{" "}
                  {plan.target} kW target.
                </p>
              </section>
            </div>
          )}
          {page === 2 && !s.home && (
            <>
              <section className="panel mt-5">
                <h2>Invite {home}</h2>
                <p>
                  Operator view · Anyone with this private link can manage this
                  household’s synthetic routines until the scenario changes or
                  expires. Use a separate browser.
                </p>
                <button
                  className="link"
                  onClick={() =>
                    perform(async () => {
                      const { code, linkId } = await request("invites", {
                        home,
                        rev: s.rev,
                      });
                      invite({
                        url:
                          location.origin +
                          location.pathname +
                          "#resident=" +
                          code,
                        linkId,
                        home,
                      });
                    })
                  }
                >
                  Create resident link
                </button>
                {link && link.home === home && (
                  <>
                    <input
                      aria-label="Resident link"
                      readOnly
                      style={{ width: "100%" }}
                      value={link.url}
                      onFocus={(e) => e.target.select()}
                    />
                    <button
                      className="link"
                      onClick={() => {
                        if (
                          confirm(
                            "Revoke this link? Saved decisions will remain.",
                          )
                        )
                          mutate("invites/revoke", {
                            home,
                            linkId: link.linkId,
                          });
                      }}
                    >
                      Revoke this link
                    </button>
                  </>
                )}
                <button
                  className="link"
                  onClick={() => {
                    if (
                      confirm(
                        "End access for every current " + home + " invitation?",
                      )
                    )
                      mutate("invites/revoke", { home });
                  }}
                >
                  Revoke all {home} links
                </button>
              </section>
              <Windows
                state={s}
                choose={(h) => {
                  select(h);
                  go(1);
                }}
              />
            </>
          )}
          {page === 2 && !s.home && (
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
                      ? j.decision === "expired"
                        ? "Expired"
                        : "Saved"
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
          {page === 4 && <Replay />}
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
                  Bedrock: s.bedrock ? "Configured" : "Off",
                  "Development LLM": s.localModel ? "Codex CLI" : "Off",
                  "Placement failures (visible)": plan.unresolved.length,
                  "Proposed overload": metrics.proposed.overMinutes + " min",
                  "Worst shift": plan.worst + " min",
                  "Peak-first baseline": fmt(plan.flatPeak) + " kW",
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
                    "Building capacity",
                    1,
                    config.size === 6 ? 25 : config.size === 48 ? 150 : 1500,
                    " kW",
                  ],
                  ["participation", "Participation target", 0, 100, "%"],
                  ["buffer", "Extra contingency buffer", 0, 10, " kW"],
                ].map(([k, label, min, max, u]) =>
                  config.size === 6 && k === "temperature" ? null : (
                    <label key={k} className="slider">
                      {label} · {config[k] ?? 0}
                      {u}
                      <input
                        type="range"
                        min={min}
                        max={max}
                        value={config[k] ?? 0}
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
              {conflict && (
                <div role="alert">
                  <b>
                    This appliance changed elsewhere. Your draft is still here.
                  </b>
                  <p>
                    Latest saved settings · {conflict.appliance} ·{" "}
                    {conflict.powerWatts} W · {conflict.preferredStart} ·{" "}
                    {conflict.decision || "undecided"}
                  </p>
                  <div className="actions">
                    <button onClick={() => planner(conflict)}>
                      Use saved settings
                    </button>
                    <button onClick={() => flag(null)}>
                      Continue with my draft
                    </button>
                  </div>
                </div>
              )}
              <h2>{edit.id ? "Edit appliance" : "Add an appliance"}</h2>
              <p>
                {s.localModel
                  ? "Codex CLI · Draft with AI sends your routine to OpenAI using this computer’s signed-in account. Use synthetic data. Enter up to three appliances separated by semicolons. Include duration, deadline and power for each. Review every field."
                  : s.bedrock
                    ? "Draft with AI sends up to three synthetic routines to Amazon Bedrock. Separate with semicolons. Review every field."
                    : "Local rules · Try the example or Geyser 30 min 6:30 se 7:15 tak. Verify all fields."}
              </p>
              {
                <>
                  <textarea
                    maxLength={500}
                    aria-label="Describe your routine"
                    placeholder={
                      s.localModel
                        ? "Run my geyser for 30 minutes before 7:30 AM, starting no earlier than 6 AM"
                        : "Geyser 30 min between 06:30 and 07:15"
                    }
                    value={text}
                    onChange={(e) => {
                      promptChanged(e.target.value);
                    }}
                  />
                  {(s.localModel || s.bedrock) && (
                    <div className="actions">
                      <button
                        className="primary"
                        disabled={!text.trim()}
                        onClick={() =>
                          perform(async () => {
                            const key = s.localModel
                              ? null
                              : prompt("Private demo key for Bedrock");
                            if (!s.localModel && !key) return;
                            block(true);
                            setRetry(true);
                            note(
                              s.localModel
                                ? "Drafting with Codex…"
                                : "Drafting with Bedrock…",
                            );
                            try {
                              const result = await request(
                                "interpret",
                                { text, local: s.localModel },
                                "POST",
                                key,
                              );
                              if (!result.draft) {
                                const message = {
                                  ambiguous:
                                    "Check the power, times and duration. Give one valid value per field.",
                                  login:
                                    "Check the provider login or permissions.",
                                  timeout:
                                    "Draft timed out. Try again or enter the fields.",
                                  limit:
                                    "Provider limit reached. Wait before retrying.",
                                  format:
                                    "Unexpected response. Retry or use manual fields.",
                                }[result.reason];
                                if (message) {
                                  note(message);
                                  return;
                                }
                                note(
                                  result.reason === "split"
                                    ? "Separate up to three appliances with a semicolon, each with its own time and duration."
                                    : result.reason === "busy"
                                      ? "The model is busy. Try again shortly."
                                      : result.reason === "details"
                                        ? "No complete draft. Include duration, finish time and power in watts. Use 15-minute steps."
                                        : "Provider unavailable. Retry or enter the fields manually.",
                                );
                                return;
                              }
                              block(false);
                              setRetry(false);
                              setCheckPower(result.reviewPower);
                              setAdditional(result.additional || []);
                              setEdit({
                                ...edit,
                                ...result.draft,
                                priority: edit.priority,
                                flexibility: edit.flexibility,
                              });
                              note(
                                result.provider +
                                  " · Draft ready. " +
                                  (result.additional?.length
                                    ? result.additional.length +
                                      1 +
                                      " appliances. Review every section and fill missing watts. "
                                    : "") +
                                  (result.defaultPower
                                    ? "Assumed a 2,000 W geyser. "
                                    : "") +
                                  "Check times, power and flexibility before saving.",
                              );
                            } catch {
                              note(
                                "No model response. Your previous fields are unchanged.",
                              );
                            }
                          })
                        }
                      >
                        <Sparkles /> {retry ? "Retry draft" : "Draft with AI"}
                      </button>
                      <button
                        onClick={() => {
                          promptChanged(
                            "Mujhe subah 7:30 tak garam paani chahiye, geyser 30 minutes chalana hai.",
                          );
                          note("");
                        }}
                      >
                        Try Hinglish
                      </button>
                    </div>
                  )}
                  {modelNote && (
                    <p role="status" className="reason">
                      {modelNote}
                    </p>
                  )}
                  <button
                    className="link"
                    onClick={() =>
                      perform(async () => {
                        note("");
                        block(true);
                        const r = await request("interpret", { text });
                        if (r.draft) {
                          setAdditional([]);
                          setRetry(false);
                          setCheckPower(false);
                          block(false);
                          setEdit({ ...edit, ...r.draft });
                        } else
                          notify(
                            r.reason === "split"
                              ? "Use Draft with AI for multiple appliances or enter one at a time."
                              : "Could not interpret. Please use the fields below.",
                          );
                      })
                    }
                  >
                    {s.localModel || s.bedrock
                      ? "Use simple rules"
                      : "Fill from text"}
                  </button>
                </>
              }
              {checkPower && (
                <div role="alert" className="reason">
                  The model and typed power disagree. Check each appliance’s
                  watts.{" "}
                  <button className="link" onClick={() => setCheckPower(false)}>
                    Confirm displayed watts
                  </button>
                </div>
              )}
              {blocked && (
                <div className="reason" role="alert">
                  Saving paused. These fields do not reflect the new request.
                  Generate a valid draft or{" "}
                  <button
                    className="link"
                    onClick={() => {
                      block(false);
                      say("");
                      setRetry(false);
                      note("");
                    }}
                  >
                    Review previous fields manually
                  </button>
                  .
                </div>
              )}
              {[edit, ...additional].map((draft, index) => {
                const update = (k, v) =>
                  index === 0
                    ? input(k, v)
                    : setAdditional((items) =>
                        items.map((item, i) =>
                          i === index - 1 ? { ...item, [k]: v } : item,
                        ),
                      );
                return (
                  <section key={index}>
                    {additional.length > 0 && (
                      <h3>
                        Appliance {index + 1} · {draft.appliance}
                        {index === 0 && edit.id
                          ? " (updates existing)"
                          : " (new)"}
                      </h3>
                    )}
                    <div className="inputs">
                      {Object.entries(schema.properties).map(([k, r]) => (
                        <label key={k}>
                          {{
                            maxShiftMinutes: "Maximum shift (min, optional)",
                            powerWatts: "Power (W)",
                            durationMinutes: "Duration (minutes)",
                            earliestStart: "Earliest start",
                            preferredStart: "Preferred start",
                          }[k] || k}
                          {r.enum ? (
                            <select
                              value={draft[k] ?? ""}
                              onChange={(e) => update(k, e.target.value)}
                            >
                              {r.enum.map((x) => (
                                <option key={x}>{x}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              type={r.pattern ? "time" : "number"}
                              step={r.pattern ? 900 : r.multipleOf || 1}
                              value={draft[k] ?? ""}
                              onChange={(e) =>
                                update(
                                  k,
                                  r.pattern
                                    ? e.target.value
                                    : e.target.value === ""
                                      ? undefined
                                      : +e.target.value,
                                )
                              }
                            />
                          )}
                        </label>
                      ))}
                    </div>
                    {index > 0 && !valid(draft) && (
                      <p role="alert">
                        Check this appliance’s power, duration and timing before
                        saving.
                      </p>
                    )}
                  </section>
                );
              })}
              {!valid(
                Object.fromEntries(
                  Object.keys(schema.properties)
                    .filter((k) => edit[k] != null)
                    .map((k) => [k, edit[k]]),
                ),
              ) && (
                <p role="alert">
                  Use 15-minute steps, 50–10,000 W and 15–240 minutes. The
                  preferred run must fit the window.
                </p>
              )}
              <p>
                {!mine[0]?.participates &&
                  "This home is opted out. Saving keeps preferred times. Opt in from My schedule. "}
                {mine.length + additional.length + Number(!edit.id) > 8 &&
                  "This would exceed the eight-appliance limit. Shorten the request. "}
                Saving recalculates suggestions and clears this appliance’s
                previous choice.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={
                    blocked ||
                    checkPower ||
                    additional.some((item) => !valid(item)) ||
                    mine.length + additional.length + Number(!edit.id) > 8 ||
                    !!conflict ||
                    !valid(
                      Object.fromEntries(
                        Object.keys(schema.properties)
                          .filter((k) => edit[k] != null)
                          .map((k) => [k, edit[k]]),
                      ),
                    )
                  }
                  onClick={async () => {
                    const job = Object.fromEntries(
                      Object.keys(schema.properties)
                        .filter((k) => edit[k] != null)
                        .map((k) => [k, edit[k]]),
                    );
                    await mutate(
                      "households/" + home + "/appliances",
                      { job, id: edit.id, additional },
                      "PUT",
                    );
                  }}
                >
                  {additional.length
                    ? `Save all ${additional.length + 1} & plan`
                    : "Save & plan"}
                </button>
                <button onClick={() => go(1)}>Cancel</button>
              </div>
            </section>
          )}
        </fieldset>
        <footer>
          Simulation only · No appliances controlled{" "}
          {!s.home && (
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
          )}
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
