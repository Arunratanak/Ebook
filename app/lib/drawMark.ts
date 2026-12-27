import type { Highlight } from "./notes";

type Box = { left: number; top: number; right: number; bottom: number };

/**
 * One box for each line of text in the range. Range.getClientRects() is not
 * enough, because it adds the whole box of every paragraph inside the range.
 */
export function getLineBoxes(range: Range): Box[] {
  const root = range.commonAncestorContainer;
  const nodes: Node[] = [];
  if (root.nodeType === Node.TEXT_NODE) {
    nodes.push(root);
  } else {
    const walker = root.ownerDocument!.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) if (range.intersectsNode(walker.currentNode)) nodes.push(walker.currentNode);
  }

  const lines: Box[] = [];
  for (const node of nodes) {
    if (!node.textContent?.trim()) continue;
    const part = root.ownerDocument!.createRange();
    part.selectNodeContents(node);
    if (node === range.startContainer) part.setStart(node, range.startOffset);
    if (node === range.endContainer) part.setEnd(node, range.endOffset);
    for (const { left, top, right, bottom } of part.getClientRects()) {
      if (right - left < 1) continue;
      const last = lines.at(-1);
      const height = bottom - top;
      // Italics and links split a line into pieces, which are joined again.
      const sameLine =
        last && Math.min(last.bottom, bottom) - Math.max(last.top, top) > height / 2 && Math.abs(left - last.right) < height;
      if (sameLine) {
        last.top = Math.min(last.top, top);
        last.right = Math.max(last.right, right);
        last.bottom = Math.max(last.bottom, bottom);
      } else {
        lines.push({ left, top, right, bottom });
      }
    }
  }
  return lines;
}

function createShape(tag: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

function drawLine({ left, top, right, bottom }: Box, { style, color }: Highlight): SVGElement {
  const width = right - left;
  const height = bottom - top;
  if (style === "underline") return createShape("rect", { x: left, y: bottom - 1, width, height: 2.5, fill: color });
  if (style === "outline") {
    return createShape("rect", {
      x: left - 4,
      y: top - 1,
      width: width + 8,
      height: height + 2,
      rx: height / 2,
      fill: "none",
      stroke: color,
      "stroke-width": 2,
    });
  }
  if (style === "squiggly") {
    const waves = Math.max(1, Math.round(width / 8));
    const step = width / waves / 2;
    const path = `M${left} ${bottom}${`q${step / 2} -4 ${step} 0q${step / 2} 4 ${step} 0`.repeat(waves)}`;
    return createShape("path", { d: path, fill: "none", stroke: color, "stroke-width": 2 });
  }
  return createShape("rect", { x: left, y: top, width, height, rx: 2, fill: color, opacity: 0.38 });
}

/** Marks a search result. */
export function drawSearchResult(rects: Iterable<DOMRect>): SVGElement {
  const group = createShape("g", { fill: "#ff9f43", opacity: 0.5 });
  for (const { left, top, width, height } of rects) {
    group.append(createShape("rect", { x: left, y: top, width, height, rx: 2 }));
  }
  return group;
}

/** Draws a highlight, with a dot at the end if it has a note. */
export function drawMark(range: Range, mark: Highlight): SVGElement {
  const group = createShape("g", {});
  const lines = getLineBoxes(range);
  group.append(...lines.map((line) => drawLine(line, mark)));
  const last = lines.at(-1);
  if (mark.note && last) group.append(createShape("circle", { cx: last.right + 3, cy: last.top + 2, r: 4, fill: mark.color }));
  return group;
}
