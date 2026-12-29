# MetroWeaver — Vasai–Virar Metro Network Prototype

A browser-based, low-fidelity metro network planning prototype for a provisional 20-zone study area across the Vasai–Virar corridor in Maharashtra.

> **Project status:** Stage 3 — Low-Fidelity Working Prototype  
> **Important:** This is an educational schematic model, not a transport feasibility study, engineering design, or source of real-world travel advice.

## Overview

MetroWeaver lets a user inspect a sample city dataset, generate a two-line conceptual network within a configurable track-length budget, edit station positions on an SVG map, calculate journeys through the active network, and compare two illustrative layouts.

The Stage 3 implementation prioritises an end-to-end working journey using provisional sample data. It is intentionally not presented as a validated geographical or transport-planning model.

## Screenshots

### 1. Overview

The overview presents neighbourhood coverage, track allocation, average modelled commute, average transfers, and the active schematic network.

![MetroWeaver overview](docs/screenshots/01-overview.png)

### 2. Network designer — generated layout

The designer accepts a track budget and line count, then generates a two-line proposal using a multi-start nearest-neighbour search followed by 2-opt improvement.

![Generated network](docs/screenshots/02-network-designer-generated.png)

### 3. Network designer — after station editing

Station markers can be dragged on the schematic SVG map. The line geometry and track metrics are recalculated after the edit.

![Network after station edit](docs/screenshots/03-network-designer-after-station-edit.png)

### 4. Route explorer — before station editing

The route explorer calculates a journey through the generated network and displays the path, estimated time, distance, transfers, and lines used.

![Route before station edit](docs/screenshots/04-route-explorer-before-station-edit.png)

### 5. Route explorer — after station editing

The route is recalculated against the edited network. In this captured example, the Papdy–Arnala model result changed from 50 minutes / 18.8 km to 57 minutes / 22.3 km after the station edit.

![Route after station edit](docs/screenshots/05-route-explorer-after-station-edit.png)

### 6. Compare layouts

Two predefined illustrative alternatives are shown side by side using the same sample zones and model assumptions.

![Compare layouts](docs/screenshots/06-compare-layouts.png)

### 7. City data and barriers

The table lists the 20 provisional study zones and their current validation status. Population remains unverified and map positions are schematic.

![City data and barriers](docs/screenshots/07-city-data-and-barriers.png)

### 8. Automated tests and production build

The recorded verification run shows 22 passing automated tests and a successful Vite production build. Run the commands below again against the final repository before treating this as the latest verification.

![Test and build output](docs/screenshots/08-tests-and-production-build.png)

## Implemented in this Stage 3 prototype

- Five-screen interface: Overview, Network Designer, Route Explorer, Compare Layouts, and City Data.
- Versioned JSON city dataset with 20 provisional neighbourhood/catchment records.
- Weighted, undirected adjacency-list graph construction.
- Schematic segment-length and ride-time calculations.
- Dijkstra shortest-path routing with line-aware transfer counting and a configurable transfer penalty.
- Journey preference for fastest route or fewest transfers.
- Two-line automatic layout generation using multi-start nearest-neighbour search and 2-opt local improvement.
- Track-budget validation during automatic layout generation.
- Draggable station markers, live SVG line-geometry updates, and recalculation of track and journey metrics after a drag.
- Recalculation duration displayed in milliseconds.
- Side-by-side comparison of two predefined sample layouts.
- Vitest unit tests for the graph builder, Dijkstra router, and line designer.

## Technology stack

- **JavaScript (ES modules)** — application logic and algorithms.
- **Vite** — local development server and production bundling.
- **HTML and CSS** — interface and visual styling.
- **SVG** — schematic network map and draggable station markers.
- **JSON** — local city dataset.
- **Vitest** — automated unit tests.

## Project structure

```text
metroweaver/
├── index.html
├── package.json
├── public/
│   └── data/
│       └── vasai-virar.json
├── src/
│   ├── algorithms/
│   │   ├── dijkstra.js
│   │   └── lineDesigner.js
│   ├── graph/
│   │   └── buildGraph.js
│   ├── styles/
│   │   ├── tokens.css
│   │   └── layout.css
│   └── main.js
├── tests/
│   ├── dijkstra.test.js
│   ├── graph.test.js
│   └── lineDesigner.test.js
└── docs/
    └── screenshots/
```

## Getting started

### Requirements

- Node.js 22 or a compatible current LTS release.
- npm (installed with Node.js).

### Install dependencies

```bash
npm install
```

### Start the development server

```bash
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173/`.

### Run automated tests

```bash
npm run test
```

### Create a production build

```bash
npm run build
```

The production files are written to `dist/`.

On Windows PowerShell, if the `npm` command is blocked by script execution policy, use `npm.cmd` instead (for example, `npm.cmd run test`).

## How the model works

### City data

The application loads `public/data/vasai-virar.json`. Each candidate zone has an ID, name, and schematic SVG coordinates. Population and geographic coordinate fields remain unverified/null until defensible source data and a catchment crosswalk are available.

### Graph builder

The graph builder converts each ordered metro-line station sequence into an undirected adjacency list. Consecutive stations on a line become connected edges. Each edge stores its schematic distance, line ID, and modelled ride time.

The current schematic distance conversion uses the SVG coordinate difference multiplied by a fixed scale factor. These values are useful for demonstrating graph algorithms and comparing edits, but they are not measured real-world kilometres.

### Route engine

Dijkstra's algorithm searches states identified by both station and current line. This allows the model to add a transfer penalty when a journey changes lines and to report the number of transfers. The route result includes the station sequence, modelled journey minutes, schematic distance, transfers, and lines used.

### Automatic line designer

The Stage 3 designer evaluates candidate station orders from multiple starting zones using nearest-neighbour search, improves candidates with 2-opt, selects a route that fits the configured schematic track budget, and partitions the route into two connected line sequences that share an interchange. This is a heuristic demonstration, not an exact optimiser or a demand-weighted network design solver.

## Current limitations and work remaining

The following limitations are intentional and must be considered when interpreting the prototype:

1. **Two lines in Stage 3:** the current prototype target is two lines. Three-line design is reserved for the later core-build/final stage.
2. **Schematic geography:** map positions are drawing coordinates, not validated latitude/longitude. The distance scale is illustrative and must not be interpreted as surveyed alignment length.
3. **Population provenance:** the 20 neighbourhoods are provisional candidate catchments. Population values are not verified and are not used as real demand weights.
4. **Barriers:** the water-barrier control is currently a visual overlay/preview. Barrier geometry is not yet enforced by graph construction, route finding, or automatic line generation.
5. **Scenario persistence:** generated and manually edited layouts are held in the current browser session. Save/load persistence and JSON scenario import/export are not yet implemented.
6. **Layout comparison:** Layout A and Layout B are predefined illustrative alternatives, not two independently saved user scenarios.
7. **Line-design objective:** the current heuristic does not yet implement the full demand-weighted objective or all candidate moves described in the Stage 1 architecture.
8. **Metrics:** current commute and transfer averages are unweighted averages over reachable zone pairs because validated zone-level population/demand data is not available.
9. **Validation evidence:** broader user testing, hand-calculated route comparisons, and repeated performance measurements remain to be completed.

The Stage 1 architecture identifies three lines as the final acceptance target while treating two lines as the Stage 3 working-prototype milestone. This repository documents the Stage 3 scope accordingly.

## Test coverage

The recorded Vitest run contains **22 passing tests across three test files**:

- `tests/graph.test.js` — graph creation, bidirectional edges, segment distance, travel-time calculation, line identity, and invalid input.
- `tests/dijkstra.test.js` — direct routes, shortest-path selection, transfer penalties, fewest-transfers preference, unreachable destinations, identical endpoints, and invalid penalties.
- `tests/lineDesigner.test.js` — two-line generation, coverage, budget enforcement, shared interchange, three-line option, budget-limited coverage, insufficient budget, and invalid line counts.

Commands:

```bash
npm run test
npm run build
```

**Finalisation note:** the 22-test and production-build screenshots in this repository are the last recorded successful run. Re-run both commands after the final source edits and before submitting the repository.

## Stage 3 demonstration flow

A reviewer can reproduce the main prototype journey:

1. Open the application and review the 20 provisional zones on City Data.
2. Open Network Designer and set the track budget (for example, 45 km) and two lines.
3. Generate the network and inspect track use and coverage.
4. Open Route Explorer, select an origin and destination (for example, Papdy to Arnala), and calculate a journey.
5. Return to Network Designer, drag a station, and observe the updated line geometry, track metric, and recalculation time.
6. Return to Route Explorer and calculate the journey again against the edited network.
7. Open Compare Layouts to inspect the two illustrative alternatives.

## Disclaimer

MetroWeaver is an educational prototype for demonstrating graph construction, shortest-path search, heuristic line generation, interactive SVG editing, and basic network metrics. It is not a validated metro proposal, transport feasibility study, GIS analysis, engineering design, or substitute for official planning data.
