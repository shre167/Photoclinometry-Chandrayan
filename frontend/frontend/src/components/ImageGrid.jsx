import { useState } from "react";

export default function ImageGrid({ items, selected, onSelect, showHillshadeToggle }) {
  const [hill, setHill] = useState(false);
  return (
    <>
      {showHillshadeToggle && (
        <label className="chk">
          <input type="checkbox" checked={hill} onChange={(e) => setHill(e.target.checked)} /> Hill-shaded view
        </label>
      )}
      <div className="grid">
        {items.map((it) => (
          <figure
            key={it.title}
            className={it.id && it.id === selected ? "sel" : ""}
            onClick={() => it.id && onSelect?.(it.id)}
          >
            <img src={hill && it.hill ? it.hill : it.src} alt={it.title} />
            <figcaption>{it.title}</figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
