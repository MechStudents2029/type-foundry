import { useEffect, useMemo, useState, type CSSProperties } from "react";
import Controls from "./components/Controls";
import ExportPanel from "./components/ExportPanel";
import CompositionStudio from "./components/CompositionStudio";
import {
  DEFAULT_CONFIG, FONT_PAIRS, averageCharWidth, buildTypography, cssNumber,
  estimateCPL, evaluateFluid, isOnGrid, ratioLabel, rateMeasure, resolveRatio,
  resolveStep, round, verticalRhythm, zoomRatio,
  defaultVariableSettings, resolveAxes, variableFontFor,
  type VariableSettings, type FontPair, type TypographyConfig,
} from "./engine";

const DEFAULT_TEXT = "The shape of a sentence";
const CALIBRATION = "abcdefghijklmnopqrstuvwxyz ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function fmt(n: number, digits = 1): string {
  return cssNumber(round(n, digits));
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "0";
}

function initialTheme(): "light" | "dark" {
  try {
    const saved = localStorage.getItem("type-foundry-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Storage may be unavailable; use the operating-system preference.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const [config, setConfig] = useState<TypographyConfig>({ ...DEFAULT_CONFIG });
  const [viewport, setViewport] = useState(1024);
  const [followWindow, setFollowWindow] = useState(false);
  const [windowWidth, setWindowWidth] = useState(() => window.innerWidth);
  const [theme, setTheme] = useState<"light" | "dark">(initialTheme);
  const [fonts, setFonts] = useState<FontPair>("fraunces-roboto");
  const [sample, setSample] = useState(DEFAULT_TEXT);
  const [selected, setSelected] = useState(3);
  const [controlVersion, setControlVersion] = useState(0);
  const [charWidth, setCharWidth] = useState(0.5);
  const [variable, setVariable] = useState<VariableSettings>(defaultVariableSettings);
  const [applyToStudio, setApplyToStudio] = useState(true);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem("type-foundry-theme", theme); } catch { /* preference only */ }
  }, [theme]);

  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const family = FONT_PAIRS[fonts].body;
    const measure = () => {
      if (cancelled) return;
      const ctx = document.createElement("canvas").getContext("2d");
      if (!ctx) return;
      ctx.font = `100px ${family}`;
      const width = ctx.measureText(CALIBRATION).width;
      if (width > 0) setCharWidth(averageCharWidth(width, CALIBRATION, 100));
    };
    measure();
    if (document.fonts) {
      document.fonts.load(`100px ${family}`).then(measure).catch(() => { /* keep estimate */ });
    }
    return () => { cancelled = true; };
  }, [fonts]);

  const system = useMemo(() => buildTypography(config), [config]);
  const activeViewport = followWindow ? windowWidth : viewport;
  const pair = FONT_PAIRS[fonts];
  const chosen = system.steps.find(s => s.step === selected) ?? system.steps[system.steps.length - 1]!;
  const chosenResolved = resolveStep(system, chosen, activeViewport);
  const body = system.steps.find(s => s.step === 0) ?? system.steps[0]!;
  const lead = system.steps.find(s => s.step === 1) ?? body;
  const heading = system.steps.find(s => s.step === Math.min(3, config.maxStep)) ?? chosen;
  const title = system.steps.find(s => s.step === Math.min(4, config.maxStep)) ?? heading;

  const bodyResolved = resolveStep(system, body, activeViewport);
  const availableWidth = Math.max(1, activeViewport - 32);
  const columnWidth = Math.min(availableWidth, evaluateFluid(system.measure, activeViewport));
  const cpl = estimateCPL(columnWidth, bodyResolved.fontSize, { charWidth });
  const rating = rateMeasure(cpl);

  function update(patch: Partial<TypographyConfig>): string | void {
    const next = { ...config, ...patch };
    if (next.maxViewport <= next.minViewport) {
      return "Maximum width must be greater than minimum width.";
    }
    try {
      buildTypography(next);
    } catch (error) {
      return error instanceof Error ? error.message : "Invalid typography settings.";
    }
    setConfig(next);
  }

  function reset() {
    setConfig({ ...DEFAULT_CONFIG });
    setViewport(1024);
    setFollowWindow(false);
    setSelected(3);
    setSample(DEFAULT_TEXT);
    setFonts("fraunces-roboto");
    setVariable(defaultVariableSettings());
    setApplyToStudio(true);
    setControlVersion(v => v + 1);
  }

  function typeStyle(step: typeof body, headingFont = false): CSSProperties {
    const r = resolveStep(system, step, activeViewport);
    const family = headingFont ? pair.heading : pair.body;
    const style: CSSProperties = {
      fontSize: `${r.fontSize}px`,
      lineHeight: `${r.lineHeight}px`,
      fontFamily: family,
    };
    if (applyToStudio) {
      const axes = resolveAxes(variableFontFor(family), r.fontSize, variable[headingFont ? "heading" : "body"]);
      style.fontVariationSettings = axes.fontVariationSettings;
      style.fontOpticalSizing = axes.fontOpticalSizing;
      style.fontWeight = axes.values.wght;
      style.fontSynthesis = "none";
    }
    return style;
  }

  const warnings = system.steps.filter(s => zoomRatio(s.fontSize) > 2.5);
  const shrinking = system.steps.filter(s => s.fontSize.slope < 0);

  // Plot the chosen step, extending 10% beyond each configured endpoint.
  const plotStart = Math.max(0, config.minViewport * 0.85);
  const plotEnd = config.maxViewport * 1.1;
  const chartMin = chosen.fontSize.min * 0.85;
  const chartMax = chosen.fontSize.max * 1.08;
  const x = (v: number) => 42 + ((v - plotStart) / (plotEnd - plotStart)) * 500;
  const y = (size: number) => 180 - ((size - chartMin) / (chartMax - chartMin)) * 150;
  const points = [plotStart, config.minViewport, config.maxViewport, plotEnd]
    .map(v => `${x(v).toFixed(2)},${y(evaluateFluid(chosen.fontSize, v)).toFixed(2)}`)
    .join(" ");
  const markerViewport = Math.min(plotEnd, Math.max(plotStart, activeViewport));
  const markerSize = evaluateFluid(chosen.fontSize, markerViewport);

  const headingResolved = resolveStep(system, heading, activeViewport);
  const rhythm = verticalRhythm([
    { lineHeight: headingResolved.lineHeight, lines: 2, gap: 16 },
    { lineHeight: bodyResolved.lineHeight, lines: 3, gap: 12 },
    { lineHeight: bodyResolved.lineHeight, lines: 2, gap: 0 },
  ], config.baseline);

  const sliderMin = Math.min(240, config.minViewport);
  const sliderMax = Math.max(1920, config.maxViewport);

  return (
    <>
      <a className="skip-link" href="#controls">Skip to typography controls</a>
      <header className="masthead">
        <div className="wrap masthead-inner">
          <a className="brand" href="#top" aria-label="Type Foundry home">
            <span className="brand-mark" aria-hidden="true">Tf</span>
            <span>TYPE FOUNDRY</span>
          </a>
          <nav aria-label="Studio sections">
            <a href="#studio">Specimen</a>
            <a href="#composition">Composition</a>
            <a href="#reading">Reading</a>
            <a href="#export">Export CSS</a>
          </nav>
          <button type="button" className="theme-button" onClick={() => setTheme(t => t === "light" ? "dark" : "light")}
            aria-label={theme === "light" ? "Switch to dark theme" : "Switch to light theme"}>
            <span className="theme-icon" aria-hidden="true">{theme === "light" ? "◐" : "◑"}</span>
            <span>{theme === "light" ? "Dark" : "Light"}</span>
          </button>
        </div>
      </header>

      <main id="top">
        <section className="wrap hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow"><span className="red-dot" /> An interactive specimen book <span className="slash">/</span> Vol. 01</p>
            <h1 id="hero-title">Every letter<br />has a <em>place.</em></h1>
            <div className="hero-bottom">
              <p>Find the proportions that give your words a voice. Compose a modular type scale, let it flow between screens, and take the CSS with you.</p>
              <a className="button primary" href="#studio">Open the studio <span aria-hidden="true">↓</span></a>
            </div>
          </div>
          <div className="hero-poster" aria-hidden="true">
            <div className="poster-top"><span>FIG. 01</span><span>FRAUNCES × ROBOTO FLEX</span></div>
            <div className="poster-letters">Aa<span className="poster-and">&amp;</span></div>
            <div className="poster-alphabet">ABCDEFGHIJKLM<br />NOPQRSTUVWXYZ</div>
            <div className="poster-bottom"><span>A study in proportion</span><span>φ = 1.618</span></div>
          </div>
        </section>

        <section className="wrap" id="studio" aria-labelledby="studio-title">
          <div className="section-title">
            <div>
              <p className="eyebrow">01 / The scale</p>
              <h2 id="studio-title">Set the <em>proportions.</em></h2>
            </div>
            <div className="scale-summary">
              <div><span>Narrow</span><strong>×{resolveRatio(config.minRatio).toFixed(3)}</strong><small>{ratioLabel(config.minRatio)}</small></div>
              <span className="summary-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M3 12h17M14 5l7 7-7 7" /></svg></span>
              <div><span>Wide</span><strong>×{resolveRatio(config.maxRatio).toFixed(3)}</strong><small>{ratioLabel(config.maxRatio)}</small></div>
              <div className="summary-count"><span>Steps</span><strong>{String(system.steps.length).padStart(2, "0")}</strong><small>{signed(config.minStep)} to {signed(config.maxStep)}</small></div>
            </div>
          </div>

          <div className="studio-grid">
            <Controls key={controlVersion} config={config} update={update} reset={reset} />

            <div className="workspace">
              <div className="specimen-sheet">
                <div className="viewport-bar">
                  <div className="viewport-main">
                    <div className="viewport-label">
                      <label htmlFor="preview-viewport">Preview viewport</label>
                      <output htmlFor="preview-viewport" data-testid="viewport-output">{activeViewport}<span> px</span></output>
                    </div>
                    <input id="preview-viewport" className="range" type="range" min={sliderMin} max={sliderMax} step={1}
                      value={activeViewport} disabled={followWindow} onChange={e => setViewport(Number(e.target.value))} />
                  </div>
                  <div className="viewport-presets" role="group" aria-label="Viewport presets">
                    {[
                      { label: "Min", value: config.minViewport },
                      { label: "Tablet", value: 768 },
                      { label: "Max", value: config.maxViewport },
                    ].map(p => (
                      <button type="button" key={p.label} className="chip"
                        aria-pressed={!followWindow && viewport === p.value}
                        onClick={() => { setFollowWindow(false); setViewport(p.value); }}>{p.label}</button>
                    ))}
                    <button type="button" className="chip" aria-pressed={followWindow}
                      onClick={() => setFollowWindow(v => !v)}>Window</button>
                  </div>
                </div>

                <div className="specimen-options">
                  <label className="field sample-field">
                    <span>Specimen text</span>
                    <input type="text" value={sample} maxLength={100} placeholder={DEFAULT_TEXT} onChange={e => setSample(e.target.value)} />
                  </label>
                  <label className="field pairing-field">
                    <span>Type pairing</span>
                    <select value={fonts} onChange={e => setFonts(e.target.value as FontPair)}>
                      {Object.entries(FONT_PAIRS).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
                    </select>
                  </label>
                </div>

                <div className="waterfall-head">
                  <span>Step / size / leading</span>
                  <span>{followWindow ? "Following browser window" : "Simulated viewport"}</span>
                </div>
                <ol className="waterfall" aria-label="Type scale specimens">
                  {[...system.steps].reverse().map(step => {
                    const r = resolveStep(system, step, activeViewport);
                    return (
                      <li key={step.step} className={chosen.step === step.step ? "selected" : ""}>
                        <button type="button" className="step-select" aria-pressed={chosen.step === step.step}
                          aria-label={`Inspect step ${step.step}, ${step.role}`} onClick={() => setSelected(step.step)}>
                          <span className="step-number">{signed(step.step)}</span>
                          <span className="step-meta">
                            <strong>{step.role}</strong>
                            <span>{fmt(r.fontSize)} / {fmt(r.lineHeight)} px</span>
                          </span>
                        </button>
                        <div className="step-sample" data-step={step.step} style={{
                          fontWeight: step.step >= 2 ? 450 : 400,
                          ...typeStyle(step, step.step >= 2),
                          letterSpacing: step.step >= 2 ? "-0.025em" : "normal",
                        }}>{sample.trim() ? sample : DEFAULT_TEXT}</div>
                      </li>
                    );
                  })}
                </ol>
                <div className="sheet-footer">
                  <span>Select a step to inspect its mathematics.</span>
                  <span>{config.snap ? `${config.baseline}px baseline at endpoints` : "Unsnapped leading"}</span>
                </div>
              </div>

              {(warnings.length > 0 || shrinking.length > 0) && (
                <div className="notice" role="status">
                  {warnings.length > 0 && <p>Steps {warnings.map(s => signed(s.step)).join(", ")} grow by more than 2.5×. Check browser zoom and text resizing; consider closer ratios or fewer steps.</p>}
                  {shrinking.length > 0 && <p>Steps {shrinking.map(s => signed(s.step)).join(", ")} become smaller on wider screens because the desktop ratio is steeper. The exported clamp keeps these sizes bounded.</p>}
                </div>
              )}

              <section className="inspector" aria-labelledby="inspector-title">
                <div className="inspector-copy">
                  <p className="eyebrow">Under the ink</p>
                  <h3 id="inspector-title">Step {signed(chosen.step)} <em>{chosen.role}</em></h3>
                  <dl className="metrics">
                    <div><dt>Font size</dt><dd>{fmt(chosenResolved.fontSize, 2)}<small> px</small></dd></div>
                    <div><dt>Line height</dt><dd>{fmt(chosenResolved.lineHeight, 2)}<small> px</small></dd></div>
                    <div><dt>Slope</dt><dd>{fmt(chosen.fontSize.vw, 3)}<small> vw</small></dd></div>
                    <div><dt>Intercept</dt><dd>{fmt(chosen.fontSize.intercept, 2)}<small> px</small></dd></div>
                  </dl>
                  <p className="formula">
                    ({fmt(chosen.large.px, 2)} − {fmt(chosen.small.px, 2)}) ÷ ({config.maxViewport} − {config.minViewport})
                    = {fmt(chosen.fontSize.slope, 5)}
                  </p>
                  <code className="inspector-code" data-testid="inspector-code">{chosen.fontSize.css.replace(/-?(?:\d+(?:\.\d+)?|\.\d+)(?=rem|vw)/g, n => cssNumber(round(Number(n), 5)))}</code>
                </div>
                <figure className="chart">
                  <svg viewBox="0 0 560 220" role="img" aria-label={`Font size of step ${chosen.step} across viewport widths`}>
                    <rect x={x(config.minViewport)} y="20" width={x(config.maxViewport) - x(config.minViewport)} height="160" className="chart-band" />
                    <line x1="42" x2="542" y1="180" y2="180" className="chart-axis" />
                    <line x1="42" x2="542" y1={y(chosen.fontSize.max)} y2={y(chosen.fontSize.max)} className="chart-guide" />
                    <line x1="42" x2="542" y1={y(chosen.fontSize.min)} y2={y(chosen.fontSize.min)} className="chart-guide" />
                    <text x="38" y={y(chosen.fontSize.max) + 4} textAnchor="end">{fmt(chosen.fontSize.max, 0)}</text>
                    {chosen.fontSize.max !== chosen.fontSize.min && <text x="38" y={y(chosen.fontSize.min) + 4} textAnchor="end">{fmt(chosen.fontSize.min, 0)}</text>}
                    <polyline points={points} className="chart-line" />
                    <line x1={x(markerViewport)} x2={x(markerViewport)} y1="20" y2="180" className="chart-marker" />
                    <circle cx={x(markerViewport)} cy={y(markerSize)} r="6" className="chart-dot" />
                    {[config.minViewport, config.maxViewport].map(v => (
                      <text key={v} x={x(v)} y="204" textAnchor="middle">{v}px</text>
                    ))}
                  </svg>
                  <figcaption>Fluid response <span>{fmt(chosen.small.px)} px → {fmt(chosen.large.px)} px</span></figcaption>
                </figure>
              </section>
            </div>
          </div>
        </section>

        <CompositionStudio key={`composition-${controlVersion}`} system={system} viewport={activeViewport}
          fonts={fonts} setFonts={setFonts} sample={sample} settings={variable} setSettings={setVariable}
          applyToStudio={applyToStudio} setApplyToStudio={setApplyToStudio}
          toggleTheme={() => setTheme(t => t === "light" ? "dark" : "light")} />

        <section className="wrap" id="reading" aria-labelledby="reading-title">
          <div className="section-title">
            <div>
              <p className="eyebrow">03 / In context</p>
              <h2 id="reading-title">Words need <em>room.</em></h2>
            </div>
            <p className="section-intro">The same scale applied to a short editorial passage. The preview follows the viewport selected above.</p>
          </div>
          <div className="reading-grid">
            <article className="article">
              <p className="article-kicker" style={typeStyle(system.steps[0]!)}>NOTES ON THE PRINTED PAGE</p>
              <h3 style={{ ...typeStyle(title, true), letterSpacing: "-0.035em" }}>A rhythm between<br className="desktop-break" /> the lines.</h3>
              <p className="deck" style={typeStyle(lead, true)}>Good typography is a quiet arrangement of emphasis, pause, and repetition.</p>
              <div className="prose measure" style={{ ...typeStyle(body), maxWidth: `${columnWidth}px` }}>
                <p>Before a reader considers the meaning of a word, the page has already suggested where to begin. A large letter draws the eye; a smaller one invites a slower kind of attention. Between them, repeated proportions make separate elements feel like parts of the same book.</p>
                <p>On a narrow screen, those differences need to soften. On a wide one, a heading can stretch into the available space. The body text changes least of all, because the conditions for comfortable reading remain much the same.</p>
              </div>
            </article>
            <aside className="measure-panel" aria-label="Measure and rhythm analysis">
              <p className="eyebrow">Line length estimate</p>
              <div className="cpl"><strong data-testid="cpl">{cpl}</strong><span>characters<br />per line</span></div>
              <span className={`rating rating-${rating}`}>{rating === "comfortable" ? "Comfortable reading measure" : rating === "narrow" ? "Narrow — limited by viewport or target" : "Wide — consider shorter lines"}</span>
              <div className="measure-scale" aria-hidden="true">
                <div className="measure-zone" />
                <div className="measure-dot" style={{ left: `${Math.min(100, cpl / 120 * 100)}%` }} />
              </div>
              <div className="measure-ticks" aria-hidden="true"><span>0</span><span>45–75 ideal range</span><span>120</span></div>
              <dl className="detail-list">
                <div><dt>Preview column</dt><dd>{fmt(columnWidth)} px</dd></div>
                <div><dt>Target measure</dt><dd>{config.measure} characters</dd></div>
                <div><dt>Average glyph width</dt><dd>{fmt(charWidth, 3)} em</dd></div>
                <div><dt>Body line height</dt><dd>{fmt(bodyResolved.lineHeight)} px</dd></div>
              </dl>
              <h3 className="rhythm-title">A sample vertical stack</h3>
              <div className="rhythm-list">
                {["Heading · 2 lines", "Paragraph · 3 lines", "Paragraph · 2 lines"].map((label, i) => {
                  const entry = rhythm.entries[i]!;
                  return <div key={label}><span>{label}</span><span>{fmt(entry.start)}–{fmt(entry.end + entry.gap)} px</span></div>;
                })}
              </div>
              <p className="hint">
                {isOnGrid(bodyResolved.lineHeight, config.baseline)
                  ? `Body leading is on the ${config.baseline}px grid at this viewport.`
                  : `Body leading interpolates between grid-aligned endpoints; it is off the ${config.baseline}px grid at this viewport.`}
                {" "}The stack above rounds each block to whole baseline units.
              </p>
            </aside>
          </div>
        </section>

        <div className="wrap">
          <ExportPanel system={system} fonts={fonts} variable={variable}
          axisSizes={{ heading: resolveStep(system, title, activeViewport).fontSize, body: bodyResolved.fontSize }} />
        </div>
      </main>

      <footer className="wrap footer">
        <a className="brand" href="#top"><span className="brand-mark" aria-hidden="true">Tf</span><span>TYPE FOUNDRY</span></a>
        <p>Set in Fraunces and Roboto Flex. Both fonts are self-hosted under the SIL Open Font License.</p>
        <a href="#top">Back to top ↑</a>
      </footer>
    </>
  );
}
