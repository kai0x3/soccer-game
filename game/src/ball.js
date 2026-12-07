// ball.js — the ball: position, velocity, height for lofted balls,
// bounce, spin-free simple physics, and who owns it while dribbling.

import { BALL_PHYSICS, PITCH } from './config.js';
import { clamp } from './rng.js';

export class Ball {
  constructor() {
    this.reset(PITCH.centreX, PITCH.centreY);
  }

  reset(x, y) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.z = 0; // height above the turf
    this.vz = 0;
    this.owner = null; // player dribbling it, or null when loose
    this.lastTouch = null; // team index that touched it last
    this.spin = 0; // visual rotation
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  kickToward(targetX, targetY, speed, loft = 0) {
    const dx = targetX - this.x;
    const dy = targetY - this.y;
    const len = Math.hypot(dx, dy) || 1;
    this.vx = (dx / len) * speed;
    this.vy = (dy / len) * speed;
    this.vz = loft * 340;
    this.owner = null;
  }

  update(dt) {
    if (this.owner) {
      // Glued a step ahead of the dribbler's feet, with a little knock-on
      // when sprinting so runs feel alive.
      const owner = this.owner;
      const reach = 17 + Math.min(10, owner.currentSpeed * 0.03);
      this.x = owner.x + Math.cos(owner.facing) * reach;
      this.y = owner.y + Math.sin(owner.facing) * reach;
      this.vx = owner.vx;
      this.vy = owner.vy;
      this.z = 0;
      this.vz = 0;
      this.spin += dt * 4;
      return;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.z > 0 || this.vz > 0) {
      this.vz -= BALL_PHYSICS.gravity * dt;
      this.z += this.vz * dt;
      const airKeep = Math.pow(BALL_PHYSICS.airDrag, dt);
      this.vx *= airKeep;
      this.vy *= airKeep;
      if (this.z <= 0) {
        this.z = 0;
        this.vz = Math.abs(this.vz) > 130 ? -this.vz * BALL_PHYSICS.bounceKeep : 0;
      }
    } else {
      const keep = Math.pow(BALL_PHYSICS.friction, dt);
      this.vx *= keep;
      this.vy *= keep;
      if (this.speed() < 6) {
        this.vx = 0;
        this.vy = 0;
      }
    }
    this.spin += dt * this.speed() * 0.05;
    this.x = clamp(this.x, PITCH.left - 60, PITCH.right + 60);
    this.y = clamp(this.y, PITCH.top - 60, PITCH.bottom + 60);
  }
}
