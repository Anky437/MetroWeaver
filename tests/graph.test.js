
import { describe, it, expect } from 'vitest';

import {
  buildGraph,
  calculateSegmentDistance,
} from '../src/graph/buildGraph.js';

// Small sample city for testing.
const zones = [
  { id: 'A', name: 'Station A', x: 0, y: 0 },
  { id: 'B', name: 'Station B', x: 200, y: 0 },
  { id: 'C', name: 'Station C', x: 200, y: 200 },
];

const lines = [
  {
    id: 'red',
    name: 'Red Line',
    stationIds: ['A', 'B', 'C'],
  },
];

describe('MetroWeaver Graph Builder', () => {

  it('creates a graph containing every zone', () => {
    const graph = buildGraph({ zones, lines });

    expect(graph.size).toBe(3);
    expect(graph.has('A')).toBe(true);
    expect(graph.has('B')).toBe(true);
    expect(graph.has('C')).toBe(true);
  });


  it('creates connections in both directions', () => {
    const graph = buildGraph({ zones, lines });

    expect(graph.get('A')[0].to).toBe('B');
    expect(graph.get('B')[0].to).toBe('A');
  });


  it('calculates the correct schematic distance', () => {
    const distance = calculateSegmentDistance(
      zones[0],
      zones[1]
    );

    expect(distance).toBeCloseTo(3);
  });


  it('calculates journey time using speed and dwell assumptions', () => {
    const graph = buildGraph({
      zones,
      lines,
      speedKmh: 30,
      dwellMinutes: 0.5,
    });

    const connection = graph.get('A')[0];

    expect(connection.distanceKm).toBeCloseTo(3);
    expect(connection.rideMinutes).toBeCloseTo(6.5);
  });


  it('preserves metro line information on connections', () => {
    const graph = buildGraph({ zones, lines });

    expect(graph.get('A')[0].lineId).toBe('red');
  });


  it('rejects a line containing an unknown station', () => {
    const invalidLines = [{
      id: 'blue',
      name: 'Blue Line',
      stationIds: ['A', 'UNKNOWN'],
    }];

    expect(() => buildGraph({
      zones,
      lines: invalidLines,
    })).toThrow();
  });


  it('rejects invalid train speeds', () => {
    expect(() => buildGraph({
      zones,
      lines,
      speedKmh: 0,
    })).toThrow();
  });

});
