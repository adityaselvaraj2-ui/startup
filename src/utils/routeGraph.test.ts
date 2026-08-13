import { describe, it, expect } from 'vitest';
import { campuses } from '@/data/campusData';
import {
  buildRouteGraph,
  routeBetweenBuildings,
  routeFromLocation,
  buildRouteSteps,
  bearingToCompass,
} from '@/utils/routeGraph';

describe('routeGraph', () => {
  it('every campus graph is fully connected (every building reachable from every other)', () => {
    const failures: string[] = [];
    for (const campus of campuses) {
      const graph = buildRouteGraph(campus);
      const ids = campus.buildings.map((b) => b.id);
      for (const fromId of ids) {
        for (const toId of ids) {
          if (fromId === toId) continue;
          const route = routeBetweenBuildings(graph, fromId, toId);
          if (!route) {
            failures.push(`${campus.id}: ${fromId} -> ${toId}`);
            break; // one failure per source is enough to report
          }
        }
      }
    }
    expect(failures, `unreachable building pairs:\n${failures.join('\n')}`).toEqual([]);
  });

  it('finds a short, positive-length path between adjacent buildings', () => {
    const sjce = campuses.find((c) => c.id === 'sjce')!;
    const graph = buildRouteGraph(sjce);
    const route = routeBetweenBuildings(graph, 'sjce-cse-block', 'sjce-it-block');
    expect(route).not.toBeNull();
    expect(route!.distanceM).toBeGreaterThan(0);
    expect(route!.distanceM).toBeLessThan(300); // the two blocks are ~35 m apart
    expect(route!.etaMin).toBeGreaterThan(0);
  });

  it('routes through the walkway network (not a straight line through buildings)', () => {
    const sjce = campuses.find((c) => c.id === 'sjce')!;
    const graph = buildRouteGraph(sjce);
    // Opposite corners of the campus — the route must traverse multiple nodes.
    const route = routeBetweenBuildings(graph, 'sjce-bus-bay', 'sjce-stadium');
    expect(route).not.toBeNull();
    expect(route!.nodeIds.length).toBeGreaterThan(4);
    expect(route!.points.length).toBe(route!.nodeIds.length);
  });

  it('routes from a user location to a building via the nearest walkway', () => {
    const sjce = campuses.find((c) => c.id === 'sjce')!;
    const graph = buildRouteGraph(sjce);
    const route = routeFromLocation(graph, 12.8693, 80.2163, 'sjce-library');
    expect(route).not.toBeNull();
    expect(route!.nodeIds[0]).toBe('@user');
    expect(route!.nodeIds[1]).toBe('@user-path');
    expect(route!.distanceM).toBeGreaterThan(0);
    expect(route!.steps[0].instruction).toMatch(/^Head /);
    expect(route!.steps.at(-1)!.instruction).toBe('Arrive at Library');
  });

  it('returns null when origin equals destination or ids do not exist', () => {
    const sjce = campuses.find((c) => c.id === 'sjce')!;
    const graph = buildRouteGraph(sjce);
    expect(routeBetweenBuildings(graph, 'sjce-cse-block', 'sjce-cse-block')).toBeNull();
    expect(routeBetweenBuildings(graph, 'sjce-cse-block', 'does-not-exist')).toBeNull();
  });

  it('generates arrival step with zero distance', () => {
    const sjce = campuses.find((c) => c.id === 'sjce')!;
    const graph = buildRouteGraph(sjce);
    const route = routeBetweenBuildings(graph, 'sjce-library', 'sjce-cse-block')!;
    const last = route.steps[route.steps.length - 1];
    expect(last.instruction).toBe('Arrive at CSE Block (Block 1)');
    expect(last.distance).toBe(0);
    // every step before arrival covers positive distance
    for (const step of route.steps.slice(0, -1)) {
      expect(step.distance).toBeGreaterThan(0);
    }
  });

  it('buildRouteSteps merges collinear segments into single instructions', () => {
    const nodes = new Map<string, { lat: number; lng: number; label: string }>([
      ['a', { lat: 12.87, lng: 80.21, label: 'A' }],
      ['b', { lat: 12.8705, lng: 80.21, label: 'B' }],
      ['c', { lat: 12.871, lng: 80.21, label: 'C' }],
      ['d', { lat: 12.8715, lng: 80.21, label: 'D' }],
    ]);
    const adjacency = new Map<string, Map<string, { distance: number; pathName?: string }>>([
      ['a', new Map([['b', { distance: 55.66, pathName: 'Main Walkway' }]])],
      ['b', new Map([['a', { distance: 55.66, pathName: 'Main Walkway' }], ['c', { distance: 55.66, pathName: 'Main Walkway' }]])],
      ['c', new Map([['b', { distance: 55.66, pathName: 'Main Walkway' }], ['d', { distance: 55.66, pathName: 'Main Walkway' }]])],
      ['d', new Map([['c', { distance: 55.66, pathName: 'Main Walkway' }]])],
    ]);
    const steps = buildRouteSteps(nodes, adjacency, ['a', 'b', 'c', 'd'], 'D');
    // Three collinear segments collapse into one instruction + arrival
    expect(steps).toHaveLength(2);
    expect(steps[0].instruction).toBe('Head N on Main Walkway');
    expect(steps[0].distance).toBeCloseTo(166.98, 0);
  });

  it('compass directions map bearings correctly', () => {
    expect(bearingToCompass(0)).toBe('N');
    expect(bearingToCompass(90)).toBe('E');
    expect(bearingToCompass(180)).toBe('S');
    expect(bearingToCompass(315)).toBe('NW');
    expect(bearingToCompass(44)).toBe('NE');
  });
});
