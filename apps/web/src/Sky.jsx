import React from "react";
import { random } from "../../../packages/fixtures/index.js";
export default function Sky() {
  const rng = random(123),
    arr = (n) => Array.from({ length: n }, (_, i) => i);
  return (
    <svg
      aria-hidden="true"
      className="sky"
      viewBox="0 0 850 240"
      preserveAspectRatio="xMaxYMid slice"
    >
      <defs>
        <linearGradient id="dusk" x2="0%" y2="100%">
          {["#223978", "#686aba", "#ed9da1", "#ffd39b"].map((x, i) => (
            <stop key={i} offset={[0, 0.47, 0.79, 1][i]} stopColor={x} />
          ))}
        </linearGradient>
        <linearGradient id="fade">
          <stop stopColor="#162857" />
          <stop offset=".55" stopColor="#162857" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="850" height="240" fill="url(#dusk)" />
      {arr(68).map((i) => (
        <circle
          key={i}
          cx={rng() * 850}
          cy={rng() * 120}
          r={rng() + 0.2}
          fill="white"
          opacity={rng()}
        />
      ))}
      {[59, 45, 31].map((r, i) => (
        <circle
          key={r}
          cx="532"
          cy="103"
          r={r}
          fill="#ffefd3"
          opacity={[0.09, 0.16, 1][i]}
        />
      ))}
      {arr(13).map((i) => (
        <ellipse
          key={i}
          cx={rng() * 850}
          cy={110 + rng() * 48}
          rx={rng() * 84}
          ry={rng() * 3}
          fill="#ffd6dc"
          opacity=".26"
        />
      ))}
      {[0, 1, 2].map((l) => (
        <g key={l} fill={["#746895", "#464c84", "#242f61"][l]}>
          {arr(34).map((i) => {
            const x = i * 26,
              y = 144 + l * 25 + rng() * 38 - 35 * Math.cos(x / 120);
            return (
              <g key={i}>
                <rect x={x} y={y} width="30" height="180" />
                <rect x={x + 12} y={y - 9} width="10" height="10" />
                <rect x={x + 17} y={y - 20} width="1" height="20" />
                {arr(12).map((j) => (
                  <rect
                    key={j}
                    x={x + 3 + (j % 3) * 8}
                    y={y + 6 + Math.floor(j / 3) * 10}
                    width="4"
                    height="4"
                    fill={rng() < 0.26 ? "#ffc184" : "#282c55"}
                    opacity=".68"
                  />
                ))}
              </g>
            );
          })}
        </g>
      ))}
      {[
        [280, 163, 4],
        [370, 128, 4],
        [590, 144, 4],
        [676, 64, 5],
        [793, 100, 4],
        [484, 193, 3],
      ].map(([x, y, n]) => (
        <g key={x} transform={"translate(" + x + " " + y + ")"}>
          <path d="M-26 8L0 0V200H-26Z" fill="#394582" />
          <rect width={n * 18 + 6} height="200" fill="#182653" />
          <rect width="27" height="12" x="10" y="-12" fill="#192652" />
          <path d="M26 -12V-30M20 -25H32" stroke="#212651" />
          {arr(9).map((i) => (
            <g key={i} transform={"translate(0 " + (i * 20 + 8) + ")"}>
              <rect
                x="-20"
                width="12"
                height="10"
                fill={rng() < 0.35 ? "#ffb779" : "#202f62"}
              />
              {arr(n).map((j) => (
                <rect
                  key={j}
                  x={7 + 18 * j}
                  width="10"
                  height="11"
                  fill={
                    rng() < 0.43 ? ["#ffe7a9", "#ffba79"][i % 2] : "#3b487b"
                  }
                />
              ))}
              <rect
                x="-2"
                y="13"
                width={n * 18 + 10}
                height="3"
                fill="#101f47"
              />
            </g>
          ))}
        </g>
      ))}
      {arr(60).map((i) => (
        <circle
          key={i}
          cx={rng() * 850}
          cy={240 + rng() * 24}
          r={12 + rng() * 18}
          fill="#101f46"
        />
      ))}
      <rect width="850" height="240" fill="url(#fade)" />
    </svg>
  );
}
