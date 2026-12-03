"use client";

import { useState } from "react";
import { SCENE_OPTIONS, type SceneId, writeSceneCookie } from "@/lib/ui/scenes";

export function ScenePicker({ initial }: { initial: SceneId }) {
  const [scene, setScene] = useState<SceneId>(initial);

  function pick(id: SceneId) {
    setScene(id);
    writeSceneCookie(id);
  }

  return (
    <section className="mb-5" aria-label="Display theme">
      <div
        className="scene-picker-lead"
        style={{
          background: "#fffdf8",
          border: "1px solid #c9ae82",
          borderRadius: "0.9rem",
          padding: "0.7rem 0.9rem 0.75rem",
          boxShadow: "inset 0 1px 0 #fff, 0 3px 0 #c9ae82",
        }}
      >
        <p style={{ color: "#6f1d1b", WebkitTextFillColor: "#6f1d1b" }}>Look of the site</p>
        <h2 style={{ color: "#3f0e0d", WebkitTextFillColor: "#3f0e0d" }}>Site theme</h2>
        <span style={{ color: "#3f0e0d", WebkitTextFillColor: "#3f0e0d" }}>
          Screensaver for every page. Applies at once on this browser.
        </span>
      </div>
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4" role="group">
        {SCENE_OPTIONS.map((item) => {
          const on = scene === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={on}
              onClick={() => pick(item.id)}
              className={`flex items-center gap-2.5 rounded-2xl border px-2.5 py-2 text-left ${
                on
                  ? "border-[#6f1d1b] bg-[#fff4e4] shadow-[0_3px_0_#8a5a1e]"
                  : "border-[#e2c48a] bg-[#fffdf8] shadow-[0_3px_0_#d4b078]"
              }`}
            >
              <span className="h-9 w-12 shrink-0 rounded-lg" style={{ background: item.wash }} aria-hidden />
              <span className="min-w-0 flex-1">
                <b className="block truncate text-sm">{item.label}</b>
                <small className="block truncate text-[0.7rem] text-[var(--muted)]">{item.hint}</small>
              </span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[0.62rem] font-extrabold uppercase ${
                  on ? "bg-[#6f1d1b] text-[#fff8f0]" : "bg-[#efe3cc] text-[#6a574c]"
                }`}
              >
                {on ? "In use" : "Select"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
