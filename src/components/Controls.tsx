import { useEffect, useId, useState } from "react";
import { RATIOS, RATIO_NAMES, type RatioName, type TypographyConfig } from "../engine";

interface NumberControlProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  slider?: boolean;
  format?: (value: number) => string;
  onChange: (value: number) => string | void;
}

export function NumberControl({
  label, value, min, max, step = 1, unit, slider = true, format, onChange,
}: NumberControlProps) {
  const id = useId();
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState("");

  useEffect(() => {
    setDraft(String(value));
  }, [value]);

  function change(raw: string) {
    setDraft(raw);
    const n = Number(raw);
    if (raw.trim() === "" || !Number.isFinite(n) || n < min || n > max) {
      setError(`Enter a value from ${min} to ${max}.`);
      return;
    }
    const problem = onChange(n);
    setError(problem || "");
  }

  return (
    <div className="field">
      <div className="field-top">
        <label htmlFor={id}>{label}</label>
        <div className="number-box">
          <input
            id={id}
            type="number"
            value={draft}
            min={min}
            max={max}
            step={step}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-error` : undefined}
            onChange={e => change(e.target.value)}
            onBlur={() => { setDraft(String(value)); setError(""); }}
          />
          {unit && <span aria-hidden="true">{unit}</span>}
        </div>
      </div>
      {slider && (
        <input
          className="range"
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={value}
          aria-valuetext={format ? format(value) : `${value}${unit ? " " + unit : ""}`}
          onChange={e => {
            const raw = e.target.value;
            setDraft(raw);
            const problem = onChange(Number(raw));
            setError(problem || "");
          }}
        />
      )}
      {error && <p className="field-error" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  );
}

export function RatioControl({ label, value, onChange }: {
  label: string;
  value: string;
  onChange: (value: RatioName) => void;
}) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value as RatioName)}>
        {RATIO_NAMES.map(name => (
          <option key={name} value={name}>
            {RATIOS[name].label} — {RATIOS[name].value.toFixed(3)}
          </option>
        ))}
      </select>
    </div>
  );
}

export interface ControlsProps {
  config: TypographyConfig;
  update: (patch: Partial<TypographyConfig>) => string | void;
  reset: () => void;
}

export default function Controls({ config, update, reset }: ControlsProps) {
  return (
    <aside className="controls" id="controls" aria-label="Typography controls" tabIndex={-1}>
      <div className="panel-heading">
        <h2>The composing desk</h2>
        <button type="button" className="text-button" onClick={reset}>Reset</button>
      </div>

      <fieldset>
        <legend><span>01</span> Scale &amp; proportion</legend>
        <div className="two-cols">
          <NumberControl label="Mobile base" value={config.minBase} min={12} max={28} slider={false} unit="px" onChange={v => update({ minBase: v })} />
          <NumberControl label="Desktop base" value={config.maxBase} min={12} max={28} slider={false} unit="px" onChange={v => update({ maxBase: v })} />
        </div>
        <RatioControl label="Narrow-screen ratio" value={String(config.minRatio)} onChange={v => update({ minRatio: v })} />
        <RatioControl label="Wide-screen ratio" value={String(config.maxRatio)} onChange={v => update({ maxRatio: v })} />
        <p className="hint">{typeof config.maxRatio === "string" ? RATIOS[config.maxRatio].description : ""}</p>
      </fieldset>

      <fieldset>
        <legend><span>02</span> Viewport endpoints</legend>
        <div className="two-cols">
          <NumberControl label="Minimum width" value={config.minViewport} min={240} max={2000} step={10} slider={false} unit="px"
            onChange={v => update({ minViewport: v })} />
          <NumberControl label="Maximum width" value={config.maxViewport} min={320} max={3840} step={10} slider={false} unit="px"
            onChange={v => update({ maxViewport: v })} />
        </div>
        <p className="hint">Type stays fixed outside these widths and changes continuously between them.</p>
      </fieldset>

      <fieldset>
        <legend><span>03</span> Steps &amp; rhythm</legend>
        <div className="two-cols">
          <label className="field">
            <span>Smallest step</span>
            <select value={config.minStep} onChange={e => update({ minStep: Number(e.target.value) })}>
              {[-3, -2, -1, 0].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label className="field">
            <span>Largest step</span>
            <select value={config.maxStep} onChange={e => update({ maxStep: Number(e.target.value) })}>
              {[3, 4, 5, 6, 7].map(n => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        </div>
        <label className="check">
          <input type="checkbox" checked={config.snap} onChange={e => update({ snap: e.target.checked })} />
          <span>Snap endpoint line heights</span>
        </label>
        <div className="two-cols">
          <label className="field">
            <span>Baseline unit</span>
            <select value={config.baseline} disabled={!config.snap} onChange={e => update({ baseline: Number(e.target.value) })}>
              {[2, 4, 6, 8, 10].map(n => <option key={n} value={n}>{n} px</option>)}
            </select>
          </label>
          <label className="field">
            <span>Rounding</span>
            <select value={config.snapMode} disabled={!config.snap} onChange={e => update({ snapMode: e.target.value as TypographyConfig["snapMode"] })}>
              <option value="nearest">Nearest</option>
              <option value="ceil">Round up</option>
              <option value="floor">Round down</option>
            </select>
          </label>
        </div>
      </fieldset>

      <fieldset className="last-fieldset">
        <legend><span>04</span> Reading measure</legend>
        <NumberControl label="Target characters" value={config.measure} min={30} max={100} onChange={v => update({ measure: v })} />
        <p className="hint">A comfortable prose line usually holds 45–75 characters.</p>
      </fieldset>
    </aside>
  );
}
