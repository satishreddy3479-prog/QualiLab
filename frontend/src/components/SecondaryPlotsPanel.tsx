import React from "react";
import {
  BoxplotSvg,
  HistogramChartSvg,
  IndividualValuePlotSvg,
  MultiGroupBoxplotSvg,
} from "./SvgCharts";

interface SingleHistogramSpec {
  counts: number[];
  bin_edges: number[];
  normal_curve_x?: number[];
  normal_curve_y?: number[];
}

interface BoxplotSpec {
  q1: number;
  median: number;
  q3: number;
  whisker_low: number;
  whisker_high: number;
  outliers?: number[];
  mean?: number;
}

interface GroupPlotSpec {
  label: string;
  values: number[];
  mean?: number;
  median?: number;
  boxplot?: BoxplotSpec;
}

interface PlotDataPayload {
  label?: string;
  values?: number[];
  mean?: number;
  median?: number;
  reference_value?: number | null;
  histogram?: SingleHistogramSpec;
  boxplot?: BoxplotSpec;
  groups?: GroupPlotSpec[];
}

export const SecondaryPlotsPanel: React.FC<{
  plotData: PlotDataPayload | null | undefined;
  uiOptions?: Record<string, any>;
  titleLabel?: string;
  yLabel?: string;
}> = ({ plotData, uiOptions = {}, titleLabel = "Sample", yLabel = "Value" }) => {
  if (!plotData) return null;

  const showHist = Boolean(uiOptions.graphHistogram);
  const showBox = Boolean(uiOptions.graphBoxplot);
  const showInd = Boolean(uiOptions.graphIndividual);
  if (!showHist && !showBox && !showInd) return null;

  if (Array.isArray(plotData.groups) && plotData.groups.length > 0) {
    const groups = plotData.groups;
    const boxGroups = groups
      .filter((g) => g.boxplot != null)
      .map((g) => ({
        label: String(g.label),
        q1: g.boxplot!.q1,
        median: g.boxplot!.median,
        q3: g.boxplot!.q3,
        whisker_low: g.boxplot!.whisker_low,
        whisker_high: g.boxplot!.whisker_high,
        outliers: g.boxplot!.outliers ?? [],
        mean: g.boxplot!.mean ?? g.mean,
      }));
    const hasInd = showInd && groups.some((g) => Array.isArray(g.values) && g.values.length > 0);
    const hasBox = showBox && boxGroups.length > 0;
    if (!hasInd && !hasBox) return null;

    return (
      <div className="sixpack-grid" style={{ marginTop: 12 }}>
        {hasInd && (
          <div className="panel-box">
            <IndividualValuePlotSvg
              title={`Individual Value Plot of ${titleLabel}`}
              yLabel={yLabel}
              groups={groups.map((g) => ({
                label: String(g.label),
                values: Array.isArray(g.values) ? g.values : [],
                mean: g.mean,
              }))}
            />
          </div>
        )}
        {hasBox && (
          <div className="panel-box">
            <MultiGroupBoxplotSvg
              title={`Boxplot of ${titleLabel}`}
              yLabel={yLabel}
              groups={boxGroups}
            />
          </div>
        )}
      </div>
    );
  }

  const label = plotData.label || titleLabel;
  const hasHist = Boolean(showHist && plotData.histogram?.counts?.length && plotData.histogram?.bin_edges?.length);
  const hasBox = Boolean(showBox && plotData.boxplot);
  const hasInd = Boolean(showInd && Array.isArray(plotData.values) && plotData.values.length > 0);
  if (!hasHist && !hasBox && !hasInd) return null;

  return (
    <div className="sixpack-grid" style={{ marginTop: 12 }}>
      {hasHist && plotData.histogram && (
        <div className="panel-box">
          <HistogramChartSvg
            title={`Histogram of ${label}`}
            binEdges={plotData.histogram.bin_edges}
            counts={plotData.histogram.counts}
            curveX={plotData.histogram.normal_curve_x}
            curveY={plotData.histogram.normal_curve_y}
            target={plotData.reference_value ?? undefined}
          />
        </div>
      )}
      {hasBox && plotData.boxplot && (
        <div className="panel-box">
          <BoxplotSvg
            title={`Boxplot of ${label}`}
            q1={plotData.boxplot.q1}
            median={plotData.boxplot.median}
            q3={plotData.boxplot.q3}
            whiskerLow={plotData.boxplot.whisker_low}
            whiskerHigh={plotData.boxplot.whisker_high}
            outliers={plotData.boxplot.outliers ?? []}
            mean={plotData.boxplot.mean ?? plotData.mean}
          />
        </div>
      )}
      {hasInd && plotData.values && (
        <div className="panel-box">
          <IndividualValuePlotSvg
            title={`Individual Value Plot of ${label}`}
            yLabel={yLabel}
            groups={[
              {
                label,
                values: plotData.values,
                mean: plotData.mean,
              },
            ]}
          />
        </div>
      )}
    </div>
  );
};
