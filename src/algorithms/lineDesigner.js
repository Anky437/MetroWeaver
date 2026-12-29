
/**
 * MetroWeaver — Automatic Metro Line Designer
 *
 * Algorithm:
 * 1. Multi-start nearest-neighbour search
 * 2. 2-opt local improvement
 * 3. Track-budget validation
 * 4. Split the route into connected metro lines
 *
 * Distances are schematic estimates using the project's
 * current coordinate scale. They are not surveyed distances.
 */

const SCALE_KM = 0.015;
const EPSILON = 1e-9;

const DEFAULT_STYLES = [
  { id: 'ember', name: 'Ember Line', colour: '#f47b45', pattern: 'solid' },
  { id: 'moss', name: 'Moss Line', colour: '#789c84', pattern: 'solid' },
  { id: 'ochre', name: 'Ochre Line', colour: '#d7a45b', pattern: 'dashed' },
];


// Calculate distance between two zones.
function distance(a, b) {
  if (
    !Number.isFinite(a.x) ||
    !Number.isFinite(a.y) ||
    !Number.isFinite(b.x) ||
    !Number.isFinite(b.y)
  ) {
    throw new Error('Invalid station coordinates.');
  }

  return Math.hypot(a.x - b.x, a.y - b.y) * SCALE_KM;
}


// Calculate the length of an entire station sequence.
function calculatePathLength(path, lookup) {
  let total = 0;

  for (let i = 0; i < path.length - 1; i++) {
    total += distance(
      lookup.get(path[i]),
      lookup.get(path[i + 1])
    );
  }

  return total;
}


// Generate one candidate using nearest-neighbour search.
function nearestNeighbourSearch(startId, zones, lookup) {
  const unvisited = new Set(
    zones.map(zone => zone.id)
  );

  const path = [startId];

  unvisited.delete(startId);

  while (unvisited.size > 0) {
    const current = lookup.get(path[path.length - 1]);

    let bestId = null;
    let bestDistance = Infinity;

    for (const candidateId of unvisited) {
      const candidate = lookup.get(candidateId);
      const candidateDistance = distance(current, candidate);

      if (candidateDistance < bestDistance) {
        bestDistance = candidateDistance;
        bestId = candidateId;
      }
    }

    path.push(bestId);
    unvisited.delete(bestId);
  }

  return path;
}


// Improve a candidate path using 2-opt.
function improvePath(path, lookup) {
  const bestPath = [...path];

  let improved = true;
  let improvementCount = 0;

  while (improved) {
    improved = false;

    for (let i = 0; i < bestPath.length - 2; i++) {
      for (let k = i + 1; k < bestPath.length - 1; k++) {

        const a = lookup.get(bestPath[i]);
        const b = lookup.get(bestPath[i + 1]);
        const c = lookup.get(bestPath[k]);
        const d = lookup.get(bestPath[k + 1]);

        const currentDistance =
          distance(a, b) + distance(c, d);

        const proposedDistance =
          distance(a, c) + distance(b, d);

        if (proposedDistance < currentDistance - EPSILON) {

          // Reverse the section between i+1 and k.
          const reversed = bestPath
            .slice(i + 1, k + 1)
            .reverse();

          bestPath.splice(
            i + 1,
            reversed.length,
            ...reversed
          );

          improved = true;
          improvementCount++;
        }
      }
    }
  }

  return {
    path: bestPath,
    improvementCount,
  };
}


// Find the best sub-route if the complete route
// cannot fit within the available track budget.
function findBestBudgetPath(candidates, lookup, budgetKm, minZones) {
  let best = null;

  for (const candidate of candidates) {
    for (let start = 0; start < candidate.length - 1; start++) {

      let length = 0;

      for (let end = start + 1; end < candidate.length; end++) {

        length += distance(
          lookup.get(candidate[end - 1]),
          lookup.get(candidate[end])
        );

        if (length > budgetKm + EPSILON) {
          break;
        }

        const zoneCount = end - start + 1;

        if (zoneCount < minZones) {
          continue;
        }

        const path = candidate.slice(start, end + 1);

        if (
          !best ||
          zoneCount > best.path.length ||
          (
            zoneCount === best.path.length &&
            length < best.length
          )
        ) {
          best = { path, length };
        }
      }
    }
  }

  return best;
}


// Divide one route into connected lines.
// Consecutive lines share their interchange station.
function splitIntoLines(path, lineCount, lookup, lineStyles) {

  const cumulative = [0];

  for (let i = 1; i < path.length; i++) {
    cumulative[i] =
      cumulative[i - 1] +
      distance(
        lookup.get(path[i - 1]),
        lookup.get(path[i])
      );
  }

  const totalLength = cumulative[cumulative.length - 1];

  const boundaries = [0];
  let previousBoundary = 0;

  for (let lineIndex = 1; lineIndex < lineCount; lineIndex++) {

    const minimum = previousBoundary + 1;

    const maximum =
      path.length - (lineCount - lineIndex) - 1;

    const targetDistance =
      totalLength * lineIndex / lineCount;

    let selectedBoundary = minimum;
    let smallestDifference = Infinity;

    for (let i = minimum; i <= maximum; i++) {
      const difference = Math.abs(
        cumulative[i] - targetDistance
      );

      if (difference < smallestDifference) {
        smallestDifference = difference;
        selectedBoundary = i;
      }
    }

    boundaries.push(selectedBoundary);
    previousBoundary = selectedBoundary;
  }

  boundaries.push(path.length - 1);

  const lines = [];

  for (let i = 0; i < lineCount; i++) {

    const style = lineStyles[i] ?? DEFAULT_STYLES[i];

    const stationIds = path.slice(
      boundaries[i],
      boundaries[i + 1] + 1
    );

    lines.push({
      id: style.id,
      name: style.name,
      colour: style.colour,
      pattern: style.pattern,
      stationIds,
    });
  }

  return lines;
}


// --------------------------------------------------
// PUBLIC GENERATOR
// --------------------------------------------------

export function generateMetroLayout({
  zones,
  budgetKm,
  lineCount = 2,
  lineStyles = DEFAULT_STYLES,
}) {

  if (!Array.isArray(zones) || zones.length < lineCount + 1) {
    throw new Error('Not enough zones to create the requested lines.');
  }

  if (!Number.isFinite(budgetKm) || budgetKm <= 0) {
    throw new Error('Track budget must be a positive number.');
  }

  if (
    !Number.isInteger(lineCount) ||
    lineCount < 2 ||
    lineCount > 3
  ) {
    throw new Error('Line count must be 2 or 3.');
  }

  if (!Array.isArray(lineStyles) || lineStyles.length < lineCount) {
    throw new Error('Insufficient metro line styles provided.');
  }

  const lookup = new Map();

  for (const zone of zones) {
    if (!zone.id || lookup.has(zone.id)) {
      throw new Error('Missing or duplicate zone ID.');
    }

    // Validate coordinates before starting the search.
    if (!Number.isFinite(zone.x) || !Number.isFinite(zone.y)) {
      throw new Error(`Invalid coordinates for ${zone.name}.`);
    }

    lookup.set(zone.id, zone);
  }


  // STEP 1: Generate candidates from every possible start zone.

  const candidates = [];
  let improvementCount = 0;

  for (const zone of zones) {

    const candidate = nearestNeighbourSearch(
      zone.id,
      zones,
      lookup
    );

    const improved = improvePath(candidate, lookup);

    candidates.push(improved.path);
    improvementCount += improved.improvementCount;
  }


  // STEP 2: Find the shortest complete candidate.

  candidates.sort((a, b) =>
    calculatePathLength(a, lookup) -
    calculatePathLength(b, lookup)
  );

  let selectedPath = candidates[0];

  let trackKm = calculatePathLength(
    selectedPath,
    lookup
  );

  // STEP 3: Enforce the budget.

  let budgetLimited = false;

  if (trackKm > budgetKm + EPSILON) {

    budgetLimited = true;

    const partial = findBestBudgetPath(
      candidates,
      lookup,
      budgetKm,
      lineCount + 1
    );

    if (!partial) {
      return {
        success: false,
        message:
          `The ${budgetKm} km budget is too small to create ${lineCount} connected lines.`,
        budgetKm,
      };
    }

    selectedPath = partial.path;
    trackKm = partial.length;
  }


  // STEP 4: Divide the route into connected lines.

  const lines = splitIntoLines(
    selectedPath,
    lineCount,
    lookup,
    lineStyles
  );


  // STEP 5: Identify served and unserved zones.

  const servedZoneIds = [...new Set(
    lines.flatMap(line => line.stationIds)
  )];

  const servedSet = new Set(servedZoneIds);

  const unservedZoneIds = zones
    .filter(zone => !servedSet.has(zone.id))
    .map(zone => zone.id);


  // STEP 6: Return the design and calculation metadata.

  return {
    success: true,
    algorithm: 'Multi-start nearest neighbour + 2-opt',

    lines,

    trackKm,
    budgetKm,

    withinBudget: trackKm <= budgetKm + EPSILON,

    servedZoneIds,
    unservedZoneIds,

    coveragePercent:
      (servedZoneIds.length / zones.length) * 100,

    budgetLimited,

    searchDetails: {
      candidatesEvaluated: candidates.length,
      improvementsMade: improvementCount,
    },
  };
}
