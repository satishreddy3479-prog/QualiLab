import React from "react";

const CATEGORY_COLORS: Record<string, string> = {
  "Basic Statistics": "#4F46E5",
  Regression: "#7C3AED",
  ANOVA: "#6366F1",
  DOE: "#8B5CF6",
  "Control Charts": "#0284C7",
  "Quality Tools": "#059669",
  "Reliability/Survival": "#D97706",
  Multivariate: "#9333EA",
  "Time Series": "#EA580C",
  Tables: "#2563EB",
  Nonparametrics: "#0D9488",
  "Equivalence Tests": "#DB2777",
  "Power and Sample Size": "#4F46E5",
  "Scatter & Multivariate": "#4F46E5",
  Distribution: "#0284C7",
  "Group Comparison": "#059669",
  "Categorical & Matrix": "#7C3AED",
  "3D & Surface": "#8B5CF6",
  File: "#475569",
  Data: "#0284C7",
  Calc: "#059669",
  Graph: "#4F46E5",
  View: "#64748B",
};

export function getIconAccentColor(category?: string, explicitColor?: string): string {
  if (explicitColor) return explicitColor;
  if (!category) return "var(--mt-accent, #4F46E5)";
  const clean = category.replace(/^(Stat|Graph)\s*•\s*/i, "");
  return CATEGORY_COLORS[clean] ?? "var(--mt-accent, #4F46E5)";
}

const Svg: React.FC<{ color: string; children: React.ReactNode }> = ({ color, children }) => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 16 16"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    style={{ display: "block", color, flexShrink: 0 }}
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const CategoryMiniIcon: React.FC<{ category: string }> = ({ category }) => {
  const c = getIconAccentColor(category);
  switch (category) {
    case "Basic Statistics":
      return (
        <Svg color={c}>
          <rect x="2" y="2.5" width="12" height="11" rx="1.8" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.25" />
          <path d="M9.5 5.2H5.8L7.9 8L5.8 10.8H9.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11.2 6.5V10.8M10.4 5.2H12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </Svg>
      );
    case "Regression":
      return (
        <Svg color={c}>
          <path d="M2 13.5H14M2.5 2.5V13.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.65" />
          <path d="M3.2 11.8L13 4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="4.5" cy="9.5" r="1.15" fill="currentColor" />
          <circle cx="7.8" cy="8.7" r="1.15" fill="currentColor" />
          <circle cx="10.5" cy="5.5" r="1.15" fill="currentColor" />
        </Svg>
      );
    case "ANOVA":
      return (
        <Svg color={c}>
          <path d="M2 13.5H14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" />
          <path d="M4.2 3.5V10.5M3 3.5H5.4M3 10.5H5.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="4.2" cy="7" r="1.3" fill="currentColor" />
          <path d="M8 2.5V8.5M6.8 2.5H9.2M6.8 8.5H9.2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="8" cy="5.5" r="1.3" fill="currentColor" />
          <path d="M11.8 5V11.5M10.6 5H13M10.6 11.5H13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="11.8" cy="8.2" r="1.3" fill="currentColor" />
        </Svg>
      );
    case "DOE":
      return (
        <Svg color={c}>
          <path d="M8 2L13 4.8V11.2L8 14L3 11.2V4.8L8 2Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M3 4.8L8 7.6L13 4.8M8 7.6V14" stroke="currentColor" strokeWidth="1.1" strokeLinejoin="round" />
          <circle cx="8" cy="2" r="1.1" fill="currentColor" />
          <circle cx="13" cy="11.2" r="1.1" fill="currentColor" />
          <circle cx="3" cy="11.2" r="1.1" fill="currentColor" />
        </Svg>
      );
    case "Control Charts":
      return (
        <Svg color={c}>
          <path d="M2 3.5H14M2 12.5H14" stroke="#EF4444" strokeWidth="1.1" strokeDasharray="2 1.5" />
          <path d="M2 8H14" stroke="currentColor" strokeWidth="1" opacity="0.45" />
          <path d="M2.5 9.2L5.5 6.8L8.2 8.7L10.8 5.2L13.5 7.4" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="10.8" cy="5.2" r="1.35" fill="#EF4444" />
        </Svg>
      );
    case "Quality Tools":
      return (
        <Svg color={c}>
          <rect x="4.5" y="7" width="2.2" height="6" fill="currentColor" fillOpacity="0.35" />
          <rect x="6.9" y="4.5" width="2.2" height="8.5" fill="currentColor" fillOpacity="0.5" />
          <rect x="9.3" y="7" width="2.2" height="6" fill="currentColor" fillOpacity="0.35" />
          <path d="M2.5 13C4.8 13 5.7 4 8 4C10.3 4 11.2 13 13.5 13" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M3 2.5V13.5M13 2.5V13.5" stroke="#EF4444" strokeWidth="1.1" strokeDasharray="1.8 1.5" />
        </Svg>
      );
    case "Reliability/Survival":
      return (
        <Svg color={c}>
          <path d="M2.5 2.5V13.5H14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.6" />
          <path d="M2.5 3.5C6.5 3.8 8 9.2 13.5 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M2.5 4.2H5.8V6.8H8.8V9.6H12V12" stroke="currentColor" strokeWidth="1" opacity="0.45" />
        </Svg>
      );
    case "Multivariate":
      return (
        <Svg color={c}>
          <circle cx="5.2" cy="6.2" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="10.8" cy="6.2" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="8" cy="10.5" r="2.7" fill="currentColor" fillOpacity="0.18" stroke="currentColor" strokeWidth="1.2" />
        </Svg>
      );
    case "Time Series":
      return (
        <Svg color={c}>
          <path d="M2 13.5H14" stroke="currentColor" strokeWidth="1.1" opacity="0.55" />
          <path d="M2.5 10.5L5.2 6.8L7.6 9L10.3 4.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M10.3 4.5L13.5 3.2" stroke="currentColor" strokeWidth="1.35" strokeDasharray="1.8 1.6" strokeLinecap="round" />
        </Svg>
      );
    case "Tables":
      return (
        <Svg color={c}>
          <rect x="2" y="2.5" width="12" height="11" rx="1.4" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.2" />
          <path d="M2 6H14M6.5 2.5V13.5M10.5 2.5V13.5M2 9.8H14" stroke="currentColor" strokeWidth="1.05" />
        </Svg>
      );
    case "Nonparametrics":
      return (
        <Svg color={c}>
          <rect x="3" y="8" width="2.4" height="5" rx="0.5" fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="1.1" />
          <rect x="6.8" y="3.5" width="2.4" height="9.5" rx="0.5" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.1" />
          <rect x="10.6" y="6" width="2.4" height="7" rx="0.5" fill="currentColor" fillOpacity="0.4" stroke="currentColor" strokeWidth="1.1" />
          <path d="M2 8H14" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1.5" />
        </Svg>
      );
    case "Equivalence Tests":
      return (
        <Svg color={c}>
          <path d="M3.5 2.5V13.5M12.5 2.5V13.5" stroke="#EF4444" strokeWidth="1.15" strokeDasharray="2 1.4" />
          <path d="M5.2 8H10.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="8" cy="8" r="1.5" fill="currentColor" />
        </Svg>
      );
    case "Power and Sample Size":
      return (
        <Svg color={c}>
          <path d="M2.5 13C4.5 12.6 6.2 4.5 13.5 3.5" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
          <path d="M2.5 5.8H9.5V13" stroke="currentColor" strokeWidth="1.1" strokeDasharray="1.8 1.5" opacity="0.65" />
          <circle cx="9.5" cy="5.8" r="1.4" fill="currentColor" />
        </Svg>
      );
    case "Scatter & Multivariate":
      return (
        <Svg color={c}>
          <path d="M2.5 2.5V13.5H13.5" stroke="currentColor" strokeWidth="1.2" opacity="0.6" />
          <circle cx="5" cy="10" r="1.3" fill="currentColor" />
          <circle cx="7.5" cy="6.5" r="1.7" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.1" />
          <circle cx="11.2" cy="4.8" r="1.3" fill="currentColor" />
        </Svg>
      );
    case "Distribution":
      return (
        <Svg color={c}>
          <rect x="3" y="8.5" width="2.4" height="4.5" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1" />
          <rect x="6.8" y="4.5" width="2.4" height="8.5" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1" />
          <rect x="10.6" y="7.5" width="2.4" height="5.5" fill="currentColor" fillOpacity="0.3" stroke="currentColor" strokeWidth="1" />
          <path d="M2 13C4.5 13 5.5 3.5 8 3.5C10.5 3.5 11.5 13 14 13" stroke="currentColor" strokeWidth="1.35" />
        </Svg>
      );
    case "Group Comparison":
      return (
        <Svg color={c}>
          <rect x="3.2" y="5" width="3.2" height="5.5" rx="0.6" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.15" />
          <path d="M4.8 3V5M4.8 10.5V13M3.2 7.8H6.4" stroke="currentColor" strokeWidth="1.15" />
          <rect x="9.6" y="3.5" width="3.2" height="5.5" rx="0.6" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.15" />
          <path d="M11.2 2V3.5M11.2 9V11.5M9.6 6.2H12.8" stroke="currentColor" strokeWidth="1.15" />
        </Svg>
      );
    case "Categorical & Matrix":
      return (
        <Svg color={c}>
          <rect x="2.5" y="2.5" width="5" height="5" rx="0.8" fill="currentColor" fillOpacity="0.7" />
          <rect x="8.5" y="2.5" width="5" height="5" rx="0.8" fill="currentColor" fillOpacity="0.25" />
          <rect x="2.5" y="8.5" width="5" height="5" rx="0.8" fill="currentColor" fillOpacity="0.25" />
          <rect x="8.5" y="8.5" width="5" height="5" rx="0.8" fill="currentColor" fillOpacity="0.5" />
        </Svg>
      );
    case "3D & Surface":
      return (
        <Svg color={c}>
          <path d="M3 10.5C5.5 6.5 8 5 13 4.5C12.5 8.5 10.5 11.5 6 12.5L3 10.5Z" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M5 9C7 7 9.5 6.5 11.8 6.3" stroke="currentColor" strokeWidth="1" opacity="0.75" />
        </Svg>
      );
    default:
      return (
        <Svg color={c}>
          <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="8" cy="8" r="2" fill="currentColor" />
        </Svg>
      );
  }
};

export const ToolMiniIcon: React.FC<{ id: string; category?: string }> = ({ id, category }) => {
  const c = getIconAccentColor(category);

  // Clean alias strips (e.g. "graph-scatter" -> "scatter")
  const k = id.startsWith("calc-random-")
    ? "calc-random"
    : id.startsWith("calc-prob-")
      ? "calc-prob-dist"
      : id.replace(/^graph-(?!builder$)/, "");

  switch (k) {
    /* ---------- FILE ---------- */
    case "file-new":
      return (
        <Svg color={c}>
          <path d="M4 2H9.5L12.5 5V14H4V2Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M8 7V11M6 9H10" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </Svg>
      );
    case "file-open":
    case "file-ws":
      return (
        <Svg color={c}>
          <path d="M2 4.5C2 3.7 2.7 3 3.5 3H6.5L8 4.5H12.5C13.3 4.5 14 5.2 14 6V12C14 12.8 13.3 13.5 12.5 13.5H3.5C2.7 13.5 2 12.8 2 12V4.5Z" fill="currentColor" fillOpacity="0.15" stroke="currentColor" strokeWidth="1.2" />
        </Svg>
      );
    case "file-save":
      return (
        <Svg color={c}>
          <path d="M3 2.5H11L13.5 5V13.5H3V2.5Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <rect x="5.2" y="2.5" width="5" height="3.2" stroke="currentColor" strokeWidth="1.05" />
          <rect x="5" y="8.5" width="6" height="5" stroke="currentColor" strokeWidth="1.05" />
        </Svg>
      );
    case "file-export":
      return (
        <Svg color={c}>
          <rect x="3" y="2" width="10" height="12" rx="1.4" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
          <path d="M5.5 6H10.5M5.5 8.8H10.5M5.5 11.4H8.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </Svg>
      );

    /* ---------- DATA & CALC & VIEW ---------- */
    case "data-stack":
      return (
        <Svg color={c}>
          <rect x="2.5" y="2.5" width="4" height="5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.1" />
          <rect x="9.5" y="2.5" width="4" height="5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.1" />
          <path d="M4.5 8.5L8 10.5L11.5 8.5M8 10.5V14" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </Svg>
      );
    case "data-unstack":
      return (
        <Svg color={c}>
          <rect x="6" y="2" width="4" height="5" fill="currentColor" fillOpacity="0.2" stroke="currentColor" strokeWidth="1.1" />
          <path d="M8 7.5V9.5M8 9.5L4 12.5M8 9.5L12 12.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <circle cx="4" cy="13" r="1.2" fill="currentColor" />
          <circle cx="12" cy="13" r="1.2" fill="currentColor" />
        </Svg>
      );
    case "data-sort":
      return (
        <Svg color={c}>
          <path d="M4.5 3V13M4.5 13L2.5 11M4.5 13L6.5 11" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M9 4.5H13.5M9 8H12.2M9 11.5H11" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
        </Svg>
      );
    case "data-subset":
      return (
        <Svg color={c}>
          <path d="M2.5 3H13.5L9.5 8V13L6.5 11.5V8L2.5 3Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </Svg>
      );
    case "data-split":
      return (
        <Svg color={c}>
          <rect x="2" y="3" width="5" height="10" rx="1" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.15" />
          <rect x="9" y="3" width="5" height="10" rx="1" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.15" />
        </Svg>
      );
    case "data-recode":
      return (
        <Svg color={c}>
          <path d="M3 5.5H12.5M10.5 3.5L12.5 5.5L10.5 7.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M13 10.5H3.5M5.5 8.5L3.5 10.5L5.5 12.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "data-new-ws":
      return (
        <Svg color={c}>
          <rect x="2.5" y="2.5" width="11" height="11" rx="1.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
          <path d="M8 5.2V10.8M5.2 8H10.8" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </Svg>
      );
    case "data-clear-ws":
      return (
        <Svg color={c}>
          <path d="M3.5 13H13M4.5 10.5L9.5 3.5L13 6L8 13H4.5V10.5Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </Svg>
      );
    case "data-delete-ws":
      return (
        <Svg color="#EF4444">
          <path d="M3.5 4.5H12.5M5.5 4.5V3H10.5V4.5M5 6.5V12.5H11V6.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "calc-expression":
      return (
        <Svg color={c}>
          <rect x="3" y="2" width="10" height="12" rx="1.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
          <rect x="4.8" y="3.8" width="6.4" height="2.4" fill="currentColor" fillOpacity="0.3" />
          <circle cx="5.6" cy="8.5" r="0.8" fill="currentColor" />
          <circle cx="8" cy="8.5" r="0.8" fill="currentColor" />
          <circle cx="10.4" cy="8.5" r="0.8" fill="currentColor" />
          <circle cx="5.6" cy="11.2" r="0.8" fill="currentColor" />
          <circle cx="8" cy="11.2" r="0.8" fill="currentColor" />
          <circle cx="10.4" cy="11.2" r="0.8" fill="currentColor" />
        </Svg>
      );
    case "calc-patterned":
    case "calc-patterned-arbitrary":
      return (
        <Svg color={c}>
          <path d="M2.5 11.5H5.5V8.5H8.5V5.5H11.5V2.5H13.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "calc-patterned-text":
      return (
        <Svg color={c}>
          <text x="2.2" y="11" fontSize="6.5" fontWeight="700" fill="currentColor">ABC</text>
        </Svg>
      );
    case "calc-patterned-date-simple":
    case "calc-patterned-date-arbitrary":
      return (
        <Svg color={c}>
          <rect x="2.5" y="3.2" width="11" height="10" rx="1.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
          <path d="M5.5 2V4.2M10.5 2V4.2M2.5 6.4H13.5" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
        </Svg>
      );
    case "calc-col-stats":
      return (
        <Svg color={c}>
          <rect x="6" y="2.2" width="4" height="11.6" rx="0.8" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" />
          <path d="M6.2 6H9.8M6.2 9.5H9.8" stroke="currentColor" strokeWidth="1.1" />
        </Svg>
      );
    case "calc-row-stats":
      return (
        <Svg color={c}>
          <rect x="2.2" y="6" width="11.6" height="4" rx="0.8" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" />
          <path d="M6 6.2V9.8M10 6.2V9.8" stroke="currentColor" strokeWidth="1.1" />
        </Svg>
      );
    case "calc-standardize":
      return (
        <Svg color={c}>
          <path d="M2 12.2C4.2 12.2 5.4 3.5 8 3.5C10.6 3.5 11.8 12.2 14 12.2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M8 3.5V12.5" stroke="currentColor" strokeWidth="1" strokeDasharray="1.5 1.5" />
        </Svg>
      );
    case "calc-mesh":
      return (
        <Svg color={c}>
          <rect x="2.5" y="2.5" width="11" height="11" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.2" />
          <path d="M6.2 2.5V13.5M9.8 2.5V13.5M2.5 6.2H13.5M2.5 9.8H13.5" stroke="currentColor" strokeWidth="1.05" />
        </Svg>
      );
    case "calc-indicator":
      return (
        <Svg color={c}>
          <rect x="2.5" y="2.5" width="11" height="11" rx="1.2" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.2" />
          <path d="M5 5.2V8.2M8 5.2V8.2M10.5 5.2V8.2M5.5 10.5H10.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </Svg>
      );
    case "calc-set-base":
      return (
        <Svg color={c}>
          <circle cx="8" cy="8" r="5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="8" cy="8" r="1.6" fill="currentColor" />
        </Svg>
      );
    case "calc-resampling":
    case "calc-resample-boot-1sample":
    case "calc-resample-boot-2sample":
    case "calc-resample-rand-1mean":
    case "calc-resample-rand-1prop":
    case "calc-resample-rand-2means":
      return (
        <Svg color={c}>
          <path d="M3 12V8.5M6 12V5M9 12V3.5M12 12V7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </Svg>
      );
    case "calc-prob-dist":
      return (
        <Svg color={c}>
          <path d="M2 12.2C4.4 12.2 5.4 3.5 8 3.5C10.6 3.5 11.6 12.2 14 12.2" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
        </Svg>
      );
    case "calc-matrices":
    case "calc-matrix-import":
    case "calc-matrix-transpose":
    case "calc-matrix-invert":
    case "calc-matrix-constant":
    case "calc-matrix-diagonal":
    case "calc-matrix-eigen":
    case "calc-matrix-arithmetic":
      return (
        <Svg color={c}>
          <path d="M4.5 3H3V13H4.5M11.5 3H13V13H11.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="6.2" cy="6" r="1" fill="currentColor" />
          <circle cx="9.8" cy="6" r="1" fill="currentColor" />
          <circle cx="6.2" cy="10" r="1" fill="currentColor" />
          <circle cx="9.8" cy="10" r="1" fill="currentColor" />
        </Svg>
      );
    case "calc-random":
    case "calc-sample-columns":
      return (
        <Svg color={c}>
          <rect x="2.5" y="2.5" width="11" height="11" rx="2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="5.5" cy="5.5" r="1" fill="currentColor" />
          <circle cx="10.5" cy="5.5" r="1" fill="currentColor" />
          <circle cx="8" cy="8" r="1" fill="currentColor" />
          <circle cx="5.5" cy="10.5" r="1" fill="currentColor" />
          <circle cx="10.5" cy="10.5" r="1" fill="currentColor" />
        </Svg>
      );
    case "view-theme":
      return (
        <Svg color={c}>
          <circle cx="8" cy="8" r="3.2" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1.2" />
          <path d="M8 1.8V3.2M8 12.8V14.2M1.8 8H3.2M12.8 8H14.2M3.6 3.6L4.6 4.6M11.4 11.4L12.4 12.4M12.4 3.6L11.4 4.6M4.6 11.4L3.6 12.4" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </Svg>
      );
    case "view-split":
    case "view-expand-charts":
    case "view-expand-data":
    case "view-navigator":
      return (
        <Svg color={c}>
          <rect x="2" y="2.5" width="12" height="11" rx="1.4" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.2" />
          {k === "view-navigator" ? (
            <path d="M6 2.5V13.5" stroke="currentColor" strokeWidth="1.2" />
          ) : (
            <path d="M2 8H14" stroke="currentColor" strokeWidth="1.2" />
          )}
        </Svg>
      );

    /* ---------- BASIC STATISTICS ---------- */
    case "descriptive":
      return (
        <Svg color={c}>
          <rect x="2" y="2.5" width="12" height="11" rx="1.5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
          <path d="M9.5 5H5.5L7.8 8L5.5 11H9.5" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M11 6.5V11M10.2 5H11.8" stroke="currentColor" strokeWidth="1.15" strokeLinecap="round" />
        </Svg>
      );
    case "graphical-summary":
      return (
        <Svg color={c}>
          <rect x="2" y="2" width="5.2" height="5.2" rx="0.8" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.05" />
          <rect x="8.8" y="2" width="5.2" height="5.2" rx="0.8" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.05" />
          <rect x="2" y="8.8" width="5.2" height="5.2" rx="0.8" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.05" />
          <rect x="8.8" y="8.8" width="5.2" height="5.2" rx="0.8" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="1.05" />
        </Svg>
      );
    case "one-sample-z":
    case "one-sample-t":
      return (
        <Svg color={c}>
          <path d="M2 12.5C4.5 12.5 5.4 3.5 8 3.5C10.6 3.5 11.5 12.5 14 12.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M8 2V14" stroke="#EF4444" strokeWidth="1.2" strokeDasharray="2 1.4" />
        </Svg>
      );
    case "two-sample-t":
      return (
        <Svg color={c}>
          <path d="M1.5 12.5C3.2 12.5 4 4.5 6 4.5C8 4.5 8.8 12.5 10.5 12.5" stroke="currentColor" strokeWidth="1.25" />
          <path d="M5.5 12.5C7.2 12.5 8 4.5 10 4.5C12 4.5 12.8 12.5 14.5 12.5" stroke="#0284C7" strokeWidth="1.25" />
        </Svg>
      );
    case "paired-t":
      return (
        <Svg color={c}>
          <path d="M3.5 5L12.5 3.8M3.5 10.5L12.5 9.2" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="3.5" cy="5" r="1.4" fill="currentColor" />
          <circle cx="12.5" cy="3.8" r="1.4" fill="#059669" />
          <circle cx="3.5" cy="10.5" r="1.4" fill="currentColor" />
          <circle cx="12.5" cy="9.2" r="1.4" fill="#059669" />
        </Svg>
      );
    case "one-proportion":
    case "two-proportion":
      return (
        <Svg color={c}>
          <rect x="2.5" y="4" width="11" height="3.2" rx="0.8" stroke="currentColor" strokeWidth="1.1" />
          <rect x="2.5" y="4" width="7" height="3.2" rx="0.8" fill="currentColor" fillOpacity="0.55" />
          <rect x="2.5" y="9.2" width="11" height="3.2" rx="0.8" stroke="currentColor" strokeWidth="1.1" />
          <rect x="2.5" y="9.2" width="4.5" height="3.2" rx="0.8" fill="#0284C7" fillOpacity="0.55" />
        </Svg>
      );
    case "poisson-rate-1sample":
    case "poisson-rate-2sample":
    case "poisson-gof":
      return (
        <Svg color={c}>
          <rect x="2.5" y="8" width="2.2" height="5" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1" />
          <rect x="5.5" y="4" width="2.2" height="9" fill="currentColor" fillOpacity="0.55" stroke="currentColor" strokeWidth="1" />
          <rect x="8.5" y="6" width="2.2" height="7" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1" />
          <rect x="11.5" y="10" width="2.2" height="3" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1" />
        </Svg>
      );
    case "variance-1sample":
    case "variance-2sample":
    case "equal-variances":
      return (
        <Svg color={c}>
          <path d="M2.5 5.5H13.5M2.5 3.5V7.5M13.5 3.5V7.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M4.5 10.5H11.5M4.5 8.5V12.5M11.5 8.5V12.5" stroke="#0284C7" strokeWidth="1.2" strokeLinecap="round" />
        </Svg>
      );
    case "correlation":
      return (
        <Svg color={c}>
          <path d="M2.5 13L13.5 3" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
          <circle cx="4.2" cy="11" r="1.2" fill="currentColor" />
          <circle cx="7.5" cy="7.8" r="1.2" fill="currentColor" />
          <circle cx="11.5" cy="4.2" r="1.2" fill="currentColor" />
        </Svg>
      );
    case "probability-plot":
      return (
        <Svg color={c}>
          <path d="M2.5 13.5L13.5 2.5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M2.5 11.2C6 9 9 6 11.2 2.5M4.8 13.5C7 10 10 7 13.5 4.8" stroke="#EF4444" strokeWidth="0.9" strokeDasharray="1.8 1.3" />
          <circle cx="5.5" cy="10.2" r="1" fill="currentColor" />
          <circle cx="8" cy="8" r="1" fill="currentColor" />
          <circle cx="10.5" cy="5.5" r="1" fill="currentColor" />
        </Svg>
      );
    case "grubbs-outlier":
      return (
        <Svg color={c}>
          <path d="M2 12H14" stroke="currentColor" strokeWidth="1.1" opacity="0.5" />
          <circle cx="4" cy="10.5" r="1.2" fill="currentColor" />
          <circle cx="6.5" cy="10.8" r="1.2" fill="currentColor" />
          <circle cx="9" cy="10.2" r="1.2" fill="currentColor" />
          <circle cx="12.5" cy="3.5" r="1.7" fill="#EF4444" />
        </Svg>
      );

    /* ---------- REGRESSION & ANOVA & DOE ---------- */
    case "regression":
    case "fitted-line":
    case "orthogonal-regression":
    case "pls-regression":
      return <CategoryMiniIcon category="Regression" />;
    case "binary-logistic":
    case "ordinal-logistic":
    case "nominal-logistic":
    case "poisson-regression":
      return (
        <Svg color={c}>
          <path d="M2 13C6.2 13 6.5 3 14 3" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round" />
          <circle cx="4" cy="12.5" r="1.1" fill="currentColor" />
          <circle cx="12" cy="3.5" r="1.1" fill="currentColor" />
        </Svg>
      );
    case "one-way-anova":
    case "two-way-anova":
    case "glm":
    case "nested-anova":
    case "manova":
      return <CategoryMiniIcon category="ANOVA" />;
    case "doe-analyze":
    case "doe-create-factorial":
    case "doe-create-rsm":
    case "doe-create-optimal":
      return <CategoryMiniIcon category="DOE" />;
    case "taguchi-analyze":
    case "doe-create-taguchi":
      return (
        <Svg color={c}>
          <path d="M2.5 11.5L6 5.5L10 9L13.5 3.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="6" cy="5.5" r="1.3" fill="currentColor" />
          <circle cx="13.5" cy="3.5" r="1.3" fill="currentColor" />
        </Svg>
      );
    case "doe-analyze-mixture":
    case "doe-create-mixture":
      return (
        <Svg color={c}>
          <path d="M8 2.5L13.5 13H2.5L8 2.5Z" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="8" cy="9" r="1.3" fill="currentColor" />
        </Svg>
      );

    /* ---------- CONTROL CHARTS ---------- */
    case "imr-chart":
    case "xbar-r-chart":
    case "xbar-s-chart":
    case "p-chart":
    case "np-chart":
    case "c-chart":
    case "u-chart":
    case "laney-attribute":
    case "ewma-chart":
    case "cusum-chart":
    case "rare-event-chart":
    case "hotelling-t2":
      return <CategoryMiniIcon category="Control Charts" />;

    /* ---------- QUALITY & CAPABILITY & MSA ---------- */
    case "capability-normal":
    case "capability-nonnormal":
    case "capability-sixpack":
    case "tolerance-interval":
      return <CategoryMiniIcon category="Quality Tools" />;
    case "run-chart":
      return (
        <Svg color={c}>
          <path d="M2 8H14" stroke="#0284C7" strokeWidth="1.1" strokeDasharray="2 1.4" />
          <path d="M2.5 10.5L5.2 5.5L8 9.8L10.8 4.8L13.5 9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "pareto-chart":
      return (
        <Svg color={c}>
          <rect x="2.2" y="4" width="2.8" height="9.5" fill="currentColor" fillOpacity="0.55" />
          <rect x="6.2" y="7" width="2.8" height="6.5" fill="currentColor" fillOpacity="0.4" />
          <rect x="10.2" y="9.5" width="2.8" height="4" fill="currentColor" fillOpacity="0.25" />
          <path d="M3.5 7.5L7.5 4.8L11.5 3.2" stroke="#D97706" strokeWidth="1.3" strokeLinecap="round" />
        </Svg>
      );
    case "identify-dist":
      return <CategoryMiniIcon category="Distribution" />;
    case "gage-rr":
    case "gage-rr-nested":
    case "type1-gage":
    case "gage-linearity-bias":
    case "attribute-agreement":
      return (
        <Svg color={c}>
          <circle cx="8" cy="8" r="5.5" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.2" />
          <circle cx="8" cy="8" r="2.6" stroke="currentColor" strokeWidth="1.1" />
          <circle cx="8" cy="8" r="1" fill="#059669" />
        </Svg>
      );
    case "acceptance-sampling":
      return (
        <Svg color={c}>
          <path d="M2.5 3.5C6.5 3.5 8 12.5 13.5 12.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" />
          <circle cx="6.2" cy="5.5" r="1.2" fill="#059669" />
        </Svg>
      );

    /* ---------- RELIABILITY / MULTIVARIATE / TIME SERIES ---------- */
    case "rel-weibull":
    case "rel-warranty":
    case "rel-alt":
    case "rel-life-regression":
    case "rel-cox":
    case "rel-probit":
      return <CategoryMiniIcon category="Reliability/Survival" />;
    case "mv-pca":
    case "mv-factor":
    case "mv-discriminant":
    case "mv-correspondence":
      return <CategoryMiniIcon category="Multivariate" />;
    case "mv-kmeans":
      return (
        <Svg color={c}>
          <circle cx="4.5" cy="5" r="1.4" fill="#4F46E5" />
          <circle cx="6.2" cy="6.5" r="1.2" fill="#4F46E5" />
          <circle cx="11.2" cy="10.8" r="1.4" fill="#059669" />
          <circle cx="9.6" cy="9.2" r="1.2" fill="#059669" />
          <circle cx="11.5" cy="4.2" r="1.3" fill="#EA580C" />
        </Svg>
      );
    case "mv-var-cluster":
      return (
        <Svg color={c}>
          <path d="M3 13V8.5H7V13M5 8.5V4.5H11V7M9 13V7H13V13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "ts-trend":
    case "ts-decomposition":
    case "ts-moving-avg":
    case "ts-single-exp":
    case "ts-double-exp":
    case "ts-winters":
    case "ts-arima":
    case "ts-adf":
      return <CategoryMiniIcon category="Time Series" />;
    case "ts-acf-pacf":
    case "ts-ccf":
      return (
        <Svg color={c}>
          <path d="M2 8.5H14" stroke="currentColor" strokeWidth="1" opacity="0.55" />
          <path d="M3.8 3V8.5M6.5 5V8.5M9.2 8.5V12.5M12 6.5V8.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </Svg>
      );

    /* ---------- TABLES / NONPARAMETRICS / EQUIVALENCE / POWER ---------- */
    case "tally":
    case "chi-square":
    case "chi-square-gof":
      return <CategoryMiniIcon category="Tables" />;
    case "sign-test":
    case "wilcoxon":
    case "mann-whitney":
    case "kruskal-wallis":
    case "moods-median":
    case "friedman":
    case "runs-test":
      return <CategoryMiniIcon category="Nonparametrics" />;
    case "equiv-1sample":
    case "equiv-2sample":
    case "equiv-paired":
    case "equiv-crossover-2x2":
      return <CategoryMiniIcon category="Equivalence Tests" />;
    case "power-estimation":
    case "power-calculate":
      return <CategoryMiniIcon category="Power and Sample Size" />;

    /* ---------- 25 GRAPH MENU ITEMS ---------- */
    case "graph-builder":
      return (
        <Svg color={c}>
          <rect x="2" y="2" width="12" height="12" rx="2" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.2" />
          <path d="M4.5 11V7.5M8 11V4.5M11.5 11V6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
        </Svg>
      );
    case "scatter":
    case "binned-scatter":
      return <CategoryMiniIcon category="Scatter & Multivariate" />;
    case "matrix-plot":
    case "correlogram":
    case "heatmap":
      return <CategoryMiniIcon category="Categorical & Matrix" />;
    case "bubble":
      return (
        <Svg color={c}>
          <circle cx="5" cy="10" r="2.2" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1.1" />
          <circle cx="10.5" cy="5.5" r="3" fill="#0284C7" fillOpacity="0.35" stroke="#0284C7" strokeWidth="1.1" />
          <circle cx="11.5" cy="11.5" r="1.4" fill="currentColor" />
        </Svg>
      );
    case "marginal-plot":
      return (
        <Svg color={c}>
          <rect x="2.5" y="5.5" width="8" height="8" stroke="currentColor" strokeWidth="1.1" />
          <path d="M2.5 3.8H10.5M12.2 5.5V13.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />
          <circle cx="5.2" cy="10.5" r="1" fill="currentColor" />
          <circle cx="8" cy="8" r="1" fill="currentColor" />
        </Svg>
      );
    case "histogram":
    case "prob-dist":
      return <CategoryMiniIcon category="Distribution" />;
    case "dotplot":
      return (
        <Svg color={c}>
          <path d="M2 13H14" stroke="currentColor" strokeWidth="1.1" opacity="0.6" />
          <circle cx="4.5" cy="10.5" r="1.1" fill="currentColor" />
          <circle cx="8" cy="10.5" r="1.1" fill="currentColor" />
          <circle cx="8" cy="7.8" r="1.1" fill="currentColor" />
          <circle cx="8" cy="5.1" r="1.1" fill="currentColor" />
          <circle cx="11.5" cy="10.5" r="1.1" fill="currentColor" />
        </Svg>
      );
    case "stem-and-leaf":
      return (
        <Svg color={c}>
          <path d="M6 2.5V13.5M2.5 4.8H4.5M2.5 8H4.5M2.5 11.2H4.5M7.8 4.8H12.5M7.8 8H13.5M7.8 11.2H11" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
        </Svg>
      );
    case "ecdf":
      return (
        <Svg color={c}>
          <path d="M2.5 12.5H5.2V9.5H8V6.2H10.8V3.2H13.5" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "boxplot":
    case "interval":
    case "individual-value":
      return <CategoryMiniIcon category="Group Comparison" />;
    case "line-summary":
    case "time-series":
      return <CategoryMiniIcon category="Time Series" />;
    case "parallel-coords":
      return (
        <Svg color={c}>
          <path d="M3 2.5V13.5M8 2.5V13.5M13 2.5V13.5" stroke="currentColor" strokeWidth="1" opacity="0.45" />
          <path d="M3 5L8 10L13 4.5M3 10.5L8 4.5L13 11" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
    case "bar":
      return (
        <Svg color={c}>
          <rect x="2.5" y="7" width="2.8" height="6.5" rx="0.5" fill="currentColor" fillOpacity="0.45" stroke="currentColor" strokeWidth="1" />
          <rect x="6.6" y="3" width="2.8" height="10.5" rx="0.5" fill="currentColor" fillOpacity="0.7" stroke="currentColor" strokeWidth="1" />
          <rect x="10.7" y="5.5" width="2.8" height="8" rx="0.5" fill="currentColor" fillOpacity="0.35" stroke="currentColor" strokeWidth="1" />
        </Svg>
      );
    case "pie":
      return (
        <Svg color={c}>
          <circle cx="8" cy="8" r="5.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="1.2" />
          <path d="M8 8V2.5M8 8L12.8 10.8" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </Svg>
      );
    case "area-graph":
      return (
        <Svg color={c}>
          <path d="M2.5 13V8.5L6 5.5L9.5 7.5L13.5 3.5V13H2.5Z" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
        </Svg>
      );
    case "contour-plot":
    case "scatter-3d":
    case "surface-3d":
      return <CategoryMiniIcon category="3D & Surface" />;

    default:
      return <CategoryMiniIcon category={category ?? "Basic Statistics"} />;
  }
};
