// The screenshot scenes behind ?shot=start|play|end. Each one plays the real race forward
// from a fresh grid for a fixed amount of race time, the player's car steered by the same
// racing-line driver the rivals use, so the frame is what a real race looks like and the same
// seed always gives the same frame.
//
//   start: the lights, the four cars on the grid, the countdown showing 2.
//   play:  mid-race, lap 2, the full HUD — lap, position, time and speed.
//   end:   the whole race played out to the flag, the results panel on screen.

import { STEP } from './config.js';
import { PHASE_FINISHED, startCountdown, stepRace } from './race.js';
import { SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PLAY } from './render.js';

/** Race time the play scene runs before its frame is taken (well into lap 2). */
const PLAY_SECONDS = 27;
/** The longest the end scene plays before its frame is taken. */
const END_LIMIT_SECONDS = 420;

function simulate(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    if (race.phase === PHASE_FINISHED) break;
    stepRace(race, { steer: 0, throttle: true, brake: false }, true);
  }
}

/**
 * Set `race` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it.
 */
export function stageShot(name, race) {
  startCountdown(race);
  if (name !== 'play' && name !== 'end') {
    // Let the lights run until the 2 shows: the grid, the track and the countdown together.
    const steps = Math.round(1.4 / STEP);
    for (let index = 0; index < steps; index += 1) stepRace(race, { steer: 0, throttle: false, brake: false }, false);
    return { screen: SCREEN_COUNTDOWN };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  simulate(race, limit);
  if (race.phase === PHASE_FINISHED) return { screen: SCREEN_FINISHED };
  // The end scene's pilot should always reach the flag inside the limit; if a future tune
  // slows it down, the frame still shows a real mid-race moment rather than nothing.
  return { screen: SCREEN_PLAY };
}
