/** The workspace mark: an M drawn as a small signal line. */
export function Mark({ size = 34 }: { size?: number }) {
  return (
    <span aria-hidden className="ws-mark inline-flex shrink-0 items-center justify-center rounded-full" style={{ width: size, height: size }}>
      <svg width={size * 0.56} height={size * 0.56} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.600" strokeLinecap="round" strokeLinejoin="round"><path d="M4 19V6l8 8 8-8v13" /></svg>
    </span>
  );
}
