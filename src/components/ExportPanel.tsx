import { useMemo, useRef, useState } from "react";
import { exportAxesCSS, exportCSS, FONT_PAIRS, type FontPair, type TypographySystem, type VariableSettings } from "../engine";

export default function ExportPanel({ system, fonts, variable, axisSizes }: {
  system: TypographySystem;
  fonts: FontPair;
  variable?: VariableSettings;
  axisSizes?: { heading: number; body: number };
}) {
  const [includeAxes, setIncludeAxes] = useState(false);
  const [prefix, setPrefix] = useState("type");
  const [selector, setSelector] = useState(":root");
  const [utilities, setUtilities] = useState(false);
  const [fullPrecision, setFullPrecision] = useState(false);
  const [includeFonts, setIncludeFonts] = useState(true);
  const [status, setStatus] = useState("");
  const [manual, setManual] = useState(false);
  const manualRef = useRef<HTMLTextAreaElement>(null);

  const result = useMemo(() => {
    try {
      let css = exportCSS(system, { prefix, selector, includeUtilities: utilities, includeFonts, fonts, ...(fullPrecision ? {} : { precision: 5 }) });
      if (includeAxes && variable && axisSizes) {
        css += "\n" + exportAxesCSS(FONT_PAIRS[fonts], axisSizes, variable, { prefix, selector });
      }
      return { css, error: "" };
    } catch (error) {
      return { css: "", error: error instanceof Error ? error.message : "Unable to export CSS." };
    }
  }, [system, prefix, selector, utilities, includeFonts, fonts, fullPrecision, includeAxes, variable, axisSizes?.heading, axisSizes?.body]);

  async function copy() {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard unavailable");
      await navigator.clipboard.writeText(result.css);
      setManual(false);
      setStatus("CSS copied to clipboard.");
    } catch {
      setManual(true);
      setStatus("Clipboard access failed. Copy the selected CSS manually.");
      requestAnimationFrame(() => {
        manualRef.current?.focus();
        manualRef.current?.select();
      });
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([result.css], { type: "text/css;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "type-foundry.css";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    setStatus("CSS download started.");
  }

  return (
    <section className="export-section" id="export" aria-labelledby="export-title">
      <div className="section-title">
        <div>
          <p className="eyebrow">04 / Take it to print</p>
          <h2 id="export-title">From specimen<br /><em>to stylesheet.</em></h2>
        </div>
        <p className="section-intro">Plain CSS custom properties. No runtime, no media-query ladders, and no dependencies on this studio.</p>
      </div>
      <div className="export-grid">
        <div className="export-options">
          <label className="field">
            <span>Token prefix</span>
            <input type="text" value={prefix} spellCheck={false} onChange={e => { setPrefix(e.target.value); setStatus(""); }} />
          </label>
          <label className="field">
            <span>CSS scope</span>
            <select value={selector} onChange={e => { setSelector(e.target.value); setStatus(""); }}>
              <option value=":root">:root — entire page</option>
              <option value=".editorial">.editorial — scoped class</option>
              <option value="article">article — article elements</option>
            </select>
          </label>
          <label className="check"><input type="checkbox" checked={includeFonts} onChange={e => setIncludeFonts(e.target.checked)} /><span>Include font families</span></label>
          <label className="check"><input type="checkbox" checked={utilities} onChange={e => setUtilities(e.target.checked)} /><span>Include utility classes</span></label>
          {variable && axisSizes && <label className="check"><input type="checkbox" checked={includeAxes} onChange={e => { setIncludeAxes(e.target.checked); setStatus(""); }} /><span>Include variable-font axes</span></label>}
          <label className="check"><input type="checkbox" checked={fullPrecision} onChange={e => setFullPrecision(e.target.checked)} /><span>Use full numeric precision</span></label>

          <div className="export-usage">
            <p className="eyebrow">How to use</p>
            <code>font-size: var(--{prefix || "type"}-size-0);</code>
            <p>Load Fraunces and Roboto Flex in your own project if you use the exported font stacks.</p>
          </div>
        </div>
        <div className="code-panel">
          <div className="code-toolbar">
            <span>type-foundry.css</span>
            <div>
              <button type="button" className="button small" onClick={download} disabled={!!result.error}>Download .css</button>
              <button type="button" className="button small primary" onClick={copy} disabled={!!result.error}>Copy CSS</button>
            </div>
          </div>
          {result.error ? <p className="code-error" role="alert">{result.error}</p> : (
            <pre tabIndex={0} role="region" aria-label="Exported CSS"><code data-testid="css-output">{result.css}</code></pre>
          )}
          {manual && !result.error && (
            <textarea ref={manualRef} className="manual-copy" aria-label="Manual CSS copy" readOnly value={result.css} />
          )}
          <p className="copy-status" role="status" aria-live="polite">{status}</p>
        </div>
      </div>
    </section>
  );
}
