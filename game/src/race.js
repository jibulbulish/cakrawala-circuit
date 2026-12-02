// The race itself: the countdown, the laps, the timing and the finishing order. It owns no
// drawing and no input — it just advances the cars one fixed step and keeps the scoreboard.

import { STEP, TOTAL_LAPS } from './config.js';
import { collideField, createCar, driveRacingLine, stepCar } from './car.js';

export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

/** Seconds of lights before the start: 3, 2, 1, then GO. */
const COUNTDOWN_SECONDS = 3.6;
/** Fractions of a lap a car must pass, in order, before the line counts a lap. */
const CHECKPOINTS = [0.25, 0.5, 0.75];

/** Place every car on the grid, two rows of two, and reset the clock. */
export function createRace(track, drivers) {
  const cars = drivers.map((driver, index) => {
    const row = Math.floor(index / 2);
    const side = index % 2 === 0 ? -1 : 1;
    const car = createCar(driver, track.gridSlot(row, side));
    car.sampleHint = track.startIndex;
    car.along = track.length - 39 - row * 78;
    // Progress is unwrapped distance from the front of the grid (negative: behind the line).
    car.progress = -39 - row * 78;
    car.totalDistance = car.progress;
    return car;
  });
  return {
    track,
    cars,
    phase: PHASE_TITLE,
    countdown: COUNTDOWN_SECONDS,
    raceTime: 0,
    lapStart: 0,
    lapTimes: [],
    bestLap: 0,
    playerLap: 1,
    playerPosition: 4,
    standings: [],
    checkpoints: cars.map(() => 0),
    laps: cars.map(() => 0),
    previousAlong: cars.map((car) => car.along),
    finishedCars: 0,
    skidMarks: [],
    particles: [],
  };
}

/** Start the lights: the race begins from the grid. */
export function startCountdown(race) {
  race.phase = PHASE_COUNTDOWN;
  race.countdown = COUNTDOWN_SECONDS;
  race.raceTime = 0;
  race.lapStart = 0;
  race.lapTimes = [];
  race.bestLap = 0;
  race.playerLap = 1;
  race.finishedCars = 0;
  race.standings = [];
  race.cars.forEach((car, index) => {
    const slot = race.track.gridSlot(Math.floor(index / 2), index % 2 === 0 ? -1 : 1);
    car.x = slot.x;
    car.y = slot.y;
    car.heading = slot.heading;
    car.speed = 0;
    car.slide = 0;
    car.sampleHint = race.track.startIndex;
    car.along = race.track.length - 39 - Math.floor(index / 2) * 78;
    car.progress = -39 - Math.floor(index / 2) * 78;
    car.totalDistance = car.progress;
    car.finished = false;
    car.finishTime = 0;
    race.laps[index] = 0;
    race.checkpoints[index] = 0;
    race.previousAlong[index] = car.along;
  });
  race.skidMarks = [];
  race.particles = [];
  // The grid order is the starting order: the front row leads.
  race.playerPosition = racePositions(race).indexOf(race.cars[0]) + 1;
}

/** The countdown number showing now: 3, 2, 1, or 0 for GO. */
export function countdownNumber(race) {
  return Math.max(0, Math.ceil(race.countdown - 0.6));
}

/** One car's lap, from its checkpoints and its crossings of the line. */
function updateLap(race, index) {
  const car = race.cars[index];
  const length = race.track.length;
  const previous = race.previousAlong[index];
  const current = car.along;
  // Unwrapped progress: the signed step along the loop, so the running order never flips
  // at the line and a car reversing across it loses ground instead of gaining a lap.
  let step = current - previous;
  if (step < -length / 2) step += length;
  else if (step > length / 2) step -= length;
  car.progress += step;
  car.totalDistance = car.progress;
  const next = CHECKPOINTS[race.checkpoints[index]];
  if (next !== undefined && previous < next * length && current >= next * length) {
    race.checkpoints[index] += 1;
  }
  // Crossing the line with every checkpoint passed counts a lap.
  if (previous > length * 0.9 && current < length * 0.1 && race.checkpoints[index] >= CHECKPOINTS.length) {
    race.laps[index] += 1;
    race.checkpoints[index] = 0;
    if (car.driver.player) {
      const lapTime = race.raceTime - race.lapStart;
      race.lapStart = race.raceTime;
      race.lapTimes.push(lapTime);
      if (race.bestLap === 0 || lapTime < race.bestLap) race.bestLap = lapTime;
      race.playerLap = Math.min(TOTAL_LAPS, race.laps[index] + 1);
    }
    if (race.laps[index] >= TOTAL_LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = race.raceTime;
      race.finishedCars += 1;
      race.standings.push(car);
    }
  }
  car.totalDistance = car.progress;
  race.previousAlong[index] = current;
}

/** Live running order, best total distance first. */
export function racePositions(race) {
  return [...race.cars].sort((a, b) => b.totalDistance - a.totalDistance);
}

/** Advance the race one fixed step. `playerControls` drives the player's car; `autopilot`
 *  drives it too, for the screenshot scenes. Returns true when the player just finished. */
export function stepRace(race, playerControls, autopilot) {
  if (race.phase === PHASE_COUNTDOWN) {
    race.countdown -= STEP;
    if (race.countdown <= 0) {
      race.phase = PHASE_RACING;
      race.raceTime = 0;
      race.lapStart = 0;
    }
    return false;
  }
  if (race.phase !== PHASE_RACING) return false;
  race.raceTime += STEP;
  race.cars.forEach((car, index) => {
    if (car.finished) return;
    const controls = car.driver.player
      ? autopilot
        ? driveRacingLine(car, race.track, car.driver.pace)
        : playerControls
      : driveRacingLine(car, race.track, car.driver.pace);
    stepCar(car, controls, race.track, STEP);
    updateLap(race, index);
  });
  collideField(race.cars);
  const order = racePositions(race);
  race.playerPosition = order.indexOf(race.cars[0]) + 1;
  if (race.cars[0].finished) {
    race.phase = PHASE_FINISHED;
    // The finishing order: cars that took the flag, in the order they took it, then the
    // rest by how far they got when the player finished.
    race.standings = [...race.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalDistance - a.totalDistance;
    });
    race.playerPosition = race.standings.indexOf(race.cars[0]) + 1;
    return true;
  }
  return false;
}

/** Leave a fading tyre mark where a car is sliding. */
export function addSkidMark(race, car) {
  race.skidMarks.push({ x: car.x, y: car.y, heading: car.heading, life: 1 });
  if (race.skidMarks.length > 320) race.skidMarks.shift();
}

/** A puff of dust or a spark where a car is off the road or scraping the wall. */
export function addParticle(race, x, y, colour) {
  race.particles.push({ x, y, vx: (Math.random() - 0.5) * 60, vy: (Math.random() - 0.5) * 60, life: 0.6, colour });
  if (race.particles.length > 160) race.particles.shift();
}

/** Fade the marks and particles one step. */
export function stepEffects(race, dt) {
  for (const mark of race.skidMarks) mark.life -= dt * 0.12;
  race.skidMarks = race.skidMarks.filter((mark) => mark.life > 0);
  for (const particle of race.particles) {
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.life -= dt;
  }
  race.particles = race.particles.filter((particle) => particle.life > 0);
}

/** Format seconds as M:SS.mmm for the timing screens. */
export function formatRaceTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  const whole = Math.floor(rest);
  const millis = Math.floor((rest - whole) * 1000);
  return `${minutes}:${String(whole).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
