"use client";

import { useState } from "react";
import { inputClass } from "@/lib/ui/classes";

export function AutoSelect({
  name,
  label,
  value,
  options,
}: {
  name: string;
  label: string;
  value: string;
  options: { id: string; label: string }[];
}) {
  const [current, setCurrent] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setCurrent(value);
  }

  return (
    <label className="desk-auto-select">
      {label}
      <select
        name={name}
        className={inputClass}
        value={current}
        onChange={(event) => {
          setCurrent(event.currentTarget.value);
          event.currentTarget.form?.requestSubmit();
        }}
      >
        {options.map((item) => (
          <option key={item.id || "all"} value={item.id}>
            {item.label}
          </option>
        ))}
      </select>
    </label>
  );
}
