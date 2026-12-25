/**
 * Routes the links between boxes laid out in columns. Lines only travel in the gaps between
 * cards, and links that share a box and a kind share one trunk, so twenty imports of the same
 * part read as one tree instead of twenty lines.
 */
export interface Point { x: number; y: number }

export interface Box { id: string; column: number; row: number; x: number; y: number }

export interface Link { id: string; source: string; target: string; kind: string }

export interface Route { points: Point[]; label: Point }

export interface Grid {
  boxes: Box[];
  boxWidth: number;
  boxHeight: number;
  rowGap: number;
  /** Rows used by each column. */
  rows: number[];
}

const LANE = 14;

type Side = "left" | "right";

export function routeLinks(links: Link[], grid: Grid): Map<string, Route> {
  const { boxWidth, boxHeight, rowGap, rows } = grid;
  const boxOf = new Map(grid.boxes.map((box) => [box.id, box]));
  const columnX = rows.map((_, column) => grid.boxes.find((box) => box.column === column)!.x);
  const top = Math.min(...grid.boxes.map((box) => box.y));

  // Corridor c is the space to the right of column c. The first and last are open on one side.
  const corridor = (c: number) => {
    const left = c < 0 ? columnX[0] - 100 : columnX[c] + boxWidth;
    const right = c + 1 < rows.length ? columnX[c + 1] : columnX[c] + boxWidth + 100;
    return { left, right };
  };

  const drawn = links.flatMap((link) => {
    const from = boxOf.get(link.source);
    const to = boxOf.get(link.target);
    if (!from || !to || from === to) return [];
    const forward = to.column > from.column;
    const exit: Side = to.column < from.column ? "left" : "right";
    const entry: Side = forward ? "left" : "right";
    return [{
      link, from, to, exit, entry,
      first: exit === "right" ? from.column : from.column - 1,
      last: entry === "right" ? to.column : to.column - 1,
    }];
  });

  // Where each kind of line meets a card: leaving a little below the middle, arriving a little above.
  const ports = new Map<string, string[]>();
  const portKey = (box: Box, side: Side, way: "in" | "out") => `${box.id}|${side}|${way}`;
  const note = (key: string, kind: string) => {
    const kinds = ports.get(key) ?? [];
    if (!kinds.includes(kind)) ports.set(key, [...kinds, kind].sort());
  };
  for (const d of drawn) {
    note(portKey(d.from, d.exit, "out"), d.link.kind);
    note(portKey(d.to, d.entry, "in"), d.link.kind);
  }
  const portY = (box: Box, side: Side, way: "in" | "out", kind: string) => {
    const step = 12 + ports.get(portKey(box, side, way))!.indexOf(kind) * LANE;
    return box.y + boxHeight / 2 + (way === "out" ? step : -step);
  };

  // A trunk belongs to whichever end has more links of this kind in the corridor.
  const count = new Map<string, number>();
  const add = (key: string) => count.set(key, (count.get(key) ?? 0) + 1);
  for (const d of drawn) {
    add(`${d.first}|out|${d.from.id}|${d.link.kind}`);
    add(`${d.last}|in|${d.to.id}|${d.link.kind}`);
  }
  const trunks = new Map<number, string[]>();
  const join = (c: number, key: string) => {
    const keys = trunks.get(c) ?? [];
    if (!keys.includes(key)) trunks.set(c, [...keys, key]);
  };
  const planned = drawn.map((d) => {
    const out = `out|${d.from.id}|${d.link.kind}`;
    const into = `in|${d.to.id}|${d.link.kind}`;
    if (d.first !== d.last) {
      join(d.first, out);
      join(d.last, into);
      return { ...d, firstTrunk: out, lastTrunk: into };
    }
    const shared = count.get(`${d.first}|${out}`)! > count.get(`${d.last}|${into}`)! ? out : into;
    join(d.first, shared);
    return { ...d, firstTrunk: shared, lastTrunk: shared };
  });

  // Trunks sit next to the box they belong to, so they rarely cross each other.
  const nearLeft = (c: number, key: string) => (boxOf.get(key.split("|")[1])!.column <= c ? 0 : 1);
  for (const [c, keys] of trunks) {
    keys.sort((a, b) => nearLeft(c, a) - nearLeft(c, b) || boxOf.get(a.split("|")[1])!.y - boxOf.get(b.split("|")[1])!.y || a.localeCompare(b));
  }
  const laneX = (c: number, key: string) => {
    const { left, right } = corridor(c);
    const keys = trunks.get(c)!;
    const gap = Math.min(LANE, (right - left - 40) / Math.max(1, keys.length - 1));
    return (left + right) / 2 + (keys.indexOf(key) - (keys.length - 1) / 2) * gap;
  };

  // Links that pass whole columns cross them between two rows, one lane per destination.
  const crossings: string[] = [];
  const routes = new Map<string, Route>();
  for (const d of planned) {
    const startX = d.exit === "right" ? d.from.x + boxWidth : d.from.x;
    const endX = d.entry === "right" ? d.to.x + boxWidth : d.to.x;
    const startY = portY(d.from, d.exit, "out", d.link.kind);
    const endY = portY(d.to, d.entry, "in", d.link.kind);
    const x1 = laneX(d.first, d.firstTrunk);
    const x2 = laneX(d.last, d.lastTrunk);
    let points: Point[];
    if (d.first === d.last) {
      points = [{ x: startX, y: startY }, { x: x1, y: startY }, { x: x1, y: endY }, { x: endX, y: endY }];
    } else {
      const between = rows.slice(Math.min(d.from.column, d.to.column) + 1, Math.max(d.from.column, d.to.column));
      const tallest = Math.max(0, ...between);
      let crossY = endY;
      if (d.to.row < tallest) {
        const key = `${d.to.id}|${d.link.kind}`;
        if (!crossings.includes(key)) crossings.push(key);
        // Just above the destination's row, or below it for the first row, where the titles are.
        const gapRow = Math.max(1, d.from.row < d.to.row ? d.to.row : d.to.row + 1);
        const shift = ((crossings.indexOf(key) % 3) - 1) * LANE;
        crossY = top + gapRow * (boxHeight + rowGap) - rowGap / 2 + shift;
      }
      points = [
        { x: startX, y: startY }, { x: x1, y: startY }, { x: x1, y: crossY },
        { x: x2, y: crossY }, { x: x2, y: endY }, { x: endX, y: endY },
      ];
    }
    // The end that is this link's own, away from the trunk it shares with others.
    const ownEnd = d.lastTrunk.startsWith("out");
    const label = ownEnd
      ? { x: (points.at(-1)!.x + points.at(-2)!.x) / 2, y: endY }
      : { x: (startX + x1) / 2, y: startY };
    routes.set(d.link.id, { points, label });
  }
  return routes;
}

/** A line through `points` with rounded corners, stopping short of the end to leave room for the arrowhead. */
export function roundedPath(points: Point[], radius = 12, arrow = 9): string {
  const line = points.filter((p, i) => i === 0 || p.x !== points[i - 1].x || p.y !== points[i - 1].y);
  const end = line[line.length - 1];
  const before = line[line.length - 2];
  const last = { x: end.x - Math.sign(end.x - before.x) * arrow, y: end.y };
  let d = `M${line[0].x},${line[0].y}`;
  for (let i = 1; i < line.length - 1; i++) {
    const [a, b, c] = [line[i - 1], line[i], line[i + 1]];
    const inLength = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
    const outLength = Math.abs(c.x - b.x) + Math.abs(c.y - b.y);
    const r = Math.min(radius, inLength / 2, outLength / 2);
    const start = { x: b.x - Math.sign(b.x - a.x) * r, y: b.y - Math.sign(b.y - a.y) * r };
    const stop = { x: b.x + Math.sign(c.x - b.x) * r, y: b.y + Math.sign(c.y - b.y) * r };
    d += ` L${start.x},${start.y} Q${b.x},${b.y} ${stop.x},${stop.y}`;
  }
  return `${d} L${last.x},${last.y}`;
}

export function arrowHead(points: Point[], length = 11, half = 5.5): string {
  const end = points[points.length - 1];
  const way = Math.sign(end.x - points[points.length - 2].x) || 1;
  const back = end.x - way * length;
  return `M${end.x - way},${end.y} L${back},${end.y - half} Q${back + way * 3},${end.y} ${back},${end.y + half} Z`;
}
