import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import {
  AXIS_PRESETS, AXIS_TAGS, LAYOUTS, LAYOUT_LABELS, SHORTCUTS,
  baselineGrid, clampAxis, compositionSpace, compositionType, cssNumber,
  defaultVariableSettings, gridAlignment, nextLayout, resolveAxes, round, settingsFromPreset,
  shortcutAction, supportedAxis, variableFontFor,
  type Axis, type AxisSettings, type FontPair, type Layout,
  type OpticalMode, type ShortcutAction, type TypeRole, type TypographyStep,
  type TypographySystem, type VariableSettings,
} from "../engine";
import { FONT_PAIRS } from "../engine";

interface Props {
  system: TypographySystem;
  viewport: number;
  fonts: FontPair;
  setFonts: (fonts: FontPair) => void;
  sample: string;
  settings: VariableSettings;
  setSettings: (update: (previous: VariableSettings) => VariableSettings) => void;
  applyToStudio: boolean;
  setApplyToStudio: (value: boolean) => void;
  toggleTheme: () => void;
}

function n(value: number, digits = 1): string {
  return cssNumber(round(value, digits));
}

function reducedMotion(): boolean {
  return window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
}

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(
    "input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox'], [role='slider'], [role='combobox']",
  )) || (target instanceof HTMLElement && target.isContentEditable);
}

function AxisControl({ axis, value, onChange, note }: {
  axis: Axis;
  value: number;
  onChange: (value: number) => void;
  note?: string;
}) {
  const id = `axis-${axis.tag}`;
  const [draft, setDraft] = useState(n(value));
  const [message, setMessage] = useState("");
  useEffect(() => { setDraft(n(value)); }, [value]);

  function commit() {
    const parsed = Number(draft);
    if (draft.trim() === "" || !Number.isFinite(parsed)) {
      setDraft(n(value));
      setMessage("Enter a finite number.");
      return;
    }
    const bounded = clampAxis(axis, parsed);
    onChange(bounded);
    setDraft(n(bounded));
    setMessage(bounded !== parsed ? `Adjusted to ${n(bounded)}; range ${axis.min} to ${axis.max}.` : "");
  }

  const percent = (clampAxis(axis, value) - axis.min) / (axis.max - axis.min) * 100;
  return (
    <div className="axis-control">
      <div className="axis-control-top">
        <label htmlFor={id}>{axis.label}<code>{axis.tag}</code></label>
        <span className="axis-number">
          <input aria-label={`${axis.label} value`} type="number" min={axis.min} max={axis.max}
            step={axis.step} value={draft} aria-describedby={message ? `${id}-message` : undefined}
            onChange={e => { setDraft(e.target.value); setMessage(""); }}
            onBlur={commit}
            onKeyDown={e => {
              if (e.key === "Enter") { e.currentTarget.blur(); }
              if (e.key === "Escape") { setDraft(n(value)); setMessage(""); }
            }} />
          {axis.unit && <span aria-hidden="true">{axis.unit}</span>}
        </span>
      </div>
      {axis.tag === "WONK" ? (
        <div className="wonk-options" role="group" aria-label="Wonky forms">
          <span id={id} hidden>Wonky forms</span>
          {[0, 1].map(v => (
            <button key={v} type="button" className="chip" aria-pressed={value === v}
              onClick={() => onChange(v)}>{v === 0 ? "Straight" : "Wonky"}</button>
          ))}
        </div>
      ) : (
        <>
          <input id={id} className="range axis-range" type="range" min={axis.min} max={axis.max}
            step={axis.step} value={clampAxis(axis, value)}
            aria-valuetext={`${n(value)}${axis.unit}`}
            style={{ "--axis-progress": `${percent}%` } as CSSProperties}
            onChange={e => { setMessage(""); onChange(clampAxis(axis, Number(e.target.value))); }} />
          <div className="axis-bounds" aria-hidden="true"><span>{axis.min}{axis.unit}</span><span>{axis.max}{axis.unit}</span></div>
        </>
      )}
      {note && <p className="hint axis-note">{note}</p>}
      {message && <p id={`${id}-message`} className="field-error" role="status">{message}</p>}
    </div>
  );
}

function LayoutIcon({ layout }: { layout: Layout }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="1" />
      {layout === "editorial" && <path d="M6 7h12M6 11h7M6 14h7M6 17h7M16 11v6M18 11v6" />}
      {layout === "poster" && <path d="M6 7h12v4H6zM7 14h10v3H7z" />}
      {layout === "specimen" && <path d="M6 16l4-10 4 10M8 12h4M16 8h2M16 12h2M6 18h12" />}
    </svg>
  );
}

type Block = "title" | "deck" | "body" | "quote" | "glyph" | "alphabet";

interface Snapshot {
  blocks: Map<string, { x: number; y: number; size: number }>;
  height: number;
}

const MODES: { id: OpticalMode; label: string }[] = [
  { id: "auto", label: "Mapped" },
  { id: "native", label: "Browser" },
  { id: "manual", label: "Fixed" },
];

function stepAt(system: TypographySystem, desired: number): TypographyStep {
  return system.steps.find(s => s.step === desired)
    ?? (desired < system.steps[0]!.step ? system.steps[0]! : system.steps[system.steps.length - 1]!);
}

export default function CompositionStudio({
  system, viewport, fonts, setFonts, sample, settings, setSettings,
  applyToStudio, setApplyToStudio, toggleTheme,
}: Props) {
  const [layout, setLayout] = useState<Layout>("editorial");
  const [role, setRole] = useState<TypeRole>("heading");
  const [grid, setGrid] = useState(false);
  const [locked, setLocked] = useState(true);
  const [shortcutsEnabled, setShortcutsEnabled] = useState(true);
  const [dimensions, setDimensions] = useState({ width: 900, height: 0 });
  const [rendered, setRendered] = useState<Partial<Record<Block, number>>>({});
  const [alignment, setAlignment] = useState({ aligned: 0, total: 0 });
  const [announcement, setAnnouncement] = useState("");
  const [copyStatus, setCopyStatus] = useState("");
  const stageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const snapshot = useRef<Snapshot | null>(null);
  const animations = useRef<Animation[]>([]);

  const pair = FONT_PAIRS[fonts];
  const fontByRole = {
    heading: variableFontFor(pair.heading),
    body: variableFontFor(pair.body),
  };
  const font = fontByRole[role];
  const current = settings[role];
  const unit = system.config.baseline;
  const snapping = locked && system.config.snap;
  const narrow = dimensions.width < 540;
  const pad = compositionSpace(Math.max(1, Math.ceil((narrow ? 20 : 40) / unit)), unit);
  const gap = compositionSpace(Math.max(1, Math.ceil((narrow ? 16 : 24) / unit)), unit);
  const innerWidth = Math.max(160, dimensions.width - pad * 2);
  const text = sample.trim() ? sample : "The shape of a sentence";
  const glyphs = typeof Intl.Segmenter === "function"
    ? Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text), s => s.segment)
    : Array.from(text);

  const display = system.steps[system.steps.length - 1]!;
  const caption = stepAt(system, system.config.minStep === 0 ? 0 : -1);
  const lead = stepAt(system, 1);
  const body = stepAt(system, 0);
  const quote = stepAt(system, 2);

  const titleFactor = layout === "poster" ? 1.85 : layout === "specimen" ? 1.12 : 1.25;
  const titleWidth = layout === "editorial" && !narrow ? innerWidth * 0.82 : innerWidth;
  const widthFactor = supportedAxis(fontByRole.heading, "wdth")
    ? clampAxis(fontByRole.heading.axes.wdth!, settings.heading.wdth) / 100
    : 1;
  const longestWord = Math.max(1, ...text.split(/\s+/).map(w => Array.from(w).length));
  // Fit long words approximately; anywhere wrapping remains the fallback.
  const fit = Math.max(18, titleWidth / Math.min(longestWord * 0.57 * Math.max(0.45, widthFactor), 12));
  const titleLimit = Math.max(24, Math.min(titleWidth * (layout === "poster" ? 0.24 : 0.12), fit * 1.35, layout === "poster" ? 168 : 112));

  const types: Record<Block, { fontSize: number; lineHeight: number; role: TypeRole }> = {
    title: { ...compositionType(system, display, viewport, titleFactor, titleLimit, snapping), role: "heading" },
    deck: { ...compositionType(system, lead, viewport, layout === "poster" ? 1.15 : 1, 36, snapping), role: "heading" },
    body: { ...compositionType(system, body, viewport, 1, 28, snapping), role: "body" },
    quote: { ...compositionType(system, quote, viewport, 1, narrow ? innerWidth / 7 : 42, snapping), role: "heading" },
    glyph: {
      ...compositionType(system, display, viewport,
        layout === "specimen" ? 2.5 : layout === "poster" ? 1.8 : 1.2,
        layout === "specimen" ? Math.min(innerWidth * 0.27, 220)
          : layout === "poster" ? Math.min(innerWidth * (narrow ? 0.4 : 0.2), 156)
            : Math.min(innerWidth * (narrow ? 0.3 : 0.11), 96),
        snapping),
      role: "heading",
    },
    alphabet: { ...compositionType(system, layout === "specimen" ? lead : caption, viewport, 1, 30, snapping), role: layout === "specimen" ? "heading" : "body" },
  };

  function updateRole(patch: Partial<AxisSettings>, target: TypeRole = role) {
    setSettings(previous => ({ ...previous, [target]: { ...previous[target], ...patch } }));
    setCopyStatus("");
  }

  function cancelAnimations() {
    for (const a of animations.current) a.cancel();
    animations.current = [];
  }

  function changeLayout(next: Layout) {
    if (next === layout) return;
    const content = contentRef.current;
    const stage = stageRef.current;
    if (content && stage && !reducedMotion() && typeof content.animate === "function") {
      const origin = content.getBoundingClientRect();
      const blocks: Snapshot["blocks"] = new Map();
      content.querySelectorAll<HTMLElement>("[data-flip]").forEach(el => {
        const r = el.getBoundingClientRect();
        blocks.set(el.dataset.flip!, {
          x: r.left - origin.left,
          y: r.top - origin.top,
          size: parseFloat(getComputedStyle(el).fontSize),
        });
      });
      snapshot.current = { blocks, height: stage.getBoundingClientRect().height };
    } else {
      snapshot.current = null;
      cancelAnimations();
    }
    setLayout(next);
    setAnnouncement(`${LAYOUT_LABELS[next]} layout`);
  }

  function openHelp() {
    if (!dialogRef.current?.open) dialogRef.current?.showModal();
  }

  function action(a: ShortcutAction) {
    switch (a) {
      case "editorial":
      case "poster":
      case "specimen":
        changeLayout(a);
        break;
      case "next-layout":
        changeLayout(nextLayout(layout));
        break;
      case "previous-layout":
        changeLayout(nextLayout(layout, -1));
        break;
      case "grid":
        setGrid(v => !v);
        setAnnouncement(grid ? "Baseline grid hidden" : `${unit} pixel baseline grid shown`);
        break;
      case "optical": {
        const index = MODES.findIndex(m => m.id === current.opticalMode);
        const mode = MODES[(index + 1) % MODES.length]!;
        const patch: Partial<AxisSettings> = { opticalMode: mode.id };
        if (mode.id === "manual" && font.axes.opsz) {
          const size = rendered[role === "heading" ? "title" : "body"] ?? types[role === "heading" ? "title" : "body"].fontSize;
          patch.opsz = round(resolveAxes(font, size, current).values.opsz ?? clampAxis(font.axes.opsz, size), 1);
        }
        updateRole(patch);
        setAnnouncement(`${role === "heading" ? "Heading" : "Body"} optical sizing: ${mode.label}`);
        break;
      }
      case "lighter":
      case "heavier": {
        const weight = font.axes.wght!;
        const value = clampAxis(weight, clampAxis(weight, current.wght) + (a === "lighter" ? -25 : 25));
        updateRole({ wght: value });
        setAnnouncement(`${role === "heading" ? "Heading" : "Body"} weight ${n(value)}`);
        break;
      }
      case "theme":
        toggleTheme();
        break;
      case "composition":
        document.getElementById("composition")?.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
        break;
      case "help":
        openHelp();
        break;
    }
  }

  const actionRef = useRef(action);
  actionRef.current = action;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (dialogRef.current?.open) return;
      const a = shortcutAction({
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        repeat: event.repeat,
        isComposing: event.isComposing,
        defaultPrevented: event.defaultPrevented,
        editable: isEditable(event.target),
      });
      if (!a || (!shortcutsEnabled && a !== "help")) return;
      if (event.getModifierState?.("AltGraph")) return;
      event.preventDefault();
      actionRef.current(a);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcutsEnabled]);

  useEffect(() => {
    const stage = stageRef.current;
    const content = contentRef.current;
    if (!stage || !content) return;
    const measure = () => {
      const width = Math.round(stage.clientWidth);
      const height = Math.ceil(content.getBoundingClientRect().height);
      setDimensions(previous => previous.width === width && previous.height === height
        ? previous : { width, height });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const measureRendered = () => {
    const content = contentRef.current;
    if (!content) return;
    const next: Partial<Record<Block, number>> = {};
    const origin = content.getBoundingClientRect().top;
    let aligned = 0;
    let total = 0;
    content.querySelectorAll<HTMLElement>("[data-flip]").forEach(el => {
      const block = el.dataset.comp as Block | undefined;
      if (block) next[block] = parseFloat(getComputedStyle(el).fontSize);
      const rect = el.getBoundingClientRect();
      total += 2;
      if (gridAlignment(rect.top - origin, unit).aligned) aligned++;
      if (gridAlignment(rect.bottom - origin, unit).aligned) aligned++;
    });
    setRendered(previous => {
      const keys = Object.keys(next) as Block[];
      return keys.every(k => previous[k] === next[k]) && Object.keys(previous).length === keys.length
        ? previous : next;
    });
    setAlignment(previous => previous.aligned === aligned && previous.total === total
      ? previous : { aligned, total });
  };
  const measureRef = useRef(measureRendered);
  measureRef.current = measureRendered;

  useLayoutEffect(() => {
    const first = snapshot.current;
    if (first && contentRef.current && stageRef.current) {
      snapshot.current = null;
      cancelAnimations();
      if (!reducedMotion()) {
        const content = contentRef.current;
        const stage = stageRef.current;
        const origin = content.getBoundingClientRect();
        const easing = "cubic-bezier(.2,.75,.2,1)";
        content.querySelectorAll<HTMLElement>("[data-flip]").forEach((el, index) => {
          const before = first.blocks.get(el.dataset.flip!);
          if (!before) return;
          const rect = el.getBoundingClientRect();
          const dx = before.x - (rect.left - origin.left);
          const dy = before.y - (rect.top - origin.top);
          const size = parseFloat(getComputedStyle(el).fontSize);
          const scalable = el.dataset.flip === "title" || el.dataset.flip === "glyph";
          const scale = scalable && size > 0 ? Math.max(0.25, Math.min(4, before.size / size)) : 1;
          const animation = el.animate([
            { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, transformOrigin: "0 0" },
            { transform: "translate(0, 0) scale(1)", transformOrigin: "0 0" },
          ], { duration: 640, delay: Math.min(index, 6) * 18, easing, fill: "backwards" });
          animations.current.push(animation);
        });
        const height = stage.getBoundingClientRect().height;
        if (Math.abs(height - first.height) > 1) {
          animations.current.push(stage.animate(
            [{ height: `${first.height}px` }, { height: `${height}px` }],
            { duration: 640, easing },
          ));
        }
        const running = [...animations.current];
        void Promise.allSettled(running.map(a => a.finished)).then(() => {
          if (running.every(a => a.playState !== "running")) {
            animations.current = animations.current.filter(a => !running.includes(a));
            measureRef.current();
          }
        });
      }
    }
    if (animations.current.length === 0) measureRendered();
  });

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => { if (mq.matches) { cancelAnimations(); measureRef.current(); } };
    mq.addEventListener("change", change);
    const fontsReady = () => measureRef.current();
    document.fonts?.addEventListener("loadingdone", fontsReady);
    return () => {
      mq.removeEventListener("change", change);
      document.fonts?.removeEventListener("loadingdone", fontsReady);
      cancelAnimations();
    };
  }, []);

  function styleFor(block: Block): CSSProperties {
    const t = types[block];
    const f = fontByRole[t.role];
    const resolved = resolveAxes(f, rendered[block] ?? t.fontSize, settings[t.role]);
    return {
      fontFamily: f.family,
      fontSize: `${t.fontSize}px`,
      lineHeight: `${t.lineHeight}px`,
      fontWeight: resolved.values.wght,
      fontVariationSettings: resolved.fontVariationSettings,
      fontOpticalSizing: resolved.fontOpticalSizing,
    };
  }

  const inspected: Block = role === "heading" ? "title" : "body";
  const inspectedSize = rendered[inspected] ?? types[inspected].fontSize;
  const resolved = resolveAxes(font, inspectedSize, current);
  const code = `font-family: ${font.family};\nfont-size: ${n(inspectedSize, 2)}px;\nfont-optical-sizing: ${resolved.fontOpticalSizing};\nfont-variation-settings: ${resolved.fontVariationSettings};`;
  const gridData = baselineGrid(unit, dimensions.height);
  const metaLine = compositionSpace(Math.max(1, Math.ceil(20 / unit)), unit);
  const metaStyle: CSSProperties = { lineHeight: `${metaLine}px`, minHeight: metaLine };
  const activePreset = (Object.keys(AXIS_PRESETS) as (keyof typeof AXIS_PRESETS)[]).find(
    id => JSON.stringify(AXIS_PRESETS[id].settings) === JSON.stringify(settings),
  );
  const unsupported = AXIS_TAGS.filter(tag => (tag === "wdth" || tag === "slnt") && !supportedAxis(font, tag));
  const optical = font.axes.opsz!;

  function setOpticalMode(mode: OpticalMode) {
    const patch: Partial<AxisSettings> = { opticalMode: mode };
    if (mode === "manual" && current.opticalMode !== "manual") {
      patch.opsz = round(resolved.values.opsz ?? clampAxis(optical, inspectedSize), 1);
    }
    updateRole(patch);
  }

  async function copyAxes() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyStatus("Axis CSS copied.");
    } catch {
      setCopyStatus("Clipboard unavailable. Select the axis CSS to copy it manually.");
    }
  }

  const ornament = layout === "specimen" ? "Aa" : layout === "poster" ? "&" : (glyphs[0] ?? "A");

  return (
    <section className="wrap composition-section" id="composition" aria-labelledby="composition-title">
      <div className="section-title">
        <div>
          <p className="eyebrow">02 / The variable edition</p>
          <h2 id="composition-title">Bend the letters.<br /><em>Change the page.</em></h2>
        </div>
        <p className="section-intro">One font, many voices. Shape each family and see the same words take on three different lives.</p>
      </div>

      <div className="composition-shell">
        <div className="composition-toolbar">
          <div className="layout-switcher" role="group" aria-label="Composition layout">
            {LAYOUTS.map((item, index) => (
              <button type="button" key={item} aria-pressed={layout === item} aria-keyshortcuts={String(index + 1)}
                onClick={() => changeLayout(item)}>
                <LayoutIcon layout={item} />
                <span>{LAYOUT_LABELS[item]}</span>
                <kbd aria-hidden="true">{index + 1}</kbd>
              </button>
            ))}
          </div>
          <div className="composition-tools">
            <button type="button" className="chip grid-toggle" aria-pressed={grid} aria-keyshortcuts="G"
              onClick={() => setGrid(v => !v)}>
              <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
                <path d="M2 4h16M2 8h16M2 12h16M2 16h16" />
              </svg>
              Baseline grid <kbd aria-hidden="true">G</kbd>
            </button>
            <button type="button" className="chip shortcut-button" onClick={openHelp}
              aria-label="Keyboard shortcuts" aria-haspopup="dialog" aria-keyshortcuts="?">
              Shortcuts <kbd aria-hidden="true">?</kbd>
            </button>
          </div>
        </div>

        <div className="composition-workspace">
          <aside className="axis-panel" aria-label="Variable font controls">
            <div className="panel-heading">
              <h3>Cut of the letter</h3>
              <button type="button" className="text-button" onClick={() => setSettings(() => defaultVariableSettings())}>Reset axes</button>
            </div>
            <div className="role-switch" role="group" aria-label="Text role to edit">
              {(["heading", "body"] as const).map(r => (
                <button type="button" key={r} aria-pressed={role === r} onClick={() => { setRole(r); setCopyStatus(""); }}>
                  <strong>{r === "heading" ? "Headings" : "Body text"}</strong>
                  <span>{fontByRole[r].name}</span>
                </button>
              ))}
            </div>

            <div className="axis-presets" role="group" aria-label="Variable font presets">
              <span className="eyebrow">Press settings</span>
              <div>
                {(Object.keys(AXIS_PRESETS) as (keyof typeof AXIS_PRESETS)[]).map(id => (
                  <button type="button" className="chip" key={id} title={AXIS_PRESETS[id].description}
                    aria-pressed={activePreset === id}
                    onClick={() => { setSettings(() => settingsFromPreset(id)); setCopyStatus(""); }}>
                    {AXIS_PRESETS[id].label}
                  </button>
                ))}
              </div>
            </div>

            <div className="axis-list" key={role + font.id}>
              <div className="optical-control">
                <span className="optical-label">Optical sizing</span>
                <div className="optical-modes" role="group" aria-label="Optical sizing mode">
                  {MODES.map(m => (
                    <button type="button" key={m.id} aria-pressed={current.opticalMode === m.id}
                      onClick={() => setOpticalMode(m.id)}>{m.label}</button>
                  ))}
                </div>
                <p className="hint">
                  {current.opticalMode === "auto"
                    ? `Mapped from the rendered ${n(inspectedSize)}px ${role === "heading" ? "title" : "body"}: opsz ${n(resolved.values.opsz ?? inspectedSize)}.`
                    : current.opticalMode === "native"
                      ? "The browser chooses optical size independently for every text size."
                      : "One fixed optical cut for all text in this role."}
                </p>
              </div>

              {AXIS_TAGS.map(tag => {
                const a = supportedAxis(font, tag);
                if (!a) return null;
                if (tag === "opsz" && current.opticalMode !== "manual") return null;
                const requested = current[tag];
                const value = clampAxis(a, requested);
                return (
                  <AxisControl key={tag} axis={a} value={value}
                    onChange={v => updateRole({ [tag]: v } as Partial<AxisSettings>)}
                    note={value !== requested ? `Stored value ${n(requested)} is limited to ${font.name}'s range.` : ""} />
                );
              })}

              {current.opticalMode === "auto" && (
                <label className="field optical-emphasis">
                  <span>Optical emphasis · {n(current.opticalFactor, 2)}×</span>
                  <input className="range axis-range" type="range" min="0.5" max="2" step="0.05"
                    aria-label="Optical emphasis" value={current.opticalFactor}
                    style={{ "--axis-progress": `${(current.opticalFactor - 0.5) / 1.5 * 100}%` } as CSSProperties}
                    onChange={e => updateRole({ opticalFactor: Number(e.target.value) })} />
                </label>
              )}
              {unsupported.length > 0 && (
                <p className="hint unsupported-axes">
                  {font.name} has no {unsupported.map(t => t === "wdth" ? "width" : "slant").join(" or ")} axis.
                  Choose a pairing with Roboto Flex to adjust {unsupported.length === 2 ? "them" : "it"}.
                </p>
              )}
            </div>

            <div className="axis-options">
              <label className="check">
                <input type="checkbox" checked={applyToStudio} onChange={e => setApplyToStudio(e.target.checked)} />
                <span>Apply axes to the scale and reading preview</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={locked} disabled={!system.config.snap} onChange={e => setLocked(e.target.checked)} />
                <span>Lock composition leading to the baseline</span>
              </label>
            </div>
          </aside>

          <div className="composition-preview">
            <div className="pairing-strip">
              <span><i aria-hidden="true" /> Live composition</span>
              <label className="composition-pairing">
                <span className="sr-only">Composition type pairing</span>
                <select value={fonts} onChange={e => setFonts(e.target.value as FontPair)}>
                  {Object.entries(FONT_PAIRS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
                </select>
              </label>
              <span>{viewport} px</span>
            </div>

            <div ref={stageRef} className={`comp-stage comp-${layout}`} data-layout={layout}
              data-narrow={narrow ? "true" : "false"} style={{ padding: pad }}>
              <article ref={contentRef} className={`comp-content layout-${layout}`} aria-label={`${LAYOUT_LABELS[layout]} preview`}
                style={{
                  rowGap: snapping ? gap : (narrow ? 17 : 25),
                  columnGap: narrow ? 12 : 20,
                  "--comp-pad": `${pad}px`,
                } as CSSProperties}>
                <div className="comp-top comp-meta" data-flip="top" style={metaStyle}>
                  <span>{layout === "poster" ? "TYPE FOUNDRY PRESENTS" : layout === "specimen" ? "A SPECIMEN OF LETTERS" : "THE TYPE FOUNDRY REVIEW"}</span>
                  <span>No. 02</span>
                </div>
                <p className="comp-kicker comp-meta" data-flip="kicker" style={metaStyle}>
                  {layout === "poster" ? "AN EVENING OF WORDS & FORM" : layout === "specimen" ? fontByRole.heading.name.toUpperCase() : "ESSAY / ON READING"}
                </p>
                <div className="comp-glyph" data-flip="glyph" data-comp="glyph" aria-hidden="true" style={styleFor("glyph")}>{ornament}</div>
                <h3 className="comp-title" data-flip="title" data-comp="title" style={styleFor("title")}>{text}</h3>
                <p className="comp-deck" data-flip="deck" data-comp="deck" style={styleFor("deck")}>
                  The same letters can whisper, stand their ground, or fill an entire room.
                </p>
                <div className="comp-body" data-flip="body" data-comp="body" style={{ ...styleFor("body"), paddingTop: snapping ? gap : 23 }}>
                  <p>Every cut of a typeface carries a point of view. Fine strokes invite the reader closer; heavier ones make a sentence impossible to overlook. Change the width, lean into a slant, and the rhythm of the whole page moves with it.</p>
                </div>
                <blockquote className="comp-quote" data-flip="quote" data-comp="quote" style={styleFor("quote")}>
                  {layout === "poster" ? "Come closer. Read louder." : "“Space is part of what a letter has to say.”"}
                </blockquote>
                <div className="comp-alphabet" data-flip="alphabet" data-comp="alphabet" aria-hidden="true" style={styleFor("alphabet")}>
                  {layout === "specimen" ? "ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz 0123456789" : "Aa Bb Cc Dd Ee Ff Gg 0123456789"}
                </div>
                <div className="comp-bottom comp-meta" data-flip="bottom"
                  style={{ ...metaStyle, paddingTop: snapping ? compositionSpace(Math.max(1, Math.round(12 / unit)), unit) : 11 }}>
                  <span>SET IN {fontByRole.heading.name.toUpperCase()}{fontByRole.body.id !== fontByRole.heading.id ? ` & ${fontByRole.body.name.toUpperCase()}` : ""}</span>
                  <span>{String(LAYOUTS.indexOf(layout) + 1).padStart(2, "0")} / 03</span>
                </div>
                {grid && (
                  <div className="baseline-overlay" data-testid="baseline-overlay" data-unit={unit} aria-hidden="true"
                    style={{ backgroundImage: gridData.backgroundImage, backgroundSize: gridData.backgroundSize }}>
                    {gridData.labels.map(label => (
                      <span key={label.y} className="baseline-label" style={{ top: label.y }}>{label.label}</span>
                    ))}
                  </div>
                )}
              </article>
            </div>

            <div className="composition-status">
              <span>{grid
                ? `${unit}px baseline · ${alignment.aligned}/${alignment.total} block edges aligned${snapping ? "" : " · continuous leading"}`
                : `${LAYOUT_LABELS[layout]} · ${snapping ? `${unit}px rhythm` : "continuous leading"}`}</span>
              <span>Press <kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd> to rearrange</span>
            </div>

            <div className="optical-study">
              <div className="optical-study-head">
                <span className="eyebrow">Optical study / {font.name}</span>
                <span>Same size, different cuts</span>
              </div>
              <div className="optical-samples">
                {[
                  { label: "Text cut", value: optical.min },
                  { label: "Current", value: resolved.values.opsz ?? clampAxis(optical, inspectedSize) },
                  { label: "Display cut", value: optical.max },
                ].map((cut, index) => {
                  const axes = resolveAxes(font, inspectedSize, { ...current, opticalMode: "manual", opsz: cut.value });
                  return (
                    <div key={index} className={index === 1 ? "optical-current" : ""}>
                      <span className="optical-glyph" aria-hidden="true" style={{
                        fontFamily: font.family,
                        fontWeight: axes.values.wght,
                        fontVariationSettings: axes.fontVariationSettings,
                        fontOpticalSizing: "none",
                      }}>agR</span>
                      <span className="optical-caption">{cut.label}<code>opsz {n(cut.value)}</code></span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="axis-export">
              <div>
                <span className="eyebrow">{role === "heading" ? "Title" : "Body"} / axis CSS</span>
                <button type="button" className="text-button" onClick={copyAxes}>Copy axis CSS</button>
              </div>
              <pre data-testid="axis-css"><code>{code}</code></pre>
              {copyStatus && <p className="hint" role="status">{copyStatus}</p>}
            </div>
          </div>
        </div>
      </div>

      <p className="sr-only" role="status" aria-live="polite">{announcement}</p>

      <dialog ref={dialogRef} className="shortcut-dialog" aria-labelledby="shortcut-title"
        onClick={e => { if (e.target === e.currentTarget) dialogRef.current?.close(); }}>
        <div className="shortcut-dialog-inner">
          <div className="panel-heading">
            <h2 id="shortcut-title">Keyboard shortcuts</h2>
            <button type="button" className="button small" onClick={() => dialogRef.current?.close()}>Close</button>
          </div>
          <dl>
            {SHORTCUTS.map(s => (
              <div key={s.keys}><dt><kbd>{s.keys}</kbd></dt><dd>{s.description}</dd></div>
            ))}
          </dl>
          <p className="hint">Shortcuts pause while you type or use a form control. Browser shortcuts with Ctrl, Command or Alt remain unchanged.</p>
          <label className="check">
            <input type="checkbox" checked={shortcutsEnabled} onChange={e => setShortcutsEnabled(e.target.checked)} />
            <span>Enable single-key shortcuts (help always remains available)</span>
          </label>
        </div>
      </dialog>
    </section>
  );
}
