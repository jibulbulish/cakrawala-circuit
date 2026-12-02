// Every tuning number and colour for Cakrawala Circuit, in one place. The world is a fixed
// 3900 x 2700 unit circuit; the renderer shows a 1280 x 720 window of it that follows the
// player's car, so no rule below depends on the screen size.

export const CIRCUIT_NAME = 'Cakrawala Circuit';
export const TOTAL_LAPS = 3;
export const WORLD = { width: 3900, height: 2700 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Half the asphalt width, in world units; kerbs and grass sit outside it. */
export const TRACK_HALF_WIDTH = 78;

export const CAR = {
  length: 36,
  width: 19,
  /** Top speed on asphalt, world units a second (about 250 km/h on the HUD scale). */
  topSpeed: 470,
  /** Top speed while the car is off the asphalt. */
  offTrackTopSpeed: 170,
  accel: 330,
  brake: 620,
  reverseTopSpeed: 130,
  /** How fast the nose turns at full lock, radians a second. */
  turnRate: 3.1,
  /** Grip: how quickly sideways slide is scrubbed off (lower while drifting). */
  grip: 9,
  driftGrip: 3.2,
};

/** The four drivers: the player plus three rivals, each with a pace factor, a colour, and the
 *  line across the road it prefers, so the field spreads out instead of queuing up. */
export const DRIVERS = [
  { name: 'YOU', number: 7, colour: '#e63b3b', dark: '#8f1d1d', pace: 1.0, lineOffset: 0, player: true },
  { name: 'SARI', number: 12, colour: '#3b82f6', dark: '#1d4e9e', pace: 0.985, lineOffset: -14 },
  { name: 'BIMO', number: 23, colour: '#f5a623', dark: '#9e6a08', pace: 0.965, lineOffset: 14 },
  { name: 'DEWI', number: 44, colour: '#2fbf5a', dark: '#176b31', pace: 0.945, lineOffset: -6 },
];

export const PALETTE = {
  grass: '#3f8f3a',
  grassDark: '#377f31',
  grassLight: '#4a9e43',
  asphalt: '#3c3f46',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d92b2b',
  kerbWhite: '#f4f4f4',
  sand: '#c9a86a',
  tree: '#1f6b2a',
  treeLight: '#2f8f3c',
  tire: '#22242a',
  grandstand: '#5b6472',
  hudPanel: 'rgba(12, 16, 24, 0.72)',
  hudText: '#f2f5f8',
  hudMuted: '#a8b2c0',
  hudAccent: '#ffd23e',
  title: '#ffffff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** World units a second shown as one km/h on the speedometer. */
export const KMH_PER_UNIT = 0.55;

/** Where the best total race time is kept between visits (this browser only). */
export const BEST_KEY = 'cakrawala-circuit.best-ms';
