import { useMemo, useState } from "react";

export default function MetricsTable({ dems, hasRef }) {
  const cols = [
    ["name", "DEM"],
    ["roughness", "Roughness"],
    ["variance", "Variance"],
    ["mean_slope", "Mean slope (°)"],
    ...(hasRef ? [["pearson", "Pearson"], ["rmse", "RMSE (z)"], ["mae", "MAE (z)"]] : []),
  ];
  const [sort, setSort] = useState({ key: hasRef ? "pearson" : "roughness", desc: true });

  const val = (d, k) => (k === "name" ? d.name : ["pearson", "rmse", "mae"].includes(k) ? d.accuracy?.[k] : d[k]);
  const rows = useMemo(() => {
    const r = [...dems];
    r.sort((a, b) => {
      const x = val(a, sort.key), y = val(b, sort.key);
      const c = typeof x === "string" ? x.localeCompare(y) : (sort.key === "pearson" ? Math.abs(x) - Math.abs(y) : x - y);
      return sort.desc ? -c : c;
    });
    return r;
  }, [dems, sort]);

  const fmt = (v) => (typeof v === "number" ? v.toFixed(4) : v ?? "–");
  return (
    <>
      <table>
        <thead>
          <tr>{cols.map(([k, label]) => (
            <th key={k} onClick={() => setSort({ key: k, desc: sort.key === k ? !sort.desc : true })}>
              {label}{sort.key === k ? (sort.desc ? " ▼" : " ▲") : ""}
            </th>
          ))}</tr>
        </thead>
        <tbody>
          {rows.map((d) => <tr key={d.name}>{cols.map(([k]) => <td key={k}>{fmt(val(d, k))}</td>)}</tr>)}
        </tbody>
      </table>
      {hasRef && <p className="hint">Pearson is ranked by |value| — shape-from-shading DEMs can come out inverted (negative sign).</p>}
      {!hasRef && <p className="hint">Upload a reference DEM (.tif) in the sidebar to see accuracy metrics.</p>}
    </>
  );
}
