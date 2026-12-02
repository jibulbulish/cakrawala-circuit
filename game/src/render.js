// Everything the eye sees: the circuit painted once onto a static canvas (grass, asphalt,
// kerbs, trees, grandstand, start line), then each frame the camera, the cars, the tyre marks,
// the speed lines and the HUD — lap, position, time, speed and a minimap — plus the title,
// countdown, pause and results screens.

import { CAR, CIRCUIT_NAME, FONT, KMH_PER_UNIT, PALETTE, TOTAL_LAPS, TRACK_HALF_WIDTH, WORLD } from './config.js';
import { formatRaceTime } from './race.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, countdownNumber } from './race.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_FINISHED = 'finished';

const VIEW_WIDTH = 1280;
const VIEW_HEIGHT = 720;

/** Build the renderer for `canvas` (a fixed 1280x720 logical view) and `track`. */
export function createRenderer(canvas, track, random) {
  canvas.width = VIEW_WIDTH;
  canvas.height = VIEW_HEIGHT;
  const ctx = canvas.getContext('2d');
  const staticLayer = paintStaticCircuit(track, random);

  /** The whole circuit scaled to fit the screen, for the title screen. */
  function drawTrackOverview() {
    ctx.fillStyle = '#1d2b1a';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    const scale = Math.min((VIEW_WIDTH - 120) / WORLD.width, (VIEW_HEIGHT - 220) / WORLD.height);
    const offsetX = (VIEW_WIDTH - WORLD.width * scale) / 2;
    const offsetY = 150 + (VIEW_HEIGHT - 220 - WORLD.height * scale) / 2;
    ctx.drawImage(staticLayer, offsetX, offsetY, WORLD.width * scale, WORLD.height * scale);
  }

  /** The minimap: the centreline scaled into a box, with a dot per car. */
  function drawMinimap(race, x, y, width, height) {
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(x, y, width, height, 10);
    ctx.fill();
    const scale = Math.min((width - 24) / WORLD.width, (height - 24) / WORLD.height);
    const offsetX = x + (width - WORLD.width * scale) / 2;
    const offsetY = y + (height - WORLD.height * scale) / 2;
    ctx.strokeStyle = '#dfe6ee';
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    track.points.forEach((point, index) => {
      const px = offsetX + point[0] * scale;
      const py = offsetY + point[1] * scale;
      if (index === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    for (const car of race.cars) {
      ctx.fillStyle = car.driver.colour;
      ctx.beginPath();
      ctx.arc(offsetX + car.x * scale, offsetY + car.y * scale, car.driver.player ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      if (car.driver.player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  function drawCar(car, showName) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.heading);
    // Shadow under the body.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    roundRect(-CAR.length / 2 + 2, -CAR.width / 2 + 3, CAR.length, CAR.width, 6);
    ctx.fill();
    // Body: nose wedge, cabin, rear wing — a silhouette that reads at a glance.
    ctx.fillStyle = car.driver.colour;
    ctx.beginPath();
    ctx.moveTo(CAR.length / 2, 0);
    ctx.lineTo(CAR.length / 2 - 8, -CAR.width / 2);
    ctx.lineTo(-CAR.length / 2 + 4, -CAR.width / 2);
    ctx.lineTo(-CAR.length / 2, -CAR.width / 2 + 3);
    ctx.lineTo(-CAR.length / 2, CAR.width / 2 - 3);
    ctx.lineTo(-CAR.length / 2 + 4, CAR.width / 2);
    ctx.lineTo(CAR.length / 2 - 8, CAR.width / 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = car.driver.dark;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // Rear wing.
    ctx.fillStyle = car.driver.dark;
    ctx.fillRect(-CAR.length / 2 - 2, -CAR.width / 2 - 2, 5, CAR.width + 4);
    // Windshield and roof, with the driver's number on the roof.
    ctx.fillStyle = '#10151d';
    ctx.fillRect(2, -CAR.width / 2 + 3, 9, CAR.width - 6);
    ctx.fillStyle = '#e8eef4';
    ctx.fillRect(-8, -CAR.width / 2 + 4, 8, CAR.width - 8);
    ctx.fillStyle = car.driver.dark;
    ctx.font = `bold 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.driver.number), -4, 0.5);
    // Headlights.
    ctx.fillStyle = '#fff6c9';
    ctx.beginPath();
    ctx.arc(CAR.length / 2 - 4, -CAR.width / 2 + 4, 2, 0, Math.PI * 2);
    ctx.arc(CAR.length / 2 - 4, CAR.width / 2 - 4, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Name tag above the car, always upright — skipped when another car's tag is right
    // beside it, so two cars racing side by side never print on top of each other.
    if (showName) {
      ctx.font = `bold 11px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillStyle = car.driver.player ? '#ffffff' : 'rgba(255,255,255,0.85)';
      ctx.fillText(car.driver.name, car.x, car.y - CAR.width / 2 - 8);
    }
  }

  function drawHud(race, bestTotalMs) {
    const player = race.cars[0];
    // Top-left: the lap and the circuit name.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(16, 14, 250, 64, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = `bold 30px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`LAP ${Math.min(race.playerLap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 30, 46);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(CIRCUIT_NAME.toUpperCase(), 30, 66);
    // Top-centre: the live position, big enough to read at a glance.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(VIEW_WIDTH / 2 - 62, 14, 124, 64, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 34px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`P${race.playerPosition}`, VIEW_WIDTH / 2, 50);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(`/ ${race.cars.length}`, VIEW_WIDTH / 2, 68);
    // Top-right: race time and best lap.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(VIEW_WIDTH - 266, 14, 250, 64, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(formatRaceTime(race.raceTime), VIEW_WIDTH - 30, 42);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText(`BEST LAP ${formatRaceTime(race.bestLap)}`, VIEW_WIDTH - 30, 64);
    // Bottom-right: the speedometer.
    ctx.fillStyle = PALETTE.hudPanel;
    roundRect(VIEW_WIDTH - 196, VIEW_HEIGHT - 84, 180, 68, 10);
    ctx.fill();
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 40px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(String(Math.max(0, Math.round(Math.abs(player.speed) * KMH_PER_UNIT))), VIEW_WIDTH - 62, VIEW_HEIGHT - 30);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `600 13px ${FONT}`;
    ctx.fillText('km/h', VIEW_WIDTH - 30, VIEW_HEIGHT - 30);
    // Bottom-left: the minimap.
    drawMinimap(race, 16, VIEW_HEIGHT - 156, 216, 140);
    // Off-track warning, and the muted mark.
    if (player.offTrack && race.phase === PHASE_RACING) {
      ctx.fillStyle = '#ff5a3c';
      ctx.font = `bold 20px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.fillText('OFF TRACK — SLOWING DOWN', VIEW_WIDTH / 2, VIEW_HEIGHT - 100);
    }
    if (bestTotalMs > 0) {
      ctx.fillStyle = PALETTE.hudMuted;
      ctx.font = `600 12px ${FONT}`;
      ctx.textAlign = 'left';
      ctx.fillText(`BEST RACE ${formatRaceTime(bestTotalMs / 1000)}`, 244, VIEW_HEIGHT - 24);
    }
  }

  function drawCountdown(race) {
    const number = countdownNumber(race);
    ctx.fillStyle = 'rgba(8, 10, 14, 0.35)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (number > 0) {
      ctx.fillStyle = '#ff5a3c';
      ctx.font = `bold 110px ${FONT}`;
      ctx.fillText(String(number), VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 110);
    } else {
      ctx.fillStyle = '#37d67a';
      ctx.font = `bold 100px ${FONT}`;
      ctx.fillText('GO!', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 110);
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = `600 22px ${FONT}`;
    ctx.fillText('Hold UP / W to launch — first to the line wins the corner', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 80);
  }

  function drawTitle(race, bestTotalMs) {
    drawTrackOverview();
    ctx.fillStyle = 'rgba(8, 12, 18, 0.45)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('3 LAPS  •  4 DRIVERS  •  ONE WINNER', VIEW_WIDTH / 2, 118);
    ctx.fillStyle = PALETTE.title;
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('CAKRAWALA', VIEW_WIDTH / 2, 210);
    ctx.font = `bold 84px ${FONT}`;
    ctx.fillText('CIRCUIT', VIEW_WIDTH / 2, 300);
    ctx.fillStyle = '#dfe6ee';
    ctx.font = `22px ${FONT}`;
    ctx.fillText('A top-down circuit racer. Brake early, cut the apex, beat Sari, Bimo and Dewi.', VIEW_WIDTH / 2, 372);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', VIEW_WIDTH / 2, 448);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `18px ${FONT}`;
    ctx.fillText('Drive  ↑ / W  •  Brake  ↓ / S  •  Steer  ← → / A D  •  R restart  •  P pause  •  M mute', VIEW_WIDTH / 2, 506);
    if (bestTotalMs > 0) {
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText(`YOUR BEST RACE: ${formatRaceTime(bestTotalMs / 1000)}`, VIEW_WIDTH / 2, 552);
    }
    // The grid, waiting: the four drivers in their colours, across the bottom.
    ctx.font = `bold 16px ${FONT}`;
    race.cars.forEach((car, index) => {
      ctx.fillStyle = car.driver.colour;
      ctx.fillText(`${car.driver.name}  #${car.driver.number}`, VIEW_WIDTH / 2 - 270 + index * 180, 600);
    });
  }

  function drawFinished(race) {
    ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
    ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    const player = race.cars[0];
    const position = race.standings.indexOf(player) + 1;
    const panelX = VIEW_WIDTH / 2 - 300;
    const panelY = 88;
    ctx.fillStyle = 'rgba(12, 16, 24, 0.92)';
    roundRect(panelX, panelY, 600, 544, 16);
    ctx.fill();
    ctx.strokeStyle = PALETTE.hudAccent;
    ctx.lineWidth = 2;
    roundRect(panelX, panelY, 600, 544, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = position === 1 ? PALETTE.hudAccent : PALETTE.title;
    ctx.font = `bold 56px ${FONT}`;
    ctx.fillText(position === 1 ? 'YOU WIN!' : `FINISH — P${position}`, VIEW_WIDTH / 2, panelY + 62);
    ctx.fillStyle = '#dfe6ee';
    ctx.font = `22px ${FONT}`;
    ctx.fillText(`${CIRCUIT_NAME}  •  ${TOTAL_LAPS} laps`, VIEW_WIDTH / 2, panelY + 112);
    ctx.fillStyle = PALETTE.hudText;
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(`TOTAL  ${formatRaceTime(player.finishTime || race.raceTime)}`, VIEW_WIDTH / 2, panelY + 168);
    ctx.fillStyle = PALETTE.hudMuted;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(`BEST LAP  ${formatRaceTime(race.bestLap)}`, VIEW_WIDTH / 2, panelY + 206);
    // Lap times.
    ctx.font = `18px ${FONT}`;
    ctx.fillStyle = '#dfe6ee';
    race.lapTimes.forEach((time, index) => {
      ctx.fillText(`Lap ${index + 1}   ${formatRaceTime(time)}`, VIEW_WIDTH / 2, panelY + 248 + index * 28);
    });
    // The finishing order.
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('FINAL ORDER', VIEW_WIDTH / 2, panelY + 352);
    ctx.fillStyle = '#dfe6ee';
    ctx.font = `18px ${FONT}`;
    race.standings.forEach((car, index) => {
      ctx.fillText(
        `P${index + 1}   ${car.driver.name}  #${car.driver.number}${car.finished ? `   ${formatRaceTime(car.finishTime)}` : '   +1 lap'}`,
        VIEW_WIDTH / 2,
        panelY + 382 + index * 26,
      );
    });
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('PRESS R TO RACE AGAIN', VIEW_WIDTH / 2, panelY + 516);
  }

  /** Paint one frame: `screen` is one of the SCREEN_* names. */
  function draw(race, screen, bestTotalMs) {
    const player = race.cars[0];
    ctx.clearRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
    if (screen === SCREEN_TITLE) {
      drawTitle(race, bestTotalMs);
      return;
    }
    // The camera follows the player with a look ahead in the direction of travel.
    const lookX = Math.cos(player.heading) * player.speed * 0.22;
    const lookY = Math.sin(player.heading) * player.speed * 0.22;
    let cameraX = player.x + lookX - VIEW_WIDTH / 2;
    let cameraY = player.y + lookY - VIEW_HEIGHT / 2;
    cameraX = Math.max(-80, Math.min(WORLD.width - VIEW_WIDTH + 80, cameraX));
    cameraY = Math.max(-80, Math.min(WORLD.height - VIEW_HEIGHT + 80, cameraY));
    ctx.save();
    ctx.translate(-Math.round(cameraX), -Math.round(cameraY));
    ctx.drawImage(staticLayer, 0, 0);
    // Fading tyre marks.
    for (const mark of race.skidMarks) {
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(mark.heading);
      ctx.fillStyle = `rgba(20, 20, 24, ${0.45 * mark.life})`;
      ctx.fillRect(-14, -8, 28, 3);
      ctx.fillRect(-14, 5, 28, 3);
      ctx.restore();
    }
    // Dust and sparks.
    for (const particle of race.particles) {
      ctx.fillStyle = particle.colour;
      ctx.globalAlpha = Math.max(0, particle.life);
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The field, slowest first so the leader is painted last. Name tags are kept apart:
    // the player's tag always shows, a rival's only when no tag already placed is near it.
    const ordered = [...race.cars].sort((a, b) => a.totalDistance - b.totalDistance);
    const tagShown = new Map();
    for (const car of [race.cars[0], ...race.cars.slice(1)]) {
      const clear = [...tagShown.entries()].every(([other, shown]) => !shown || Math.abs(other.x - car.x) >= 70 || Math.abs(other.y - car.y) >= 34);
      tagShown.set(car, car.driver.player || clear);
    }
    for (const car of ordered) drawCar(car, tagShown.get(car));
    ctx.restore();
    // Speed lines at the screen edges when the player is flat out.
    if (Math.abs(player.speed) > 330 && race.phase === PHASE_RACING) {
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      for (let index = 0; index < 8; index += 1) {
        const y = ((index * 97 + Math.floor(performance.now() / 16) * 30) % 760) - 20;
        ctx.beginPath();
        ctx.moveTo(18, y);
        ctx.lineTo(90, y);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(VIEW_WIDTH - 18, (y + 360) % 760 - 20);
        ctx.lineTo(VIEW_WIDTH - 90, (y + 360) % 760 - 20);
        ctx.stroke();
      }
    }
    drawHud(race, bestTotalMs);
    if (screen === SCREEN_COUNTDOWN) drawCountdown(race);
    else if (screen === SCREEN_PAUSED) {
      ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
      ctx.fillRect(0, 0, VIEW_WIDTH, VIEW_HEIGHT);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 64px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 - 20);
      ctx.font = `22px ${FONT}`;
      ctx.fillText('Press P or Enter to keep racing', VIEW_WIDTH / 2, VIEW_HEIGHT / 2 + 40);
    } else if (screen === SCREEN_FINISHED) drawFinished(race);
  }

  function roundRect(x, y, width, height, radius) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
  }

  return { draw, drawTrackOverview };
}

/**
 * Paint the circuit once: grass with mow stripes, the asphalt with white edges and red/white
 * kerbs on the bends, the checkered start line, trees, tyre walls, a sand trap and the
 * grandstand beside the main straight.
 */
function paintStaticCircuit(track, random) {
  const layer = document.createElement('canvas');
  layer.width = WORLD.width;
  layer.height = WORLD.height;
  const g = layer.getContext('2d');
  // Grass, in mow stripes.
  g.fillStyle = PALETTE.grass;
  g.fillRect(0, 0, WORLD.width, WORLD.height);
  for (let stripe = 0; stripe < 12; stripe += 1) {
    if (stripe % 2 === 0) continue;
    g.fillStyle = PALETTE.grassLight;
    g.fillRect(0, stripe * 225, WORLD.width, 225);
  }
  // Grass speckles.
  for (let index = 0; index < 900; index += 1) {
    g.fillStyle = random() > 0.5 ? PALETTE.grassDark : PALETTE.grassLight;
    g.globalAlpha = 0.35;
    g.beginPath();
    g.arc(random() * WORLD.width, random() * WORLD.height, 2 + random() * 5, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // Sand trap outside the hairpin (near control point 4).
  g.fillStyle = PALETTE.sand;
  g.beginPath();
  g.ellipse(3240, 1770, 225, 135, 0.5, 0, Math.PI * 2);
  g.fill();
  // The asphalt: a wide dark stroke, then white edge lines.
  const path = new Path2D();
  track.points.forEach((point, index) => {
    if (index === 0) path.moveTo(point[0], point[1]);
    else path.lineTo(point[0], point[1]);
  });
  path.closePath();
  g.lineJoin = 'round';
  g.lineCap = 'round';
  g.strokeStyle = PALETTE.asphalt;
  g.lineWidth = TRACK_HALF_WIDTH * 2;
  g.stroke(path);
  g.strokeStyle = PALETTE.asphaltEdge;
  g.lineWidth = 4;
  const edgePath = (offset) => {
    const p = new Path2D();
    track.points.forEach((point, index) => {
      const h = track.heading[index];
      const x = point[0] + -Math.sin(h) * offset;
      const y = point[1] + Math.cos(h) * offset;
      if (index === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    });
    p.closePath();
    return p;
  };
  g.stroke(edgePath(TRACK_HALF_WIDTH - 3));
  g.stroke(edgePath(-(TRACK_HALF_WIDTH - 3)));
  // Kerbs on the bends: short red/white blocks along the outside edge.
  for (let index = 0; index < track.points.length; index += 2) {
    if (track.curvature[index] < 0.004) continue;
    const point = track.points[index];
    const h = track.heading[index];
    const side = track.inside[index] || 1;
    const nx = -Math.sin(h) * side;
    const ny = Math.cos(h) * side;
    const kerbX = point[0] + nx * (TRACK_HALF_WIDTH + 8);
    const kerbY = point[1] + ny * (TRACK_HALF_WIDTH + 8);
    g.fillStyle = Math.floor(index / 2) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    g.save();
    g.translate(kerbX, kerbY);
    g.rotate(h);
    g.fillRect(-7, -7, 14, 14);
    g.restore();
  }
  // The checkered start/finish line across the asphalt.
  const start = track.pointAt(0);
  g.save();
  g.translate(start.x, start.y);
  g.rotate(start.heading);
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 10; col += 1) {
      g.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#ffffff';
      g.fillRect(-TRACK_HALF_WIDTH + col * ((TRACK_HALF_WIDTH * 2) / 10), -8 + row * 8, (TRACK_HALF_WIDTH * 2) / 10, 8);
    }
  }
  g.restore();
  // Tyre walls.
  for (const wall of track.tyreWalls) {
    g.fillStyle = PALETTE.tire;
    g.beginPath();
    g.arc(wall.x, wall.y, wall.radius, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#3a3d44';
    g.lineWidth = 2;
    g.stroke();
  }
  // Trees.
  for (const tree of track.trees) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath();
    g.arc(tree.x + 5, tree.y + 6, tree.radius, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = tree.shade > 0.5 ? PALETTE.treeLight : PALETTE.tree;
    g.beginPath();
    g.arc(tree.x, tree.y, tree.radius, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.18)';
    g.beginPath();
    g.arc(tree.x - tree.radius * 0.3, tree.y - tree.radius * 0.3, tree.radius * 0.45, 0, Math.PI * 2);
    g.fill();
  }
  // The grandstand beside the main straight, with its crowd.
  const stand = track.pointAt(120);
  g.save();
  g.translate(stand.x, stand.y);
  g.rotate(stand.heading);
  g.fillStyle = PALETTE.grandstand;
  g.fillRect(-140, TRACK_HALF_WIDTH + 26, 280, 74);
  g.fillStyle = '#39404d';
  g.fillRect(-150, TRACK_HALF_WIDTH + 16, 300, 14);
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 22; col += 1) {
      g.fillStyle = ['#e63b3b', '#f5a623', '#3b82f6', '#f2f5f8', '#2fbf5a'][(row * 22 + col) % 5];
      g.fillRect(-132 + col * 12.5, TRACK_HALF_WIDTH + 34 + row * 16, 8, 10);
    }
  }
  g.restore();
  return layer;
}
