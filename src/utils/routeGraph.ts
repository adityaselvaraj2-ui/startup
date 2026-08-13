import { Building, Campus } from '@/data/campusData';
import { campusArteries, Artery } from '@/data/campusRoutes';
import { haversineDistance, computeBearing } from '@/utils/spatialMath';

/**
 * Outdoor campus routing engine.
 *
 * Builds a walkway graph per campus from hand-authored arteries
 * (see data/campusRoutes.ts) plus automatic "spur" edges that connect every
 * building to the nearest walkway segment. Shortest paths are computed with
 * Dijkstra over haversine distances, and turn-by-turn instructions are derived
 * from segment bearings.
 */

export interface RouteNode {
  id: string;
  lat: number;
  lng: number;
  label: string;
  kind: 'building' | 'waypoint' | 'spur';
  buildingId?: string;
}

export interface RouteEdge {
  distance: number;
  pathName?: string;
}

export interface RouteGraph {
  nodes: Map<string, RouteNode>;
  adjacency: Map<string, Map<string, RouteEdge>>;
}

export type RoutePointRef =
  | { kind: 'location' }
  | { kind: 'building'; building: Building };

export interface RouteStep {
  instruction: string;
  distance: number;
  bearing?: number;
}

export interface RouteResult {
  fromLabel: string;
  toLabel: string;
  nodeIds: string[];
  points: Array<{ lat: number; lng: number }>;
  distanceM: number;
  etaMin: number;
  steps: RouteStep[];
}

const WALK_SPEED_MPS = 1.4;
const TURN_THRESHOLD_DEG = 25;

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

/** Closest point on segment A→B to point P (equirectangular projection). */
function projectToSegment(
  pLat: number, pLng: number,
  aLat: number, aLng: number,
  bLat: number, bLng: number,
): { t: number; projLat: number; projLng: number; dist: number } {
  const metersPerLat = 111320;
  const metersPerLng = 111320 * Math.cos((pLat * Math.PI) / 180);
  const ax = (aLng - pLng) * metersPerLng;
  const ay = (aLat - pLat) * metersPerLat;
  const bx = (bLng - pLng) * metersPerLng;
  const by = (bLat - pLat) * metersPerLat;
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 > 0 ? Math.max(0, Math.min(1, (-ax * dx - ay * dy) / len2)) : 0;
  return {
    t,
    projLat: pLat + (ay + t * dy) / metersPerLat,
    projLng: pLng + (ax + t * dx) / metersPerLng,
    dist: Math.hypot(ax + t * dx, ay + t * dy),
  };
}

const COMPASS_DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const;

export function bearingToCompass(bearing: number): string {
  const idx = ((Math.round(bearing / 45) % 8) + 8) % 8;
  return COMPASS_DIRS[idx];
}

function bearingDelta(a: number, b: number): number {
  return Math.abs(((b - a + 540) % 360) - 180);
}

function turnDirection(prev: number, cur: number): 'LEFT' | 'RIGHT' {
  const delta = ((cur - prev + 540) % 360) - 180;
  return delta > 0 ? 'RIGHT' : 'LEFT';
}

export function formatEta(minutes: number): string {
  if (minutes <= 1) return '~1 min';
  return `~${minutes} min`;
}

/* ------------------------------------------------------------------ */
/* Graph construction                                                  */
/* ------------------------------------------------------------------ */

export function buildRouteGraph(campus: Campus): RouteGraph {
  const nodes = new Map<string, RouteNode>();
  const adjacency = new Map<string, Map<string, RouteEdge>>();

  const getOrAdd = (
    id: string, lat: number, lng: number, label: string,
    kind: RouteNode['kind'], buildingId?: string,
  ): RouteNode => {
    let node = nodes.get(id);
    if (!node) {
      node = { id, lat, lng, label, kind, buildingId };
      nodes.set(id, node);
    }
    return node;
  };

  const addEdge = (aId: string, bId: string, distance: number, pathName?: string) => {
    if (aId === bId) return;
    let na = adjacency.get(aId);
    if (!na) { na = new Map(); adjacency.set(aId, na); }
    na.set(bId, { distance, pathName });
    let nb = adjacency.get(bId);
    if (!nb) { nb = new Map(); adjacency.set(bId, nb); }
    nb.set(aId, { distance, pathName });
  };

  const buildingById = new Map<string, Building>(campus.buildings.map((b) => [b.id, b]));

  // 1. Every building is a node.
  for (const b of campus.buildings) {
    getOrAdd(b.id, b.lat, b.lng, b.name, 'building', b.id);
  }

  // 2. Arteries become chained edges; a point whose id matches a building
  //    reuses the building node so the walkway runs through it.
  interface Seg { aId: string; bId: string; aLat: number; aLng: number; bLat: number; bLng: number; name: string }
  const arteries: Artery[] = campusArteries[campus.id] ?? [];
  const segments: Seg[] = [];
  for (const artery of arteries) {
    let prev: RouteNode | null = null;
    for (const point of artery.points) {
      const building = buildingById.get(point.id);
      const node = building
        ? getOrAdd(building.id, building.lat, building.lng, building.name, 'building', building.id)
        : getOrAdd(point.id, point.lat!, point.lng!, point.label ?? 'Junction', 'waypoint');
      if (prev && prev.id !== node.id) {
        const d = haversineDistance(prev.lat, prev.lng, node.lat, node.lng);
        if (d > 0.1) {
          addEdge(prev.id, node.id, d, artery.name);
          segments.push({ aId: prev.id, bId: node.id, aLat: prev.lat, aLng: prev.lng, bLat: node.lat, bLng: node.lng, name: artery.name });
        }
      }
      prev = node;
    }
  }

  // 3. Spurs: buildings not already on a walkway get projected onto the
  //    nearest segment, which is then split so the spur lands on the path.
  const connected = new Set<string>();
  for (const [aId, neighbors] of adjacency) {
    connected.add(aId);
    for (const bId of neighbors.keys()) connected.add(bId);
  }
  const segList: Seg[] = [...segments];
  for (const b of campus.buildings) {
    if (connected.has(b.id)) continue;
    let best: { seg: Seg; projLat: number; projLng: number; dist: number } | null = null;
    for (const seg of segList) {
      const pr = projectToSegment(b.lat, b.lng, seg.aLat, seg.aLng, seg.bLat, seg.bLng);
      if (!best || pr.dist < best.dist) best = { seg, projLat: pr.projLat, projLng: pr.projLng, dist: pr.dist };
    }
    if (!best) continue;
    const spurId = `${b.id}-spur`;
    getOrAdd(spurId, best.projLat, best.projLng, `${b.name} access`, 'spur');
    adjacency.get(best.seg.aId)!.delete(best.seg.bId);
    adjacency.get(best.seg.bId)!.delete(best.seg.aId);
    const dA = haversineDistance(best.seg.aLat, best.seg.aLng, best.projLat, best.projLng);
    const dB = haversineDistance(best.seg.bLat, best.seg.bLng, best.projLat, best.projLng);
    addEdge(best.seg.aId, spurId, dA, best.seg.name);
    addEdge(spurId, best.seg.bId, dB, best.seg.name);
    addEdge(b.id, spurId, best.dist);
    const idx = segList.indexOf(best.seg);
    segList.splice(
      idx, 1,
      { ...best.seg, bId: spurId, bLat: best.projLat, bLng: best.projLng },
      { aId: spurId, aLat: best.projLat, aLng: best.projLng, bId: best.seg.bId, bLat: best.seg.bLat, bLng: best.seg.bLng, name: best.seg.name },
    );
  }

  return { nodes, adjacency };
}

/* ------------------------------------------------------------------ */
/* Pathfinding (Dijkstra with binary heap)                             */
/* ------------------------------------------------------------------ */

interface HeapItem { id: string; dist: number }

class MinHeap {
  private items: HeapItem[] = [];

  get size(): number { return this.items.length; }

  push(item: HeapItem): void {
    this.items.push(item);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].dist <= this.items[i].dist) break;
      [this.items[p], this.items[i]] = [this.items[i], this.items[p]];
      i = p;
    }
  }

  pop(): HeapItem | undefined {
    if (this.items.length === 0) return undefined;
    const top = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length > 0) {
      this.items[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let smallest = i;
        if (l < this.items.length && this.items[l].dist < this.items[smallest].dist) smallest = l;
        if (r < this.items.length && this.items[r].dist < this.items[smallest].dist) smallest = r;
        if (smallest === i) break;
        [this.items[i], this.items[smallest]] = [this.items[smallest], this.items[i]];
        i = smallest;
      }
    }
    return top;
  }
}

function dijkstra(
  adjacency: Map<string, Map<string, RouteEdge>>,
  startId: string,
  endId: string,
): { path: string[]; distance: number } | null {
  const dist = new Map<string, number>();
  const prev = new Map<string, string>();
  const visited = new Set<string>();
  const heap = new MinHeap();
  dist.set(startId, 0);
  heap.push({ id: startId, dist: 0 });

  while (heap.size > 0) {
    const { id, dist: d } = heap.pop()!;
    if (visited.has(id)) continue;
    if (id === endId) break;
    visited.add(id);
    const neighbors = adjacency.get(id);
    if (!neighbors) continue;
    for (const [nextId, edge] of neighbors) {
      if (visited.has(nextId)) continue;
      const nd = d + edge.distance;
      if (nd < (dist.get(nextId) ?? Infinity)) {
        dist.set(nextId, nd);
        prev.set(nextId, id);
        heap.push({ id: nextId, dist: nd });
      }
    }
  }

  if (!dist.has(endId)) return null;
  const path: string[] = [];
  let cur: string | undefined = endId;
  while (cur !== undefined) {
    path.push(cur);
    cur = prev.get(cur);
  }
  path.reverse();
  return { path, distance: dist.get(endId)! };
}

/* ------------------------------------------------------------------ */
/* Route results + turn-by-turn instructions                           */
/* ------------------------------------------------------------------ */

type NodeInfo = { lat: number; lng: number; label: string };

export function buildRouteSteps(
  nodes: Map<string, NodeInfo>,
  adjacency: Map<string, Map<string, RouteEdge>>,
  path: string[],
  toLabel: string,
): RouteStep[] {
  if (path.length < 2) {
    return [{ instruction: `Arrive at ${toLabel}`, distance: 0 }];
  }

  const pathName = (aId: string, bId: string): string | undefined =>
    adjacency.get(aId)?.get(bId)?.pathName ?? adjacency.get(bId)?.get(aId)?.pathName;

  const segs: Array<{ bearing: number; dist: number; pathName: string | undefined }> = [];
  for (let i = 0; i + 1 < path.length; i++) {
    const a = nodes.get(path[i])!;
    const b = nodes.get(path[i + 1])!;
    segs.push({
      bearing: computeBearing(a.lat, a.lng, b.lat, b.lng),
      dist: haversineDistance(a.lat, a.lng, b.lat, b.lng),
      pathName: pathName(path[i], path[i + 1]),
    });
  }

  const steps: RouteStep[] = [];
  let prevBearing: number | null = null;
  let group: { bearing: number; dist: number; pathName: string | undefined } | null = null;

  const flush = () => {
    if (!group) return;
    const isFirst = steps.length === 0;
    let instruction: string;
    if (isFirst) {
      instruction = `Head ${bearingToCompass(group.bearing)}${group.pathName ? ` on ${group.pathName}` : ''}`;
    } else if (prevBearing !== null) {
      instruction = `Turn ${turnDirection(prevBearing, group.bearing)}${group.pathName ? ` onto ${group.pathName}` : ''}`;
    } else {
      instruction = `Continue${group.pathName ? ` on ${group.pathName}` : ''}`;
    }
    steps.push({ instruction, distance: group.dist, bearing: group.bearing });
    group = null;
  };

  for (const seg of segs) {
    if (!group) {
      group = { bearing: seg.bearing, dist: seg.dist, pathName: seg.pathName };
    } else if (bearingDelta(group.bearing, seg.bearing) > TURN_THRESHOLD_DEG) {
      const flushedBearing = group.bearing;
      flush();
      prevBearing = flushedBearing;
      group = { bearing: seg.bearing, dist: seg.dist, pathName: seg.pathName };
    } else {
      group.dist += seg.dist;
    }
  }
  flush();
  steps.push({ instruction: `Arrive at ${toLabel}`, distance: 0 });

  return steps;
}

function buildResult(
  nodes: Map<string, NodeInfo>,
  adjacency: Map<string, Map<string, RouteEdge>>,
  path: string[],
  fromLabel: string,
  toLabel: string,
): RouteResult {
  const points = path.map((id) => {
    const n = nodes.get(id)!;
    return { lat: n.lat, lng: n.lng };
  });
  let distanceM = 0;
  for (let i = 0; i + 1 < points.length; i++) {
    distanceM += haversineDistance(points[i].lat, points[i].lng, points[i + 1].lat, points[i + 1].lng);
  }
  const steps = buildRouteSteps(nodes, adjacency, path, toLabel);
  const etaMin = Math.max(1, Math.round(distanceM / WALK_SPEED_MPS / 60));
  return { fromLabel, toLabel, nodeIds: path, points, distanceM, etaMin, steps };
}

export function routeBetweenBuildings(
  graph: RouteGraph,
  fromId: string,
  toId: string,
): RouteResult | null {
  if (fromId === toId) return null;
  if (!graph.nodes.has(fromId) || !graph.nodes.has(toId)) return null;
  const res = dijkstra(graph.adjacency, fromId, toId);
  if (!res) return null;
  return buildResult(
    graph.nodes, graph.adjacency, res.path,
    graph.nodes.get(fromId)!.label,
    graph.nodes.get(toId)!.label,
  );
}

export function routeFromLocation(
  graph: RouteGraph,
  lat: number,
  lng: number,
  toId: string,
): RouteResult | null {
  if (!graph.nodes.has(toId)) return null;

  // Nearest walkway segment to the user's position.
  let best: {
    aId: string; bId: string; aLat: number; aLng: number; bLat: number; bLng: number;
    projLat: number; projLng: number; dist: number;
  } | null = null;
  for (const [aId, neighbors] of graph.adjacency) {
    const a = graph.nodes.get(aId);
    if (!a) continue;
    for (const [bId] of neighbors) {
      const bNode = graph.nodes.get(bId);
      if (!bNode) continue;
      const pr = projectToSegment(lat, lng, a.lat, a.lng, bNode.lat, bNode.lng);
      if (!best || pr.dist < best.dist) {
        best = { aId, bId, aLat: a.lat, aLng: a.lng, bLat: bNode.lat, bLng: bNode.lng, projLat: pr.projLat, projLng: pr.projLng, dist: pr.dist };
      }
    }
  }
  if (!best) return null;

  // Non-mutating augmented graph: split the nearest segment at the
  // projection point and hang the virtual "@user" node off it.
  const adjacency = new Map<string, Map<string, RouteEdge>>();
  for (const [k, v] of graph.adjacency) adjacency.set(k, new Map(v));

  const projId = '@user-path';
  const userId = '@user';
  adjacency.get(best.aId)!.delete(best.bId);
  adjacency.get(best.bId)!.delete(best.aId);

  adjacency.set(projId, new Map());
  const dA = haversineDistance(best.projLat, best.projLng, best.aLat, best.aLng);
  const dB = haversineDistance(best.projLat, best.projLng, best.bLat, best.bLng);
  adjacency.get(projId)!.set(best.aId, { distance: dA });
  adjacency.get(best.aId)!.set(projId, { distance: dA });
  adjacency.get(projId)!.set(best.bId, { distance: dB });
  adjacency.get(best.bId)!.set(projId, { distance: dB });

  adjacency.set(userId, new Map());
  adjacency.get(userId)!.set(projId, { distance: best.dist });
  adjacency.get(projId)!.set(userId, { distance: best.dist });

  const nodeMap: Map<string, NodeInfo> = new Map();
  for (const [id, n] of graph.nodes) nodeMap.set(id, { lat: n.lat, lng: n.lng, label: n.label });
  nodeMap.set(projId, { lat: best.projLat, lng: best.projLng, label: 'Walkway access' });
  nodeMap.set(userId, { lat, lng, label: 'Your location' });

  const res = dijkstra(adjacency, userId, toId);
  if (!res) return null;
  return buildResult(nodeMap, adjacency, res.path, 'Your location', graph.nodes.get(toId)!.label);
}
