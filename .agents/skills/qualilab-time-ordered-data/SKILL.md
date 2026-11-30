---
name: qualilab-time-ordered-data
description: >-
  Rules and code patterns for time-ordered and subgrouped data in QualiLab: control charts (I-MR,
  Xbar-R/S, EWMA, CUSUM, T/G, run chart, Laney), capability and Sixpack, stages, omitted points and
  missing values. Activate before writing or changing any code that uses row order, moving ranges,
  subgroups or point numbering.
---

# Time-ordered data, subgroups and missing values

## Why this matters
In a control chart, *position is data*. Deleting a blank cell and then cutting the remaining values into blocks of *n* moves every later reading into the wrong subgroup. Taking `np.diff` after deleting blanks creates moving ranges between readings that were never adjacent. Both bugs existed in QualiLab: they produced plausible-looking charts with wrong limits (one test case had limits 2.6× too wide).

## The rules
1. **Parse with rows.** Use `parse_numeric_rows(values, label, min_valid)` from `stat_engine.core.validation`. It returns `(arr, rows, n_missing)`, where `rows` holds the 0-based worksheet row of each valid value. Do not use `parse_numeric_series` for anything order-dependent.
2. **Moving ranges.** Use `consecutive_moving_ranges(arr, rows, span=2, exclude=omit_mask)`. The entry is NaN when the window spans a missing row, an omitted point, or the start of the series. Estimate σ from the non-NaN values only. Plot NaN as `None`; the chart draws a gap.
3. **Subgroups by size.** Rows 1..n form subgroup 1, rows n+1..2n form subgroup 2, and so on.
   - A blank shrinks only its own subgroup; unequal sizes are fine.
   - A final partial block becomes a smaller subgroup.
   - A subgroup with fewer than 2 values cannot give a range or SD: skip it and list it in `skipped_subgroups`.
   - The reference is `_build_subgroups` in `stat_engine/spc/charts.py`.
4. **Subgroups by ID column.** A new subgroup starts whenever the ID changes from one row to the next. Do not merge non-adjacent rows that happen to share an ID.
5. **Point numbering.**
   - I-MR `points` are worksheet row numbers (1-based).
   - Xbar charts number points by subgroup (the row-block number for fixed sizes; the frontend helper `subgroupPoints` in `OutputCard.tsx`).
   - In each violation, `index` addresses the plotted arrays and `point` is the number the user sees.
6. **Omitted points.**
   - `omit_points` hold the numbers the user sees: rows for I-MR, subgroup numbers for Xbar charts.
   - Omitted points stay on the chart but are excluded from estimating the centre line and σ.
   - A moving range that touches an omitted point is excluded.
7. **Stages.** Compute limits per stage. A moving range never crosses a stage boundary. A subgroup takes the stage of its first worksheet row.
8. **Historical μ and σ** replace the estimates. Still report how many points and moving ranges were available.
9. **Report what was dropped:** `n_missing`, `n_moving_ranges`, `skipped_subgroups`. Never drop data silently.

## Checklist for a new or changed chart
- [ ] Parsing keeps row positions.
- [ ] No `np.diff` or `arr.reshape(-1, n)` on compacted data.
- [ ] Unequal subgroup sizes are handled: limits per subgroup, σ from weighted or pooled formulas.
- [ ] Tests cover:
  - a blank in the middle,
  - a blank at a subgroup boundary,
  - an omitted point,
  - a final partial subgroup,
  - two stages,
  - historical σ.
- [ ] Expected values in the tests are computed independently in the test (not copied from engine output).
- [ ] Nelson tests run on the plotted series. With NaN gaps, use `_nelson_on_valid` and map indices back.

## Minimal pattern
```python
from stat_engine.core.validation import parse_numeric_rows, consecutive_moving_ranges

arr, rows, n_missing = parse_numeric_rows(values, column_label=name, min_valid=2)
mr = consecutive_moving_ranges(arr, rows, 2)          # NaN where not adjacent
mr_valid = mr[~np.isnan(mr)]
if mr_valid.size == 0:
    raise ValidationError("No moving ranges can be formed: adjacent rows are missing.")
sigma_within = float(np.mean(mr_valid)) / d2(2)
```

## Existing regression tests to keep green
`tests/test_audit_fixes.py`: `test_subgroups_are_by_row_position_with_missing_value`, `test_partial_last_block_is_a_smaller_subgroup`, `test_subgroup_with_one_value_is_skipped_and_reported`, `test_subgroup_column_starts_new_subgroup_when_id_changes`, `test_imr_moving_range_skips_missing_row`, `test_imr_omitted_point_excluded_from_moving_ranges`, `test_ewma_sigma_skips_missing_row`, `test_run_chart_subgroups_by_row_position`.
