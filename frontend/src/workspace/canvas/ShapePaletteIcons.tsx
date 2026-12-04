import React from "react";
import { CanvasShapeKind } from "../types";

export const ShapeMiniIcon: React.FC<{ kind: CanvasShapeKind }> = ({ kind }) => {
  const s = "currentColor";
  switch (kind) {
    case "terminator":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <rect x="2" y="3" width="32" height="16" rx="8" fill="rgba(99,102,241,0.16)" stroke="#6366F1" strokeWidth="1.6" />
        </svg>
      );
    case "process":
    case "vsm_workcell":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <rect x="3" y="3" width="30" height="16" rx="3" fill="rgba(14,165,233,0.14)" stroke="#0284C7" strokeWidth="1.6" />
        </svg>
      );
    case "decision":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <polygon points="18,2 34,12 18,22 2,12" fill="rgba(245,158,11,0.18)" stroke="#D97706" strokeWidth="1.6" />
        </svg>
      );
    case "subprocess":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <rect x="3" y="3" width="30" height="16" rx="2" fill="rgba(99,102,241,0.12)" stroke={s} strokeWidth="1.4" />
          <line x1="8" y1="3" x2="8" y2="19" stroke={s} strokeWidth="1.3" />
          <line x1="28" y1="3" x2="28" y2="19" stroke={s} strokeWidth="1.3" />
        </svg>
      );
    case "document":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <path d="M3,3 H33 V18 Q25,22 18,17 T3,17 Z" fill="rgba(148,163,184,0.16)" stroke={s} strokeWidth="1.4" />
        </svg>
      );
    case "multi_document":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <rect x="7" y="2" width="26" height="14" rx="1.5" fill="rgba(148,163,184,0.12)" stroke={s} strokeWidth="1.2" />
          <path d="M3,6 H29 V19 Q22,23 16,18 T3,18 Z" fill="rgba(148,163,184,0.20)" stroke={s} strokeWidth="1.4" />
        </svg>
      );
    case "data_io":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <polygon points="9,3 33,3 27,19 3,19" fill="rgba(16,185,129,0.14)" stroke="#059669" strokeWidth="1.5" />
        </svg>
      );
    case "manual_op":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <polygon points="3,3 33,3 28,19 8,19" fill="rgba(244,63,94,0.12)" stroke="#E11D48" strokeWidth="1.4" />
        </svg>
      );
    case "manual_input":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <polygon points="3,8 33,3 33,19 3,19" fill="rgba(148,163,184,0.15)" stroke={s} strokeWidth="1.4" />
        </svg>
      );
    case "delay":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <path d="M4,3 H22 A8,8 0 0,1 22,19 H4 Z" fill="rgba(245,158,11,0.14)" stroke="#D97706" strokeWidth="1.4" />
        </svg>
      );
    case "database":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <path d="M7,7 A11,4 0 0,1 29,7 V17 A11,4 0 0,1 7,17 Z" fill="rgba(56,189,248,0.15)" stroke="#0284C7" strokeWidth="1.4" />
          <ellipse cx="18" cy="7" rx="11" ry="4" fill="rgba(56,189,248,0.22)" stroke="#0284C7" strokeWidth="1.4" />
        </svg>
      );
    case "stored_data":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <path d="M9,3 H32 Q26,11 32,19 H9 Q3,11 9,3 Z" fill="rgba(148,163,184,0.15)" stroke={s} strokeWidth="1.4" />
        </svg>
      );
    case "internal_storage":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <rect x="4" y="3" width="28" height="16" fill="rgba(148,163,184,0.15)" stroke={s} strokeWidth="1.4" />
          <line x1="10" y1="3" x2="10" y2="19" stroke={s} strokeWidth="1.2" />
          <line x1="4" y1="9" x2="32" y2="9" stroke={s} strokeWidth="1.2" />
        </svg>
      );
    case "preparation":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <polygon points="10,3 26,3 33,11 26,19 10,19 3,11" fill="rgba(168,85,247,0.14)" stroke="#9333EA" strokeWidth="1.4" />
        </svg>
      );
    case "inspection":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <rect x="9" y="2" width="18" height="18" rx="2" fill="rgba(16,185,129,0.14)" stroke="#059669" strokeWidth="1.5" />
        </svg>
      );
    case "transport":
    case "vsm_truck":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <polygon points="3,7 22,7 22,3 33,11 22,19 22,15 3,15" fill="rgba(14,165,233,0.16)" stroke="#0284C7" strokeWidth="1.4" />
        </svg>
      );
    case "storage":
    case "vsm_signal_kanban":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <polygon points="6,3 30,3 18,20" fill="rgba(234,88,12,0.16)" stroke="#EA580C" strokeWidth="1.5" />
        </svg>
      );
    case "off_page":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <polygon points="6,2 30,2 30,14 18,22 6,14" fill="rgba(148,163,184,0.16)" stroke={s} strokeWidth="1.4" />
        </svg>
      );
    case "connector_circle":
    case "vsm_pull_ball":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <circle cx="18" cy="11" r="8" fill="rgba(16,185,129,0.16)" stroke="#059669" strokeWidth="1.5" />
        </svg>
      );
    case "callout":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <path d="M3,3 H33 V15 H14 L8,20 L10,15 H3 Z" fill="rgba(234,179,8,0.18)" stroke="#CA8A04" strokeWidth="1.4" />
        </svg>
      );
    case "vsm_process":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <rect x="3" y="2" width="30" height="20" rx="2" fill="rgba(15,118,110,0.14)" stroke="#0F766E" strokeWidth="1.4" />
          <line x1="3" y1="8" x2="33" y2="8" stroke="#0F766E" strokeWidth="1.2" />
          <line x1="3" y1="15" x2="33" y2="15" stroke="#0F766E" strokeWidth="0.9" strokeOpacity="0.5" />
        </svg>
      );
    case "vsm_inventory":
    case "vsm_safety_stock":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <polygon points="18,3 31,21 5,21" fill="rgba(245,158,11,0.18)" stroke="#D97706" strokeWidth="1.5" />
          <text x="18" y="18" textAnchor="middle" fontSize="9" fontWeight="700" fill="#B45309">I</text>
        </svg>
      );
    case "vsm_customer":
    case "vsm_supplier":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <path d="M3,9 L11,3 V9 L19,3 V9 L27,3 V9 L33,5 V21 H3 Z" fill="rgba(37,99,235,0.16)" stroke="#2563EB" strokeWidth="1.4" />
        </svg>
      );
    case "vsm_supermarket":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <rect x="6" y="3" width="24" height="18" fill="rgba(5,150,105,0.14)" stroke="#059669" strokeWidth="1.4" />
          <line x1="18" y1="3" x2="18" y2="21" stroke="#059669" strokeWidth="1.2" />
          <line x1="6" y1="9" x2="30" y2="9" stroke="#059669" strokeWidth="1.2" />
          <line x1="6" y1="15" x2="30" y2="15" stroke="#059669" strokeWidth="1.2" />
        </svg>
      );
    case "vsm_kaizen_burst":
      return (
        <svg viewBox="0 0 36 24" width={30} height={20}>
          <polygon points="2,12 9,7 8,2 16,6 22,2 25,7 34,5 29,12 34,18 25,17 22,22 15,17 8,21 9,15" fill="#FEF08A" stroke="#DC2626" strokeWidth="1.3" />
        </svg>
      );
    case "vsm_prod_control":
    case "vsm_kanban_post":
    case "vsm_prod_kanban":
    case "vsm_withdraw_kanban":
    case "vsm_fifo":
    case "vsm_go_see":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <rect x="3" y="4" width="30" height="14" rx="2.5" fill="rgba(37,99,235,0.15)" stroke="#2563EB" strokeWidth="1.4" />
          <line x1="3" y1="9" x2="33" y2="9" stroke="#2563EB" strokeWidth="1" />
        </svg>
      );
    case "brain_root":
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <rect x="2" y="3" width="32" height="16" rx="6" fill="rgba(79,70,229,0.18)" stroke="#4F46E5" strokeWidth="1.6" />
        </svg>
      );
    case "geo_triangle":
    case "fta_transfer":
      return <svg viewBox="0 0 36 22" width={30} height={19}><polygon points="18,2 32,20 4,20" fill="rgba(99,102,241,0.14)" stroke={s} strokeWidth="1.4" /></svg>;
    case "geo_hexagon":
      return <svg viewBox="0 0 36 22" width={30} height={19}><polygon points="10,3 26,3 33,11 26,19 10,19 3,11" fill="rgba(14,165,233,0.14)" stroke="#0284C7" strokeWidth="1.4" /></svg>;
    case "geo_star":
      return <svg viewBox="0 0 36 22" width={30} height={19}><polygon points="18,2 21,8 28,8 22,13 24,20 18,16 12,20 14,13 8,8 15,8" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1.3" /></svg>;
    case "fta_and":
      return <svg viewBox="0 0 36 22" width={30} height={19}><path d="M8,20 V11 A10,9 0 0,1 28,11 V20 Z" fill="rgba(79,70,229,0.16)" stroke="#4F46E5" strokeWidth="1.4" /></svg>;
    case "fta_or":
    case "fta_xor":
      return <svg viewBox="0 0 36 22" width={30} height={19}><path d="M8,20 Q8,6 18,2 Q28,6 28,20 Q18,15 8,20 Z" fill="rgba(217,119,6,0.16)" stroke="#D97706" strokeWidth="1.4" /></svg>;
    case "sticky_note":
      return <svg viewBox="0 0 36 22" width={30} height={19}><rect x="6" y="3" width="24" height="16" rx="2" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1.4" /></svg>;
    case "arr_right":
    case "arr_double":
      return <svg viewBox="0 0 36 22" width={30} height={19}><polygon points="4,8 22,8 22,4 32,11 22,18 22,14 4,14" fill="rgba(37,99,235,0.18)" stroke="#2563EB" strokeWidth="1.4" /></svg>;
    case "brain_category":
    case "brain_cause":
    case "brain_node":
    default:
      return (
        <svg viewBox="0 0 36 22" width={30} height={19}>
          <rect x="3" y="4" width="30" height="14" rx="4" fill="rgba(8,145,178,0.15)" stroke="#0891B2" strokeWidth="1.4" />
        </svg>
      );
  }
};
