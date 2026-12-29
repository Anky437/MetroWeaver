
import { describe, it, expect } from 'vitest';

import {
  generateMetroLayout,
} from '../src/algorithms/lineDesigner.js';

const zones = [
  { id: 'A', name: 'A', x: 0, y: 0 },
  { id: 'B', name: 'B', x: 100, y: 0 },
  { id: 'C', name: 'C', x: 200, y: 0 },
  { id: 'D', name: 'D', x: 300, y: 0 },
  { id: 'E', name: 'E', x: 400, y: 0 },
  { id: 'F', name: 'F', x: 500, y: 0 },
];

const styles = [
  { id: 'ember', name: 'Ember Line', colour: '#f47b45', pattern: 'solid' },
  { id: 'moss', name: 'Moss Line', colour: '#789c84', pattern: 'solid' },
  { id: 'ochre', name: 'Ochre Line', colour: '#d7a45b', pattern: 'dashed' },
];

describe('MetroWeaver Automatic Line Designer', () => {

  it('generates two lines', () => {
    const result = generateMetroLayout({
      zones,
      budgetKm: 20,
      lineCount: 2,
      lineStyles: styles,
    });

    expect(result.success).toBe(true);
    expect(result.lines).toHaveLength(2);
  });


  it('covers every zone when the budget is sufficient', () => {
    const result = generateMetroLayout({
      zones,
      budgetKm: 20,
      lineCount: 2,
      lineStyles: styles,
    });

    expect(result.servedZoneIds).toHaveLength(6);
    expect(result.unservedZoneIds).toHaveLength(0);
  });


  it('keeps the design within the track budget', () => {
    const result = generateMetroLayout({
      zones,
      budgetKm: 20,
      lineCount: 2,
      lineStyles: styles,
    });

    expect(result.trackKm).toBeLessThanOrEqual(20);
    expect(result.withinBudget).toBe(true);
  });


  it('connects consecutive lines through a shared interchange', () => {
    const result = generateMetroLayout({
      zones,
      budgetKm: 20,
      lineCount: 2,
      lineStyles: styles,
    });

    const firstLine = result.lines[0];
    const secondLine = result.lines[1];

    expect(firstLine.stationIds.at(-1))
      .toBe(secondLine.stationIds[0]);
  });


  it('supports three lines for the final project', () => {
    const result = generateMetroLayout({
      zones,
      budgetKm: 20,
      lineCount: 3,
      lineStyles: styles,
    });

    expect(result.success).toBe(true);
    expect(result.lines).toHaveLength(3);
  });


  it('leaves some zones unserved when the budget is limited', () => {
    const result = generateMetroLayout({
      zones,
      budgetKm: 3,
      lineCount: 2,
      lineStyles: styles,
    });

    expect(result.success).toBe(true);
    expect(result.withinBudget).toBe(true);
    expect(result.unservedZoneIds.length).toBeGreaterThan(0);
  });


  it('rejects an insufficient track budget', () => {
    const result = generateMetroLayout({
      zones,
      budgetKm: 1,
      lineCount: 2,
      lineStyles: styles,
    });

    expect(result.success).toBe(false);
  });


  it('rejects invalid line counts', () => {
    expect(() => generateMetroLayout({
      zones,
      budgetKm: 20,
      lineCount: 4,
      lineStyles: styles,
    })).toThrow();
  });

});
