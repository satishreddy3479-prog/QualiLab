---
name: qualilab-chart-parity-and-layout
description: >-
  Visual parity, ECharts option geometry, probability scale formatting, confidence band pairing,
  legend placement, and bottom table completeness rules for all QualiLab charts. Activate before
  creating or modifying any chart component in SvgCharts.tsx, chartEngine.ts, or graphChartOptionBuilder.ts.
---

# QualiLab Chart Parity & Layout Standards

## Non-Negotiable Visual Rules

1. **Probability Plot Percent Axis (Zero Raw Z-Score Defaults):**
   - Normal, Lognormal, Weibull, and Exponential probability plots must plot on the non-linear **Percent Probability Scale** (`0.1, 1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 99, 99.9` at `z = Φ⁻¹(p/100)`), labeled `"Percent"`.
   - Use clean horizontal `markLine` ticks + left-aligned percentage labels while hiding linear `value` axis tick duplication (`axisTick.show = false`, `axisLabel.show = false`, `splitLine.show = false` on that transformed axis).
   - Provide Z-Score Q-Q and Detrended Worm Plot only as explicit secondary view toggles, never as the default probability plot face.

2. **Confidence Band Pairing & Honest Subtitles:**
   - Never gate confidence band rendering on `fitZ.length` when bands are evaluated on `confidence_bands.z`. Always validate `bandLowX.length === bandZ.length && bandHighX.length === bandZ.length`.
   - Never display `"95% CI"` in a subtitle or legend unless the CI series actually renders in `option.series`.
   - Render both a light translucent confidence fill and crisp dashed upper/lower CI boundary lines, plus distinct styling for observations outside the 95% envelope.

3. **Axis Cleanliness & Anti-Overlap Invariants:**
   - Never allow duplicate boundary ticks (e.g. `-3, -3, ..., 3, 3` or awkward unrounded bounds like `701`). Always pass uniform rounded `min`/`max`/`interval` and set `axisLabel.showMinLabel` / `showMaxLabel` cleanly.
   - Keep `axisLine.onZero: false` so axes stay anchored to the outer plot box frame.
   - Always place multi-item legends cleanly at `bottom` (never `top` overlapping the title/subtitle or top pie slice labels).
   - Ensure every statistical card renders both its top KPI summary card and its full parameter/diagnostic table below the chart plate (`plate-bottom-table-wrap`).
