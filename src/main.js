import './styles/tokens.css';
import './styles/layout.css';
import {
  buildGraph,
  calculateSegmentDistance,
} from './graph/buildGraph.js';
import { findShortestRoute } from './algorithms/dijkstra.js';
import { generateMetroLayout } from './algorithms/lineDesigner.js';

const app = document.querySelector('#app');
if (!app) throw new Error('MetroWeaver root element #app was not found.');

// Load the canonical city dataset from public/data.
const response = await fetch('/data/vasai-virar.json');

if (!response.ok) {
  throw new Error('Unable to load Vasai-Virar dataset.');
}

const cityData = await response.json();

if (!Array.isArray(cityData.zones) || cityData.zones.length !== 20) {
  throw new Error('Dataset must contain exactly 20 zones.');
}

const zoneData = cityData.zones;
const assumptions = cityData.assumptions;

const lineCatalog = [
  {
    id: 'ember',
    name: 'Ember Line',
    colour: '#f47b45',
    pattern: 'solid',
    stationIds: ['Z01', 'Z03', 'Z05', 'Z08', 'Z09', 'Z16'],
  },
  {
    id: 'moss',
    name: 'Moss Line',
    colour: '#789c84',
    pattern: 'solid',
    stationIds: ['Z07', 'Z11', 'Z09', 'Z18', 'Z19', 'Z20'],
  },
  {
    id: 'ochre',
    name: 'Ochre Line',
    colour: '#d7a45b',
    pattern: 'dashed',
    stationIds: ['Z02', 'Z04', 'Z06', 'Z10', 'Z11', 'Z12', 'Z13', 'Z14', 'Z15', 'Z17'],
  },
];

const alternateLines = [
  {
    id: 'ember',
    name: 'Ember Line',
    colour: '#f47b45',
    pattern: 'solid',
    stationIds: ['Z01', 'Z03', 'Z05', 'Z09', 'Z16', 'Z17'],
  },
  {
    id: 'moss',
    name: 'Moss Line',
    colour: '#789c84',
    pattern: 'solid',
    stationIds: ['Z07', 'Z11', 'Z10', 'Z18', 'Z19', 'Z20'],
  },
  {
    id: 'ochre',
    name: 'Ochre Line',
    colour: '#d7a45b',
    pattern: 'dashed',
    stationIds: ['Z02', 'Z04', 'Z06', 'Z08', 'Z10', 'Z11', 'Z12', 'Z13', 'Z14', 'Z15'],
  },
];

const state = {
  page: 'overview',
  budgetKm: assumptions.planningBudgetKm,
  lineCount: 2,
  transferPenalty: assumptions.transferPenaltyMinutes,
  speedKmh: assumptions.averageSpeedKmh,
  showBarrier: false,
  generated: false,
  designerResult: null,
  activeLines: lineCatalog.slice(0, 2).map(line => ({
    ...line,
    stationIds: [...line.stationIds],
  })),
  route: null,
  originId: 'Z01',
  destinationId: 'Z16',
  activeCompare: 'A',
  lastRecalculationMs: null,
  routePreference: 'Fastest journey',
};

const pageInfo = {
  overview: [
    'Network at a glance',
    'Proposed metro system for the Vasai–Virar study corridor.',
  ],
  designer: [
    'Network designer',
    'Set planning constraints, edit stations and inspect the proposed layout.',
  ],
  routes: [
    'Route explorer',
    'Choose two neighbourhoods and inspect a suggested journey.',
  ],
  compare: [
    'Compare layouts',
    'Compare coverage, travel time and track use across two proposed layouts.',
  ],
  data: [
    'City data & barriers',
    'Validate catchments, population sources, map positions and physical constraints.',
  ],
};

const findZone = id => zoneData.find(zone => zone.id === id);
const getActiveLines = () => state.activeLines;

// --------------------------------------------------
// GRAPH BUILDER
// --------------------------------------------------



// --------------------------------------------------
// DIJKSTRA SHORTEST-PATH ALGORITHM
// --------------------------------------------------
function dijkstra(
  originId,
  destinationId,
  lines = getActiveLines(),
  preference = state.routePreference
) {
  if (!findZone(originId) || !findZone(destinationId)) {
    return null;
  }

  const graph = buildGraph({
    zones: zoneData,
    lines,
    speedKmh: state.speedKmh,
    dwellMinutes: assumptions.stopDwellMinutesPerSegment,
  });

  return findShortestRoute({
    graph,
    originId,
    destinationId,
    transferPenaltyMinutes: state.transferPenalty,
    preference,
  });
}
// --------------------------------------------------
// NETWORK METRICS
// --------------------------------------------------


function calculateMetrics(lines) {
  const served = new Set(
    lines.flatMap(line => line.stationIds)
  );

  // Calculate unique track segments.
  const uniqueEdges = new Map();

  for (const line of lines) {
    const stations = line.stationIds ?? [];

    for (let i = 0; i < stations.length - 1; i++) {
      const fromId = stations[i];
      const toId = stations[i + 1];

      const from = findZone(fromId);
      const to = findZone(toId);

      if (!from || !to) {
        throw new Error(
          `Unknown station: ${fromId} or ${toId}`
        );
      }

      // Treat A-B and B-A as the same physical track segment.
      const pair = [fromId, toId]
        .sort()
        .join('|');

      if (!uniqueEdges.has(pair)) {
        const segmentKm =
          calculateSegmentDistance(from, to);

        uniqueEdges.set(pair, segmentKm);
      }
    }
  }

  // Total track length without double-counting shared segments.
  const trackKm = [...uniqueEdges.values()]
    .reduce((sum, value) => sum + value, 0);

  // Calculate journey metrics for all zone pairs.
  let minutesTotal = 0;
  let transfersTotal = 0;
  let reachablePairs = 0;

  for (let i = 0; i < zoneData.length; i++) {
    for (let j = i + 1; j < zoneData.length; j++) {

      const result = dijkstra(
        zoneData[i].id,
        zoneData[j].id,
        lines
      );

      if (result?.reachable) {
        minutesTotal += result.minutes;
        transfersTotal += result.transfers;
        reachablePairs++;
      }
    }
  }

  return {
    served: served.size,
    total: zoneData.length,

    trackKm,
    budgetKm: state.budgetKm,

    budgetUse: state.budgetKm > 0
      ? (trackKm / state.budgetKm) * 100
      : 0,

    averageMinutes: reachablePairs
      ? minutesTotal / reachablePairs
      : null,

    averageTransfers: reachablePairs
      ? transfersTotal / reachablePairs
      : null,

    reachablePairs,
    unserved: zoneData.length - served.size,
  };
}

function fmt(value, digits = 1) {
  return Number.isFinite(value)
    ? value.toFixed(digits)
    : '—';
}


// --------------------------------------------------
// SVG NETWORK MAP
// --------------------------------------------------


function renderMap(
  lines = getActiveLines(),
  {
    compact = false,
    barrier = false,
    editable = false,
  } = {}
) {
  // Show all active stations in the designer.
  // Keep the overview and comparison maps uncluttered.
  const mapZoneIds = editable
    ? [...new Set(lines.flatMap(line => line.stationIds))]
    : ['Z01', 'Z03', 'Z05', 'Z09', 'Z16', 'Z07', 'Z11', 'Z18'];

  const pathMarkup = lines.map(line => {
    const points = line.stationIds
      .map(id => findZone(id))
      .filter(Boolean);

    const d = points
      .map((point, index) =>
        `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`
      )
      .join(' ');

    const dash = line.pattern === 'dashed'
      ? ' stroke-dasharray="10 9"'
      : '';

    return `
      <path
        data-line-id="${line.id}"
        d="${d}"
        fill="none"
        stroke="${line.colour}"
        stroke-width="${compact ? 5 : 7}"
        stroke-linecap="round"
        stroke-linejoin="round"
        ${dash}
        opacity=".96"
      />
    `;
  }).join('');

  const markers = mapZoneIds.map(id => {
    const zone = findZone(id);

    if (!zone) return '';

    const label = zone.name
  .replace('Naigaon West', 'Naigaon W')
  .replace('Naigaon East', 'Naigaon E')
  .replace('Vasai Road West', 'Vasai Rd W')
  .replace('Vasai Road East', 'Vasai Rd E')
  .replace('Nalasopara West', 'Nalasopara W')
  .replace('Nalasopara East', 'Nalasopara E')
  .replace('Virar West', 'Virar W')
  .replace('Virar East', 'Virar E')
  .replace('Vasai Fort / Killa', 'Vasai Fort');

    return `
      <g
        class="map-station"
        data-station-id="${id}"
      >
        <circle
          cx="${zone.x}"
          cy="${zone.y}"
          r="${compact ? 6 : 7}"
          fill="#e8eee8"
          stroke="#27312d"
          stroke-width="2"
        />

        <text
          x="${zone.x + 12}"
          y="${zone.y - 11}"
          class="station-label"
        >${label}</text>
      </g>
    `;
  }).join('');

  const extraBarrier = barrier
    ? `
      <path
        d="M 375 40 C 350 130 400 220 370 310 S 380 410 350 455"
        class="barrier-line"
      />
      <text x="390" y="70" class="barrier-label">
        CREEK BARRIER
      </text>
    `
    : '';

  return `
    <svg
      class="network-map ${compact ? 'compact-map' : ''} ${editable ? 'editable-map' : ''}"
      viewBox="0 0 820 480"
      role="img"
      aria-label="Schematic Vasai-Virar metro network"
    >
      <rect
        x="0"
        y="0"
        width="820"
        height="480"
        fill="#b8c9be"
      />

      <g class="map-grid">
        ${Array.from(
          { length: 17 },
          (_, i) => `<path d="M ${i * 52} 0 V 480" />`
        ).join('')}

        ${Array.from(
          { length: 10 },
          (_, i) => `<path d="M 0 ${i * 52} H 820" />`
        ).join('')}
      </g>

      <text x="24" y="26" class="map-north">
        NORTH ↑ / SCHEMATIC STUDY GRID
      </text>

      <path
        d="M 20 410 C 170 380 220 435 350 408 S 580 385 800 440"
        fill="none"
        stroke="#92aa9d"
        stroke-width="2"
        opacity=".55"
      />

      ${extraBarrier}
      ${pathMarkup}
      ${markers}
    </svg>
  `;
}
function updateMapGeometry(svg) {

  // Update every metro line using the latest coordinates.
  for (const line of state.activeLines) {

    const selector = '[data-line-id="' + line.id + '"]';

    const path = svg.querySelector(selector);

    if (!path) continue;

    const d = line.stationIds
      .map(id => findZone(id))
      .filter(Boolean)
      .map((zone, index) => {
        const command = index === 0 ? 'M' : 'L';
        return command + ' ' + zone.x + ' ' + zone.y;
      })
      .join(' ');

    path.setAttribute('d', d);
  }

  // Move station circles and their labels.
  svg.querySelectorAll('.map-station').forEach(marker => {

    const zone = findZone(marker.dataset.stationId);

    if (!zone) return;

    const circle = marker.querySelector('circle');
    const label = marker.querySelector('text');

    if (circle) {
      circle.setAttribute('cx', zone.x);
      circle.setAttribute('cy', zone.y);
    }

    if (label) {
      label.setAttribute('x', zone.x + 12);
      label.setAttribute('y', zone.y - 11);
    }

  });
}


function bindStationDragging() {
  const svg = app.querySelector(
    '.designer-map-frame .network-map'
  );

  if (!svg) return;

  let draggedZone = null;
  let activePointerId = null;

  // Convert the mouse/touch position into SVG coordinates.
  function getSVGPosition(event) {
    const matrix = svg.getScreenCTM();

    if (!matrix) return null;

    const point = svg.createSVGPoint();

    point.x = event.clientX;
    point.y = event.clientY;

    return point.matrixTransform(matrix.inverse());
  }

  // Start dragging a station.
  svg.addEventListener('pointerdown', event => {
    const marker = event.target.closest?.('.map-station');

    if (!marker || event.button !== 0) return;

    const zone = findZone(marker.dataset.stationId);

    if (!zone) return;

    event.preventDefault();

    draggedZone = zone;
    activePointerId = event.pointerId;

    svg.classList.add('is-dragging');

    svg.setPointerCapture(activePointerId);
  });

  // Update station position while dragging.
  svg.addEventListener('pointermove', event => {
    if (
      !draggedZone ||
      event.pointerId !== activePointerId
    ) {
      return;
    }

    const position = getSVGPosition(event);

    if (!position) return;

    draggedZone.x = Math.max(
      20,
      Math.min(800, position.x)
    );

    draggedZone.y = Math.max(
      40,
      Math.min(455, position.y)
    );

    // Update the tracks and markers immediately.
    updateMapGeometry(svg);
  });

  // Finish dragging and recalculate the network.
  function finishDragging(event) {
    if (
      !draggedZone ||
      event.pointerId !== activePointerId
    ) {
      return;
    }

    draggedZone = null;

    const pointerId = activePointerId;
    activePointerId = null;

    svg.classList.remove('is-dragging');

    if (svg.hasPointerCapture(pointerId)) {
      svg.releasePointerCapture(pointerId);
    }

    // Measure the recalculation itself.
    const startTime = performance.now();

    const metrics = calculateMetrics(state.activeLines);

    const servedZoneIds = [
      ...new Set(
        state.activeLines.flatMap(line => line.stationIds)
      ),
    ];

    const servedSet = new Set(servedZoneIds);

    const unservedZoneIds = zoneData
      .filter(zone => !servedSet.has(zone.id))
      .map(zone => zone.id);

    // Refresh the generated-layout information.
    state.designerResult = {
      ...(state.designerResult ?? {}),
      trackKm: metrics.trackKm,
      budgetKm: state.budgetKm,
      withinBudget: metrics.trackKm <= state.budgetKm,
      servedZoneIds,
      unservedZoneIds,
      coveragePercent:
        (servedZoneIds.length / zoneData.length) * 100,
    };

    state.route = null;

    state.lastRecalculationMs =
      performance.now() - startTime;

    // Refresh the dashboard with the new measurements.
    render();
  }

  svg.addEventListener('pointerup', finishDragging);
  svg.addEventListener('pointercancel', finishDragging);
}

// --------------------------------------------------
// NAVIGATION AND APPLICATION SHELL
// --------------------------------------------------

function navItem(id, number, label) {
  return `
    <button
      class="nav-item ${state.page === id ? 'active' : ''}"
      data-page="${id}"
      type="button"
    >
      <span class="nav-number">${number}</span>
      <span>${label}</span>
    </button>
  `;
}

function shell(content) {
  const [title, subtitle] = pageInfo[state.page];

  app.innerHTML = `
    <div class="app-shell">

      <aside class="sidebar">

        <div class="brand-row">
          <div class="brand-mark">MW</div>

          <div class="brand-copy">
            <strong>METROWEAVER</strong>
            <span>CITY NETWORK LAB</span>
          </div>
        </div>

        <div class="sidebar-rule"></div>

        <div class="nav-heading">WORKSPACE</div>

        <nav class="main-nav" aria-label="Workspace navigation">
          ${navItem('overview', '01', 'Overview')}
          ${navItem('designer', '02', 'Network designer')}
          ${navItem('routes', '03', 'Route explorer')}
          ${navItem('compare', '04', 'Compare layouts')}
          ${navItem('data', '05', 'City data')}
        </nav>

        <div class="sidebar-study">
          <span>STUDY AREA</span>
          <strong>VASAI – VIRAR</strong>
          <small>20 CANDIDATE CATCHMENTS</small>
        </div>

      </aside>

      <main class="main-content">

        <header class="topbar">

          <div class="page-heading">
            <span class="eyebrow">
              TRANSIT NETWORK PLANNING / OJT PROJECT
            </span>

            <h1>${title}</h1>
            <p>${subtitle}</p>
          </div>

          <div class="workspace-badge">
            <i></i> PROTOTYPE WORKSPACE
          </div>

        </header>

        <section class="screen-content">
          ${content}
        </section>

        <footer class="footer-line">
          <span>METROWEAVER / VASAI–VIRAR</span>
          <span>
            SCHEMATIC PLANNING MODEL · NOT A FEASIBILITY STUDY
          </span>
        </footer>

      </main>
    </div>
  `;

  app.querySelectorAll('[data-page]').forEach(button => {
    button.addEventListener('click', () => {
      state.page = button.dataset.page;
      render();
    });
  });
}


// --------------------------------------------------
// REUSABLE KPI CARD
// --------------------------------------------------

function metricCard(label, value, note) {
  return `
    <article class="metric-card">
      <div class="metric-label">
        ${label}<i></i>
      </div>

      <strong>${value}</strong>
      <small>${note}</small>
    </article>
  `;
}


// --------------------------------------------------
// SCREEN 01 — OVERVIEW
// --------------------------------------------------

function renderOverview() {
  const metrics = calculateMetrics(getActiveLines());

  return `
    <div class="kpi-grid">

      ${metricCard(
        'NEIGHBOURHOOD COVERAGE',
        `${metrics.served} / ${metrics.total}`,
        'Zones served by current draft'
      )}

      ${metricCard(
        'TRACK ALLOCATION',
        `${fmt(metrics.trackKm)} km`,
        `Of a ${state.budgetKm} km planning budget`
      )}

      ${metricCard(
        'AVERAGE COMMUTE',
        `${fmt(metrics.averageMinutes)} min`,
        'Unweighted modelled journey time'
      )}

      ${metricCard(
        'AVERAGE TRANSFERS',
        fmt(metrics.averageTransfers),
        'Per reachable zone-pair journey'
      )}

    </div>

    <div class="overview-grid">

      <section class="panel overview-map-panel">

        <div class="panel-heading">
          <div>
            <h2>PROPOSED NETWORK MAP</h2>
            <p>${getActiveLines().length} conceptual lines · geometry is schematic</p>
          </div>

          <span class="panel-code">MAP / 001</span>
        </div>

        <div class="map-frame">
          ${renderMap(getActiveLines())}
        </div>

        <div class="line-legend">
          ${getActiveLines().map(line => `
            <span>
              <i style="--line:${line.colour}"></i>
              ${line.name.toUpperCase()}
            </span>
          `).join('')}
        </div>

      </section>

      <div class="overview-side">

        <section class="panel objective-panel">

          <div class="panel-heading">
            <div>
              <h2>DESIGN OBJECTIVE</h2>
              <p>Balance reach, time and cost.</p>
            </div>
          </div>

          <h3>A useful design exposes trade-offs</h3>

          <p>
            Instead of hiding all trade-offs behind one score.
          </p>

          <div class="bar-label">
            <span>ILLUSTRATIVE BUDGET USE</span>
            <b>${fmt(metrics.budgetUse, 0)}%</b>
          </div>

          <div class="meter-track">
            <span style="width:${Math.min(100, metrics.budgetUse)}%"></span>
          </div>

          <small class="small-note">
            Track use is calculated from the current schematic line segments.
          </small>

        </section>

        <section class="panel checklist-panel">

          <div class="panel-heading">
            <div>
              <h2>PROJECT CHECKLIST</h2>
              <p>Next validation tasks</p>
            </div>
          </div>

          <ul class="check-list">

            <li>
              <i class="check-mark">✓</i>
              <div>
                <b>Study area selected</b>
                <small>20 candidate zones</small>
              </div>
            </li>

            <li>
              <i class="check-mark pending">○</i>
              <div>
                <b>Rules to validate</b>
                <small>Speed and transfer penalty</small>
              </div>
            </li>

            <li>
              <i class="check-mark pending">○</i>
              <div>
                <b>Source city data</b>
                <small>Ward populations and barriers</small>
              </div>
            </li>

          </ul>

          <button class="text-link" data-goto="data">
            OPEN CITY DATA →
          </button>

        </section>

      </div>
    </div>
  `;
}


// --------------------------------------------------
// SCREEN 02 — NETWORK DESIGNER
// --------------------------------------------------

function renderDesigner() {
  const metrics = calculateMetrics(getActiveLines());
  const displayedTrackKm =
  state.designerResult?.trackKm ?? metrics.trackKm;
  return `

    <div class="designer-grid">

      <section class="panel constraint-panel">

        <div class="panel-heading">
          <div>
            <h2>DESIGN CONSTRAINTS</h2>
            <p>Planning assumptions</p>
          </div>

          <span class="panel-code">INPUT / 01</span>
        </div>

        <label class="field-label" for="budget-input">
          TRACK BUDGET
        </label>

        <div class="field-value">
          <input
            id="budget-input"
            type="number"
            min="10"
            max="120"
            step="1"
            value="${state.budgetKm}"
          >
          <span>km</span>
        </div>

        <label class="field-label" for="line-count">
          NUMBER OF LINES
        </label>

        <select id="line-count" class="field-value select-field">
          <option value="2" ${state.lineCount === 2 ? 'selected' : ''}>
            2 lines
          </option>
          <option value="3" ${state.lineCount === 3 ? 'selected' : ''}>
            3 lines
          </option>
        </select>

        <label class="field-label" for="transfer-input">
          TRANSFER PENALTY
        </label>

        <div class="field-value">
          <input
            id="transfer-input"
            type="number"
            min="0"
            max="20"
            value="${state.transferPenalty}"
          >
          <span>min</span>
        </div>

        <label class="field-label" for="speed-select">
          AVERAGE TRAIN SPEED
        </label>

        <select id="speed-select" class="field-value select-field">
          <option ${state.speedKmh === 25 ? 'selected' : ''}>
            25 km/h
          </option>
          <option ${state.speedKmh === 30 ? 'selected' : ''}>
            30 km/h
          </option>
          <option ${state.speedKmh === 35 ? 'selected' : ''}>
            35 km/h
          </option>
          <option ${state.speedKmh === 40 ? 'selected' : ''}>
            40 km/h
          </option>
        </select>

        <label class="field-label map-edit-label">
          MAP EDITING
        </label>

        <label class="barrier-toggle">
          <input
            id="barrier-toggle"
            type="checkbox"
            ${state.showBarrier ? 'checked' : ''}
          >
          <span>Toggle water-barrier overlay</span>
        </label>

        <button
          class="primary-button full-button"
          id="generate-network"
        >
          ${state.generated ? 'REGENERATE NETWORK' : 'GENERATE NETWORK'}
        </button>

        <p class="panel-footnote">
        The automatic designer uses multi-start
        nearest-neighbour search and 2-opt improvement.
        The track budget is enforced during generation.
        </p>

      </section>

      <section class="panel canvas-panel">

        <div class="panel-heading">
          <div>
            <h2>DESIGN CANVAS</h2>
            <p>Drag station markers to preview map edits.</p>
          </div>

          <span class="panel-code">CANVAS / 02</span>
        </div>

        <div class="map-frame designer-map-frame">
          ${renderMap(getActiveLines(), {
          barrier: state.showBarrier,
          editable: true,
        })}




        </div>

        <div class="designer-legend">
          ${getActiveLines().map(line => `
            <span>
              <i style="--line:${line.colour}"></i>
              ${line.name.toUpperCase()}
            </span>
          `).join('')}
        </div>

        <div class="designer-stats">

          <div>
            <strong>${fmt(displayedTrackKm)} km</strong>
            <small>Track used / ${state.budgetKm} km budget</small>
          </div>

          <div>
            <strong>${getActiveLines().length}</strong>
            <small>Lines configured</small>
          </div>

          <div>
            <strong>${state.generated ? 'GENERATED' : 'DRAFT'}</strong>
            <small>Designer status</small>
          </div>

        </div>

        <div class="recalc-note">
          ${
            state.lastRecalculationMs === null
              ? 'Recalculation time will appear after generating the network.'
              : `Last full recalculation: ${state.lastRecalculationMs.toFixed(2)} ms`
          }
        </div>

      </section>

    </div>
  `;
}


// --------------------------------------------------
// ROUTE RESULT
// --------------------------------------------------

function routeResultMarkup(result) {
  if (!result) {
    return `
      <div class="route-empty">
        <div class="route-empty-mark">↗</div>
        <h3>Plan a journey</h3>
        <p>
          Select two neighbourhoods and calculate a suggested route.
        </p>
      </div>
    `;
  }

  if (!result.reachable) {
    return `
      <div class="route-empty">
        <h3>No connected route found</h3>
        <p>
          These zones are not connected in the current network.
          Try another pair or generate a different layout.
        </p>
      </div>
    `;
  }

  const lineName = id =>
    lineCatalog.find(line => line.id === id)?.name ?? id;

  return `
    <div class="journey-result">

      <div class="journey-topline">
        <div>
          <span class="eyebrow">SUGGESTED JOURNEY</span>
          <h2>
            ${findZone(state.originId).name}
            <span>→</span>
            ${findZone(state.destinationId).name}
          </h2>
        </div>

        <span class="result-chip">MODEL RESULT</span>
      </div>

      <div class="journey-kpis">

        <div class="journey-time">
          <strong>${fmt(result.minutes, 0)} min</strong>
          <small>TOTAL MODELLED JOURNEY TIME</small>
        </div>

        <div>
          <b>${result.transfers}</b>
          <small>TRANSFERS</small>
        </div>

        <div>
          <b>${fmt(result.distanceKm)} km</b>
          <small>ROUTE LENGTH</small>
        </div>

        <div>
          <b>${result.lineIds.length}</b>
          <small>LINES USED</small>
        </div>

      </div>

      <div class="journey-stops">
        <div class="stop-line"></div>

        ${result.path.map((id, index) => {
          const zone = findZone(id);
          const leg = result.legs[index];

          const isFirst = index === 0;
          const isLast = index === result.path.length - 1;

          const detail = isFirst
            ? 'Journey origin'
            : isLast
              ? 'Journey destination'
              : `Continue on ${lineName(leg?.lineId)}`;

          const time = index === 0
            ? 'START'
            : `${fmt(
                result.legs
                  .slice(0, index)
                  .reduce(
                    (sum, x) =>
                      sum +
                      x.rideMinutes +
                      (x.transferAdded ? state.transferPenalty : 0),
                    0
                  ),
                0
              )} MIN`;

          return `
            <div class="stop-row">

              <span class="stop-dot ${isFirst || isLast ? 'endpoint' : ''}"></span>

              <div>
                <b>${zone.name}</b>
                <small>${detail}</small>
              </div>

              <span class="stop-time">${time}</span>

            </div>
          `;
        }).join('')}

      </div>

      <p class="small-note">
        Travel time uses ${state.speedKmh} km/h average speed,
        0.5 min segment dwell and ${state.transferPenalty}
        min per line change. Schematic estimates only.
      </p>

    </div>
  `;
}


// --------------------------------------------------
// SCREEN 03 — ROUTE EXPLORER
// --------------------------------------------------

function renderRoutes() {
  const options = zoneData.map(zone => `
    <option
      value="${zone.id}"
      ${state.originId === zone.id ? 'selected' : ''}
    >
      ${zone.name}
    </option>
  `).join('');

  const destinationOptions = zoneData.map(zone => `
    <option
      value="${zone.id}"
      ${state.destinationId === zone.id ? 'selected' : ''}
    >
      ${zone.name}
    </option>
  `).join('');

  return `
    <div class="route-grid">

      <section class="panel route-form-panel">

        <div class="panel-heading">
          <div>
            <h2>PLAN A JOURNEY</h2>
            <p>Select origin and destination</p>
          </div>

          <span class="panel-code">INPUT / 03</span>
        </div>

        <label class="field-label" for="origin-select">
          FROM NEIGHBOURHOOD
        </label>

        <select class="field-value select-field" id="origin-select">
          ${options}
        </select>

        <label class="field-label" for="destination-select">
          TO NEIGHBOURHOOD
        </label>

        <select class="field-value select-field" id="destination-select">
          ${destinationOptions}
        </select>

        <label class="field-label" for="preference-select">
          JOURNEY PREFERENCE
        </label>

        <select class="field-value select-field" id="preference-select">
          <option ${state.routePreference === 'Fastest journey' ? 'selected' : ''}>
            Fastest journey
          </option>
          <option ${state.routePreference === 'Fewest transfers' ? 'selected' : ''}>
            Fewest transfers
          </option>
        </select>

        <button
          class="primary-button full-button route-submit"
          id="find-route"
        >
          FIND ROUTE
        </button>

        <p class="panel-footnote">
          Dijkstra's algorithm searches the current graph
          and includes a transfer-time penalty.
        </p>

      </section>

      <section class="panel route-result-panel">
        ${routeResultMarkup(state.route)}
      </section>

    </div>
  `;
}


// --------------------------------------------------
// COMPARISON METRICS
// --------------------------------------------------

function metricBar(label, value, max, suffix = '') {
  const percent = Math.max(
    0,
    Math.min(100, (value / max) * 100)
  );

  return `
    <div class="compare-metric">
      <span>${label}</span>
      <div class="compare-bar">
        <i style="width:${percent}%"></i>
      </div>
      <b>${suffix || fmt(value, 1)}</b>
    </div>
  `;
}

function renderCompareCard(title, subtitle, lines, id) {
  const metrics = calculateMetrics(lines);

  return `
    <section class="panel compare-card">

      <div class="compare-card-heading">
        <div>
          <h2>${title}</h2>
          <p>${subtitle}</p>
        </div>

        <span class="panel-code">LAYOUT ${id}</span>
      </div>

      <div class="map-frame compare-map-frame">
        ${renderMap(lines, { compact: true })}
      </div>

      <div class="compare-metrics">

        ${metricBar(
          'Coverage',
          metrics.served / metrics.total * 100,
          100,
          `${Math.round(metrics.served / metrics.total * 100)}%`
        )}

        ${metricBar(
          'Average commute',
          metrics.averageMinutes ?? 0,
          60,
          `${fmt(metrics.averageMinutes)} min`
        )}

        ${metricBar(
          'Average transfers',
          metrics.averageTransfers ?? 0,
          2,
          fmt(metrics.averageTransfers)
        )}

        ${metricBar(
          'Budget used',
          metrics.budgetUse,
          100,
          `${fmt(metrics.budgetUse, 0)}%`
        )}

      </div>

      <button
        class="${state.activeCompare === id ? 'secondary-button selected-button' : 'primary-button'} full-button"
        data-use-layout="${id}"
      >
        ${state.activeCompare === id
          ? 'ACTIVE LAYOUT'
          : `USE LAYOUT ${id}`
        }
      </button>

    </section>
  `;
}


// --------------------------------------------------
// SCREEN 04 — COMPARE LAYOUTS
// --------------------------------------------------

function renderCompare() {
  return `
    <div class="compare-intro">
      <span class="eyebrow">SCENARIO COMPARISON</span>

      <p>
        Both layouts are evaluated against the same 20-zone sample
        dataset and travel assumptions.
      </p>
    </div>

    <div class="compare-grid">

      ${renderCompareCard(
        'A / BALANCED REACH',
        'Illustrative scenario · high efficiency with core coverage',
        lineCatalog,
        'A'
      )}

      ${renderCompareCard(
        'B / WIDER COVERAGE',
        'Alternative scenario · route alignment has been adjusted',
        alternateLines,
        'B'
      )}

    </div>
  `;
}


// --------------------------------------------------
// SCREEN 05 — CITY DATA & BARRIERS
// --------------------------------------------------

function renderData() {
  const rows = zoneData.map((zone, index) => `
    <tr>
      <td>${String(index + 1).padStart(2, '0')}</td>
      <td>${zone.name}</td>
      <td><span class="pending-value">Not verified</span></td>
      <td>Schematic</td>
      <td><span class="status-pending">Needs source</span></td>
    </tr>
  `).join('');

  return `
    <div class="data-grid">

      <section class="panel data-table-panel">

        <div class="panel-heading">
          <div>
            <h2>STUDY-AREA CATCHMENTS</h2>
            <p>
              20 provisional neighbourhood zones ·
              verify before simulation
            </p>
          </div>

          <span class="panel-code">DATA / 005</span>
        </div>

        <div class="table-wrap">

          <table class="data-table">

            <thead>
              <tr>
                <th>ID</th>
                <th>CATCHMENT ZONE</th>
                <th>POPULATION</th>
                <th>MAP POSITION</th>
                <th>VALIDATION</th>
              </tr>
            </thead>

            <tbody>
              ${rows}
            </tbody>

          </table>

        </div>

      </section>

      <aside class="panel source-panel">

        <div class="panel-heading">
          <div>
            <h2>SOURCE REGISTER</h2>
            <p>Data provenance and validation</p>
          </div>
        </div>

        <div class="source-entry">
          <div>
            <b>VVCMC ward formation</b>
            <span class="source-state">FOUND</span>
          </div>
          <p>
            Ward boundaries and ward-level population totals.
          </p>
        </div>

        <div class="source-entry">
          <div>
            <b>Census material</b>
            <span class="source-state">RECONCILE</span>
          </div>
          <p>
            Reference year and catchment matching.
          </p>
        </div>

        <div class="source-entry">
          <div>
            <b>OpenStreetMap</b>
            <span class="source-state">TO EXTRACT</span>
          </div>
          <p>
            Candidate roads, station geometry and water features.
          </p>
        </div>

        <div class="source-entry">
          <div>
            <b>Manual review</b>
            <span class="source-state">PENDING</span>
          </div>
          <p>
            Verify catchment boundaries and barrier assumptions.
          </p>
        </div>

        <div class="source-warning">
          NO UNSOURCED POPULATION FIGURES
        </div>

      </aside>

    </div>
  `;
}


// --------------------------------------------------
// MAIN RENDER FUNCTION
// --------------------------------------------------

function render() {
  const content = {
    overview: renderOverview,
    designer: renderDesigner,
    routes: renderRoutes,
    compare: renderCompare,
    data: renderData,
  }[state.page]();

  shell(content);
  bindScreenEvents();
}


// --------------------------------------------------
// EVENT HANDLERS
// --------------------------------------------------

function bindScreenEvents() {

  // Navigation buttons

  app.querySelectorAll('[data-goto]').forEach(button => {
    button.addEventListener('click', () => {
      state.page = button.dataset.goto;
      render();
    });
  });


  // Track budget

  const budgetInput = app.querySelector('#budget-input');

  if (budgetInput) {
    budgetInput.addEventListener('change', () => {
      state.budgetKm = Math.max(
        10,
        Math.min(120, Number(budgetInput.value) || 45)
      );

      render();
    });
  }


  // Number of lines

  const lineCount = app.querySelector('#line-count');

  if (lineCount) {
    lineCount.addEventListener('change', () => {
      state.lineCount = Number(lineCount.value);
    });
  }


  // Transfer penalty

  const transferInput = app.querySelector('#transfer-input');

  if (transferInput) {
    transferInput.addEventListener('change', () => {
      state.transferPenalty = Math.max(
        0,
        Math.min(20, Number(transferInput.value) || 0)
      );
    });
  }


  // Train speed

  const speedSelect = app.querySelector('#speed-select');

  if (speedSelect) {
    speedSelect.addEventListener('change', () => {
      state.speedKmh = Number(
        speedSelect.value.replace(' km/h', '')
      );
    });
  }


  // Water barrier preview

  const barrierToggle = app.querySelector('#barrier-toggle');

  if (barrierToggle) {
    barrierToggle.addEventListener('change', () => {
      state.showBarrier = barrierToggle.checked;
      render();
    });
  }


  // Generate network

  
  // Generate network using the search-and-improve algorithm.

  const generateButton = app.querySelector('#generate-network');

  if (generateButton) {
    generateButton.addEventListener('click', () => {

      const start = performance.now();

      const result = generateMetroLayout({
        zones: zoneData,
        budgetKm: state.budgetKm,
        lineCount: state.lineCount,
        lineStyles: lineCatalog,
      });

      if (!result.success) {
        alert(result.message);
        return;
      }

      state.activeLines = result.lines;
      state.generated = true;
      state.route = null;
      state.designerResult = result;

      calculateMetrics(state.activeLines);

      state.lastRecalculationMs =
        performance.now() - start;

      console.log('Generated metro layout:', result);

      render();
    });
  }

  // Route origin

  const originSelect = app.querySelector('#origin-select');

  if (originSelect) {
    originSelect.addEventListener('change', () => {
      state.originId = originSelect.value;
    });
  }


  // Route destination

  const destinationSelect =
    app.querySelector('#destination-select');

  if (destinationSelect) {
    destinationSelect.addEventListener('change', () => {
      state.destinationId = destinationSelect.value;
    });
  }


  // Route preference

  const preferenceSelect =
    app.querySelector('#preference-select');

  if (preferenceSelect) {
    preferenceSelect.addEventListener('change', () => {
      state.routePreference = preferenceSelect.value;
    });
  }


  // Find shortest route

  const findRouteButton = app.querySelector('#find-route');

  if (findRouteButton) {
    findRouteButton.addEventListener('click', () => {
      state.route = dijkstra(
        state.originId,
        state.destinationId
      );

      render();
    });
  }


  // Activate comparison layout

  app.querySelectorAll('[data-use-layout]').forEach(button => {
    button.addEventListener('click', () => {

      state.activeCompare = button.dataset.useLayout;

      const chosen = state.activeCompare === 'A'
        ? lineCatalog
        : alternateLines;

      state.activeLines = chosen.map(line => ({
        ...line,
        stationIds: [...line.stationIds],
      }));

      state.generated = true;
      state.page = 'overview';

      render();
    });
  });
  bindStationDragging();
}


// --------------------------------------------------
// START METROWEAVER
// --------------------------------------------------

render();