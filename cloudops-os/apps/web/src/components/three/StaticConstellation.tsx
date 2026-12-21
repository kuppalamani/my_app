/** Non-WebGL fallback: the same composition as a lightweight SVG. */
export function StaticConstellation() {
  const pts = Array.from({ length: 22 }, (_, i) => {
    const a = i * 2.399963;
    const r = 120 * Math.sqrt((i + 0.5) / 22);
    return [200 + Math.cos(a) * r, 200 + Math.sin(a) * r] as const;
  });
  return (
    <svg viewBox="0 0 400 400" className="h-full w-full" role="img" aria-label="Diagram of connected cloud service nodes">
      {pts.map(([x, y], i) => {
        const [nx, ny] = pts[(i + 3) % pts.length]!;
        return <line key={`l${i}`} x1={x} y1={y} x2={nx} y2={ny} stroke="#a6a6a6" strokeOpacity="0.18" />;
      })}
      <circle cx="200" cy="200" r="70" fill="none" stroke="#ff7a75" strokeOpacity="0.45" />
      {pts.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i % 5 === 0 ? 4 : 2.5} fill={i % 5 === 0 ? "#f04a44" : "#a6a6a6"} />)}
    </svg>
  );
}
