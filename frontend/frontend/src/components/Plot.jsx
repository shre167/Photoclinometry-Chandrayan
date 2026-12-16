// tiny dependency-free SVG charts
const W = 460, H = 210, M = { l: 46, r: 12, t: 12, b: 30 };
const COLORS = ["#7c9cff", "#ffb86b", "#6be3a1", "#ff7c9c"];
const nice = (v) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(3));

function frame(xs, ys, pad = 0.05) {
  let [x0, x1] = [Math.min(...xs), Math.max(...xs)];
  let [y0, y1] = [Math.min(...ys), Math.max(...ys)];
  if (x0 === x1) x1 = x0 + 1;
  const dy = (y1 - y0 || 1) * pad; y0 -= dy; y1 += dy;
  const sx = (x) => M.l + ((x - x0) / (x1 - x0)) * (W - M.l - M.r);
  const sy = (y) => H - M.b - ((y - y0) / (y1 - y0)) * (H - M.t - M.b);
  return { x0, x1, y0, y1, sx, sy };
}

function Axes({ f, xlabel, ylabel }) {
  return (
    <g className="axes">
      <line x1={M.l} y1={H - M.b} x2={W - M.r} y2={H - M.b} /><line x1={M.l} y1={M.t} x2={M.l} y2={H - M.b} />
      <text x={M.l} y={H - 14} textAnchor="start">{nice(f.x0)}</text>
      <text x={W - M.r} y={H - 14} textAnchor="end">{nice(f.x1)}</text>
      <text x={M.l - 4} y={H - M.b} textAnchor="end">{nice(f.y0)}</text>
      <text x={M.l - 4} y={M.t + 8} textAnchor="end">{nice(f.y1)}</text>
      <text x={(W + M.l) / 2} y={H - 2} textAnchor="middle" className="lbl">{xlabel}</text>
      <text transform={`translate(11 ${H / 2}) rotate(-90)`} textAnchor="middle" className="lbl">{ylabel}</text>
    </g>
  );
}

export function Line({ series, xlabel, ylabel, marker }) {
  const f = frame(series.flatMap((s) => s.x), series.flatMap((s) => s.y));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="plot">
      <Axes f={f} xlabel={xlabel} ylabel={ylabel} />
      {series.map((s, i) => (
        <polyline key={i} fill="none" stroke={COLORS[i]} strokeWidth="2"
          points={s.x.map((x, j) => `${f.sx(x)},${f.sy(s.y[j])}`).join(" ")} />
      ))}
      {marker != null && <line x1={f.sx(marker)} x2={f.sx(marker)} y1={M.t} y2={H - M.b} stroke="#fff" strokeDasharray="4 3" opacity=".7" />}
      {series.length > 1 && series.map((s, i) => <text key={i} x={W - M.r - 4} y={M.t + 12 + i * 13} textAnchor="end" fill={COLORS[i]} fontSize="11">{s.label}</text>)}
    </svg>
  );
}

export function Hist({ a, b, labelA, labelB }) {
  const n = a.length, bw = (W - M.l - M.r) / n, ymax = Math.max(...a, ...b, 1);
  const bar = (v, i, c, o) => <rect key={c + i} x={M.l + i * bw + o} y={H - M.b - (v / ymax) * (H - M.t - M.b)} width={bw / 2 - 0.5} height={(v / ymax) * (H - M.t - M.b)} fill={c} />;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="plot">
      <Axes f={{ x0: 0, x1: 1, y0: 0, y1: ymax }} xlabel="intensity I" ylabel="pixels" />
      {a.map((v, i) => bar(v, i, COLORS[0], 0))}{b.map((v, i) => bar(v, i, COLORS[1], bw / 2))}
      <text x={W - M.r - 4} y={M.t + 12} textAnchor="end" fill={COLORS[0]} fontSize="11">{labelA}</text>
      <text x={W - M.r - 4} y={M.t + 25} textAnchor="end" fill={COLORS[1]} fontSize="11">{labelB}</text>
    </svg>
  );
}

export function Scatter({ x, y, xlabel, ylabel }) {
  const f = frame([...x, ...y], [...x, ...y]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="plot">
      <Axes f={f} xlabel={xlabel} ylabel={ylabel} />
      <line x1={f.sx(f.x0)} y1={f.sy(f.x0)} x2={f.sx(f.x1)} y2={f.sy(f.x1)} stroke="#555" strokeDasharray="4 3" />
      {x.map((v, i) => <circle key={i} cx={f.sx(v)} cy={f.sy(y[i])} r="2" fill={COLORS[0]} opacity=".55" />)}
    </svg>
  );
}
