
import { describe, it, expect } from 'vitest';
import { findShortestRoute } from '../src/algorithms/dijkstra.js';

// Small sample graph for testing.
// Each connection has a destination, line, distance and travel time.

function createGraph(connections) {
  const graph = new Map();

  for (const [from, to, lineId, distanceKm, rideMinutes] of connections) {
    if (!graph.has(from)) graph.set(from, []);
    if (!graph.has(to)) graph.set(to, []);

    graph.get(from).push({
      to,
      lineId,
      distanceKm,
      rideMinutes,
    });

    graph.get(to).push({
      to: from,
      lineId,
      distanceKm,
      rideMinutes,
    });
  }

  return graph;
}

describe('MetroWeaver Dijkstra Algorithm', () => {

  it('finds a direct route between two stations', () => {
    const graph = createGraph([
      ['A', 'B', 'red', 2, 4],
    ]);

    const result = findShortestRoute({
      graph,
      originId: 'A',
      destinationId: 'B',
    });

    expect(result.reachable).toBe(true);
    expect(result.path).toEqual(['A', 'B']);
    expect(result.minutes).toBe(4);
    expect(result.distanceKm).toBe(2);
    expect(result.transfers).toBe(0);
  });


  it('chooses the shortest route when multiple paths exist', () => {
    const graph = createGraph([
      ['A', 'B', 'red', 2, 3],
      ['B', 'C', 'red', 2, 3],
      ['A', 'C', 'red', 10, 10],
    ]);

    const result = findShortestRoute({
      graph,
      originId: 'A',
      destinationId: 'C',
    });

    expect(result.path).toEqual(['A', 'B', 'C']);
    expect(result.minutes).toBe(6);
    expect(result.distanceKm).toBe(4);
  });


  it('applies the transfer penalty when changing lines', () => {
    const graph = createGraph([
      ['A', 'B', 'red', 2, 4],
      ['B', 'C', 'blue', 2, 4],
    ]);

    const result = findShortestRoute({
      graph,
      originId: 'A',
      destinationId: 'C',
      transferPenaltyMinutes: 5,
    });

    expect(result.reachable).toBe(true);
    expect(result.minutes).toBe(13);
    expect(result.transfers).toBe(1);
    expect(result.lineIds).toEqual(['red', 'blue']);
  });


  it('prioritises fewer transfers when requested', () => {
    const graph = createGraph([
      ['A', 'B', 'red', 1, 2],
      ['B', 'D', 'blue', 1, 2],
      ['A', 'C', 'red', 3, 7],
      ['C', 'D', 'red', 3, 7],
    ]);

    const result = findShortestRoute({
      graph,
      originId: 'A',
      destinationId: 'D',
      transferPenaltyMinutes: 5,
      preference: 'Fewest transfers',
    });

    expect(result.path).toEqual(['A', 'C', 'D']);
    expect(result.transfers).toBe(0);
    expect(result.minutes).toBe(14);
  });


  it('returns unreachable when no route exists', () => {
    const graph = createGraph([
      ['A', 'B', 'red', 2, 4],
      ['C', 'D', 'blue', 3, 5],
    ]);

    const result = findShortestRoute({
      graph,
      originId: 'A',
      destinationId: 'D',
    });

    expect(result.reachable).toBe(false);
    expect(result.path).toEqual([]);
  });


  it('handles identical origin and destination', () => {
    const graph = createGraph([
      ['A', 'B', 'red', 2, 4],
    ]);

    const result = findShortestRoute({
      graph,
      originId: 'A',
      destinationId: 'A',
    });

    expect(result.reachable).toBe(true);
    expect(result.path).toEqual(['A']);
    expect(result.minutes).toBe(0);
    expect(result.transfers).toBe(0);
  });


  it('rejects negative transfer penalties', () => {
    const graph = createGraph([
      ['A', 'B', 'red', 2, 4],
    ]);

    expect(() => findShortestRoute({
      graph,
      originId: 'A',
      destinationId: 'B',
      transferPenaltyMinutes: -5,
    })).toThrow();
  });

});
