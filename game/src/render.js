// render.js — everything the canvas shows: the floodlit pitch and its
// markings, the crowd, both teams, the ball, the scoreboard and clock,
// commentary ticker, banners and goal confetti.

import { BOX, CANVAS_HEIGHT, CANVAS_WIDTH, COLOURS, GOAL, HUD_HEIGHT, PITCH, PLAYER_RADIUS } from './config.js';
import { TEAMS } from './teams.js';

const SKIN_TONES = ['#f2c79b', '#c98d5e', '#8a5a34', '#6e4525', '#ffd9b3'];

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.crowdCanvas = this.paintCrowd();
    this.time = 0;
  }

  paintCrowd() {
    const off = document.createElement('canvas');
    off.width = CANVAS_WIDTH;
    off.height = CANVAS_HEIGHT;
    const g = off.getContext('2d');
    g.fillStyle = COLOURS.night;
    g.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    // Stands: a speckle of tiny fans in muted colours, denser near the pitch.
    let seed = 1234567;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    const fanColours = ['#31406b', '#3d4f83', '#5a6da3', '#77586a', '#2c5f57', '#8a6d3b', '#666f8f', '#94554f'];
    for (let i = 0; i < 15000; i++) {
      const x = rand() * CANVAS_WIDTH;
      const y = HUD_HEIGHT + rand() * (CANVAS_HEIGHT - HUD_HEIGHT);
      if (x > PITCH.left - 26 && x < PITCH.right + 26 && y > PITCH.top - 24 && y < PITCH.bottom + 24) continue;
      g.fillStyle = fanColours[Math.floor(rand() * fanColours.length)];
      g.globalAlpha = 0.35 + rand() * 0.5;
      g.fillRect(x, y, 2.4, 2.4);
    }
    g.globalAlpha = 1;
    return off;
  }

  draw(match, dt) {
    this.time += dt;
    const g = this.ctx;
    g.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    g.drawImage(this.crowdCanvas, 0, 0);
    this.drawBoards(g);
    this.drawPitch(g);
    this.drawGoals(g);
    if (match.players.length) {
      this.drawPlayers(g, match);
      this.drawBall(g, match.ball);
    }
    this.drawFloodlights(g);
    this.drawHud(g, match);
    this.drawConfetti(g, match);
    if (match.banner) this.drawBanner(g, match);
    if (match.state === 'halftime' || match.state === 'fulltime') this.drawResultPanel(g, match);
    if (match.paused) this.drawCentredText(g, 'PAUSED', 'Press P to resume');
  }

  drawBoards(g) {
    const boards = [
      { text: 'LANTERN DERBY', colour: '#ffd257', bg: '#1b2a52' },
      { text: 'HARBOUR NIGHT LEAGUE', colour: '#ffffff', bg: '#0f7a6c' },
      { text: 'LANTERN ROVERS', colour: '#aef3ea', bg: '#123a4d' },
      { text: 'EMBER CITY', colour: '#ffd9d4', bg: '#5d2320' },
      { text: 'ONE BALL · TWO TEAMS · NINETY MINUTES', colour: '#ffe9a8', bg: '#243447' },
    ];
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Top boards between the HUD and the pitch.
    let x = PITCH.left;
    const topY = HUD_HEIGHT + 8;
    for (let i = 0; i < 3; i++) {
      const w = PITCH.width / 3;
      g.fillStyle = boards[i].bg;
      g.fillRect(x + 2, topY, w - 4, 34);
      g.fillStyle = boards[i].colour;
      g.font = 'bold 17px system-ui, sans-serif';
      g.fillText(boards[i].text, x + w / 2, topY + 18);
      x += w;
    }
    // Bottom boards under the pitch.
    const bottomY = PITCH.bottom + 14;
    x = PITCH.left;
    for (let i = 2; i < 5; i++) {
      const w = PITCH.width / 2;
      g.fillStyle = boards[i].bg;
      g.fillRect(x + 2, bottomY, w - 4, 30);
      g.fillStyle = boards[i].colour;
      g.font = 'bold 15px system-ui, sans-serif';
      g.fillText(boards[i].text, x + w / 2, bottomY + 16);
      x += w;
    }
  }

  drawPitch(g) {
    const stripes = 10;
    const stripeW = PITCH.width / stripes;
    for (let i = 0; i < stripes; i++) {
      g.fillStyle = i % 2 === 0 ? COLOURS.pitchA : COLOURS.pitchB;
      g.fillRect(PITCH.left + i * stripeW, PITCH.top, stripeW + 1, PITCH.height);
    }
    g.strokeStyle = COLOURS.pitchLine;
    g.lineWidth = 2.5;
    g.strokeRect(PITCH.left, PITCH.top, PITCH.width, PITCH.height);
    // Halfway line and centre circle.
    g.beginPath();
    g.moveTo(PITCH.centreX, PITCH.top);
    g.lineTo(PITCH.centreX, PITCH.bottom);
    g.stroke();
    g.beginPath();
    g.arc(PITCH.centreX, PITCH.centreY, BOX.centreCircle, 0, Math.PI * 2);
    g.stroke();
    this.fillDot(g, PITCH.centreX, PITCH.centreY, 3.5);
    // Boxes at both ends.
    for (const side of [-1, 1]) {
      const lineX = side < 0 ? PITCH.left : PITCH.right;
      const inward = -side;
      g.strokeRect(
        Math.min(lineX, lineX + inward * BOX.penaltyDepth),
        PITCH.centreY - BOX.penaltyHeight / 2,
        BOX.penaltyDepth,
        BOX.penaltyHeight,
      );
      g.strokeRect(
        Math.min(lineX, lineX + inward * BOX.sixYardDepth),
        PITCH.centreY - BOX.sixYardHeight / 2,
        BOX.sixYardDepth,
        BOX.sixYardHeight,
      );
      this.fillDot(g, lineX + inward * BOX.penaltySpot, PITCH.centreY, 3);
      // Penalty arc.
      g.beginPath();
      const spotX = lineX + inward * BOX.penaltySpot;
      const arcR = BOX.centreCircle;
      const dx = BOX.penaltyDepth - BOX.penaltySpot;
      const half = Math.acos(Math.min(1, dx / arcR));
      if (side < 0) g.arc(spotX, PITCH.centreY, arcR, -half, half);
      else g.arc(spotX, PITCH.centreY, arcR, Math.PI - half, Math.PI + half);
      g.stroke();
    }
    // Corner arcs.
    for (const [cx, cy, a0] of [
      [PITCH.left, PITCH.top, 0],
      [PITCH.right, PITCH.top, Math.PI / 2],
      [PITCH.right, PITCH.bottom, Math.PI],
      [PITCH.left, PITCH.bottom, -Math.PI / 2],
    ]) {
      g.beginPath();
      g.arc(cx, cy, BOX.cornerArc, a0, a0 + Math.PI / 2);
      g.stroke();
    }
  }

  fillDot(g, x, y, r) {
    g.fillStyle = COLOURS.pitchLine;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  drawGoals(g) {
    for (const side of [-1, 1]) {
      const lineX = side < 0 ? PITCH.left : PITCH.right;
      const netX = side < 0 ? lineX - GOAL.depth : lineX;
      g.fillStyle = 'rgba(235,242,255,0.28)';
      g.fillRect(netX, PITCH.centreY - GOAL.mouth / 2, GOAL.depth, GOAL.mouth);
      g.strokeStyle = 'rgba(235,242,255,0.5)';
      g.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const yy = PITCH.centreY - GOAL.mouth / 2 + (GOAL.mouth / 4) * i;
        g.beginPath();
        g.moveTo(netX, yy);
        g.lineTo(netX + GOAL.depth, yy);
        g.stroke();
      }
      g.fillStyle = '#ffffff';
      for (const postY of [PITCH.centreY - GOAL.mouth / 2, PITCH.centreY + GOAL.mouth / 2]) {
        g.beginPath();
        g.arc(lineX, postY, GOAL.postRadius, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = '#ffffff';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(lineX, PITCH.centreY - GOAL.mouth / 2);
      g.lineTo(lineX, PITCH.centreY + GOAL.mouth / 2);
      g.stroke();
    }
  }

  drawPlayers(g, match) {
    const sorted = [...match.players].sort((a, b) => a.y - b.y);
    for (const player of sorted) this.drawPlayer(g, match, player);
  }

  drawPlayer(g, match, player) {
    const { x, y } = player;
    const team = player.teamDef;
    const kit = player.isKeeper ? team.keeperKit : team.kit;
    // Shadow.
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.beginPath();
    g.ellipse(x, y + PLAYER_RADIUS * 0.85, PLAYER_RADIUS * 0.95, PLAYER_RADIUS * 0.4, 0, 0, Math.PI * 2);
    g.fill();
    // Active-player ring for the human's man.
    if (player === match.activePlayer && match.state !== 'menu') {
      g.strokeStyle = COLOURS.gold;
      g.lineWidth = 2.5;
      g.beginPath();
      g.ellipse(x, y + PLAYER_RADIUS * 0.9, PLAYER_RADIUS + 5, (PLAYER_RADIUS + 5) * 0.45, 0, 0, Math.PI * 2);
      g.stroke();
      // Little marker triangle bobbing above his head.
      const bob = Math.sin(this.time * 5) * 2;
      g.fillStyle = COLOURS.gold;
      g.beginPath();
      g.moveTo(x - 6, y - PLAYER_RADIUS - 13 + bob);
      g.lineTo(x + 6, y - PLAYER_RADIUS - 13 + bob);
      g.lineTo(x, y - PLAYER_RADIUS - 5 + bob);
      g.closePath();
      g.fill();
    }
    const down = player.downTimer > 0;
    g.save();
    g.translate(x, y);
    if (down) {
      g.rotate(0.5);
      g.scale(1.15, 0.72);
    }
    // Legs/shorts.
    g.fillStyle = team.shorts;
    g.beginPath();
    g.arc(0, PLAYER_RADIUS * 0.42, PLAYER_RADIUS * 0.72, 0, Math.PI);
    g.fill();
    // Body in the kit colour with a trim sash.
    g.fillStyle = kit;
    g.beginPath();
    g.arc(0, 0, PLAYER_RADIUS, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(0,0,0,0.35)';
    g.lineWidth = 1.4;
    g.stroke();
    g.strokeStyle = team.kitTrim;
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(-PLAYER_RADIUS * 0.68, PLAYER_RADIUS * 0.68);
    g.lineTo(PLAYER_RADIUS * 0.68, -PLAYER_RADIUS * 0.68);
    g.stroke();
    // Head.
    g.fillStyle = SKIN_TONES[player.id % SKIN_TONES.length];
    g.beginPath();
    g.arc(Math.cos(player.facing) * 3.4, Math.sin(player.facing) * 3.4 - 1, 5.6, 0, Math.PI * 2);
    g.fill();
    // Shirt number.
    g.fillStyle = player.isKeeper ? '#232946' : team.kitTrim;
    g.font = 'bold 10.5px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(player.profile.number), 0, 1.5);
    g.restore();
    // Name tag for the active player and the ball carrier.
    if (player === match.activePlayer || player === match.ball.owner) {
      g.font = '600 11px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillStyle = 'rgba(6,10,20,0.72)';
      const label = `${player.profile.number} ${player.profile.name}`;
      const w = g.measureText(label).width + 10;
      g.fillRect(x - w / 2, y + PLAYER_RADIUS + 6, w, 15);
      g.fillStyle = '#fff';
      g.fillText(label, x, y + PLAYER_RADIUS + 14);
    }
    // Shot-charge bar above the carrier while the human winds up.
    if (player === match.ball.owner && match.charging) {
      const w = 46;
      g.fillStyle = 'rgba(6,10,20,0.7)';
      g.fillRect(x - w / 2, y - PLAYER_RADIUS - 24, w, 7);
      g.fillStyle = match.chargePower > 0.85 ? '#ff5d47' : COLOURS.gold;
      g.fillRect(x - w / 2 + 1, y - PLAYER_RADIUS - 23, (w - 2) * match.chargePower, 5);
    }
  }

  drawBall(g, ball) {
    const lift = ball.z;
    g.fillStyle = 'rgba(0,0,0,0.32)';
    g.beginPath();
    g.ellipse(ball.x, ball.y + 4, 8.5 - Math.min(3, lift * 0.02), 3.4, 0, 0, Math.PI * 2);
    g.fill();
    const r = 8 + Math.min(4, lift * 0.03);
    const by = ball.y - lift * 0.55;
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(ball.x, by, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(20,26,46,0.55)';
    g.lineWidth = 1.2;
    g.stroke();
    g.fillStyle = '#232946';
    for (let i = 0; i < 5; i++) {
      const a = ball.spin + (i * Math.PI * 2) / 5;
      g.beginPath();
      g.arc(ball.x + Math.cos(a) * r * 0.58, by + Math.sin(a) * r * 0.58, r * 0.2, 0, Math.PI * 2);
      g.fill();
    }
    g.beginPath();
    g.arc(ball.x, by, r * 0.3, 0, Math.PI * 2);
    g.fill();
  }

  drawFloodlights(g) {
    const glow = (x, y) => {
      const grad = g.createRadialGradient(x, y, 10, x, y, 340);
      grad.addColorStop(0, 'rgba(255,244,200,0.13)');
      grad.addColorStop(1, 'rgba(255,244,200,0)');
      g.fillStyle = grad;
      g.fillRect(x - 340, y - 340, 680, 680);
    };
    glow(PITCH.left, PITCH.top);
    glow(PITCH.right, PITCH.top);
    glow(PITCH.left, PITCH.bottom);
    glow(PITCH.right, PITCH.bottom);
  }

  drawHud(g, match) {
    g.fillStyle = COLOURS.hudBar;
    g.fillRect(0, 0, CANVAS_WIDTH, HUD_HEIGHT);
    g.fillStyle = COLOURS.gold;
    g.fillRect(0, HUD_HEIGHT - 3, CANVAS_WIDTH, 3);
    // Team chips and score.
    const chip = (cx, team, score, align) => {
      g.fillStyle = team.kit;
      g.fillRect(cx - 16, 14, 32, 36);
      g.fillStyle = '#0d1322';
      g.font = 'bold 13px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(team.short, cx, 33);
      g.fillStyle = COLOURS.hudText;
      g.font = 'bold 30px system-ui, sans-serif';
      g.textAlign = align;
      g.fillText(String(score), cx + (align === 'left' ? 30 : -30), 33);
    };
    chip(430, TEAMS[0], match.score[0], 'left');
    chip(850, TEAMS[1], match.score[1], 'right');
    g.fillStyle = COLOURS.hudText;
    g.font = 'bold 15px system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText(TEAMS[0].name.toUpperCase(), 408, 33);
    g.textAlign = 'left';
    g.fillText(TEAMS[1].name.toUpperCase(), 872, 33);
    // Clock and half in the middle.
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = 'bold 27px ui-monospace, monospace';
    g.fillText(match.state === 'menu' ? '00:00' : match.displayClock(), CANVAS_WIDTH / 2, 28);
    g.fillStyle = COLOURS.hudMuted;
    g.font = '600 12px system-ui, sans-serif';
    const phase = match.state === 'menu' ? 'LANTERN DERBY' : match.half === 1 ? 'FIRST HALF' : 'SECOND HALF';
    g.fillText(phase, CANVAS_WIDTH / 2, 50);
    // Sound state, top right corner.
    g.textAlign = 'right';
    g.font = '600 12px system-ui, sans-serif';
    g.fillStyle = COLOURS.hudMuted;
    g.fillText(match.sound && match.sound.muted ? 'SOUND OFF (M)' : 'SOUND ON (M)', CANVAS_WIDTH - 14, 20);
    // Commentary ticker along the very bottom.
    if (match.commentary && match.commentary.t > 0 && match.state !== 'menu') {
      g.fillStyle = 'rgba(8,12,24,0.85)';
      g.fillRect(0, CANVAS_HEIGHT - 26, CANVAS_WIDTH, 26);
      g.fillStyle = '#ffe9a8';
      g.font = 'italic 600 14.5px system-ui, sans-serif';
      g.textAlign = 'center';
      g.fillText(`“${match.commentary.text}”`, CANVAS_WIDTH / 2, CANVAS_HEIGHT - 12);
    }
    // Active player's stamina plate, bottom left.
    const me = match.activePlayer;
    if (me && match.state !== 'menu') {
      const x = 14;
      const y = CANVAS_HEIGHT - 66;
      g.fillStyle = 'rgba(8,12,24,0.8)';
      g.fillRect(x, y, 208, 34);
      g.fillStyle = '#fff';
      g.font = '600 12.5px system-ui, sans-serif';
      g.textAlign = 'left';
      g.fillText(`${me.profile.number} ${me.profile.name} · ${me.role}`, x + 9, y + 13);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(x + 9, y + 21, 190, 6);
      g.fillStyle = me.stamina < 32 ? '#ff5d47' : '#7bd88f';
      g.fillRect(x + 9, y + 21, 190 * (me.stamina / 100), 6);
    }
    // Controls hint, bottom right.
    g.fillStyle = 'rgba(244,247,255,0.55)';
    g.font = '12px system-ui, sans-serif';
    g.textAlign = 'right';
    g.fillText('Move WASD · Pass J · Shoot K (hold) · Sprint Shift · Switch Space', CANVAS_WIDTH - 14, PITCH.bottom + 9);
  }

  drawConfetti(g, match) {
    for (const bit of match.confetti) {
      g.save();
      g.translate(bit.x, bit.y);
      g.rotate(bit.spin);
      g.fillStyle = bit.colour;
      g.globalAlpha = Math.min(1, bit.life);
      g.fillRect(-bit.size / 2, -bit.size / 4, bit.size, bit.size / 2);
      g.restore();
    }
    g.globalAlpha = 1;
  }

  drawBanner(g, match) {
    const { title, sub } = match.banner;
    g.fillStyle = COLOURS.banner;
    const w = Math.max(430, g.measureText(title).width + 260);
    const x = CANVAS_WIDTH / 2 - w / 2;
    const y = 150;
    g.fillRect(x, y, w, 104);
    g.strokeStyle = COLOURS.gold;
    g.lineWidth = 2;
    g.strokeRect(x, y, w, 104);
    g.fillStyle = '#ffffff';
    g.font = 'bold 44px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(title, CANVAS_WIDTH / 2, y + 38);
    g.fillStyle = COLOURS.gold;
    g.font = '600 17px system-ui, sans-serif';
    g.fillText(sub, CANVAS_WIDTH / 2, y + 76);
  }

  drawResultPanel(g, match) {
    const w = 520;
    const h = 252;
    const x = CANVAS_WIDTH / 2 - w / 2;
    const y = 300;
    g.fillStyle = 'rgba(8,12,24,0.92)';
    g.fillRect(x, y, w, h);
    g.strokeStyle = COLOURS.gold;
    g.lineWidth = 2;
    g.strokeRect(x, y, w, h);
    g.textAlign = 'center';
    g.fillStyle = '#ffffff';
    g.font = 'bold 34px system-ui, sans-serif';
    g.fillText(`${TEAMS[0].short}  ${match.score[0]} — ${match.score[1]}  ${TEAMS[1].short}`, CANVAS_WIDTH / 2, y + 52);
    const totalPoss = match.stats[0].possession + match.stats[1].possession || 1;
    const rows = [
      ['Shots', match.stats[0].shots, match.stats[1].shots],
      ['On target', match.stats[0].onTarget, match.stats[1].onTarget],
      ['Possession', `${Math.round((match.stats[0].possession / totalPoss) * 100)}%`, `${Math.round((match.stats[1].possession / totalPoss) * 100)}%`],
    ];
    g.font = '600 17px system-ui, sans-serif';
    rows.forEach(([label, a, b], i) => {
      const yy = y + 102 + i * 36;
      g.fillStyle = COLOURS.hudText;
      g.textAlign = 'right';
      g.fillText(String(a), CANVAS_WIDTH / 2 - 70, yy);
      g.fillStyle = COLOURS.hudMuted;
      g.textAlign = 'center';
      g.fillText(label, CANVAS_WIDTH / 2, yy);
      g.fillStyle = COLOURS.hudText;
      g.textAlign = 'left';
      g.fillText(String(b), CANVAS_WIDTH / 2 + 70, yy);
    });
    g.fillStyle = COLOURS.gold;
    g.font = '600 15px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(match.state === 'fulltime' ? 'Press Enter or click Play Again' : 'Press Enter for the second half', CANVAS_WIDTH / 2, y + h - 24);
  }

  drawCentredText(g, title, sub) {
    g.fillStyle = COLOURS.banner;
    g.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    g.fillStyle = '#fff';
    g.font = 'bold 46px system-ui, sans-serif';
    g.textAlign = 'center';
    g.fillText(title, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 - 10);
    g.fillStyle = COLOURS.hudMuted;
    g.font = '600 17px system-ui, sans-serif';
    g.fillText(sub, CANVAS_WIDTH / 2, CANVAS_HEIGHT / 2 + 30);
  }
}
