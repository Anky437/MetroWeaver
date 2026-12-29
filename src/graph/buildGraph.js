
/**
 * MetroWeaver — Graph Builder
 *
 * Converts metro line station sequences into
 * an adjacency-list graph.
 */

// Calculate schematic distance between two zones.
export function calculateSegmentDistance(a, b) {
  if (
    !Number.isFinite(a.x) ||
    !Number.isFinite(a.y) ||
    !Number.isFinite(b.x) ||
    !Number.isFinite(b.y)
  ) {
    throw new Error('Invalid station coordinates.');
  }

  return Math.hypot(a.x - b.x, a.y - b.y) * 0.015;
}


// Build a weighted, undirected graph.
export function buildGraph({
  zones,
  lines,
  speedKmh = 30,
  dwellMinutes = 0.5,
}) {
  if (!Array.isArray(zones) || !Array.isArray(lines)) {
    throw new Error('Zones and lines must be arrays.');
  }

  if (speedKmh <= 0 || dwellMinutes < 0) {
    throw new Error('Invalid travel assumptions.');
  }

  // Create an empty adjacency list for every zone.
  const graph = new Map(
    zones.map(zone => [zone.id, []])
  );

  const zoneLookup = new Map(
    zones.map(zone => [zone.id, zone])
  );

  // Process every metro line.
  for (const line of lines) {

    const stations = line.stationIds;

    if (!Array.isArray(stations)) {
      throw new Error(`Invalid station list in ${line.name}`);
    }

    // Connect consecutive stations.
    for (let i = 0; i < stations.length - 1; i++) {

      const fromId = stations[i];
      const toId = stations[i + 1];

      const from = zoneLookup.get(fromId);
      const to = zoneLookup.get(toId);

      if (!from || !to) {
        throw new Error(
          `Unknown station in line ${line.name}: ${fromId} or ${toId}`
        );
      }

      const distanceKm = calculateSegmentDistance(from, to);

      const rideMinutes =
        (distanceKm / speedKmh) * 60 + dwellMinutes;

      // Forward connection.
      graph.get(fromId).push({
        to: toId,
        lineId: line.id,
        distanceKm,
        rideMinutes,
      });

      // Reverse connection: the graph is undirected.
      graph.get(toId).push({
        to: fromId,
        lineId: line.id,
        distanceKm,
        rideMinutes,
      });
    }
  }

  return graph;
}
