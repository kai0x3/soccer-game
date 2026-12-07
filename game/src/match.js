// match.js — the match itself: teams on the pitch, the clock, the score,
// kick-offs, throw-ins, corners, goal kicks, goals, half and full time.
// It also implements the "world" the player brains query each frame.

import { Ball } from './ball.js';
import { Player } from './players.js';
import { FORMATION_222, TEAMS } from './teams.js';
import { BALL_PHYSICS, GOAL, PITCH, SPEED } from './config.js';
import { angleTo, clamp, distance } from './rng.js';

const AMBIENT_LINES = [
  'The Lantern end is in full voice tonight.',
  'Both benches are on their feet, urging their sides on.',
  'A lovely tempo to this derby — end to end.',
  'The floodlights are gleaming off a slick surface.',
  'Tactical chess in midfield, neither side blinking.',
];

export class Match {
  constructor(sound, rng) {
    this.sound = sound;
    this.rng = rng;
    this.state = 'menu'; // menu | countdown | play | restart | goal | halftime | fulltime
    this.stateTimer = 0;
    this.paused = false;
    this.ball = new Ball();
    this.players = [];
    this.score = [0, 0];
    this.elapsed = 0;
    this.totalSeconds = 240;
    this.difficulty = null;
    this.half = 1;
    this.swapped = false;
    this.activePlayer = null;
    this.chargePower = 0;
    this.charging = false;
    this.passTarget = null;
    this.banner = null; // {title, sub, t}
    this.commentary = { text: 'Welcome to the Lantern Derby.', t: 8 };
    this.confetti = [];
    this.lastGoal = null;
    this.stats = [
      { shots: 0, onTarget: 0, possession: 0 },
      { shots: 0, onTarget: 0, possession: 0 },
    ];
    this.ambientTimer = 12;
    this.halfTimeShown = false;
  }

  // ---- world queries used by players.js ---------------------------------

  attackDirOf(teamIndex) {
    const base = teamIndex === 0 ? 1 : -1;
    return this.swapped ? -base : base;
  }

  targetGoalOf(teamIndex) {
    const dir = this.attackDirOf(teamIndex);
    return { x: dir > 0 ? PITCH.right : PITCH.left, y: PITCH.centreY };
  }

  ownGoalOf(teamIndex) {
    const dir = this.attackDirOf(teamIndex);
    return { x: dir > 0 ? PITCH.left : PITCH.right, y: PITCH.centreY };
  }

  aiSpeedFactor(teamIndex) {
    // The visitor AI runs at the chosen difficulty; the home AI at par.
    if (!this.difficulty) return 1;
    return teamIndex === 1 ? this.difficulty.aiSpeed : 1;
  }

  teammatesOf(player) {
    return this.players.filter((p) => p.teamIndex === player.teamIndex && p !== player);
  }

  opponentsOf(player) {
    return this.players.filter((p) => p.teamIndex !== player.teamIndex);
  }

  nearestOpponentOf(player) {
    let best = null;
    let bestDist = Infinity;
    for (const foe of this.opponentsOf(player)) {
      const d = distance(player.x, player.y, foe.x, foe.y);
      if (d < bestDist) {
        bestDist = d;
        best = foe;
      }
    }
    return best;
  }

  pressRankOf(player, carrier) {
    const rivals = this.teammatesOf(carrier).length; // not used; rank is within own team
    void rivals;
    const mine = this.players
      .filter((p) => p.teamIndex === player.teamIndex && !p.isKeeper)
      .sort((a, b) => distance(a.x, a.y, carrier.x, carrier.y) - distance(b.x, b.y, carrier.x, carrier.y));
    return mine.indexOf(player);
  }

  chaseRankOf(player) {
    if (player === this.passTarget) return -1;
    const mine = this.players
      .filter((p) => p.teamIndex === player.teamIndex && !p.isKeeper)
      .sort((a, b) => distance(a.x, a.y, this.ball.x, this.ball.y) - distance(b.x, b.y, this.ball.x, this.ball.y));
    return mine.indexOf(player);
  }

  bestPassTarget(player) {
    const goal = this.targetGoalOf(player.teamIndex);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of this.teammatesOf(player)) {
      if (mate.isKeeper) continue;
      const distGoal = distance(mate.x, mate.y, goal.x, goal.y);
      const nearestFoe = this.nearestOpponentOf(mate);
      const space = nearestFoe ? distance(mate.x, mate.y, nearestFoe.x, nearestFoe.y) : 120;
      const lane = distance(player.x, player.y, mate.x, mate.y);
      const score = -distGoal * 0.55 + space * 1.1 - Math.abs(lane - 170) * 0.35 + this.rng.range(0, 26);
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  // ---- ball actions ------------------------------------------------------

  claimBall(player) {
    if (this.ball.z > 64) return;
    if (player.claimTimer > 0 && !player.isKeeper) return; // just kicked it — no instant re-claim
    this.ball.owner = player;
    this.passTarget = null;
    this.ball.lastTouch = player.teamIndex;
    this.ball.vx = 0;
    this.ball.vy = 0;
    if (player.teamIndex === 0 && !player.isKeeper) this.activePlayer = player;
  }

  tryPass(from, to) {
    if (!to) return;
    const lead = 0.28;
    const tx = to.x + to.vx * lead;
    const ty = to.y + to.vy * lead;
    const dist = distance(from.x, from.y, tx, ty);
    const speed = clamp(dist * 1.85, 270, BALL_PHYSICS.passSpeed + 130);
    const loft = dist > 280 ? 0.16 : 0;
    this.ball.lastTouch = from.teamIndex;
    this.passTarget = to;
    this.ball.kickToward(tx, ty, speed, loft);
    from.kickCooldown = 0.4;
    from.claimTimer = 0.45;
    this.sound.kick(0.35);
  }

  tryShoot(player, powerOverride = null) {
    const goal = this.targetGoalOf(player.teamIndex);
    const distGoal = distance(player.x, player.y, goal.x, goal.y);
    const corner = this.rng.chance(0.5) ? 1 : -1;
    const skillError = (1 - player.profile.shot) * 48;
    const aiError = player.teamIndex === 1 && this.difficulty ? this.difficulty.aiShotError * 300 : 0;
    const tiredError = player.stamina < 32 ? 22 : 0;
    const aimY = goal.y + corner * GOAL.mouth * 0.36 + this.rng.range(-1, 1) * (skillError + aiError + tiredError);
    const power = powerOverride !== null ? powerOverride : clamp(0.55 + distGoal / 620, 0.5, 1);
    const speed = clamp(430 + power * 450, 430, BALL_PHYSICS.maxShotSpeed);
    const loft = power > 0.78 || distGoal > 330 ? this.rng.range(0.1, 0.3) : 0.04;
    this.ball.lastTouch = player.teamIndex;
    this.ball.shotBy = player.teamIndex;
    this.ball.shotOnTarget = Math.abs(aimY - goal.y) < GOAL.mouth / 2 - 6;
    this.stats[player.teamIndex].shots += 1;
    if (this.ball.shotOnTarget) this.stats[player.teamIndex].onTarget += 1;
    this.ball.kickToward(goal.x, aimY, speed, loft);
    player.kickCooldown = 0.55;
    player.claimTimer = 0.6;
    this.sound.kick(0.5 + power * 0.5);
  }

  tryTackle(defender, carrier, bonus = 0) {
    if (carrier.isKeeper) return; // a keeper holding the ball is never robbed
    defender.tackleCooldown = 1.15;
    const chance = 0.22 + defender.profile.tackle * 0.34 - carrier.profile.pace * 0.14 + bonus;
    if (this.rng.chance(clamp(chance, 0.06, 0.8))) {
      this.claimBall(defender);
      carrier.downTimer = 0.3;
      if (this.rng.chance(0.4)) this.say(`${defender.profile.name} wins it cleanly for ${defender.teamDef.short}!`);
    } else {
      defender.downTimer = 0.28;
    }
  }

  hoofClear(player) {
    // A defender's first-time clearance: long, high and toward the far
    // touchline, so an attack has to be rebuilt from midfield.
    const dir = this.attackDirOf(player.teamIndex);
    const tx = PITCH.centreX + dir * this.rng.range(40, 220);
    const ty = this.ball.y < PITCH.centreY ? PITCH.top + 46 : PITCH.bottom - 46;
    this.ball.lastTouch = player.teamIndex;
    this.ball.shotBy = null;
    this.ball.kickToward(tx, ty, 580, 0.38);
    player.kickCooldown = 0.5;
    player.claimTimer = 0.6;
    this.sound.kick(0.5);
  }

  clearBall(keeper) {
    const dir = this.attackDirOf(keeper.teamIndex);
    const tx = PITCH.centreX + dir * this.rng.range(60, 260);
    const ty = PITCH.top + this.rng.range(0.25, 0.75) * PITCH.height;
    this.ball.lastTouch = keeper.teamIndex;
    this.ball.kickToward(tx, ty, 640, 0.5);
    keeper.kickCooldown = 1.1;
    this.sound.kick(0.6);
  }

  // ---- setup -------------------------------------------------------------

  buildPlayers() {
    this.players = [];
    TEAMS.forEach((teamDef, teamIndex) => {
      FORMATION_222.forEach((spot, i) => {
        const player = new Player(teamIndex, teamDef, teamDef.players[i], spot);
        this.players.push(player);
      });
    });
  }

  placeAtFormation() {
    for (const player of this.players) {
      const home = player.homePosition(this);
      player.x = home.x;
      player.y = home.y;
      player.vx = 0;
      player.vy = 0;
      player.downTimer = 0;
      player.facing = this.attackDirOf(player.teamIndex) > 0 ? 0 : Math.PI;
    }
  }

  startMatch({ difficulty, seconds }) {
    this.difficulty = difficulty;
    this.totalSeconds = seconds;
    this.score = [0, 0];
    this.elapsed = 0;
    this.half = 1;
    this.swapped = false;
    this.halfTimeShown = false;
    this.stats = [
      { shots: 0, onTarget: 0, possession: 0 },
      { shots: 0, onTarget: 0, possession: 0 },
    ];
    this.buildPlayers();
    this.kickoff(0, 'LANTERN DERBY', 'First half — Rovers kick off');
    this.sound.startCrowd();
  }

  kickoff(teamWithBall, title, sub) {
    this.placeAtFormation();
    this.ball.reset(PITCH.centreX, PITCH.centreY);
    const taker = this.players
      .filter((p) => p.teamIndex === teamWithBall && !p.isKeeper)
      .sort((a, b) => distance(a.x, a.y, PITCH.centreX, PITCH.centreY) - distance(b.x, b.y, PITCH.centreX, PITCH.centreY))[0];
    taker.x = PITCH.centreX - this.attackDirOf(teamWithBall) * 16;
    taker.y = PITCH.centreY;
    this.ball.owner = taker;
    this.ball.lastTouch = teamWithBall;
    this.activePlayer = teamWithBall === 0 ? taker : null;
    this.state = 'countdown';
    this.stateTimer = 1.5;
    this.banner = { title, sub, t: 1.5 };
    this.say(`${TEAMS[teamWithBall].name} to kick off.`);
    this.sound.whistle(1);
  }

  say(text) {
    this.commentary = { text, t: 5 };
  }

  // ---- per-frame update ----------------------------------------------------

  update(dt, input) {
    if (this.banner) {
      this.banner.t -= dt;
      if (this.banner.t <= 0) this.banner = null;
    }
    if (this.commentary.t > 0) this.commentary.t -= dt;
    this.updateConfetti(dt);

    if (this.state === 'countdown') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.state = 'play';
      return;
    }
    if (this.state === 'goal') {
      this.stateTimer -= dt;
      for (const player of this.players) player.update(dt * 0.25, this);
      this.ball.update(dt);
      if (this.stateTimer <= 0) {
        const conceding = this.lastGoal.teamIndex === 0 ? 1 : 0;
        this.kickoff(conceding, 'BACK UNDER WAY', `${TEAMS[conceding].short} restart the match`);
      }
      return;
    }
    if (this.state !== 'play' && this.state !== 'restart') return;

    this.elapsed += dt;
    if (this.ball.owner) this.stats[this.ball.owner.teamIndex].possession += dt;
    this.ambientTimer -= dt;
    if (this.ambientTimer <= 0) {
      this.ambientTimer = 15;
      if (this.commentary.t <= 0) this.say(this.rng.pick(AMBIENT_LINES));
    }

    if (this.state === 'restart') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.state = 'play';
    }

    this.updateHuman(dt, input);
    for (const player of this.players) player.update(dt, this);
    this.ball.update(dt);
    this.checkKeeperSave();
    this.checkBlocks();
    this.checkInterceptions();
    this.checkPosts();
    if (this.state === 'play') this.checkBoundaries();
    this.checkClock();
  }

  updateHuman(dt, input) {
    if (this.demo) {
      // Attract mode: nobody is human-controlled; the ring follows the
      // home carrier or the home player closest to the ball.
      for (const player of this.players) player.humanControlled = false;
      this.activePlayer = this.ball.owner && this.ball.owner.teamIndex === 0 ? this.ball.owner : this.nearestHumanToBall();
      return;
    }
    const humans = this.players.filter((p) => p.teamIndex === 0);
    // Pick the active player: the carrier, else the closest outfielder.
    if (this.ball.owner && this.ball.owner.teamIndex === 0) {
      this.activePlayer = this.ball.owner;
    } else if (!this.activePlayer || this.activePlayer.isKeeper) {
      this.activePlayer = this.nearestHumanToBall();
    }
    if (input.wasPressed('switch')) {
      const candidates = humans
        .filter((p) => !p.isKeeper && p !== this.activePlayer)
        .sort((a, b) => distance(a.x, a.y, this.ball.x, this.ball.y) - distance(b.x, b.y, this.ball.x, this.ball.y));
      if (candidates[0]) this.activePlayer = candidates[0];
    }
    for (const player of humans) player.humanControlled = player === this.activePlayer;
    const me = this.activePlayer;
    if (!me || me.downTimer > 0) return;

    const move = input.moveVector();
    const sprinting = input.isHeld('sprint') && me.stamina > 2;
    const carrying = this.ball.owner === me;
    let speed = sprinting ? SPEED.sprint : carrying ? SPEED.dribble + 34 : SPEED.run;
    if (move.x === 0 && move.y === 0) speed = 0;
    me.moveToward(me.x + move.x * 46, me.y + move.y * 46, speed, dt);
    if (move.x === 0 && move.y === 0) {
      me.vx *= 0.7;
      me.vy *= 0.7;
      me.currentSpeed = Math.hypot(me.vx, me.vy);
      me.faceBall(this);
    }

    if (carrying) {
      if (input.wasPressed('pass')) {
        const mate = this.bestHumanPass(me, input);
        if (mate) this.tryPass(me, mate);
      }
      if (input.isHeld('shoot')) {
        this.charging = true;
        this.chargePower = clamp(this.chargePower + dt / 0.7, 0, 1);
      } else if (this.charging) {
        this.tryShoot(me, 0.45 + this.chargePower * 0.55);
        this.charging = false;
        this.chargePower = 0;
      }
    } else {
      this.charging = false;
      this.chargePower = 0;
      const carrier = this.ball.owner;
      if (carrier && carrier.teamIndex === 1) {
        if (input.wasPressed('pass') && distance(me.x, me.y, carrier.x, carrier.y) < 32 && me.tackleCooldown <= 0) {
          this.tryTackle(me, carrier);
        }
        if (input.wasPressed('shoot') && me.tackleCooldown <= 0) {
          // Slide tackle: a lunge that steals big or leaves him grounded.
          me.vx = Math.cos(me.facing) * 390;
          me.vy = Math.sin(me.facing) * 390;
          if (distance(me.x, me.y, carrier.x, carrier.y) < 40) this.tryTackle(me, carrier, 0.18);
          else {
            me.downTimer = 0.5;
            me.tackleCooldown = 0.9;
          }
        }
      }
      if (!this.ball.owner && distance(me.x, me.y, this.ball.x, this.ball.y) < PLAYER_SAFE_CLAIM) {
        this.claimBall(me);
      }
    }
  }

  nearestHumanToBall() {
    return this.players
      .filter((p) => p.teamIndex === 0 && !p.isKeeper)
      .sort((a, b) => distance(a.x, a.y, this.ball.x, this.ball.y) - distance(b.x, b.y, this.ball.x, this.ball.y))[0];
  }

  bestHumanPass(player, input) {
    const move = input.moveVector();
    const aim = move.x === 0 && move.y === 0 ? player.facing : Math.atan2(move.y, move.x);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of this.teammatesOf(player)) {
      if (mate.isKeeper) continue;
      const ang = angleTo(player.x, player.y, mate.x, mate.y);
      let diff = Math.abs(ang - aim);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      const score = -diff * 90 - distance(player.x, player.y, mate.x, mate.y) * 0.22;
      if (score > bestScore) {
        bestScore = score;
        best = mate;
      }
    }
    return best;
  }

  checkKeeperSave() {
    if (this.ball.owner || this.ball.z > 58) return;
    for (const keeper of this.players.filter((p) => p.isKeeper)) {
      const goal = this.ownGoalOf(keeper.teamIndex);
      const towardGoal = Math.sign(goal.x - this.ball.x) === Math.sign(this.ball.vx) || Math.abs(this.ball.vx) < 40;
      if (!towardGoal) continue;
      // Reflex stop: a shot arriving close to the line with the keeper
      // anywhere near its height gets smothered.
      if (
        this.ball.shotBy !== null && this.ball.shotBy !== undefined && this.ball.shotBy !== keeper.teamIndex &&
        Math.abs(this.ball.x - goal.x) < 95 && Math.abs(this.ball.y - keeper.y) < 46 && this.ball.z < 58
      ) {
        this.claimBall(keeper);
        this.ball.shotBy = null;
        this.say(`What a stop! ${keeper.profile.name} spreads himself and smothers it.`);
        this.sound.noiseBurst(0.3, 0.1, 900);
        return;
      }
      if (distance(keeper.x, keeper.y, this.ball.x, this.ball.y) < 34 && Math.abs(this.ball.x - goal.x) < 200) {
        this.claimBall(keeper);
        this.ball.shotBy = null;
        this.say(`Save! ${keeper.profile.name} gets both gloves behind it.`);
        this.sound.noiseBurst(0.3, 0.1, 900);
        return;
      }
    }
  }

  checkBlocks() {
    // A defender throwing his body in the way kills a shot's pace and
    // sends it spinning off line.
    if (this.ball.owner || this.ball.shotBy === null || this.ball.shotBy === undefined) return;
    if (this.ball.speed() < 330 || this.ball.z > 42) return;
    for (const defender of this.players) {
      if (defender.teamIndex === this.ball.shotBy || defender.isKeeper || defender.downTimer > 0) continue;
      if (distance(defender.x, defender.y, this.ball.x, this.ball.y) < 20) {
        this.ball.vx = -this.ball.vx * 0.22 + this.rng.range(-80, 80);
        this.ball.vy = -this.ball.vy * 0.22 + this.rng.range(-110, 110);
        this.ball.shotBy = null;
        this.say(`Blocked! ${defender.profile.name} throws himself in the way.`);
        this.sound.kick(0.3);
        return;
      }
    }
  }

  checkInterceptions() {
    // A pass that runs within reach of a reading defender gets cut out.
    if (this.ball.owner || !this.passTarget || this.ball.z > 34 || this.ball.speed() > 430) return;
    for (const foe of this.players) {
      if (foe.teamIndex === this.ball.lastTouch || foe.downTimer > 0) continue;
      if (distance(foe.x, foe.y, this.ball.x, this.ball.y) < 11) {
        this.claimBall(foe);
        if (this.rng.chance(0.35)) this.say(`Cut out by ${foe.profile.name} — he read that all the way.`);
        return;
      }
    }
  }

  checkPosts() {
    if (this.ball.owner) return;
    const posts = [
      { x: PITCH.left, y: PITCH.centreY - GOAL.mouth / 2 },
      { x: PITCH.left, y: PITCH.centreY + GOAL.mouth / 2 },
      { x: PITCH.right, y: PITCH.centreY - GOAL.mouth / 2 },
      { x: PITCH.right, y: PITCH.centreY + GOAL.mouth / 2 },
    ];
    for (const post of posts) {
      if (distance(this.ball.x, this.ball.y, post.x, post.y) < GOAL.postRadius + 8 && this.ball.z < 50) {
        const ang = angleTo(post.x, post.y, this.ball.x, this.ball.y);
        const speed = Math.max(120, this.ball.speed() * 0.55);
        this.ball.vx = Math.cos(ang) * speed;
        this.ball.vy = Math.sin(ang) * speed;
        this.ball.x = post.x + Math.cos(ang) * (GOAL.postRadius + 9);
        this.ball.y = post.y + Math.sin(ang) * (GOAL.postRadius + 9);
        if (this.ball.shotBy !== null && this.ball.shotBy !== undefined) this.say('Off the post! The woodwork rattles!');
        this.ball.shotBy = null;
        this.sound.kick(0.3);
      }
    }
  }

  checkBoundaries() {
    const ball = this.ball;
    if (ball.owner) return;
    const inMouth = Math.abs(ball.y - PITCH.centreY) < GOAL.mouth / 2;

    if (ball.x >= PITCH.right + 2 || ball.x <= PITCH.left - 2) {
      const rightEnd = ball.x >= PITCH.right + 2;
      const lineX = rightEnd ? PITCH.right : PITCH.left;
      if (inMouth && ball.z < 48) return this.onGoal(rightEnd ? 1 : -1);
      // Which team defends this end? The one attacking the other way.
      const defendingTeam = this.attackDirOf(0) === (rightEnd ? 1 : -1) ? 1 : 0;
      const attackingTeam = 1 - defendingTeam;
      if (ball.lastTouch === defendingTeam) {
        return this.onCorner(attackingTeam, lineX, ball.y < PITCH.centreY);
      }
      return this.onGoalKick(defendingTeam);
    }
    if (ball.y <= PITCH.top - 2 || ball.y >= PITCH.bottom + 2) {
      const topSide = ball.y <= PITCH.top - 2;
      const receiving = ball.lastTouch === 0 ? 1 : 0;
      return this.onThrowIn(receiving, clamp(ball.x, PITCH.left + 8, PITCH.right - 8), topSide ? PITCH.top + 4 : PITCH.bottom - 4);
    }
  }

  onGoal(dirAttacking) {
    // dirAttacking: +1 means the goal was scored in the right-hand net.
    const scoringTeam = this.attackDirOf(0) === dirAttacking ? 0 : 1;
    this.score[scoringTeam] += 1;
    const scorer = this.players
      .filter((p) => p.teamIndex === scoringTeam && !p.isKeeper)
      .sort((a, b) => distance(a.x, a.y, this.ball.x, this.ball.y) - distance(b.x, b.y, this.ball.x, this.ball.y))[0];
    this.lastGoal = { teamIndex: scoringTeam, playerName: scorer ? scorer.profile.name : '', minute: this.displayMinute() };
    this.state = 'goal';
    this.stateTimer = 3.0;
    this.banner = { title: 'GOAL!', sub: `${scorer ? scorer.profile.name : ''} — ${TEAMS[scoringTeam].name}`, t: 3.0 };
    this.say(`GOAL! ${TEAMS[scoringTeam].name} score through ${scorer ? scorer.profile.name : 'a scramble'}!`);
    this.spawnConfetti(this.ball.x, this.ball.y, TEAMS[scoringTeam].kit);
    if (scoringTeam === 0) this.sound.crowdCheer();
    else this.sound.crowdGroan();
    this.sound.whistle(1);
    this.ball.shotBy = null;
  }

  onThrowIn(teamIndex, x, y) {
    const taker = this.players
      .filter((p) => p.teamIndex === teamIndex && !p.isKeeper)
      .sort((a, b) => distance(a.x, a.y, x, y) - distance(b.x, b.y, x, y))[0];
    taker.x = x;
    taker.y = y;
    this.ball.reset(x, y + (y < PITCH.centreY ? 8 : -8));
    this.ball.owner = taker;
    this.ball.lastTouch = teamIndex;
    this.state = 'restart';
    this.stateTimer = 0.9;
    this.say(`Throw-in, ${TEAMS[teamIndex].short}.`);
  }

  onCorner(teamIndex, lineX, topSide) {
    const cornerX = lineX;
    const cornerY = topSide ? PITCH.top + 6 : PITCH.bottom - 6;
    const taker = this.players
      .filter((p) => p.teamIndex === teamIndex && (p.role === 'MF' || p.role === 'FW'))
      .sort((a, b) => distance(a.x, a.y, cornerX, cornerY) - distance(b.x, b.y, cornerX, cornerY))[0];
    taker.x = cornerX + (lineX < PITCH.centreX ? 6 : -6);
    taker.y = cornerY;
    this.ball.reset(cornerX, cornerY);
    this.ball.owner = taker;
    this.ball.lastTouch = teamIndex;
    this.state = 'restart';
    this.stateTimer = 1.1;
    this.say(`Corner to ${TEAMS[teamIndex].name} — bodies flood the box.`);
  }

  onGoalKick(teamIndex) {
    const keeper = this.players.find((p) => p.teamIndex === teamIndex && p.isKeeper);
    const goal = this.ownGoalOf(teamIndex);
    this.ball.reset(goal.x + (goal.x < PITCH.centreX ? 34 : -34), PITCH.centreY);
    this.ball.owner = keeper;
    this.ball.lastTouch = teamIndex;
    this.state = 'restart';
    this.stateTimer = 0.8;
    if (this.ball.shotBy !== null && this.ball.shotBy !== undefined && this.ball.shotBy !== teamIndex) {
      this.say(this.ball.shotOnTarget ? 'Comfortably held in the end — goal kick.' : 'It drifts wide of the post. Goal kick.');
    }
    this.ball.shotBy = null;
  }

  checkClock() {
    const halfAt = this.totalSeconds / 2;
    if (!this.halfTimeShown && this.elapsed >= halfAt && this.elapsed < this.totalSeconds) {
      this.halfTimeShown = true;
      this.half = 2;
      this.state = 'halftime';
      this.banner = { title: 'HALF TIME', sub: `${TEAMS[0].short} ${this.score[0]} — ${this.score[1]} ${TEAMS[1].short} · press Enter`, t: 999 };
      this.say('The whistle blows for half time.');
      this.sound.whistle(2);
      return;
    }
    if (this.elapsed >= this.totalSeconds && this.state !== 'fulltime') {
      this.state = 'fulltime';
      this.banner = { title: 'FULL TIME', sub: `${TEAMS[0].name} ${this.score[0]} — ${this.score[1]} ${TEAMS[1].name}`, t: 999 };
      this.say('Full time at the Lantern Derby!');
      this.sound.longWhistle();
    }
  }

  resumeSecondHalf() {
    this.swapped = true;
    this.kickoff(1, 'SECOND HALF', 'Ember City kick off');
  }

  displayMinute() {
    const minute = Math.floor((this.elapsed / this.totalSeconds) * 90);
    return Math.min(90, minute);
  }

  displayClock() {
    const totalMatchSeconds = (this.elapsed / this.totalSeconds) * 90 * 60;
    const mm = Math.floor(totalMatchSeconds / 60);
    const ss = Math.floor(totalMatchSeconds % 60);
    return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  }

  spawnConfetti(x, y, colour) {
    const colours = [colour, '#ffffff', '#ffd257', '#7bd88f'];
    for (let i = 0; i < 130; i++) {
      this.confetti.push({
        x: x + this.rng.range(-30, 30),
        y: y + this.rng.range(-16, 16),
        vx: this.rng.range(-160, 160),
        vy: this.rng.range(-260, -40),
        size: this.rng.range(3, 7),
        colour: this.rng.pick(colours),
        life: this.rng.range(1.4, 2.8),
        spin: this.rng.range(0, Math.PI * 2),
      });
    }
  }

  updateConfetti(dt) {
    for (const bit of this.confetti) {
      bit.life -= dt;
      bit.vy += 300 * dt;
      bit.vx *= 0.99;
      bit.x += bit.vx * dt;
      bit.y += bit.vy * dt;
      bit.spin += dt * 6;
    }
    this.confetti = this.confetti.filter((bit) => bit.life > 0);
  }
}

const PLAYER_SAFE_CLAIM = 21;
