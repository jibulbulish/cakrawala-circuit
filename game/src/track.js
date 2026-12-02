// The circuit: a closed Catmull-Rom spline through ten control points, sampled into a dense
// polyline, plus everything that is fixed about the track — its length, its curvature, the
// start/finish line, the grid slots and the scenery that never moves (trees, tyre walls, the
// grandstand). Cars ask the track where the road is; the renderer asks it what to paint.

import { TRACK_HALF_WIDTH } from './config.js';

/** The circuit's shape: a long main straight, a hairpin, S-curves and a fast sweeper. */
const CONTROL_POINTS = [
  [645, 1620],
  [840, 960],
  [1470, 630],
  [2280, 600],
  [2970, 840],
  [3330, 1470],
  [3090, 2070],
  [2430, 2340],
  [1620, 2220],
  [1050, 1980],
];

/** How many samples the spline is cut into: one every few world units. */
const SAMPLES = 1200;

/** A point on the closed Catmull-Rom spline at parameter t (0..1 across one segment span). */
function catmullRomPoint(points, segment, t) {
  const count = points.length;
  const p0 = points[(segment - 1 + count) % count];
  const p1 = points[segment % count];
  const p2 = points[(segment + 1) % count];
  const p3 = points[(segment + 2) % count];
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

/** Wrap a distance into [0, length). */
function wrapDistance(distance, length) {
  return ((distance % length) + length) % length;
}

/**
 * Build the track: sample the spline, measure each sample's arc length from the start line and
 * its curvature, and scatter the scenery with the seeded generator so it never moves.
 * The start/finish line sits on the long top straight (near control point 3).
 */
export function createTrack(random) {
  const points = [];
  for (let index = 0; index < SAMPLES; index += 1) {
    const span = (index / SAMPLES) * CONTROL_POINTS.length;
    points.push(catmullRomPoint(CONTROL_POINTS, Math.floor(span), span - Math.floor(span)));
  }
  // Arc length at each sample, measured from sample 0.
  const arc = [0];
  for (let index = 1; index <= SAMPLES; index += 1) {
    const a = points[index - 1];
    const b = points[index % SAMPLES];
    arc.push(arc[index - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = arc[SAMPLES];
  // Heading and curvature at each sample, from its neighbours. `inside` says which side of
  // the road the corner's centre is on (+1 left of travel, -1 right): the chord's midpoint
  // always lies inside the bend.
  const heading = [];
  const curvature = [];
  const inside = [];
  for (let index = 0; index < SAMPLES; index += 1) {
    const a = points[(index - 1 + SAMPLES) % SAMPLES];
    const b = points[(index + 1) % SAMPLES];
    heading.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
    let turn = heading[index] - Math.atan2(points[index][1] - a[1], points[index][0] - a[0]);
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    curvature.push(Math.abs(turn));
    const midX = (a[0] + b[0]) / 2 - points[index][0];
    const midY = (a[1] + b[1]) / 2 - points[index][1];
    const lateral = midX * -Math.sin(heading[index]) + midY * Math.cos(heading[index]);
    inside.push(Math.abs(lateral) < 0.5 ? 0 : Math.sign(lateral));
  }
  // The start line is the sample nearest the middle of the top straight.
  let startIndex = 0;
  let startDistance = Infinity;
  for (let index = 0; index < SAMPLES; index += 1) {
    const d = Math.hypot(points[index][0] - 1875, points[index][1] - 615);
    if (d < startDistance) {
      startDistance = d;
      startIndex = index;
    }
  }
  const startArc = arc[startIndex];

  // Scenery: trees well clear of the asphalt, tyre stacks hugging two corners, a sand trap
  // outside the hairpin. Positions are fixed by the seed, so every visit looks the same.
  const trees = [];
  let guard = 0;
  while (trees.length < 90 && guard < 3000) {
    guard += 1;
    const x = 150 + random() * 3600;
    const y = 150 + random() * 2400;
    let clear = true;
    for (let index = 0; index < SAMPLES; index += 12) {
      if (Math.hypot(points[index][0] - x, points[index][1] - y) < TRACK_HALF_WIDTH + 46) {
        clear = false;
        break;
      }
    }
    if (clear) trees.push({ x, y, radius: 13 + random() * 12, shade: random() });
  }
  const tyreWalls = [];
  for (const [cx, cy, count, spread] of [[3090, 1140, 9, 0.5], [1140, 1770, 8, 0.45]]) {
    for (let index = 0; index < count; index += 1) {
      tyreWalls.push({ x: cx + (random() - 0.5) * 285, y: cy + (random() - 0.5) * 195 * spread + index * 2, radius: 9 + random() * 3 });
    }
  }

  /** The centreline point `distance` units past the start line, with its heading. */
  function pointAt(distance) {
    const d = wrapDistance(distance + startArc, length);
    let low = 0;
    let high = SAMPLES;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (arc[mid] < d) low = mid + 1;
      else high = mid;
    }
    const index = Math.max(1, low);
    const span = arc[index] - arc[index - 1] || 1;
    const f = (d - arc[index - 1]) / span;
    const a = points[index - 1];
    const b = points[index % SAMPLES];
    return {
      x: a[0] + (b[0] - a[0]) * f,
      y: a[1] + (b[1] - a[1]) * f,
      heading: heading[index % SAMPLES],
      index: index % SAMPLES,
    };
  }

  /** The sharpest bend in the next `ahead` units past `distance` (0 on a straight). */
  function maxCurvatureAhead(distance, ahead) {
    let worst = 0;
    const steps = Math.max(1, Math.round(ahead / 12));
    for (let step = 0; step <= steps; step += 1) {
      const p = pointAt(distance + (ahead * step) / steps);
      if (curvature[p.index] > worst) worst = curvature[p.index];
    }
    return worst;
  }

  /**
   * The sample nearest (x, y), searching a window around `hintIndex` and the whole loop when
   * the car has jumped. Returns the sample, the distance from the centreline (signed: positive
   * is left of the direction of travel) and the distance past the start line.
   */
  function nearestTo(x, y, hintIndex) {
    let best = -1;
    let bestDistance = Infinity;
    const search = (from, to) => {
      for (let index = from; index < to; index += 1) {
        const i = ((index % SAMPLES) + SAMPLES) % SAMPLES;
        const dx = points[i][0] - x;
        const dy = points[i][1] - y;
        const d = dx * dx + dy * dy;
        if (d < bestDistance) {
          bestDistance = d;
          best = i;
        }
      }
    };
    search(hintIndex - 70, hintIndex + 70);
    // The car left the window (a reset, a collision): search the whole loop once.
    const first = ((hintIndex - 70) % SAMPLES + SAMPLES) % SAMPLES;
    const last = ((hintIndex + 69) % SAMPLES + SAMPLES) % SAMPLES;
    if (best === first || best === last) {
      bestDistance = Infinity;
      search(0, SAMPLES);
    }
    const p = points[best];
    const h = heading[best];
    const lateral = (x - p[0]) * -Math.sin(h) + (y - p[1]) * Math.cos(h);
    const along = wrapDistance(arc[best] - startArc, length);
    return { index: best, distance: Math.sqrt(bestDistance), lateral, along, heading: h };
  }

  /** A grid slot `row` back from the line and `side` (-1 left, 1 right) across it. */
  function gridSlot(row, side) {
    const line = pointAt(-39 - row * 78);
    const across = side * 36;
    return {
      x: line.x + -Math.sin(line.heading) * across,
      y: line.y + Math.cos(line.heading) * across,
      heading: line.heading,
    };
  }

  return {
    points,
    arc,
    length,
    heading,
    curvature,
    inside,
    startIndex,
    startArc,
    trees,
    tyreWalls,
    pointAt,
    maxCurvatureAhead,
    nearestTo,
    gridSlot,
  };
}
