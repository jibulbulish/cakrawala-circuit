// Boot and the one loop: input is read every frame, the race advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between five screens: title, countdown, racing, paused and finished.
//
// ?seed=N fixes the scenery and the rivals' pace jitter. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets window.__shotReady
// for a screenshot.
import { BEST_KEY, DRIVERS, STEP } from './config.js';
import { createSeededRandom } from './random.js';
import { createTrack } from './track.js';
import {
  PHASE_COUNTDOWN,
  PHASE_FINISHED,
  PHASE_RACING,
  createRace,
  formatRaceTime,
  startCountdown,
  stepEffects,
  stepRace,
  addParticle,
  addSkidMark,
} from './race.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { createSoundBank } from './audio.js';
import { createRenderer, SCREEN_COUNTDOWN, SCREEN_FINISHED, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createSeededRandom(seed);
const track = createTrack(random);
const race = createRace(track, DRIVERS);
const renderer = createRenderer(canvas, track, random);
const sounds = createSoundBank();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, () => sounds.unlock());
  let screen = SCREEN_TITLE;
  let bestTotalMs = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownNumber = 4;
  let fanfarePlayed = false;

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function beginRace() {
    startCountdown(race);
    screen = SCREEN_COUNTDOWN;
    lastCountdownNumber = 4;
    fanfarePlayed = false;
    announce('Lights out in 3, 2, 1. Hold up to launch.');
  }

  function finishRace() {
    screen = SCREEN_FINISHED;
    const totalMs = Math.round(race.raceTime * 1000);
    if (bestTotalMs === 0 || totalMs < bestTotalMs) {
      bestTotalMs = totalMs;
      saveBest(bestTotalMs);
    }
    sounds.finishFanfare();
    fanfarePlayed = true;
    announce(`Finished P${race.standings.indexOf(race.cars[0]) + 1}. Total ${formatRaceTime(race.raceTime)}.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = sounds.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_FINISHED || screen === SCREEN_PAUSED)) {
      beginRace();
      return;
    }
    if (actions & ACTION_CONFIRM && screen === SCREEN_TITLE) beginRace();
    else if (actions & ACTION_CONFIRM && screen === SCREEN_FINISHED) beginRace();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Racing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) return;
    const wasCountdown = race.phase === PHASE_COUNTDOWN;
    const finished = stepRace(race, input.driving(), false);
    const player = race.cars[0];
    if (wasCountdown && race.phase === PHASE_RACING) sounds.countdownBeep(0);
    if (race.phase === PHASE_COUNTDOWN) {
      const number = Math.ceil(race.countdown - 0.6);
      if (number !== lastCountdownNumber) {
        lastCountdownNumber = number;
        sounds.countdownBeep(Math.max(0, number));
      }
    }
    if (race.phase === PHASE_RACING) {
      sounds.setEngine(Math.min(1, Math.abs(player.speed) / 470), input.driving().throttle);
      sounds.setSkid(player.drifting || player.scraping ? 1 : player.offTrack ? 0.4 : 0);
      if (player.drifting) addSkidMark(race, player);
      if (player.offTrack && Math.random() < 0.5) {
        addParticle(race, player.x + (Math.random() - 0.5) * 30, player.y + (Math.random() - 0.5) * 30, '#8a7a5a');
      }
      if (player.scraping && Math.random() < 0.6) {
        addParticle(race, player.x, player.y, '#ffd23e');
      }
    }
    stepEffects(race, STEP);
    if (finished && !fanfarePlayed) finishRace();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY || screen === SCREEN_COUNTDOWN)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (race.phase === PHASE_FINISHED && screen === SCREEN_PLAY) screen = SCREEN_FINISHED;
    renderer.draw(race, screen, bestTotalMs);
  }

  // Leaving the tab pauses a running race rather than letting rivals drive off unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Cakrawala Circuit. Press Enter or click to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
