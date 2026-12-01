export interface SampleDatasetSpec {
  id: string;
  label: string;
  worksheetName: string;
  subtitle: string;
  columns: { name: string; type: "text" | "numeric"; values: string[] }[];
}

const SIX_SIGMA_DIA = [
  "50.02", "49.98", "50.05", "50.01", "49.97",
  "50.03", "50.00", "50.04", "49.99", "50.02",
  "50.01", "50.06", "49.96", "50.00", "50.03",
  "50.04", "49.99", "50.01", "50.02", "49.98",
  "50.05", "50.03", "50.00", "50.01", "49.99",
  "50.02", "50.04", "50.01", "49.97", "50.03",
];

// Deterministic 3-Operator x 10-Part x 2-Replicate Crossed Gage R&R dataset
const GRR_PART_BASE = [10.02, 10.48, 9.75, 10.92, 10.21, 9.54, 11.15, 10.63, 9.88, 10.37];
const GRR_OP_BIAS = [0.00, 0.03, -0.02];
const GRR_PARTS: string[] = [];
const GRR_OPS: string[] = [];
const GRR_REPS: string[] = [];
const GRR_VALS: string[] = [];
for (let p = 0; p < 10; p += 1) {
  for (let o = 0; o < 3; o += 1) {
    for (let r = 0; r < 2; r += 1) {
      GRR_PARTS.push(`P${String(p + 1).padStart(2, "0")}`);
      GRR_OPS.push(`Op_${["A", "B", "C"][o]}`);
      GRR_REPS.push(String(r + 1));
      const repJitter = ((p * 7 + o * 3 + r * 5) % 5 - 2) * 0.008;
      GRR_VALS.push((GRR_PART_BASE[p] + GRR_OP_BIAS[o] + repJitter).toFixed(4));
    }
  }
}

// Deterministic DOE 2^3 Replicated Factorial (Temperature x Pressure x Line Speed -> Coating Thickness & Pull Force)
const DOE_ROWS = [
  [-1, -1, -1, 18.2, 41.5],
  [ 1, -1, -1, 24.6, 52.3],
  [-1,  1, -1, 20.1, 45.8],
  [ 1,  1, -1, 27.9, 58.1],
  [-1, -1,  1, 15.8, 37.9],
  [ 1, -1,  1, 21.7, 48.2],
  [-1,  1,  1, 17.4, 41.9],
  [ 1,  1,  1, 24.9, 53.6],
  [-1, -1, -1, 18.5, 42.1],
  [ 1, -1, -1, 24.3, 51.8],
  [-1,  1, -1, 20.4, 46.2],
  [ 1,  1, -1, 28.2, 58.7],
  [-1, -1,  1, 16.0, 38.4],
  [ 1, -1,  1, 21.4, 47.7],
  [-1,  1,  1, 17.7, 42.3],
  [ 1,  1,  1, 25.1, 54.0],
];

// Pareto & Skewed Non-Normal Defects dataset
const PARETO_DEFECTS = [
  "Scratch", "Scratch", "Scratch", "Peel", "Smudge", "Peel", "Void", "Scratch", "Burr", "Scratch",
  "Scratch", "Peel", "Crack", "Scratch", "Smudge", "Peel", "Scratch", "Void", "Scratch", "Peel",
  "Scratch", "Peel", "Smudge", "Scratch", "Pinholes", "Peel", "Scratch", "Burr", "Scratch", "Smudge",
  "Peel", "Scratch", "Void", "Scratch", "Peel", "Smudge", "Dent", "Scratch", "Peel", "Crack",
];
const PARETO_PLANT = PARETO_DEFECTS.map((_, i) => (i % 2 === 0 ? "Plant North" : "Plant South"));
const PARETO_SHIFT = PARETO_DEFECTS.map((_, i) => (i % 3 === 0 ? "Night" : "Day"));
const PARETO_COUNTS = PARETO_DEFECTS.map((_, i) => String(1 + ((i * 3) % 5)));
const PARETO_CYCLE = PARETO_DEFECTS.map((_, i) =>
  (12.2 + 4.8 * Math.exp(((i % 10) - 3) / 4.2) + ((i * 7) % 4) * 0.35).toFixed(2)
);

// Reliability Weibull with Right Censoring (1 = failure, 0 = suspended/censored)
const REL_HOURS = [
  "142", "185", "210", "238", "265", "290", "312", "335", "360", "385",
  "402", "425", "450", "478", "510", "540", "575", "610", "645", "690",
  "720", "720", "720", "720", "720", "720", "720", "720",
];
const REL_STATUS = [
  "1", "1", "1", "1", "1", "1", "1", "1", "1", "1",
  "1", "1", "1", "1", "1", "1", "1", "1", "1", "1",
  "0", "0", "0", "0", "0", "0", "0", "0",
];
const REL_VENDOR = REL_HOURS.map((_, i) => (i % 2 === 0 ? "Vendor_Alpha" : "Vendor_Beta"));

export const SAMPLE_DATASETS: SampleDatasetSpec[] = [
  {
    id: "six-sigma",
    label: "Six Sigma Capability & SPC (30 rows)",
    worksheetName: "Sample Six Sigma Data",
    subtitle: "30-row manufacturing dataset ready for Cpk, I-MR, Regression & Gage R&R",
    columns: [
      { name: "Diameter_mm", type: "numeric", values: SIX_SIGMA_DIA },
      { name: "Subgroup_ID", type: "text", values: SIX_SIGMA_DIA.map((_, i) => `Batch ${Math.floor(i / 5) + 1}`) },
      { name: "Shift", type: "text", values: SIX_SIGMA_DIA.map((_, i) => (i < 15 ? "Shift A" : "Shift B")) },
      { name: "Temp_C", type: "numeric", values: SIX_SIGMA_DIA.map((_, i) => String(185 + (i % 6) * 4)) },
      { name: "Part", type: "text", values: SIX_SIGMA_DIA.map((_, i) => `Part ${(i % 5) + 1}`) },
      { name: "Operator", type: "text", values: SIX_SIGMA_DIA.map((_, i) => (Math.floor(i / 5) % 2 === 0 ? "Operator 1" : "Operator 2")) },
      {
        name: "Gage_Value",
        type: "numeric",
        values: [
          "10.02", "10.18", "10.45", "9.89", "10.31",
          "10.04", "10.20", "10.43", "9.91", "10.29",
          "10.01", "10.17", "10.46", "9.88", "10.32",
          "10.05", "10.21", "10.44", "9.90", "10.30",
          "10.03", "10.19", "10.47", "9.92", "10.28",
          "10.02", "10.18", "10.45", "9.89", "10.31",
        ],
      },
    ],
  },
  {
    id: "gage-rr",
    label: "Crossed Gage R&R (3 Ops × 10 Parts)",
    worksheetName: "Crossed Gage R&R Study",
    subtitle: "60-row MSA study for AIAG Crossed ANOVA %Study Var & 6-panel diagnostics",
    columns: [
      { name: "Part", type: "text", values: GRR_PARTS },
      { name: "Operator", type: "text", values: GRR_OPS },
      { name: "Replicate", type: "numeric", values: GRR_REPS },
      { name: "Measurement_mm", type: "numeric", values: GRR_VALS },
    ],
  },
  {
    id: "pareto-shipping",
    label: "Defects, Multi-Pareto & Non-Normal Cpk",
    worksheetName: "Defects & Cycle Time",
    subtitle: "40-row defect log for Multi-Pareto BY Plant/Shift, Pie, and Box-Cox Capability",
    columns: [
      { name: "Defect_Type", type: "text", values: PARETO_DEFECTS },
      { name: "Plant", type: "text", values: PARETO_PLANT },
      { name: "Shift", type: "text", values: PARETO_SHIFT },
      { name: "Defect_Count", type: "numeric", values: PARETO_COUNTS },
      { name: "Cycle_Time_Sec", type: "numeric", values: PARETO_CYCLE },
    ],
  },
  {
    id: "doe-factorial",
    label: "2³ Factorial DOE (Coating Process)",
    worksheetName: "2x3 Factorial DOE",
    subtitle: "16-run replicated factorial design for DOE Effects, Contour & 3D Surface",
    columns: [
      { name: "Temp_Coded", type: "numeric", values: DOE_ROWS.map((r) => String(r[0])) },
      { name: "Pressure_Coded", type: "numeric", values: DOE_ROWS.map((r) => String(r[1])) },
      { name: "Speed_Coded", type: "numeric", values: DOE_ROWS.map((r) => String(r[2])) },
      { name: "Coating_um", type: "numeric", values: DOE_ROWS.map((r) => String(r[3])) },
      { name: "Pull_Force_N", type: "numeric", values: DOE_ROWS.map((r) => String(r[4])) },
    ],
  },
  {
    id: "reliability-weibull",
    label: "Reliability Weibull (Right-Censored)",
    worksheetName: "Weibull Life Data",
    subtitle: "28-unit accelerated life test with censoring indicators for Weibull MLE & Survival",
    columns: [
      { name: "Hours_To_Event", type: "numeric", values: REL_HOURS },
      { name: "Failure_1_Censor_0", type: "numeric", values: REL_STATUS },
      { name: "Vendor", type: "text", values: REL_VENDOR },
    ],
  },
];
