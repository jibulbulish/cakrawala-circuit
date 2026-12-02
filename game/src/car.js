// One racing car: its arcade driving model (throttle, brake, steering, grip and drift), the
// rival drivers that steer it along the racing line, and the bumps between cars. A car is a
// point with a heading and a speed; the renderer draws the body around it.

import { CAR, TRACK_HALF_WIDTH } from './config.js';

/** Create a car for `driver` on its grid slot. */
export function createCar(driver, slot) {
  return {
    driver,
    x: slot.x,
    y: slot.y,
    heading: slot.heading,
    speed: 0,
    /** Signed sideways slide, world units a second: what a drift looks and feels like. */
    slide: 0,
    offTrack: false,
    scraping: false,
    drifting: false,
    /** Nearest track sample, kept as a hint so the next lookup stays cheap. */
    sampleHint: 0,
    /** Distance along the circuit from the start line, this lap. */
    along: 0,
    /** Unwrapped distance raced from the front of the grid; the running order sorts on it. */
    progress: 0,
    /** How far this car has raced in total: lap * length + along. */
    totalDistance: 0,
    finished: false,
    finishTime: 0,
  };
}

/** How far ahead a rival looks down the road, in world units, when it picks its target. */
const AI_LOOKAHEAD = 225;
/** How far a rival aims off the centreline to take the racing line through a bend. */
const AI_LINE_OFFSET = 34;

/**
 * Steer `car` toward a point `ahead` units down the racing line and hold the pace the bend
 * ahead allows. Returns { steer, throttle, brake } in the same shape a player's hands give.
 */
export function driveRacingLine(car, track, pace) {
  const bend = track.maxCurvatureAhead(car.along, 390);
  // A bend's safe speed falls as the bend sharpens: v = sqrt(grip / curvature), capped.
  const cornerSpeed = Math.min(CAR.topSpeed, Math.sqrt(17500 / Math.max(bend, 0.003)));
  const targetSpeed = Math.min(CAR.topSpeed * pace, cornerSpeed);
  const line = track.pointAt(car.along + AI_LOOKAHEAD);
  const bendSide = track.inside[line.index] || 0;
  // The racing line cuts the apex; each driver holds its own line across the road, so the
  // field spreads out instead of queuing nose to tail.
  const side = Math.max(-56, Math.min(56, bendSide * AI_LINE_OFFSET + (car.driver.lineOffset || 0)));
  const targetX = line.x + -Math.sin(line.heading) * side;
  const targetY = line.y + Math.cos(line.heading) * side;
  const want = Math.atan2(targetY - car.y, targetX - car.x);
  let steer = want - car.heading;
  while (steer > Math.PI) steer -= 2 * Math.PI;
  while (steer < -Math.PI) steer += 2 * Math.PI;
  steer = Math.max(-1, Math.min(1, steer * 2.2));
  return {
    steer,
    throttle: car.speed < targetSpeed,
    brake: car.speed > targetSpeed + 25,
  };
}

/**
 * Advance one car one fixed step. `controls` is { steer (-1..1), throttle, brake }.
 * Returns true when the car scraped the wall this step.
 */
export function stepCar(car, controls, track, dt) {
  // Engine and brakes work along the nose; reverse is capped low.
  if (controls.throttle && car.speed < CAR.topSpeed) {
    // A slow car powers out of the grass more easily than a fast one is held back by it.
    const surface = car.offTrack ? (car.speed < 100 ? 0.65 : 0.45) : 1;
    car.speed += CAR.accel * dt * surface;
  }
  if (controls.brake) {
    car.speed -= (car.speed > 0 ? CAR.brake : CAR.accel * 0.55) * dt;
    if (car.speed < -CAR.reverseTopSpeed) car.speed = -CAR.reverseTopSpeed;
  }
  if (!controls.throttle && !controls.brake) {
    car.speed -= car.speed * 0.25 * dt;
    if (Math.abs(car.speed) < 2) car.speed = 0;
  }
  const top = car.offTrack ? CAR.offTrackTopSpeed : CAR.topSpeed;
  if (car.speed > top) car.speed -= (car.speed - top) * 3 * dt;
  if (car.speed < -CAR.reverseTopSpeed) car.speed = -CAR.reverseTopSpeed;

  // Steering bites harder the faster the car goes, up to a point; a drifting car turns less.
  const gripFactor = Math.min(1, Math.abs(car.speed) / 110);
  car.heading += controls.steer * CAR.turnRate * gripFactor * dt * (car.speed < 0 ? -1 : 1);

  // Sideways slide: steering at speed throws the tail out, grip scrubs it back off.
  const wantSlide = controls.steer * Math.abs(car.speed) * 0.28;
  const grip = Math.abs(controls.steer) > 0.75 && Math.abs(car.speed) > 240 ? CAR.driftGrip : CAR.grip;
  car.slide += (wantSlide - car.slide) * Math.min(1, grip * dt);
  car.drifting = Math.abs(car.slide) > 55 && Math.abs(car.speed) > 200;

  const forwardX = Math.cos(car.heading);
  const forwardY = Math.sin(car.heading);
  const sideX = -forwardY;
  const sideY = forwardX;
  car.x += (forwardX * car.speed + sideX * car.slide) * dt;
  car.y += (forwardY * car.speed + sideY * car.slide) * dt;

  // Where the road is, and whether the car is on it.
  const near = track.nearestTo(car.x, car.y, car.sampleHint);
  car.sampleHint = near.index;
  car.along = near.along;
  car.offTrack = near.distance > TRACK_HALF_WIDTH - 8;
  car.scraping = false;
  if (near.distance > TRACK_HALF_WIDTH + 12) {
    // The wall: push the car back onto the grass verge and scrub some speed. A guard rail
    // also guides the nose back along the road, so a car that runs wide slides along it
    // instead of getting pinned against it and stopping dead.
    const pull = near.distance - (TRACK_HALF_WIDTH + 12);
    const towardCentreX = (track.points[near.index][0] - car.x) / near.distance;
    const towardCentreY = (track.points[near.index][1] - car.y) / near.distance;
    car.x += towardCentreX * pull;
    car.y += towardCentreY * pull;
    car.speed *= 0.9;
    let guide = near.heading - car.heading;
    while (guide > Math.PI) guide -= 2 * Math.PI;
    while (guide < -Math.PI) guide += 2 * Math.PI;
    // A car that is not pointing back down the road is guided along it; one that spun
    // around is left alone to turn itself around.
    if (car.speed > 30 && Math.abs(guide) < 2.6) car.heading += guide * 0.35;
    car.scraping = true;
  }
  return car.scraping;
}

/** Push two overlapping cars apart and trade a little of their speed, so contact costs time. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy);
  const minDistance = CAR.length * 0.82;
  if (distance === 0 || distance >= minDistance) return;
  const push = (minDistance - distance) / 2;
  const nx = dx / distance;
  const ny = dy / distance;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const exchange = (a.speed - b.speed) * 0.18;
  a.speed -= exchange;
  b.speed += exchange;
}

/** Resolve every pair of cars in the field once. */
export function collideField(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) collideCars(cars[i], cars[j]);
  }
}
