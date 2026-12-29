
/**
 * MetroWeaver — Dijkstra Shortest Path
 *
 * Finds the best route through a weighted metro graph.
 * Each routing state is (stationId, currentLineId).
 */

function compareCosts(a, b, preference) {
  // Prioritise fewer line changes when requested.
  if (preference === 'Fewest transfers') {
    if (a.transfers !== b.transfers) {
      return a.transfers - b.transfers;
    }

    return a.minutes - b.minutes;
  }

  // Otherwise prioritise shortest journey time.
  const difference = a.minutes - b.minutes;

  if (Math.abs(difference) > 1e-9) {
    return difference;
  }

  // Resolve equal-time routes using fewer transfers.
  return a.transfers - b.transfers;
}


export function findShortestRoute({
  graph,
  originId,
  destinationId,
  transferPenaltyMinutes = 5,
  preference = 'Fastest journey',
}) {
  if (!(graph instanceof Map)) {
    throw new Error('A valid adjacency-list graph is required.');
  }

  if (
    !graph.has(originId) ||
    !graph.has(destinationId)
  ) {
    return null;
  }

  if (
    !Number.isFinite(transferPenaltyMinutes) ||
    transferPenaltyMinutes < 0
  ) {
    throw new Error('Transfer penalty must be non-negative.');
  }

  if (originId === destinationId) {
    return {
      reachable: true,
      path: [originId],
      legs: [],
      minutes: 0,
      distanceKm: 0,
      transfers: 0,
      lineIds: [],
    };
  }

  // The initial state has not boarded any metro line.
  const startKey = `${originId}|NONE`;

  const bestCosts = new Map([
    [startKey, { minutes: 0, transfers: 0 }],
  ]);

  const previous = new Map();

  const queue = [{
    key: startKey,
    nodeId: originId,
    lineId: 'NONE',
    cost: { minutes: 0, transfers: 0 },
  }];

  let finalKey = null;

  while (queue.length > 0) {
    // Simple priority queue: lowest cost first.
    queue.sort((a, b) =>
      compareCosts(a.cost, b.cost, preference)
    );

    const current = queue.shift();
    const knownBest = bestCosts.get(current.key);

    // Ignore outdated queue entries.
    if (
      !knownBest ||
      compareCosts(current.cost, knownBest, preference) !== 0
    ) {
      continue;
    }

    // Destination reached.
    if (current.nodeId === destinationId) {
      finalKey = current.key;
      break;
    }

    const neighbours = graph.get(current.nodeId) ?? [];

    for (const edge of neighbours) {
      if (
        !Number.isFinite(edge.rideMinutes) ||
        edge.rideMinutes < 0 ||
        !Number.isFinite(edge.distanceKm) ||
        edge.distanceKm < 0
      ) {
        throw new Error('Graph contains an invalid edge weight.');
      }

      // A line change occurs when boarding a different line
      // at a station shared by two or more lines.
      const transferAdded =
        current.lineId !== 'NONE' &&
        current.lineId !== edge.lineId;

      const nextCost = {
        minutes:
          current.cost.minutes +
          edge.rideMinutes +
          (transferAdded ? transferPenaltyMinutes : 0),

        transfers:
          current.cost.transfers +
          (transferAdded ? 1 : 0),
      };

      const nextKey = `${edge.to}|${edge.lineId}`;

      const existingCost = bestCosts.get(nextKey);

      const isBetter =
        !existingCost ||
        compareCosts(nextCost, existingCost, preference) < 0;

      if (isBetter) {
        bestCosts.set(nextKey, nextCost);

        previous.set(nextKey, {
          key: current.key,
          from: current.nodeId,
          to: edge.to,
          lineId: edge.lineId,
          distanceKm: edge.distanceKm,
          rideMinutes: edge.rideMinutes,
          transferAdded,
        });

        queue.push({
          key: nextKey,
          nodeId: edge.to,
          lineId: edge.lineId,
          cost: nextCost,
        });
      }
    }
  }

  // No route exists.
  if (!finalKey) {
    return {
      reachable: false,
      path: [],
      legs: [],
      minutes: null,
      distanceKm: 0,
      transfers: 0,
      lineIds: [],
    };
  }

  // Reconstruct the route by following predecessor states.
  const legs = [];
  let cursor = finalKey;

  while (cursor !== startKey) {
    const step = previous.get(cursor);

    if (!step) {
      throw new Error('Route reconstruction failed.');
    }

    legs.unshift(step);
    cursor = step.key;
  }

  const path = [
    originId,
    ...legs.map(leg => leg.to),
  ];

  const lineIds = [
    ...new Set(legs.map(leg => leg.lineId)),
  ];

  const finalCost = bestCosts.get(finalKey);

  return {
    reachable: true,
    path,
    legs,

    minutes: finalCost.minutes,

    distanceKm: legs.reduce(
      (sum, leg) => sum + leg.distanceKm,
      0
    ),

    transfers: finalCost.transfers,
    lineIds,
  };
}
