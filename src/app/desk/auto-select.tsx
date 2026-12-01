"use client";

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
  return (
    <label className="desk-auto-select">
      {label}
      <select
        name={name}
        className={inputClass}
        defaultValue={value}
        onChange={(event) => event.currentTarget.form?.requestSubmit()}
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
