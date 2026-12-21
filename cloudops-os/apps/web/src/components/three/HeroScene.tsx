"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { StaticConstellation } from "./StaticConstellation";
import type { SceneProject } from "./Constellation3D";

const Constellation3D = dynamic(() => import("./Constellation3D"), {
  ssr: false,
  loading: () => <div className="h-full w-full"><StaticConstellation /></div>,
});

type Mode = "pending" | "webgl" | "static";

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

export function HeroScene(props: { projects: SceneProject[]; selected: string | null; onSelect: (slug: string) => void }) {
  const [mode, setMode] = useState<Mode>("pending");
  const [lite, setLite] = useState(false);
  const [still, setStill] = useState(false);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const small = window.matchMedia("(max-width: 768px)");
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
    const update = () => { setStill(reduce.matches); setLite(small.matches || saveData || (navigator.hardwareConcurrency ?? 8) <= 4); };
    update();
    setMode(hasWebGL() ? "webgl" : "static");
    reduce.addEventListener("change", update);
    small.addEventListener("change", update);
    return () => { reduce.removeEventListener("change", update); small.removeEventListener("change", update); };
  }, []);

  if (mode !== "webgl") return <StaticConstellation />;
  return <Constellation3D {...props} lite={lite} still={still} />;
}
