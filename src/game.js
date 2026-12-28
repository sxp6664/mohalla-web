// Saat Thikri rules, AI and physics: a line-by-line port of SaatThikriMode.cpp from the C++ engine,
// including the constants tuned with its headless balance simulator.
import * as THREE from 'three';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// ---- Scramble balance (from the C++ engine) ----
export const C = {
  AI_ATT_SPEED: 2.3, AI_ATT_SPEED_CARRY: 1.9, AI_PICKUP_TIME: 0.9, AI_STACK_TIME: 1.4,
  AI_REACTION_MIN: 0.4, AI_REACTION_MAX: 1.1, DEF_HOLD_TIME: 0.7, DEF_HOLD_JITTER: 0.35,
  DEF_THROW_SPEED: 12.5, DEF_AIM_ERROR: 0.35, DEF_GUARD_SPEED: 3.2, DEF_CHASE_SPEED: 4.3,
  TAG_RADIUS: 0.33, NO_THROW_AFTER_SMASH: 1.0, AIM_ASSIST_ANGLE: 0.12, AIM_ASSIST_ERROR: 1.2,
  HUMAN_THROW_SPEED: 13.0, OPP_PICKUP_TIME: 0.5, OPP_STACK_TIME: 0.9, OPP_ATT_SPEED: 3.0,
  OPP_ATT_SPEED_CARRY: 2.5, OPP_DEF_HOLD_TIME: 1.2, OPP_DEF_AIM_ERROR: 0.6, SMASH_SCATTER: 2.2,
  DEFAULT_AIM_YAW: -0.05, DEFAULT_AIM_PITCH: -0.07, ROUND_OVER_MIN_SHOW: 1.0, MATCH_POINTS: 5,
  SPREAD_ATT: 1.4, SPREAD_DEF: 1.8,
};
// The browser version is played with less precise controls (touch, trackpad), so the human defender's
// aim assist is a little wider than in the C++ build.
C.AIM_ASSIST_ANGLE = 0.16;

const TEAM = 5;
// The field runs to the drains on both sides and further along the lane than in the C++ build, with
// the lane's props (tree, charpai, scooter, poles, spectators' steps) as solid obstacles.
export const ARENA_X = 7.0, ZMIN = -9.5, ZMAX = 8.6;
export const OBSTACLES = [   // x, z, radius
  [-6.95, -6.4, 0.5],          // neem tree
  [-6.95, 2.0, 0.55], [-6.95, 2.8, 0.55], [-6.95, 3.6, 0.55],   // charpai
  [6.95, 3.2, 0.6],            // scooter
  [-6.9, -12, 0.25], [6.9, -6, 0.25], [-6.9, 2, 0.25], [6.9, 9, 0.25],   // electric poles
  [-6.95, -3.3, 0.45], [-6.95, -2.6, 0.45], [6.95, 0.6, 0.45], [6.95, 6.9, 0.45], [-6.95, 6.2, 0.45], [6.95, -6.5, 0.45],   // steps
  [-6.4, 8.6, 0.8], [-6.25, 9.6, 0.8],   // auto-rickshaw
  [-6.85, -1.3, 0.4], [6.95, -3.6, 0.3], [-7.05, -9.5, 0.35],   // bricks, bucket, tyre
];
function keepIn(p, r = 0.3) {
  p.x = clamp(p.x, -ARENA_X, ARENA_X); p.z = clamp(p.z, ZMIN, ZMAX);
  for (const [ox, oz, or] of OBSTACLES) {
    const dx = p.x - ox, dz = p.z - oz, d = Math.hypot(dx, dz), m = or + r;
    if (d < m) { const k = d > 1e-4 ? (m - d) / d : 1; p.x += dx * k; p.z += dz * (d > 1e-4 ? k : 0) + (d > 1e-4 ? 0 : m); }
  }
  p.x = clamp(p.x, -ARENA_X, ARENA_X); p.z = clamp(p.z, ZMIN, ZMAX);
}
const HEIGHTS = [0.085, 0.080, 0.075, 0.070, 0.065, 0.060, 0.055];
const PALETTE = [[0.44, 0.41, 0.39], [0.74, 0.31, 0.19], [0.66, 0.27, 0.17], [0.52, 0.45, 0.40], [0.78, 0.35, 0.21], [0.62, 0.28, 0.18], [0.82, 0.40, 0.24]];

function agent() { return { pos: V(), homePos: V(), yaw: 0, animPhase: 0, moveBlend: 0, throwAnim: 0, carriedStone: -1, eliminated: false, holdTimer: 0, actionTimer: 0, actionStone: -1, actionIsStack: false, dashTimer: 0, dodgeCd: 0, aimTarget: -1 }; }

export class SaatThikri {
  constructor() {
    this.stones = Array.from({ length: 7 }, () => ({ pos: V(), vel: V(), rot: V(), angVel: V(), half: V(0.2, 0.04, 0.2), color: [0.7, 0.3, 0.2], disturbed: false, stacked: true, slot: 0 }));
    this.ball = {}; this.ballPrev = V();
    this.attackers = Array.from({ length: TEAM }, agent);
    this.defenders = Array.from({ length: TEAM }, agent);
    this.rng = 0x9E3779B9 >>> 0;
    this.events = [];
    this.reset();
  }
  rand01() { let x = this.rng; x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; this.rng = x; return (x & 0xFFFFFF) / 0x1000000; }
  emit(type, data = {}) { this.events.push({ type, ...data }); }

  placeInStack(i, slot) {
    let y = 0; for (let s = 0; s < slot; s++) y += HEIGHTS[s] + 0.0015;
    const h = HEIGHTS[slot], st = this.stones[i];
    st.pos.set(0, y + h * 0.5, 0); st.vel.set(0, 0, 0);
    st.rot.set(0, THREE.MathUtils.degToRad(slot * 67 - 15), 0); st.angVel.set(0, 0, 0);
    st.disturbed = false; st.stacked = true; st.slot = slot;
  }
  stacked() { return this.stones.reduce((n, s) => n + (s.stacked ? 1 : 0), 0); }
  active() { return this.attackers.reduce((n, a) => n + (a.eliminated ? 0 : 1), 0); }
  carried(i) { return this.attackers.some(a => !a.eliminated && a.carriedStone === i); }

  lineup() {
    let q = 0;
    for (let i = 0; i < TEAM; i++) {
      const a = this.attackers[i];
      Object.assign(a, { carriedStone: -1, eliminated: false, moveBlend: 0, throwAnim: 0, actionTimer: 0, actionStone: -1, actionIsStack: false });
      if (i === this.thrower) { a.pos.set(0, 0, 5.45); a.yaw = Math.PI; }
      else { a.pos.set(-1.8 - q * 0.72, 0, 6.15 + (q % 2) * 0.42); a.yaw = Math.PI; q++; }
    }
    const F = [[0, -4.2], [-2.8, -2.8], [2.8, -2.8], [-4.2, 0.4], [4.2, 0.4]];
    for (let d = 0; d < TEAM; d++) {
      const df = this.defenders[d];
      df.pos.set(F[d][0], 0, F[d][1]); df.homePos.copy(df.pos);
      Object.assign(df, { yaw: 0, moveBlend: 0, throwAnim: 0, holdTimer: 0, eliminated: false });
    }
    this.ball = { pos: this.attackers[this.thrower].pos.clone().add(V(0.24, 1.05, -0.25)), vel: V(), radius: 0.115, thrown: false, touchedGround: false, pileHit: false, live: false, isPass: false, passTarget: -1, heldBy: -1 };
    this.aimYaw = C.DEFAULT_AIM_YAW; this.aimPitch = C.DEFAULT_AIM_PITCH; this.power = 0.65;
    this.charging = false; this.chargeDir = 1; this.throwTimer = 0; this.aiThrowDelay = 1.35;
  }

  newRound(swap) {
    if (swap) this.playerAttacking = !this.playerAttacking;
    for (let i = 0; i < 7; i++) {
      const w = 0.52 - i * 0.045, d = 0.48 - i * 0.040;
      this.stones[i].half.set(w / 2, HEIGHTS[i] / 2, d / 2);
      this.stones[i].color = PALETTE[i];
      this.placeInStack(i, i);
    }
    this.thrower = 0; this.phase = 'throw'; this.banner = '';
    this.lineup();
    this.waitRelease = true;   // the press that started this round must be let go before it can charge a throw
    this.emit('newRound');
  }
  reset() {
    this.playerAttacking = true; this.playerScore = 0; this.cpuScore = 0; this.matchOver = false; this.roundOverTimer = 0; this.time = 0;
    this.newRound(false);
  }

  // inp: { move:{x,z}, space, spaceJust, eJust, e, q, aimDx, aimDy, aimKeys:{x,y} }
  update(inp, dt) {
    this.time += dt;
    for (const a of this.attackers) a.throwAnim = Math.max(0, a.throwAnim - dt * 2.4);
    for (const d of this.defenders) d.throwAnim = Math.max(0, d.throwAnim - dt * 2.4);

    if (this.phase === 'over') {
      this.roundOverTimer += dt;
      if (this.roundOverTimer < C.ROUND_OVER_MIN_SHOW) return;
      if ((inp.spaceJust || inp.eJust) && this.matchOver) {
        this.matchOver = false; this.playerScore = 0; this.cpuScore = 0; this.playerAttacking = true; this.newRound(false); this.emit('rematch'); return;
      }
      if (inp.spaceJust || inp.eJust) {
        const swap = /DEFENDERS|MISSED|CAUGHT/.test(this.banner);
        this.newRound(swap);
      }
      return;
    }
    this.roundOverTimer = 0;

    if (this.phase === 'throw') this.throwPhase(inp, dt);
    if (this.phase === 'scramble') this.scramblePhase(inp, dt);
    this.physics(dt);
  }

  endRound(attackersWon, banner) {
    const attackerIsPlayer = this.playerAttacking;
    if (attackersWon === attackerIsPlayer) this.playerScore++; else this.cpuScore++;
    this.banner = banner; this.phase = 'over'; this.roundOverTimer = 0;
    if (this.playerScore >= C.MATCH_POINTS || this.cpuScore >= C.MATCH_POINTS) this.matchOver = true;
    this.emit('roundOver', { banner, playerScored: attackersWon === attackerIsPlayer });
  }

  throwPhase(inp, dt) {
    const th = this.attackers[this.thrower];
    const human = this.playerAttacking;
    const b = this.ball;
    if (human && !b.thrown) {
      this.aimYaw += (inp.aimDx || 0) * 0.0030;
      this.aimPitch -= (inp.aimDy || 0) * 0.0025;
      this.aimYaw += (inp.aimKeys?.x || 0) * 0.65 * dt;
      this.aimPitch += (inp.aimKeys?.y || 0) * 0.45 * dt;
      if (inp.q) { th.pos.x -= 2.2 * dt; th.moveBlend = 0.5; th.animPhase += dt * 8; }
      else if (inp.e) { th.pos.x += 2.2 * dt; th.moveBlend = 0.5; th.animPhase += dt * 8; }
      else th.moveBlend = Math.max(0, th.moveBlend - dt * 5);
      th.pos.x = clamp(th.pos.x, -2.2, 2.2);
      const sway = Math.sin(this.time * 2.2) * 0.004;
      this.aimYaw = clamp(this.aimYaw, -0.55, 0.55);
      this.aimPitch = clamp(this.aimPitch, -0.24, 0.34);
      th.yaw = Math.PI - (this.aimYaw + sway);
      if (!inp.space) this.waitRelease = false;
      if (inp.space && !this.waitRelease) {
        this.charging = true;
        this.power += this.chargeDir * 0.95 * dt;
        if (this.power >= 1) { this.power = 1; this.chargeDir = -1; }
        if (this.power <= 0.3) { this.power = 0.3; this.chargeDir = 1; }
      } else if (this.charging) {
        this.charging = false;
        b.thrown = true; b.touchedGround = false; b.pileHit = false; this.throwTimer = 0; th.throwAnim = 1;
        const yaw = this.aimYaw + sway;
        const speed = THREE.MathUtils.lerp(12.5, 21.5, this.power);
        b.vel.set(Math.sin(yaw), this.aimPitch, -1).normalize().multiplyScalar(speed);
        this.emit('throw', { human: true });
      }
    } else if (!human) {
      if (!b.thrown) {
        this.aiThrowDelay -= dt;
        this.aimYaw = Math.sin(this.time * 2.5) * 0.06; this.aimPitch = -0.02;
        if (this.aiThrowDelay <= 0) {
          b.thrown = true; b.touchedGround = false; b.pileHit = false; this.throwTimer = 0; th.throwAnim = 1;
          const jitter = this.thrower === 1 ? 0.035 : -0.020;
          b.vel.set(jitter, -0.01, -1).normalize().multiplyScalar(17.5);
          this.emit('throw', { human: false });
        }
      }
      const me = this.defenders[0];
      const m = inp.move;
      if (Math.hypot(m.x, m.z) > 0.01) {
        const l = Math.min(1, Math.hypot(m.x, m.z));
        me.pos.x += (m.x / Math.hypot(m.x, m.z)) * 4.5 * dt * l; me.pos.z += (m.z / Math.hypot(m.x, m.z)) * 4.5 * dt * l;
        me.yaw = Math.atan2(m.x, m.z);
        me.moveBlend = Math.min(1, me.moveBlend + dt * 6); me.animPhase += dt * 12;
      } else me.moveBlend = Math.max(0, me.moveBlend - dt * 6);
      keepIn(me.pos);
    }
    if (b.thrown) {
      this.throwTimer += dt;
      if (this.stacked() < 7 && this.throwTimer > 0.45) {
        this.phase = 'scramble'; this.scrambleTime = 0;
        for (const a of this.attackers) { a.actionTimer = C.AI_REACTION_MIN + (C.AI_REACTION_MAX - C.AI_REACTION_MIN) * this.rand01(); a.actionStone = -1; a.actionIsStack = false; }
        this.emit('scramble');
      } else if (this.throwTimer > 2.2 && this.stacked() === 7) {
        this.thrower++;
        if (this.thrower < 3) { this.lineup(); this.waitRelease = true; this.emit('nextThrower'); }
        else this.endRound(false, 'ALL 3 THROWERS MISSED');
      }
    }
  }

  scramblePhase(inp, dt) {
    this.scrambleTime += dt;
    const oppAtt = !this.playerAttacking, oppDef = this.playerAttacking;
    const b = this.ball;
    // ---- attackers ----
    for (let a = 0; a < TEAM; a++) {
      const att = this.attackers[a];
      if (att.eliminated) { att.pos.set(-7.4, 0, -1.6 + a * 0.75); att.moveBlend = 0; continue; }
      if (this.playerAttacking && a === 0) {
        const m = inp.move, ml = Math.hypot(m.x, m.z);
        // Dodge: a short burst of speed in the direction you're running, with a cooldown.
        att.dashTimer = Math.max(0, att.dashTimer - dt); att.dodgeCd = Math.max(0, att.dodgeCd - dt);
        if (inp.spaceJust && att.dodgeCd <= 0 && ml > 0.1) { att.dashTimer = 0.3; att.dodgeCd = 1.1; this.emit('dodge'); }
        if (ml > 0.001) {
          const l = Math.min(1, ml), sp = (att.carriedStone !== -1 ? 4.35 : 4.95) * l * (att.dashTimer > 0 ? 2.2 : 1);
          att.pos.x += (m.x / ml) * sp * dt; att.pos.z += (m.z / ml) * sp * dt;
          att.yaw = Math.atan2(m.x, m.z);
          att.moveBlend = Math.min(1, att.moveBlend + dt * 7); att.animPhase += dt * 13.5 * l;
        } else att.moveBlend = Math.max(0, att.moveBlend - dt * 7);
        keepIn(att.pos);
        if (inp.eJust) {
          if (att.carriedStone === -1) {
            let best = 1.45, bs = -1;
            for (let s = 0; s < 7; s++) { if (this.stones[s].stacked || this.carried(s)) continue; const d = dist2(att.pos, this.stones[s].pos); if (d < best) { best = d; bs = s; } }
            if (bs !== -1) { att.carriedStone = bs; this.stones[bs].vel.set(0, 0, 0); this.stones[bs].angVel.set(0, 0, 0); this.emit('pickup', { human: true }); }
            else this.emit('nothingNear');
          } else if (Math.hypot(att.pos.x, att.pos.z) < 1.45) {
            this.placeInStack(att.carriedStone, this.stacked()); att.carriedStone = -1; this.emit('stack', { n: this.stacked(), human: true });
            if (this.stacked() === 7) this.endRound(true, 'PITTHU! ATTACKERS REBUILT THE PILE');
          } else this.emit('tooFar');
        }
      } else {
        if (att.actionTimer > 0) {
          att.actionTimer -= dt; att.moveBlend = Math.max(0, att.moveBlend - dt * 8);
          if (att.actionTimer <= 0) {
            if (att.actionIsStack && att.carriedStone !== -1) {
              const slot = this.stacked();
              if (slot < 7 && Math.hypot(att.pos.x, att.pos.z) < 1.3) {
                this.placeInStack(att.carriedStone, slot); att.carriedStone = -1; this.emit('stack', { n: this.stacked() });
                if (this.stacked() === 7) this.endRound(true, 'PITTHU! ATTACKERS REBUILT THE PILE');
              }
            } else if (att.actionStone !== -1) {
              const st = att.actionStone;
              if (!this.stones[st].stacked && !this.carried(st) && dist2(att.pos, this.stones[st].pos) < 1.0) {
                att.carriedStone = st; this.stones[st].vel.set(0, 0, 0); this.stones[st].angVel.set(0, 0, 0); this.emit('pickup');
              }
            }
            att.actionStone = -1; att.actionIsStack = false;
          }
          if (att.carriedStone !== -1) { this.stones[att.carriedStone].pos.copy(att.pos).y += 1.24; this.stones[att.carriedStone].rot.set(0, att.yaw, 0); }
          if (this.phase !== 'scramble') return;
          continue;
        }
        const goal = att.pos.clone();
        if (att.carriedStone !== -1) {
          goal.set(0, 0, 0);
          if (Math.hypot(att.pos.x, att.pos.z) < 1.15 && this.stacked() < 7) { att.actionTimer = oppAtt ? C.OPP_STACK_TIME : C.AI_STACK_TIME; att.actionIsStack = true; }
        } else {
          let ts = -1, best = 999;
          for (let s = 0; s < 7; s++) {
            if (this.stones[s].stacked || this.carried(s)) continue;
            let d = att.pos.distanceTo(this.stones[s].pos) + ((s + a) % 4) * 1.1;
            for (let o = 0; o < TEAM; o++) {
              const ot = this.attackers[o];
              if (o === a || ot.eliminated || ot.carriedStone !== -1) continue;
              if (ot.pos.distanceTo(this.stones[s].pos) < att.pos.distanceTo(this.stones[s].pos)) d += 1.5;
            }
            if (d < best) { best = d; ts = s; }
          }
          if (ts !== -1) {
            goal.copy(this.stones[ts].pos);
            if (dist2(att.pos, this.stones[ts].pos) < 0.85) { att.actionTimer = oppAtt ? C.OPP_PICKUP_TIME : C.AI_PICKUP_TIME; att.actionStone = ts; att.actionIsStack = false; }
          } else {
            const away = att.pos.clone().sub(b.pos); away.y = 0;
            if (away.length() > 0.01) goal.copy(att.pos).add(away.normalize().multiplyScalar(3.2));
          }
        }
        if (b.live && att.pos.distanceTo(b.pos) < 3.0) {
          const side = V(-b.vel.z, 0, b.vel.x);
          if (side.length() > 0.01) goal.add(side.normalize().multiplyScalar(2.2));
        }
        if (att.carriedStone === -1 || Math.hypot(att.pos.x, att.pos.z) > 2.0) {
          for (let o = 0; o < TEAM; o++) {
            if (o === a || this.attackers[o].eliminated) continue;
            const diff = att.pos.clone().sub(this.attackers[o].pos); diff.y = 0; const dd = diff.length();
            if (dd > 0.01 && dd < C.SPREAD_ATT) goal.add(diff.multiplyScalar((C.SPREAD_ATT - dd) * 2.0 / dd));
          }
        }
        const mv = V(goal.x - att.pos.x, 0, goal.z - att.pos.z);
        if (mv.length() > 0.14) {
          mv.normalize();
          const sp = att.carriedStone !== -1 ? (oppAtt ? C.OPP_ATT_SPEED_CARRY : C.AI_ATT_SPEED_CARRY) : (oppAtt ? C.OPP_ATT_SPEED : C.AI_ATT_SPEED);
          att.pos.addScaledVector(mv, sp * dt); att.yaw = Math.atan2(mv.x, mv.z);
          att.moveBlend = Math.min(1, att.moveBlend + dt * 6); att.animPhase += dt * 10.5;
        } else att.moveBlend = Math.max(0, att.moveBlend - dt * 6);
        keepIn(att.pos);
      }
      if (att.carriedStone !== -1) { this.stones[att.carriedStone].pos.copy(att.pos).y += 1.24; this.stones[att.carriedStone].rot.set(0, att.yaw, 0); }
      if (this.phase !== 'scramble') return;
    }

    // ---- defenders ----
    let closest = 0, bd = 999;
    for (let d = 0; d < TEAM; d++) { const dd = this.defenders[d].pos.distanceTo(b.pos); if (dd < bd) { bd = dd; closest = d; } }
    for (let d = 0; d < TEAM; d++) {
      const def = this.defenders[d];
      const human = !this.playerAttacking && d === 0;
      if (b.heldBy === d) {
        def.moveBlend = Math.max(0, def.moveBlend - dt * 8);
        if (human) {
          def.yaw -= (inp.turn || 0) * 2.4 * dt;
          if (inp.spaceJust) {
            b.heldBy = -1; b.thrown = true; b.live = true; def.throwAnim = 1;
            let assist = -1, ba = C.AIM_ASSIST_ANGLE;
            for (let a = 0; a < TEAM; a++) {
              const at = this.attackers[a]; if (at.eliminated) continue;
              const to = at.pos.clone().sub(def.pos);
              let ang = Math.atan2(to.x, to.z) - def.yaw; ang = Math.abs(Math.atan2(Math.sin(ang), Math.cos(ang)));
              if (ang < ba) { ba = ang; assist = a; }
            }
            if (assist !== -1) {
              const t = this.attackers[assist];
              const lead = V(Math.sin(t.yaw), 0, Math.cos(t.yaw)).multiplyScalar(t.moveBlend * 0.5);
              const miss = V((this.rand01() - 0.5) * 2 * C.AIM_ASSIST_ERROR, 0, (this.rand01() - 0.5) * 2 * C.AIM_ASSIST_ERROR);
              const aim = t.pos.clone().add(lead).add(miss).add(V(0, 0.35, 0));
              b.vel.copy(aim.sub(b.pos).normalize().multiplyScalar(C.HUMAN_THROW_SPEED)).add(V(0, 0.8, 0));
            } else {
              b.vel.set(Math.sin(def.yaw), -0.04, Math.cos(def.yaw)).normalize().multiplyScalar(C.HUMAN_THROW_SPEED).add(V(0, 1, 0));
            }
            this.emit('defThrow', { human: true, assisted: assist !== -1 });
          }
        } else {
          def.holdTimer -= dt;
          let na = -1, nd = 999;
          for (let a = 0; a < TEAM; a++) {
            const at = this.attackers[a]; if (at.eliminated) continue;
            const pr = at.carriedStone !== -1 ? -1.4 : 0;
            const dd = def.pos.distanceTo(at.pos) + pr;
            if (dd < nd) { nd = dd; na = a; }
          }
          def.aimTarget = na;
          if (na !== -1) { const to = this.attackers[na].pos.clone().sub(def.pos); def.yaw = Math.atan2(to.x, to.z); }
          if (def.holdTimer <= 0 && na !== -1 && this.scrambleTime >= C.NO_THROW_AFTER_SMASH) {
            const real = def.pos.distanceTo(this.attackers[na].pos);
            let mate = -1, bm = real - 1.5;
            for (let m = 0; m < TEAM; m++) {
              if (m === d) continue;
              for (let a = 0; a < TEAM; a++) { if (this.attackers[a].eliminated) continue; const dm = this.defenders[m].pos.distanceTo(this.attackers[a].pos); if (dm < bm) { bm = dm; mate = m; } }
            }
            b.heldBy = -1; b.thrown = true; def.throwAnim = 1; def.aimTarget = -1;
            if (mate !== -1 && real > 3.8) {
              b.isPass = true; b.passTarget = mate; b.live = false;
              const aim = this.defenders[mate].pos.clone().add(V(0, 0.85, 0));
              const dm = aim.distanceTo(b.pos);
              b.vel.copy(aim.sub(b.pos).normalize().multiplyScalar(clamp(dm * 2.3, 10, 15.5))).add(V(0, 1.3, 0));
              this.emit('pass');
            } else {
              b.isPass = false; b.passTarget = -1; b.live = true;
              const t = this.attackers[na];
              const lead = V(Math.sin(t.yaw), 0, Math.cos(t.yaw)).multiplyScalar(t.moveBlend * 0.65);
              const err = oppDef ? C.OPP_DEF_AIM_ERROR : C.DEF_AIM_ERROR;
              const miss = V((this.rand01() - 0.5) * 2 * err, 0, (this.rand01() - 0.5) * 2 * err);
              const aim = t.pos.clone().add(lead).add(miss).add(V(0, 0.30, 0));
              b.vel.copy(aim.sub(b.pos).normalize().multiplyScalar(C.DEF_THROW_SPEED)).add(V(0, 0.85, 0));
              this.emit('defThrow', { human: false, target: na });
            }
          }
        }
      } else {
        if (human) {
          const m = inp.move, ml = Math.hypot(m.x, m.z);
          if (ml > 0.01) {
            const l = Math.min(1, ml);
            def.pos.x += (m.x / ml) * 5.1 * dt * l; def.pos.z += (m.z / ml) * 5.1 * dt * l;
            def.yaw = Math.atan2(m.x, m.z);
            def.moveBlend = Math.min(1, def.moveBlend + dt * 7); def.animPhase += dt * 13.5 * l;
          } else def.moveBlend = Math.max(0, def.moveBlend - dt * 7);
        } else {
          let target = def.homePos.clone(), sp = C.DEF_GUARD_SPEED;
          if (b.heldBy === -1 && !b.live && (d === closest || (b.isPass && b.passTarget === d))) { target = b.pos.clone(); sp = C.DEF_CHASE_SPEED; }
          else {
            const ga = d % TEAM;
            if (!this.attackers[ga].eliminated) target = V().lerp(this.attackers[ga].pos, 0.65);
            for (let m = 0; m < TEAM; m++) {
              if (m === d) continue;
              const diff = def.pos.clone().sub(this.defenders[m].pos); diff.y = 0; const dd = diff.length();
              if (dd > 0.01 && dd < C.SPREAD_DEF) target.add(diff.multiplyScalar((C.SPREAD_DEF - dd) * 1.5 / dd));
            }
          }
          const to = V(target.x - def.pos.x, 0, target.z - def.pos.z);
          if (to.length() > 0.14) {
            to.normalize(); def.pos.addScaledVector(to, sp * dt); def.yaw = Math.atan2(to.x, to.z);
            def.moveBlend = Math.min(1, def.moveBlend + dt * 6.5); def.animPhase += dt * 12;
          } else def.moveBlend = Math.max(0, def.moveBlend - dt * 6.5);
        }
        keepIn(def.pos);
        // catch: closest approach of the ball since last step
        const b0x = this.ballPrev.x, b0z = this.ballPrev.z, sx = b.pos.x - b0x, sz = b.pos.z - b0z;
        const ss = sx * sx + sz * sz;
        const t = ss > 1e-6 ? clamp(((def.pos.x - b0x) * sx + (def.pos.z - b0z) * sz) / ss, 0, 1) : 1;
        const dball = Math.hypot(def.pos.x - (b0x + sx * t), def.pos.z - (b0z + sz * t));
        const by = this.ballPrev.y + (b.pos.y - this.ballPrev.y) * t;
        const canCatch = !b.isPass || b.passTarget === d;
        if (canCatch && b.heldBy === -1 && !b.live && dball < 0.9 && by < 1.6) {
          b.heldBy = d; b.thrown = false; b.isPass = false; b.passTarget = -1;
          def.holdTimer = (oppDef ? C.OPP_DEF_HOLD_TIME : C.DEF_HOLD_TIME) + C.DEF_HOLD_JITTER * this.rand01();
          if (human && Math.hypot(def.pos.x, def.pos.z) > 0.5) def.yaw = Math.atan2(-def.pos.x, -def.pos.z);
          this.emit('catch', { human });
        }
      }
    }
  }

  physics(dt) {
    const b = this.ball;
    this.ballPrev.copy(b.pos);
    const sub = 3, sdt = dt / sub, fr = sdt * 180;
    for (let step = 0; step < sub; step++) {
      if (b.heldBy !== -1) {
        const h = this.defenders[b.heldBy];
        b.pos.set(h.pos.x + Math.sin(h.yaw) * 0.35, 1.02, h.pos.z + Math.cos(h.yaw) * 0.35); b.vel.set(0, 0, 0);
      } else if (b.thrown) {
        b.vel.y -= 9.81 * sdt;
        b.pos.addScaledVector(b.vel, sdt);
        if (this.phase === 'throw' && b.pileHit && !b.touchedGround) {
          for (const d of this.defenders) {
            if (b.pos.distanceTo(V(d.pos.x, 0.95, d.pos.z)) < 0.88) { this.endRound(false, 'CAUGHT ON THE FULL! DEFENDERS WIN'); break; }
          }
        }
        if (b.pos.y - b.radius < 0) {
          const vy = Math.abs(b.vel.y);
          b.pos.y = b.radius; b.touchedGround = true; b.vel.y = -b.vel.y * 0.66;
          b.vel.x *= Math.pow(0.86, fr); b.vel.z *= Math.pow(0.86, fr);
          if (vy > 1.2) this.emit('bounce', { v: Math.min(1, vy / 8) });
          if (b.vel.length() < 1.3) { b.live = false; b.isPass = false; }
        }
        b.pos.x = clamp(b.pos.x, -ARENA_X, ARENA_X); b.pos.z = clamp(b.pos.z, ZMIN, ZMAX);
        if (b.pos.y < 1.0) keepIn(b.pos, 0.05);
        if (b.live && this.phase === 'scramble') {
          for (let a = 0; a < TEAM; a++) {
            const att = this.attackers[a]; if (att.eliminated) continue;
            if (b.pos.distanceTo(V(att.pos.x, 0.42, att.pos.z)) < b.radius + C.TAG_RADIUS) {
              att.eliminated = true; att.actionTimer = 0; att.actionStone = -1; att.actionIsStack = false;
              if (att.carriedStone !== -1) { const s = this.stones[att.carriedStone]; s.pos.copy(att.pos).y += 0.12; s.disturbed = true; att.carriedStone = -1; }
              b.live = false; b.vel.multiplyScalar(0.35);
              this.emit('tag', { a, at: att.pos.clone() });
              if (this.active() === 0) this.endRound(false, 'ALL ATTACKERS TAGGED OUT! DEFENDERS WIN');
              break;
            }
          }
        }
      } else {
        const th = this.attackers[this.thrower];
        const c = Math.cos(th.yaw), s = Math.sin(th.yaw);
        b.pos.set(th.pos.x + c * -0.26 + s * 0.25, 1.08 + (this.charging ? this.power * 0.28 : 0), th.pos.z - s * -0.26 + c * 0.25);
      }
      // ball vs stones
      for (let i = 0; i < 7; i++) {
        if (this.carried(i)) continue;
        const s = this.stones[i];
        const cx = clamp(b.pos.x, s.pos.x - s.half.x, s.pos.x + s.half.x), cy = clamp(b.pos.y, s.pos.y - s.half.y, s.pos.y + s.half.y), cz = clamp(b.pos.z, s.pos.z - s.half.z, s.pos.z + s.half.z);
        const dx = b.pos.x - cx, dy = b.pos.y - cy, dz = b.pos.z - cz, ds = dx * dx + dy * dy + dz * dz;
        if (this.phase === 'throw' && ds < b.radius * b.radius && b.thrown && b.heldBy === -1 && !b.live) {
          const d = Math.sqrt(Math.max(ds, 0.0001));
          const n = V(dx / d, dy / d, dz / d);
          b.pos.addScaledVector(n, (b.radius - d) * 0.6);
          if (!b.pileHit) this.emit('smash');
          b.pileHit = true;
          if (b.vel.dot(n) >= 0) continue;
          const kick = n.clone().multiplyScalar(-b.vel.length() * 0.65).add(V((this.rand01() - 0.5) * 3, 2.2, -3.2));
          s.vel.addScaledVector(kick, C.SMASH_SCATTER);
          s.angVel.add(V(n.z * 12, n.x * 8, -n.x * 11));
          s.disturbed = true; s.stacked = false;
          b.vel.reflect(n).multiplyScalar(0.55);
        }
      }
      // stones
      for (let i = 0; i < 7; i++) {
        if (this.carried(i)) continue;
        const s = this.stones[i]; if (!s.disturbed) continue;
        s.vel.y -= 9.81 * sdt; s.pos.addScaledVector(s.vel, sdt); s.rot.addScaledVector(s.angVel, sdt);
        if (s.pos.y - s.half.y < 0) {
          s.pos.y = s.half.y; s.vel.y = -s.vel.y * 0.32;
          s.vel.x *= Math.pow(0.85, fr); s.vel.z *= Math.pow(0.85, fr); s.angVel.multiplyScalar(Math.pow(0.8, fr));
          s.rot.x *= Math.pow(0.85, fr); s.rot.z *= Math.pow(0.85, fr);
        }
        s.pos.x = clamp(s.pos.x, -ARENA_X + 0.4, ARENA_X - 0.4); s.pos.z = clamp(s.pos.z, ZMIN + 0.4, ZMAX - 0.4);
        if (s.pos.y < 0.6) keepIn(s.pos, 0.05);   // never settle inside a prop, where no one can reach it
        for (let j = 0; j < 7; j++) {
          if (i === j || this.carried(j)) continue;
          const o = this.stones[j];
          if (Math.abs(o.pos.x - s.pos.x) < s.half.x + o.half.x && Math.abs(o.pos.y - s.pos.y) < s.half.y + o.half.y && Math.abs(o.pos.z - s.pos.z) < s.half.z + o.half.z) {
            if (!o.disturbed && s.vel.length() > 0.4) {
              o.disturbed = true; o.stacked = false;
              o.vel.copy(s.vel).multiplyScalar(0.72).add(V((j % 2 === 0 ? 1.8 : -1.8) * C.SMASH_SCATTER, 1.7, -1.5 * C.SMASH_SCATTER));
              o.angVel.set(5.5, 4.2, -5.2);
            }
          }
        }
      }
    }
  }
}
