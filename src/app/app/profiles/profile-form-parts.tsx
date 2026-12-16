"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { FieldHelp } from "@/app/app/profiles/field-help";
import { FieldMark } from "@/app/app/profiles/field-mark";
import { Select3d } from "@/components/select3d";
import { citiesForState, type FormLists } from "@/lib/profile/form-lists";
import { isIndiaNative } from "@/lib/profile/options";
import { btnClose, btnHero, btnHeroGhost, inputClass } from "@/lib/ui/classes";

export function PlaceBlock({
  title,
  countryName,
  stateName,
  cityName,
  country,
  state,
  city,
  lists,
  onCountry,
  onState,
  onCity,
  cityRequired = false,
  cityLabel = "City",
  cityHelp,
}: {
  title: string;
  countryName: string;
  stateName: string;
  cityName: string;
  country: string;
  state: string;
  city: string;
  lists: FormLists;
  onCountry: (value: string) => void;
  onState: (value: string) => void;
  onCity: (value: string) => void;
  cityRequired?: boolean;
  cityLabel?: string;
  cityHelp?: string;
}) {
  const india = isIndiaNative(country);
  const cities = citiesForState(lists, state);
  return (
    <div className="place-block form-span-all">
      <p className="place-block-title">{title}</p>
      <Field
        className={india ? "" : "form-span-all"}
        label="Country"
        required
        help={
          title.startsWith("Native")
            ? "The country the family considers home. State and city appear only for India."
            : "Where they live now. State and city appear only for India."
        }
      >
        <Select3d
          name={countryName}
          required
          value={country}
          prefer={[country]}
          onChange={(e) => {
            const next = e.target.value;
            onCountry(next);
            if (!isIndiaNative(next)) {
              onState("");
              onCity("");
              return;
            }
            const nextState = state && lists.states.includes(state) ? state : "";
            const nextCities = citiesForState(lists, nextState);
            onState(nextState);
            onCity(nextCities.includes(city) ? city : "");
          }}
          className={inputClass}
        >
          {lists.countries.map((item) => (
            <option key={item}>{item}</option>
          ))}
        </Select3d>
        {!india ? (
          <p className="atelier-lede">
            Add town or region in About, if you wish.
          </p>
        ) : null}
      </Field>
      {india ? (
        <>
          <Field label="State" required>
            <Select3d
              name={stateName}
              required
              value={state}
              prefer={[state]}
              onChange={(e) => {
                const next = e.target.value;
                onState(next);
                const nextCities = citiesForState(lists, next);
                onCity(nextCities.includes(city) ? city : "");
              }}
              className={inputClass}
            >
              <option value="">Select</option>
              {lists.states.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
          <Field label={cityLabel} required={cityRequired} help={cityHelp}>
            <Select3d
              name={cityName}
              required={cityRequired}
              value={city}
              prefer={[city]}
              onChange={(e) => onCity(e.target.value)}
              className={inputClass}
            >
              <option value="">Select</option>
              {cities.map((item) => (
                <option key={item}>{item}</option>
              ))}
            </Select3d>
          </Field>
        </>
      ) : null}
    </div>
  );
}

export function GateStayTip({
  reason,
  children,
}: {
  reason: string | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!reason) setOpen(false);
  }, [reason]);
  function show() {
    if (reason) setOpen(true);
  }
  return (
    <span className={`gate-stay${open && reason ? " is-open" : ""}`}>
      <span className="gate-stay-hit" onPointerEnter={show} onClick={show}>
        {children}
      </span>
      {open && reason ? (
        <span className="gate-stay-card" role="status">
          <span>{reason}</span>
          <button
            type="button"
            className={`gate-stay-close ${btnClose}`}
            onClick={(event) => {
              event.stopPropagation();
              setOpen(false);
            }}
          >
            Close
          </button>
        </span>
      ) : null}
    </span>
  );
}

export function SaveButton({
  label = "Save",
  enabled = true,
  reason = null,
  intent,
  ghost = false,
}: {
  label?: string;
  enabled?: boolean;
  reason?: string | null;
  intent?: string;
  ghost?: boolean;
}) {
  const { pending } = useFormStatus();
  const blocked = !enabled && !pending;
  return (
    <GateStayTip reason={blocked ? reason : null}>
      <button
        type={enabled ? "submit" : "button"}
        name={intent ? "save_intent" : undefined}
        value={intent}
        formNoValidate
        className={`${enabled && !ghost ? btnHero : btnHeroGhost} form-3d-save`}
        disabled={pending}
        aria-disabled={!enabled}
      >
        {pending ? "Saving…" : label}
      </button>
    </GateStayTip>
  );
}

export function WizardStepBar({
  step,
  total,
  onBack,
  onSkip,
  ready,
  optional,
  reason = null,
}: {
  step: number;
  total: number;
  onBack: () => void;
  onSkip?: () => void;
  ready: boolean;
  optional: boolean;
  reason?: string | null;
}) {
  const { pending } = useFormStatus();
  const canAdvance = optional || ready;
  const nextHint = !canAdvance ? reason || "Fill the empty * field." : undefined;
  return (
    <>
      {pending ? (
        <p className="profile-wizard-saving" role="status">
          Saving this page…
        </p>
      ) : null}
      <div className={`profile-wizard-actions${step === 1 ? " is-start" : ""}${pending ? " is-saving" : ""}`}>
        {step > 1 ? (
          <button type="button" className={btnHeroGhost} onClick={onBack} disabled={pending}>
            ← Back
          </button>
        ) : (
          <span className="profile-wizard-actions-spacer" aria-hidden="true" />
        )}
        <span>
          Step {step} of {total}
          <small>
            {pending
              ? "Please wait"
              : optional
                ? "Nothing on this page is required. Skip or Save & Next"
                : ready
                  ? "Required fields are filled"
                  : nextHint || "Fill every * field before Save & Next turns green"}
          </small>
        </span>
        {step < total ? (
          <span className="profile-wizard-next">
            {optional ? (
              <button type="button" className={btnHeroGhost} onClick={onSkip} disabled={pending}>
                Skip
              </button>
            ) : null}
            <GateStayTip reason={!canAdvance && !pending ? reason : null}>
              <button
                type={canAdvance ? "submit" : "button"}
                name="save_intent"
                value="step"
                formNoValidate
                className={canAdvance ? btnHero : btnHeroGhost}
                disabled={pending}
                aria-disabled={!canAdvance}
                aria-busy={pending}
                onClick={(event) => {
                  if (canAdvance) return;
                  event.preventDefault();
                }}
              >
                {pending ? "Saving…" : "Save & Next"}
              </button>
            </GateStayTip>
          </span>
        ) : (
          <span className="profile-wizard-actions-spacer" aria-hidden="true" />
        )}
      </div>
    </>
  );
}

export function Field({
  label,
  help,
  required = false,
  className = "",
  children,
}: {
  label: string;
  help?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`field-3d ${className}`}>
      <span className="field-3d-label">
        <FieldMark label={label} />
        {label}
        {required ? (
          <span className="field-star" aria-hidden>
            *
          </span>
        ) : null}
        {help ? <FieldHelp text={help} /> : null}
      </span>
      {children}
    </div>
  );
}

export function SiblingCounts({
  label,
  marriedLabel,
  totalName,
  marriedName,
  totalDefault,
  marriedDefault,
}: {
  label: string;
  marriedLabel: string;
  totalName: string;
  marriedName: string;
  totalDefault?: number | null;
  marriedDefault?: number | null;
}) {
  const [total, setTotal] = useState(String(totalDefault ?? 0));
  const n = Number(total) || 0;
  const canMarry = n > 0;
  const [married, setMarried] = useState(() => {
    if (!canMarry) return "0";
    return String(Math.min(marriedDefault ?? 0, n));
  });

  return (
    <>
      <Field label={label}>
        <Select3d
          name={totalName}
          value={total}
          onChange={(e) => {
            const next = e.target.value;
            const cap = Number(next) || 0;
            setTotal(next);
            if (!cap) setMarried("0");
            else if (Number(married) > cap) setMarried(String(cap));
          }}
          className={inputClass}
        >
          {Array.from({ length: 13 }, (_, i) => i).map((count) => (
            <option key={count} value={count}>
              {count}
            </option>
          ))}
        </Select3d>
      </Field>
      <Field label={marriedLabel}>
        {canMarry ? (
          <Select3d
            name={marriedName}
            value={married}
            onChange={(e) => setMarried(e.target.value)}
            className={inputClass}
          >
            {Array.from({ length: n + 1 }, (_, i) => i).map((count) => (
              <option key={count} value={count}>
                {count}
              </option>
            ))}
          </Select3d>
        ) : (
          <>
            <input type="hidden" name={marriedName} value="0" />
            <Select3d value="0" disabled className={`${inputClass} field-locked`}>
              <option value="0">0</option>
            </Select3d>
          </>
        )}
      </Field>
    </>
  );
}
