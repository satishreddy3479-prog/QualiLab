import React, { createContext, useContext, useEffect, useState } from "react";

export interface ValidationStatus {
  verified: boolean;
  status: string;
  engine_hash: string;
  runtime_hash: string;
  short_hash: string;
  build_id: string;
  app_version: string;
  build_timestamp: string | null;
  tolerance: number;
  passed_checks: number;
  total_checks: number;
  status_label?: string;
  benchmark_summary?: string;
  reference_passed: number;
  reference_total: number;
  nist_passed: number;
  nist_total: number;
  pytest_passed: number;
  engine_file_count: number;
  standards: string[];
  method_specs: Record<string, string>;
}

const DEFAULT_METHOD_SPECS: Record<string, string> = {
  descriptive: "Sample Variance ddof=1; Quartiles: Weibull (n+1)p; Unbiased G1/G2",
  "graphical-summary": "Unbiased StDev (ddof=1); Anderson-Darling Normality (Stephens 1974)",
  "imr-chart": "Within-StDev: MR-bar / d2 (d2 = 1.128); 8 Western Electric / Nelson Rules",
  "xbar-r-chart": "Subgroup Within-StDev: R-bar / d2(n); Exact Gamma c4 & Tippett d2/d3",
  "xbar-s-chart": "Subgroup Within-StDev: S-bar / c4(n); Exact B3/B4/A3 Limits",
  "capability-normal": "Within & Overall StDev (ddof=1); Cp/Cpk/Pp/Ppk/Cpm; Bissell/Chi2 CIs",
  "gage-rr": "AIAG MSA 4th Ed. Crossed ANOVA; max(0, VarComp); Study Var = 6*sigma",
  regression: "Column-Scaled QR Decomposition; Exact PRESS; VIF; Profile Box-Cox",
  "one-way-anova": "Balanced/Unbalanced OLS SS; Welch ANOVA; Tukey/Fisher/Dunnett/Games-Howell",
  default: "Deterministic IEEE-754 engine (SciPy / statsmodels / NumPy)",
};

const FALLBACK_STATUS: ValidationStatus = {
  verified: false,
  status: "CHECKING",
  engine_hash: "pending",
  runtime_hash: "pending",
  short_hash: "pending",
  build_id: "QLB-LOCAL",
  app_version: "0.1.0",
  build_timestamp: null,
  tolerance: 1e-3,
  passed_checks: 0,
  total_checks: 0,
  reference_passed: 0,
  reference_total: 0,
  nist_passed: 0,
  nist_total: 0,
  pytest_passed: 0,
  engine_file_count: 0,
  standards: [],
  method_specs: DEFAULT_METHOD_SPECS,
};

let cachedStatus: ValidationStatus | null = null;
let inflightPromise: Promise<ValidationStatus> | null = null;

export async function fetchValidationStatus(): Promise<ValidationStatus> {
  if (cachedStatus) return cachedStatus;
  if (!inflightPromise) {
    inflightPromise = fetch("/api/system/validation-status")
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as ValidationStatus;
        cachedStatus = data;
        return data;
      })
      .catch(() => FALLBACK_STATUS)
      .finally(() => {
        inflightPromise = null;
      });
  }
  return inflightPromise;
}

export function getCachedValidationStatus(): ValidationStatus | null {
  return cachedStatus;
}

export function useValidationStatus(): ValidationStatus {
  const [status, setStatus] = useState<ValidationStatus>(() => cachedStatus ?? FALLBACK_STATUS);
  useEffect(() => {
    let active = true;
    fetchValidationStatus().then((res) => {
      if (active) setStatus(res);
    });
    return () => {
      active = false;
    };
  }, []);
  return status;
}

/** Synchronous FIPS 180-4 SHA-256 hex digest for dataset/chart payload authentication. */
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(message: string): string {
  const bytes = new TextEncoder().encode(message);
  const bitLen = bytes.length * 8;
  const paddedLen = (((bytes.length + 8) >> 6) + 1) << 6;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = dv.getUint32(offset + i * 4, false);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, "0"))
    .join("");
}

export function canonicalStringify(val: unknown): string {
  if (val === null || val === undefined) return "null";
  if (typeof val !== "object") return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(canonicalStringify).join(",")}]`;
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`).join(",")}}`;
}

const _payloadHashCache = new WeakMap<object, string>();

export function extractAuditMetadata(
  toolId: string,
  payload: Record<string, unknown>,
  specs?: Record<string, string>
): { datasetHash: string; methodSpec: string; parametersSummary: string } {
  let datasetHash = _payloadHashCache.get(payload);
  if (!datasetHash) {
    const { _uiOptions, ...corePayload } = payload;
    datasetHash = sha256Hex(canonicalStringify(corePayload));
    _payloadHashCache.set(payload, datasetHash);
  }
  const corePayload = payload;
  const { _uiOptions } = corePayload;
  const specMap = specs && Object.keys(specs).length > 0 ? specs : DEFAULT_METHOD_SPECS;
  const methodSpec = specMap[toolId] || specMap.default || DEFAULT_METHOD_SPECS.default;

  const ui = (_uiOptions && typeof _uiOptions === "object" ? _uiOptions : {}) as Record<string, unknown>;
  const paramPairs: string[] = [];
  const pushPair = (lbl: string, val: unknown) => {
    if (val === undefined || val === null || val === "" || val === "none" || val === "default") return;
    if (Array.isArray(val)) {
      if (val.length > 0 && val.length <= 10) paramPairs.push(`${lbl}=${val.join(",")}`);
      return;
    }
    paramPairs.push(`${lbl}=${String(val)}`);
  };

  pushPair("Conf", corePayload.confidence ?? ui.confidence);
  pushPair("Alt", corePayload.alternative ?? ui.alternative);
  pushPair("Est", corePayload.estimate_method ?? ui.estimateMethod);
  pushPair("Transform", corePayload.transform ?? ui.transform);
  pushPair("Chart", corePayload.chart_kind ?? ui.chartKind);
  pushPair("LSL", corePayload.lsl);
  pushPair("USL", corePayload.usl);
  pushPair("Target", corePayload.target);
  pushPair("Distribution", corePayload.distribution);
  pushPair("Comparisons", corePayload.comparisons ?? ui.comparisons);
  pushPair("Stepwise", corePayload.stepwise_method ?? ui.stepwiseMethod);
  pushPair("Unbias", ui.useUnbiasing);

  const parametersSummary =
    paramPairs.length > 0 ? paramPairs.slice(0, 8).join("; ") : methodSpec;

  return { datasetHash, methodSpec, parametersSummary };
}

export function buildWatermarkText(status: ValidationStatus | null): string {
  const st = status ?? cachedStatus ?? FALLBACK_STATUS;
  const tag = st.verified ? "Six Sigma Verified" : "Six Sigma Audit";
  const pct = st.verified ? `NIST StRD ${st.nist_passed}/${st.nist_total}` : st.status;
  return `${tag} • ${pct} • Engine #${st.short_hash}`;
}

export function stampExportedSvg(
  svgClone: SVGSVGElement,
  stampText: string,
  textColor = "#64748b",
  bgColor = "#ffffff"
): void {
  const vb = svgClone.viewBox?.baseVal;
  const attrW = Number(svgClone.getAttribute("data-export-width") || svgClone.getAttribute("width"));
  const attrH = Number(svgClone.getAttribute("data-export-height") || svgClone.getAttribute("height"));
  const w = Number.isFinite(attrW) && attrW > 0 ? attrW : vb && vb.width > 0 ? vb.width : 640;
  const h = Number.isFinite(attrH) && attrH > 0 ? attrH : vb && vb.height > 0 ? vb.height : 260;

  const extraH = 18;
  svgClone.setAttribute("viewBox", `0 0 ${w} ${h + extraH}`);
  svgClone.setAttribute("width", String(w));
  svgClone.setAttribute("height", String(h + extraH));

  const ns = "http://www.w3.org/2000/svg";
  const bg = document.createElementNS(ns, "rect");
  bg.setAttribute("x", "0");
  bg.setAttribute("y", String(h));
  bg.setAttribute("width", String(w));
  bg.setAttribute("height", String(extraH));
  bg.setAttribute("fill", bgColor);
  svgClone.appendChild(bg);

  const txt = document.createElementNS(ns, "text");
  txt.setAttribute("x", String(w - 10));
  txt.setAttribute("y", String(h + 12));
  txt.setAttribute("text-anchor", "end");
  txt.setAttribute("font-size", "9.5");
  txt.setAttribute("font-family", "Inter, Segoe UI, sans-serif");
  txt.setAttribute("font-weight", "600");
  txt.setAttribute("fill", textColor);
  txt.textContent = stampText;
  svgClone.appendChild(txt);
}

export interface ChartAuthInfo {
  toolId?: string;
  title?: string;
  datasetHash?: string;
  methodSpec?: string;
  parametersSummary?: string;
}

let _ChartAuthContext: React.Context<ChartAuthInfo> | null = null;

function getChartAuthContext(): React.Context<ChartAuthInfo> {
  if (!_ChartAuthContext) {
    _ChartAuthContext = createContext<ChartAuthInfo>({});
  }
  return _ChartAuthContext;
}

export const ChartAuthProvider: React.FC<{
  value: ChartAuthInfo;
  children: React.ReactNode;
}> = ({ value, children }) =>
  React.createElement(getChartAuthContext().Provider, { value }, children);

export function useChartAuth(): ChartAuthInfo {
  return useContext(getChartAuthContext());
}
