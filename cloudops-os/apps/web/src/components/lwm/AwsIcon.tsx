import { iconFor, serviceByKey } from "@/lib/aws-icons";

/** The official AWS icon when it has been imported, otherwise a plain neutral tile with the short name. */
export function AwsIcon({ k, size = 48 }: { k: string; size?: number }) {
  const s = serviceByKey.get(k);
  const src = iconFor(k);
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt="" width={size} height={size} className="shrink-0" />;
  return (
    <span aria-hidden className="lw-tile" style={{ width: size, height: size, fontSize: Math.max(11, size * 0.28) }}>{s?.short ?? k.slice(0, 3).toUpperCase()}</span>
  );
}
