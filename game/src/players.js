// players.js — a footballer: movement, stamina, and the role-based brain
// every computer player runs (press, support, dribble, shoot, save).
// The human's active player is flagged and steered from match.js instead.

import { BALL_RADIUS, PLAYER_RADIUS, PITCH, SPEED, STAMINA } from './config.js';
import { angleTo, clamp, distance } from './rng.js';

let nextPlayerId = 1;

export class Player {
  constructor(teamIndex, teamDef, profile, spot) {
    this.id = nextPlayerId++;
    this.teamIndex = teamIndex;
    this.teamDef = teamDef;
    this.profile = profile;
    this.role = spot.role;
    this.spot = spot; // formation spot, fractions of the pitch, attacking right
    this.x = 0;
    this.y = 0;
    this.vx = 0;
    this.vy = 0;
    this.facing = teamIndex === 0 ? 0 : Math.PI;
    this.stamina = 100;
    this.currentSpeed = 0;
    this.decisionTimer = Math.random() * 0.3;
    this.tackleCooldown = 0;
    this.claimTimer = 0; // brief lockout after kicking, so rebounds are contested
    this.downTimer = 0; // on the turf after a missed slide
    this.kickCooldown = 0;
    this.humanControlled = false;
    this.sprinting = false;
  }

  get isKeeper() {
    return this.role === 'GK';
  }

  homePosition(world) {
    // Formation spot mirrored for the side this team attacks, then slid
    // toward the ball so the whole shape leans into the play.
    const dir = world.attackDirOf(this.teamIndex);
    const fx = dir > 0 ? this.spot.x : 1 - this.spot.x;
    const fy = this.spot.y;
    let hx = PITCH.left + fx * PITCH.width;
    let hy = PITCH.top + fy * PITCH.height;
    const ballLean = (world.ball.x - PITCH.centreX) / PITCH.width;
    hx += ballLean * 120 * (this.isKeeper ? 0.15 : 1);
    hy += (world.ball.y - PITCH.centreY) * (this.isKeeper ? 0.1 : 0.16);
    return { x: hx, y: hy };
  }

  moveToward(tx, ty, maxSpeed, dt) {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const dist = Math.hypot(dx, dy);
    const tired = this.stamina < STAMINA.tiredBelow ? 0.82 : 1;
    let speed = maxSpeed * tired * (0.72 + 0.28 * this.profile.pace + 0.14);
    if (dist < 30) speed *= dist / 30;
    const wantVx = dist > 1 ? (dx / dist) * speed : 0;
    const wantVy = dist > 1 ? (dy / dist) * speed : 0;
    const blend = Math.min(1, dt * 9);
    this.vx += (wantVx - this.vx) * blend;
    this.vy += (wantVy - this.vy) * blend;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.currentSpeed = Math.hypot(this.vx, this.vy);
    if (this.currentSpeed > 12) this.facing = Math.atan2(this.vy, this.vx);
    this.sprinting = this.currentSpeed > SPEED.run + 18;
    if (this.sprinting) this.stamina = Math.max(0, this.stamina - STAMINA.drainPerSecond * dt);
    else this.stamina = Math.min(100, this.stamina + STAMINA.regenPerSecond * dt);
  }

  faceBall(world) {
    this.facing = angleTo(this.x, this.y, world.ball.x, world.ball.y);
  }

  update(dt, world) {
    this.tackleCooldown = Math.max(0, this.tackleCooldown - dt);
    this.kickCooldown = Math.max(0, this.kickCooldown - dt);
    this.claimTimer = Math.max(0, this.claimTimer - dt);
    if (this.downTimer > 0) {
      this.downTimer -= dt;
      this.vx *= 0.8;
      this.vy *= 0.8;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.currentSpeed = Math.hypot(this.vx, this.vy);
      return;
    }
    if (this.humanControlled) return; // match.js steers and moves this one
    if (world.ball.owner !== this) this.ballTime = 0;
    this.think(dt, world);
    this.keepInsidePitch();
  }

  keepInsidePitch() {
    this.x = clamp(this.x, PITCH.left - 30, PITCH.right + 30);
    this.y = clamp(this.y, PITCH.top - 26, PITCH.bottom + 26);
  }

  think(dt, world) {
    const ball = world.ball;
    const myGoal = world.ownGoalOf(this.teamIndex);
    const targetGoal = world.targetGoalOf(this.teamIndex);
    const iHaveBall = ball.owner === this;
    const teamHasBall = ball.owner && ball.owner.teamIndex === this.teamIndex;
    const foeHasBall = ball.owner && ball.owner.teamIndex !== this.teamIndex;

    if (this.isKeeper) return this.thinkKeeper(dt, world, myGoal);
    if (iHaveBall) return this.thinkCarrier(dt, world, targetGoal);
    if (teamHasBall) return this.thinkSupport(dt, world, targetGoal);
    if (foeHasBall) return this.thinkDefend(dt, world, ball.owner, myGoal);
    return this.thinkLooseBall(dt, world);
  }

  thinkKeeper(dt, world, myGoal) {
    const ball = world.ball;
    const mouthHalf = 86;
    const lineX = myGoal.x + (myGoal.x < PITCH.centreX ? 12 : -12);
    let tx = lineX;
    let ty = clamp(ball.y, PITCH.centreY - mouthHalf, PITCH.centreY + mouthHalf);
    const ballClose = distance(this.x, this.y, ball.x, ball.y) < 120;
    if (!ball.owner && ballClose && ball.z < 30) {
      // Rush a loose ball near the box and hoof it upfield.
      this.moveToward(ball.x, ball.y, SPEED.goalkeeper, dt);
      if (distance(this.x, this.y, ball.x, ball.y) < PLAYER_RADIUS + BALL_RADIUS + 4 && this.kickCooldown <= 0) {
        world.clearBall(this);
      }
      return;
    }
    if (ball.owner === this) {
      // Keeper holding the ball after a save or a goal kick: take a beat,
      // then launch it long toward the far half.
      this.holdTimer = (this.holdTimer || 0) + dt;
      this.faceBall(world);
      if (this.holdTimer > 1.3 && this.kickCooldown <= 0) {
        this.holdTimer = 0;
        world.clearBall(this);
      }
      return;
    }
    this.holdTimer = 0;
    if (!ball.owner && ball.shotBy !== null && ball.shotBy !== undefined && ball.shotBy !== this.teamIndex) {
      // A shot is coming: dive toward where the ball will cross the line
      // instead of tracking where it is now.
      const towardMe = Math.sign(myGoal.x - ball.x) === Math.sign(ball.vx);
      const distLine = Math.abs(ball.x - myGoal.x);
      if (towardMe && distLine < 320 && Math.abs(ball.vx) > 60) {
        const t = distLine / Math.abs(ball.vx);
        const predictedY = clamp(ball.y + ball.vy * t, PITCH.centreY - mouthHalf - 16, PITCH.centreY + mouthHalf + 16);
        this.moveToward(lineX, predictedY, SPEED.goalkeeper * 1.04, dt);
        this.faceBall(world);
        return;
      }
    }
    // Step out a little when the shot is coming from close range.
    const carrier = ball.owner;
    if (carrier && carrier.teamIndex !== this.teamIndex) {
      const threat = distance(carrier.x, carrier.y, myGoal.x, myGoal.y);
      if (threat < 260) tx = myGoal.x + (myGoal.x < PITCH.centreX ? 30 : -30);
    }
    this.moveToward(tx, ty, SPEED.goalkeeper, dt);
    this.faceBall(world);
  }

  thinkCarrier(dt, world, targetGoal) {
    const ball = world.ball;
    this.ballTime = (this.ballTime || 0) + dt; // time in control — no first-touch snapshots
    this.decisionTimer -= dt;
    const nearestFoe = world.nearestOpponentOf(this);
    const pressure = nearestFoe ? distance(this.x, this.y, nearestFoe.x, nearestFoe.y) : 999;
    const distGoal = distance(this.x, this.y, targetGoal.x, targetGoal.y);

    if (this.decisionTimer <= 0) {
      this.decisionTimer = 0.22;
      // Build-up: a carrier still far from goal often moves it on rather
      // than running the whole pitch himself — attacks take shape.
      if (distGoal > 430 && this.kickCooldown <= 0 && world.rng.chance(0.16)) {
        const mate = world.bestPassTarget(this);
        if (mate) {
          world.tryPass(this, mate);
          return;
        }
      }
      const shootRange = 225 + this.profile.shot * 60;
      const inRange = distGoal < shootRange;
      // A shot needs a beat of control first (0.3s) — except tap-ins,
      // which are first-time by nature.
      const settled = this.ballTime > 0.3 || distGoal < 150;
      if (inRange && settled && this.kickCooldown <= 0) {
        // Shoot when close, when a marker forces the issue, or on a
        // gambler's tick from the edge of the range — otherwise dribble
        // closer rather than wasting the move from distance.
        if (distGoal < 165 || pressure < 85 || world.rng.chance(0.4)) {
          world.tryShoot(this);
          return;
        }
      }
      // In range but not yet settled, with no marker close: keep the ball
      // and let the shot come, instead of passing the moment away.
      const holdForShot = inRange && !settled && pressure >= 40;
      if (!holdForShot && (pressure < 58 || world.rng.chance(0.12))) {
        const mate = world.bestPassTarget(this);
        if (mate && this.kickCooldown <= 0) {
          world.tryPass(this, mate);
          return;
        }
      }
    }
    // Dribble at the goal, bending away from the nearest marker.
    let tx = targetGoal.x;
    let ty = targetGoal.y + Math.sin(this.id * 3.7) * 30;
    if (nearestFoe && pressure < 95) {
      const away = angleTo(nearestFoe.x, nearestFoe.y, this.x, this.y);
      tx = this.x + Math.cos(away) * 120 + (targetGoal.x - this.x) * 0.35;
      ty = this.y + Math.sin(away) * 120 + (targetGoal.y - this.y) * 0.35;
    }
    const speed = pressure < 60 ? SPEED.sprint * world.aiSpeedFactor(this.teamIndex) : SPEED.dribble;
    this.moveToward(tx, ty, speed, dt);
    if (ball.owner === this) this.facing = Math.atan2(this.vy, this.vx);
  }

  thinkSupport(dt, world, targetGoal) {
    const home = this.homePosition(world);
    let tx = home.x;
    let ty = home.y;
    if (this.role === 'FW') {
      // Forwards drift toward the far post lane, ahead of the ball.
      const dir = world.attackDirOf(this.teamIndex);
      tx = clamp(world.ball.x + dir * 150, PITCH.left + 30, PITCH.right - 30);
      ty = home.y + (world.ball.y - PITCH.centreY) * 0.25;
    }
    if (this.role === 'MF') {
      tx = home.x + (targetGoal.x - this.x) * 0.12;
    }
    const dist = distance(this.x, this.y, tx, ty);
    this.moveToward(tx, ty, dist > 90 ? SPEED.run : SPEED.walk, dt);
    this.faceBall(world);
  }

  thinkDefend(dt, world, carrier, myGoal) {
    if (carrier.isKeeper) {
      // Nobody presses a keeper in possession — fall back to shape.
      const home = this.homePosition(world);
      const dist = distance(this.x, this.y, home.x, home.y);
      this.moveToward(home.x, home.y, dist > 90 ? SPEED.run : SPEED.walk, dt);
      this.faceBall(world);
      return;
    }
    const rank = world.pressRankOf(this, carrier);
    if (rank === 0) {
      // Press the carrier and try to nick the ball.
      this.moveToward(carrier.x, carrier.y, SPEED.sprint * world.aiSpeedFactor(this.teamIndex), dt);
      const gap = distance(this.x, this.y, carrier.x, carrier.y);
      if (gap < PLAYER_RADIUS + 15 && this.tackleCooldown <= 0) {
        world.tryTackle(this, carrier);
      }
      return;
    }
    if (rank === 1) {
      // Second man: goalside of the carrier, close enough to matter.
      const tx = carrier.x + (myGoal.x - carrier.x) * 0.38;
      const ty = carrier.y + (myGoal.y - carrier.y) * 0.38;
      this.moveToward(tx, ty, SPEED.run, dt);
      this.faceBall(world);
      return;
    }
    const home = this.homePosition(world);
    const dist = distance(this.x, this.y, home.x, home.y);
    this.moveToward(home.x, home.y, dist > 90 ? SPEED.run : SPEED.walk, dt);
    this.faceBall(world);
  }

  thinkLooseBall(dt, world) {
    const ball = world.ball;
    const chaseRank = world.chaseRankOf(this);
    if (chaseRank <= 1 && ball.z < 60) {
      this.moveToward(ball.x + ball.vx * 0.12, ball.y + ball.vy * 0.12, SPEED.sprint * world.aiSpeedFactor(this.teamIndex), dt);
      if (distance(this.x, this.y, ball.x, ball.y) < PLAYER_RADIUS + BALL_RADIUS + 3) {
        // A defender winning a loose ball in his own third hoofs it clear
        // instead of inviting another rebound shot.
        const ownGoal = world.ownGoalOf(this.teamIndex);
        if (this.role === 'DF' && Math.abs(ball.x - ownGoal.x) < 300) world.hoofClear(this);
        else world.claimBall(this);
      }
      return;
    }
    const home = this.homePosition(world);
    const dist = distance(this.x, this.y, home.x, home.y);
    this.moveToward(home.x, home.y, dist > 90 ? SPEED.run : SPEED.walk, dt);
    this.faceBall(world);
  }
}
