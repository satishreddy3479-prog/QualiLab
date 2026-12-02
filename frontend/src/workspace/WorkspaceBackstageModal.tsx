import React, { useMemo, useState } from "react";
import { FileSpreadsheet, FolderKanban, GitBranch, Search, Sparkles, Workflow } from "lucide-react";
import {
  DiagramMeta,
  FormTemplateSchema,
  RoadmapMeta,
  WorkspaceCustomTemplate,
} from "./types";

interface WorkspaceBackstageModalProps {
  roadmaps: RoadmapMeta[];
  diagrams: DiagramMeta[];
  forms: FormTemplateSchema[];
  customTemplates: WorkspaceCustomTemplate[];
  onClose: () => void;
  onAddDiagram: (diagram: DiagramMeta) => void;
  onAddForm: (schema: FormTemplateSchema) => void;
  onAddMonteCarlo: () => void;
  onLaunchCustomTemplate: (tpl: WorkspaceCustomTemplate) => void;
  onStartNewProject: (roadmapId: string, toolsOnly: boolean) => void;
}

export const WorkspaceBackstageModal: React.FC<WorkspaceBackstageModalProps> = ({
  roadmaps,
  diagrams,
  forms,
  customTemplates,
  onClose,
  onAddDiagram,
  onAddForm,
  onAddMonteCarlo,
  onLaunchCustomTemplate,
  onStartNewProject,
}) => {
  const [query, setQuery] = useState("");
  const [catFilter, setCatFilter] = useState("All");

  const categories = useMemo(() => {
    const set = new Set<string>(["All", "Pinned"]);
    diagrams.forEach((d) => set.add(d.category));
    forms.forEach((f) => set.add(f.category));
    if (customTemplates.length > 0) set.add("My Saved Templates");
    return Array.from(set);
  }, [customTemplates.length, diagrams, forms]);

  const q = query.trim().toLowerCase();

  const filteredDiagrams = useMemo(
    () =>
      diagrams.filter((d) => {
        if (catFilter === "Pinned" && !d.pinned) return false;
        if (catFilter !== "All" && catFilter !== "Pinned" && d.category !== catFilter) return false;
        if (!q) return true;
        return d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q);
      }),
    [catFilter, diagrams, q]
  );

  const filteredForms = useMemo(
    () =>
      forms.filter((f) => {
        if (catFilter === "Pinned" && !f.pinned) return false;
        if (catFilter !== "All" && catFilter !== "Pinned" && f.category !== catFilter) return false;
        if (!q) return true;
        return f.name.toLowerCase().includes(q) || f.description.toLowerCase().includes(q) || f.category.toLowerCase().includes(q);
      }),
    [catFilter, forms, q]
  );

  const showMc =
    (catFilter === "All" || catFilter === "Pinned") &&
    (!q || "monte carlo simulation optimization sensitivity".includes(q));

  return (
    <div className="modal-backdrop floating-tool-backdrop" onClick={onClose}>
      <div className="mt-dialog ws-new-modal" onClick={(e) => e.stopPropagation()}>
        <div className="mt-dialog-header">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Sparkles size={15} />
            <span>New — Workspace Tools &amp; Project Templates ({diagrams.length + forms.length + 1} Tools · {roadmaps.length} Roadmaps)</span>
          </div>
          <button type="button" className="btn-secondary" style={{ padding: "2px 8px" }} onClick={onClose}>✕</button>
        </div>

        <div className="ws-new-search-bar">
          <Search size={15} />
          <input
            autoFocus
            placeholder="Search for Tools, RCA (Fishbone, Why-Why, 5W1H), A3, PDCA, SWOT, Control Plan, FMEA, Monte Carlo..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button type="button" className="ws-btn-soft" onClick={() => onStartNewProject("tools_only", true)}>
            Create a Tools-Only Project
          </button>
        </div>

        <div className="ws-new-body">
          {/* Left: Tools Catalog */}
          <div className="ws-new-tools-col">
            <div className="ws-cat-pills">
              {categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={catFilter === c ? "active" : ""}
                  onClick={() => setCatFilter(c)}
                >
                  {c}
                </button>
              ))}
            </div>

            <div className="ws-tools-grid">
              {showMc && (
                <button
                  type="button"
                  className="ws-tool-tile mc"
                  onClick={() => {
                    onAddMonteCarlo();
                    onClose();
                  }}
                >
                  <div className="ws-tile-icon mc"><GitBranch size={18} /></div>
                  <div className="ws-tile-name">Monte Carlo Simulation</div>
                  <div className="ws-tile-cat">Simulation, Optimize &amp; Sensitivity</div>
                </button>
              )}

              {catFilter === "My Saved Templates" &&
                customTemplates.map((ct) => (
                  <button
                    key={ct.id}
                    type="button"
                    className="ws-tool-tile"
                    onClick={() => {
                      onLaunchCustomTemplate(ct);
                      onClose();
                    }}
                  >
                    <div className="ws-tile-icon form"><FileSpreadsheet size={18} /></div>
                    <div className="ws-tile-name">{ct.name}</div>
                    <div className="ws-tile-cat">Saved Custom Template</div>
                  </button>
                ))}

              {catFilter !== "My Saved Templates" &&
                filteredDiagrams.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    className="ws-tool-tile diag"
                    title={d.description}
                    onClick={() => {
                      onAddDiagram(d);
                      onClose();
                    }}
                  >
                    <div className="ws-tile-icon diag"><Workflow size={18} /></div>
                    <div className="ws-tile-name">{d.name}</div>
                    <div className="ws-tile-cat">{d.category}</div>
                  </button>
                ))}

              {catFilter !== "My Saved Templates" &&
                filteredForms.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className="ws-tool-tile form"
                    title={f.description}
                    onClick={() => {
                      onAddForm(f);
                      onClose();
                    }}
                  >
                    <div className="ws-tile-icon form"><FileSpreadsheet size={18} /></div>
                    <div className="ws-tile-name">{f.name}</div>
                    <div className="ws-tile-cat">{f.extensionBadge || f.category}</div>
                  </button>
                ))}
            </div>
          </div>

          {/* Right: Project Roadmaps */}
          <aside className="ws-new-projects-col">
            <div className="ws-proj-hdr"><FolderKanban size={15} /> Start a Structured Project</div>
            <div className="ws-proj-list">
              {roadmaps.map((rm) => (
                <button
                  key={rm.id}
                  type="button"
                  className="ws-proj-card"
                  onClick={() => onStartNewProject(rm.id, false)}
                >
                  <strong>{rm.name}</strong>
                  <span>{rm.description}</span>
                </button>
              ))}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
