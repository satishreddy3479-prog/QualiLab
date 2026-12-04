import { CanvasConnector, CanvasShape, DiagramDoc } from "../types";

export type BrainViewMode = "fishbone" | "mind_map" | "idea_map" | "ct_tree" | "right_tree" | "left_tree";
export type BrainDensity = "comfortable" | "default" | "compact";

export interface FishboneRibGeom {
  catId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  top: boolean;
}

export interface FishboneTwigGeom {
  id: string;
  level: 1 | 2 | 3;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface FishboneGeometry {
  tailX: number;
  headX: number;
  spineY: number;
  ribs: FishboneRibGeom[];
  twigs: FishboneTwigGeom[];
}

const SLANT_RATIO = 0.56;

function collectSubtreeMetrics(
  nodeId: string,
  childrenByParent: Map<string, CanvasShape[]>
): { count: number; maxDepth: number } {
  const kids = childrenByParent.get(nodeId) || [];
  if (kids.length === 0) return { count: 0, maxDepth: 0 };
  let count = 0;
  let maxDepth = 1;
  for (const k of kids) {
    const sub = collectSubtreeMetrics(k.id, childrenByParent);
    count += 1 + sub.count;
    maxDepth = Math.max(maxDepth, 1 + sub.maxDepth);
  }
  return { count, maxDepth };
}

/**
 * Filter visible hierarchy nodes respecting collapsed parents and max depth level.
 */
export function computeVisibleBrainIds(doc: DiagramDoc): {
  visibleIds: Set<string>;
  childCountById: Map<string, number>;
} {
  const shapes = doc.shapes;
  const maxLvl = doc.brainMaxLevel && doc.brainMaxLevel >= 1 ? doc.brainMaxLevel : 99;
  const root = shapes.find((s) => s.shapeType === "brain_root") || shapes[0];
  const byParent = new Map<string, CanvasShape[]>();
  const childCountById = new Map<string, number>();

  for (const s of shapes) {
    if (s.shapeType === "brain_root") continue;
    const pid =
      s.parentId ||
      (s.shapeType === "brain_category" ? root?.id : shapes.find((c) => c.shapeType === "brain_category")?.id || root?.id);
    if (!pid) continue;
    const arr = byParent.get(pid) || [];
    arr.push(s);
    byParent.set(pid, arr);
    childCountById.set(pid, arr.length);
  }

  const visibleIds = new Set<string>();
  const walk = (node: CanvasShape, level: number) => {
    if (level > maxLvl) return;
    visibleIds.add(node.id);
    if (node.collapsed) return;
    for (const ch of byParent.get(node.id) || []) {
      walk(ch, level + 1);
    }
  };

  if (root) {
    walk(root, 0);
  }
  for (const s of shapes) {
    if (!s.parentId && s.shapeType === "brain_category" && !visibleIds.has(s.id)) {
      walk(s, 1);
    }
  }
  return { visibleIds, childCountById };
}

/**
 * Deterministically lay out an Ishikawa Fishbone diagram cleanly with unlimited
 * nested sub-causes (Level 1 horizontal green arrows + Level 2/3+ slanted sub-twigs).
 * Returns updated DiagramDoc (preserving user text/styles/RCA/comments/shapeData)
 * plus exact SVG skeleton coordinates (spine, diagonal category ribs, cause twigs).
 */
export function computeFishboneLayout(doc: DiagramDoc): {
  doc: DiagramDoc;
  geometry: FishboneGeometry;
  visibleIds: Set<string>;
  childCountById: Map<string, number>;
} {
  const shapes = doc.shapes;
  const { visibleIds, childCountById } = computeVisibleBrainIds(doc);
  const densityScale = doc.brainDensity === "comfortable" ? 1.24 : doc.brainDensity === "compact" ? 0.82 : 1.0;
  const head = shapes.find((s) => s.shapeType === "brain_root") || shapes[0];
  if (!head) {
    return {
      doc,
      geometry: { tailX: 70, headX: 920, spineY: 290, ribs: [], twigs: [] },
      visibleIds,
      childCountById,
    };
  }

  const categories = shapes.filter((s) => s.shapeType === "brain_category" && visibleIds.has(s.id));
  const causes = shapes.filter((s) => (s.shapeType === "brain_cause" || s.shapeType === "brain_node") && visibleIds.has(s.id));

  const childrenByParent = new Map<string, CanvasShape[]>();
  for (const c of causes) {
    const pid = c.parentId || categories[0]?.id || head.id;
    const list = childrenByParent.get(pid) || [];
    list.push(c);
    childrenByParent.set(pid, list);
  }

  // Partition categories evenly alternating Top / Bottom (respecting explicit side if stored)
  const topCats: CanvasShape[] = [];
  const botCats: CanvasShape[] = [];
  categories.forEach((cat, i) => {
    const explicit = cat.extra?.side;
    const isTop = explicit === "top" ? true : explicit === "bottom" ? false : i % 2 === 0;
    if (isTop) topCats.push(cat);
    else botCats.push(cat);
  });

  // Compute required vertical reach (ribHeight) & horizontal span per category
  const catReqHeight = new Map<string, number>();
  const catReqWidth = new Map<string, number>();

  for (const cat of categories) {
    const l1List = childrenByParent.get(cat.id) || [];
    let totalH = Math.round(54 * densityScale);
    let maxW = Math.round(195 * densityScale);
    for (const l1 of l1List) {
      const sub = collectSubtreeMetrics(l1.id, childrenByParent);
      const l2Count = (childrenByParent.get(l1.id) || []).length;
      const l3Plus = Math.max(0, sub.count - l2Count);
      const l1W = Number(l1.extra?.customWidth) || Math.max(122, Math.min(176, l1.text.length * 7.2 + 24));
      const l1H = Number(l1.extra?.customHeight) || 28;
      // Reserve extra vertical room when L1 owns nested L2/L3 sub-causes or custom height
      const rowH = Math.round(((sub.count > 0 ? 58 + Math.min(sub.maxDepth, 4) * 26 + Math.min(l2Count, 6) * 22 : 46) + Math.max(0, l1H - 28)) * densityScale);
      totalH += rowH;
      const rowW = Math.round((195 + Math.max(0, l1W - 140) + l2Count * 84 + l3Plus * 42) * densityScale);
      maxW = Math.max(maxW, rowW);
    }
    catReqHeight.set(cat.id, Math.max(Math.round(190 * densityScale), totalH));
    catReqWidth.set(cat.id, maxW);
  }

  const maxTopH = Math.max(Math.round(210 * densityScale), ...topCats.map((c) => catReqHeight.get(c.id) || 210));
  const spineY = Math.round(76 + maxTopH);

  // Determine column centers along spine from left to right
  const colCount = Math.max(1, topCats.length, botCats.length);
  const colWidths: number[] = [];
  for (let c = 0; c < colCount; c++) {
    const tc = topCats[c];
    const bc = botCats[c];
    const tw = tc ? (catReqWidth.get(tc.id) || 210) + (catReqHeight.get(tc.id) || 220) * 0.28 : 220;
    const bw = bc ? (catReqWidth.get(bc.id) || 210) + (catReqHeight.get(bc.id) || 220) * 0.28 : 220;
    colWidths.push(Math.max(Math.round(230 * densityScale), Math.round(Math.max(tw, bw))));
  }

  let cursorX = 140;
  const footXByCatId = new Map<string, number>();
  for (let c = 0; c < colCount; c++) {
    cursorX += colWidths[c];
    if (topCats[c]) footXByCatId.set(topCats[c].id, cursorX);
    if (botCats[c]) footXByCatId.set(botCats[c].id, cursorX - Math.min(36, Math.round(colWidths[c] * 0.12)));
  }

  const tailX = 88;
  const maxFootX = Math.max(cursorX, 420);
  const headBoxX = Math.round(maxFootX + 108);
  const headX = headBoxX;

  const updatedById = new Map<string, CanvasShape>();
  const headW = Math.max(80, Number(head.extra?.customWidth) || head.width || 190);
  const headH = Math.max(44, Number(head.extra?.customHeight) || head.height || 76);
  updatedById.set(head.id, {
    ...head,
    x: headBoxX + 18,
    y: Math.round(spineY - headH / 2),
    width: headW,
    height: headH,
  });

  const ribs: FishboneRibGeom[] = [];
  const twigs: FishboneTwigGeom[] = [];

  const placeCategoryGroup = (cat: CanvasShape, isTop: boolean) => {
    const ribH = catReqHeight.get(cat.id) || 220;
    const dxRib = Math.round(ribH * SLANT_RATIO);
    const footX = footXByCatId.get(cat.id) || 380;
    const tipX = footX - dxRib;
    const tipY = isTop ? spineY - ribH : spineY + ribH;

    const catW = Math.max(72, Number(cat.extra?.customWidth) || Math.max(134, Math.min(180, cat.text.length * 8.5 + 32)));
    const catH = Math.max(28, Number(cat.extra?.customHeight) || 38);
    updatedById.set(cat.id, {
      ...cat,
      x: Math.round(tipX - catW / 2),
      y: isTop ? Math.round(tipY - catH - 6) : Math.round(tipY + 6),
      width: catW,
      height: catH,
      extra: { ...(cat.extra || {}), side: isTop ? "top" : "bottom" },
    });

    ribs.push({
      catId: cat.id,
      x1: tipX,
      y1: tipY,
      x2: footX,
      y2: spineY,
      top: isTop,
    });

    // Helper: X position directly on this slanted rib at vertical position Y
    const ribXAtY = (y: number) => {
      const denom = spineY - tipY;
      const t = denom === 0 ? 0.5 : (y - tipY) / denom;
      return tipX + (footX - tipX) * t;
    };

    const l1List = childrenByParent.get(cat.id) || [];
    if (l1List.length === 0) return;

    // Distribute L1 horizontal twigs vertically along 14%..88% of rib height
    const weights = l1List.map((l1) => {
      const sub = collectSubtreeMetrics(l1.id, childrenByParent);
      return 1 + sub.count * 0.72;
    });
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    const startFrac = 0.16;
    const endFrac = 0.87;
    let accW = 0;

    l1List.forEach((l1, idx) => {
      const centerW = accW + weights[idx] * 0.5;
      accW += weights[idx];
      const frac = startFrac + (centerW / totalWeight) * (endFrac - startFrac);
      const twigY = Math.round(tipY + (spineY - tipY) * frac);
      const ribHitX = Math.round(ribXAtY(twigY));

      const l2List = childrenByParent.get(l1.id) || [];
      const sub = collectSubtreeMetrics(l1.id, childrenByParent);
      const l3Plus = Math.max(0, sub.count - l2List.length);
      const l1W = Math.max(64, Number(l1.extra?.customWidth) || Math.max(122, Math.min(176, l1.text.length * 7.2 + 24)));
      const l1H = Math.max(24, Number(l1.extra?.customHeight) || 28);
      // Extra horizontal runway along the L1 twig when nested sub-causes exist
      const extraRunway = l2List.length > 0 ? 48 + l2List.length * 76 + l3Plus * 34 : 44;
      const boxX = Math.round(ribHitX - extraRunway - l1W);

      updatedById.set(l1.id, {
        ...l1,
        x: boxX,
        y: Math.round(twigY - l1H / 2),
        width: l1W,
        height: l1H,
        extra: { ...(l1.extra || {}), level: 1, side: isTop ? "top" : "bottom" },
      });

      const twigStartX = boxX + l1W + 4;
      twigs.push({
        id: `tw1-${l1.id}`,
        level: 1,
        x1: twigStartX,
        y1: twigY,
        x2: ribHitX,
        y2: twigY,
      });

      // Place Level-2/3+ nested sub-causes diagonally pointing onto parent twig without crossing rib
      const placeNested = (
        parentAnchorStartX: number,
        parentAnchorEndX: number,
        parentY: number,
        children: CanvasShape[],
        level: 2 | 3,
        outwardDir?: -1 | 1
      ) => {
        children.forEach((child, cIdx) => {
          const rightPad = level === 2 ? 28 : 14;
          const leftPad = level === 2 ? 14 : 8;
          const span = Math.max(44, parentAnchorEndX - rightPad - (parentAnchorStartX + leftPad));
          const hitX = Math.round(
            parentAnchorEndX - rightPad - ((cIdx + 0.5) / children.length) * span
          );
          const dirUp: -1 | 1 =
            level === 2 ? (cIdx % 2 === 0 ? -1 : 1) : outwardDir ?? (isTop ? -1 : 1);
          const offsetY = level === 2 ? 30 : 28;
          const childY = Math.round(parentY + dirUp * offsetY);
          const childW = Math.max(60, Number(child.extra?.customWidth) || Math.max(108, Math.min(156, child.text.length * 6.8 + 20)));
          const childH = Math.max(22, Number(child.extra?.customHeight) || 24);
          const desiredCenterX = hitX + (level === 2 ? -6 : -14);
          const ribLimitX = ribXAtY(childY) - 12;
          let childX = Math.round(desiredCenterX - childW / 2);
          if (childX + childW > ribLimitX) {
            childX = Math.round(ribLimitX - childW);
          }
          const childCenterX = childX + childW / 2;

          updatedById.set(child.id, {
            ...child,
            x: childX,
            y: Math.round(childY - childH / 2),
            width: childW,
            height: childH,
            extra: { ...(child.extra || {}), level, side: isTop ? "top" : "bottom" },
          });

          const lineStartY = dirUp < 0 ? childY + childH / 2 : childY - childH / 2;
          twigs.push({
            id: `tw${level}-${child.id}`,
            level,
            x1: Math.round(childCenterX),
            y1: lineStartY,
            x2: hitX,
            y2: parentY,
          });

          const grandKids = childrenByParent.get(child.id) || [];
          if (grandKids.length > 0) {
            placeNested(childX - 18, childX + childW - 6, childY, grandKids, 3, dirUp);
          }
        });
      };

      if (l2List.length > 0) {
        placeNested(twigStartX, ribHitX, twigY, l2List, 2);
      }
    });
  };

  topCats.forEach((c) => placeCategoryGroup(c, true));
  botCats.forEach((c) => placeCategoryGroup(c, false));

  // Normalize minX so everything fits nicely inside positive coordinates (tailX >= 70)
  let minNodeX = tailX - 42;
  for (const sh of updatedById.values()) {
    minNodeX = Math.min(minNodeX, sh.x - 24);
  }
  const shiftX = minNodeX < 36 ? Math.round(36 - minNodeX) : 0;

  const finalShapes = shapes.map((s) => {
    const next = updatedById.get(s.id) || s;
    return shiftX ? { ...next, x: next.x + shiftX } : next;
  });

  return {
    doc: {
      ...doc,
      shapes: finalShapes,
      // Fishbone skeleton renders exact bone geometry cleanly via FishboneSvgLayer
      connectors: [],
    },
    geometry: {
      tailX: tailX + shiftX,
      headX: headX + shiftX,
      spineY,
      ribs: ribs.map((r) => ({ ...r, x1: r.x1 + shiftX, x2: r.x2 + shiftX })),
      twigs: twigs.map((t) => ({ ...t, x1: t.x1 + shiftX, x2: t.x2 + shiftX })),
    },
    visibleIds,
    childCountById,
  };
}

/**
 * Deterministic 6-way Brainstorm View Switcher (Fishbone, Mind Map, Idea Map, CT Tree, Right Tree, Left Tree).
 * Preserves every user node & parentId while recomputing non-overlapping geometry & edges.
 */
export function transformBrainstormView(doc: DiagramDoc, targetView: BrainViewMode): DiagramDoc {
  const withView: DiagramDoc = { ...doc, brainView: targetView };
  if (targetView === "fishbone") {
    return computeFishboneLayout(withView).doc;
  }

  const shapes = withView.shapes.map((s) => ({ ...s }));
  const root = shapes.find((s) => s.shapeType === "brain_root") || shapes[0];
  if (!root) return withView;

  const density = withView.brainDensity === "comfortable" ? 1.25 : withView.brainDensity === "compact" ? 0.8 : 1.0;
  const byParent = new Map<string, CanvasShape[]>();
  const firstCat = shapes.find((s) => s.shapeType === "brain_category");
  for (const s of shapes) {
    if (s.id === root.id) continue;
    const pid = s.parentId || (s.shapeType === "brain_category" ? root.id : firstCat?.id || root.id);
    if (!s.parentId) s.parentId = pid;
    const arr = byParent.get(pid) || [];
    arr.push(s);
    byParent.set(pid, arr);
  }

  const leafWeight = (id: string): number => {
    const kids = byParent.get(id) || [];
    if (kids.length === 0) return 1;
    return kids.reduce((a, k) => a + leafWeight(k.id), 0);
  };

  const posMap = new Map<string, { x: number; y: number }>();
  const connectors: CanvasConnector[] = [];
  const gapX = Math.round(235 * density);
  const gapY = Math.round(62 * density);

  const placeHorizontalSubtree = (node: CanvasShape, dir: 1 | -1, depth: number, yCenter: number) => {
    const w = node.width || 150;
    const h = node.height || 44;
    const cx = targetView === "idea_map" || targetView === "mind_map" ? 540 : targetView === "left_tree" ? 880 : 110;
    const x = Math.round(cx + dir * depth * gapX - w / 2);
    posMap.set(node.id, { x, y: Math.round(yCenter - h / 2) });

    const kids = byParent.get(node.id) || [];
    if (kids.length === 0) return;
    const totalW = kids.reduce((a, k) => a + leafWeight(k.id), 0);
    let cursor = yCenter - ((totalW - 1) * gapY) / 2;
    for (const k of kids) {
      const kw = leafWeight(k.id);
      const ky = cursor + ((kw - 1) * gapY) / 2;
      placeHorizontalSubtree(k, dir, depth + 1, ky);
      connectors.push({
        id: `br-${node.id}-${k.id}`,
        fromShapeId: node.id,
        toShapeId: k.id,
        fromPort: dir > 0 ? "E" : "W",
        toPort: dir > 0 ? "W" : "E",
        routing: targetView === "mind_map" ? "curve" : "elbow",
        lineStyle: "solid",
        arrowEnd: "none",
      });
      cursor += kw * gapY;
    }
  };

  if (targetView === "right_tree" || targetView === "left_tree") {
    const total = Math.max(1, leafWeight(root.id));
    placeHorizontalSubtree(root, targetView === "left_tree" ? -1 : 1, 0, Math.max(260, (total * gapY) / 2 + 40));
  } else if (targetView === "idea_map" || targetView === "mind_map") {
    const rw = root.width || 180;
    const rh = root.height || 64;
    const topKids = byParent.get(root.id) || [];
    const mid = Math.ceil(topKids.length / 2);
    const rightKids = topKids.slice(0, mid);
    const leftKids = topKids.slice(mid);
    const maxSide = Math.max(
      1,
      rightKids.reduce((a, k) => a + leafWeight(k.id), 0),
      leftKids.reduce((a, k) => a + leafWeight(k.id), 0)
    );
    const rootCy = Math.max(270, (maxSide * gapY) / 2 + 50);
    posMap.set(root.id, { x: Math.round(540 - rw / 2), y: Math.round(rootCy - rh / 2) });

    const placeSide = (list: CanvasShape[], dir: 1 | -1) => {
      const tot = list.reduce((a, k) => a + leafWeight(k.id), 0) || 1;
      let cur = rootCy - ((tot - 1) * gapY) / 2;
      for (const k of list) {
        const kw = leafWeight(k.id);
        const ky = cur + ((kw - 1) * gapY) / 2;
        placeHorizontalSubtree(k, dir, 1, ky);
        connectors.push({
          id: `br-${root.id}-${k.id}`,
          fromShapeId: root.id,
          toShapeId: k.id,
          fromPort: dir > 0 ? "E" : "W",
          toPort: dir > 0 ? "W" : "E",
          routing: targetView === "mind_map" ? "curve" : "elbow",
          lineStyle: "solid",
          arrowEnd: "none",
        });
        cur += kw * gapY;
      }
    };
    placeSide(rightKids, 1);
    placeSide(leftKids, -1);
  } else {
    // ct_tree (Top-down vertical tree)
    const gapCol = Math.round(195 * density);
    const gapRow = Math.round(115 * density);
    const placeVertical = (node: CanvasShape, depth: number, xCenter: number) => {
      const w = node.width || 155;
      posMap.set(node.id, { x: Math.round(xCenter - w / 2), y: 64 + depth * gapRow });
      const kids = byParent.get(node.id) || [];
      if (kids.length === 0) return;
      const total = kids.reduce((a, k) => a + leafWeight(k.id), 0);
      let cur = xCenter - ((total - 1) * gapCol) / 2;
      for (const k of kids) {
        const kw = leafWeight(k.id);
        const kx = cur + ((kw - 1) * gapCol) / 2;
        placeVertical(k, depth + 1, kx);
        connectors.push({
          id: `br-${node.id}-${k.id}`,
          fromShapeId: node.id,
          toShapeId: k.id,
          fromPort: "S",
          toPort: "N",
          routing: "elbow",
          lineStyle: "solid",
          arrowEnd: "none",
        });
        cur += kw * gapCol;
      }
    };
    const tot = Math.max(1, leafWeight(root.id));
    placeVertical(root, 0, Math.max(460, (tot * gapCol) / 2 + 40));
  }

  let minX = Infinity;
  for (const p of posMap.values()) minX = Math.min(minX, p.x);
  const shiftX = minX < 48 ? Math.round(48 - minX) : 0;

  return {
    ...withView,
    shapes: shapes.map((s) => {
      const p = posMap.get(s.id);
      return p ? { ...s, x: p.x + shiftX, y: p.y } : s;
    }),
    connectors,
  };
}
