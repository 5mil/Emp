// Sandboxed Cooperative-Yielding Gameplay Script VM
// Executes story missions & ambient world rules strictly via hashed native calls,
// sharing the 33.3ms frame budget through explicit yield slices (default 1.2ms max/frame).
// No direct references to THREE.Scene, WebGLRenderer, or CANNON.World exist inside scripts.

import { NativeArg, NativeBridge, NATIVES } from './nativeBridge';

export interface ScriptContext {
  call: (hash: number, ...args: NativeArg[]) => NativeArg | void;
  num: (hash: number, ...args: NativeArg[]) => number;
  bool: (hash: number, ...args: NativeArg[]) => boolean;
  regs: Float64Array; // static typed-array register bank per script (avoids heap allocations)
}

export type ScriptYield = { kind: 'wait'; seconds: number } | { kind: 'yield' };
export type ScriptProgram = (ctx: ScriptContext) => Generator<ScriptYield, void, number>;

interface ScriptFiber {
  id: string;
  gen: Generator<ScriptYield, void, number>;
  regs: Float64Array;
  waitRemaining: number;
  finished: boolean;
  yields: number;
}

export interface ScriptVmStats {
  activeFibers: number;
  scriptTimeMs: number;
  yieldsThisFrame: number;
  nativeCallsThisFrame: number;
  registeredNatives: number;
  budgetMs: number;
  activeMission: string | null;
}

export class ScriptVM {
  private readonly bridge: NativeBridge;
  private readonly fibers: ScriptFiber[] = [];
  private readonly budgetMs: number;
  private cursor = 0;

  private lastStats: ScriptVmStats = {
    activeFibers: 0,
    scriptTimeMs: 0,
    yieldsThisFrame: 0,
    nativeCallsThisFrame: 0,
    registeredNatives: 0,
    budgetMs: 1.2,
    activeMission: null,
  };

  constructor(bridge: NativeBridge, budgetMs = 1.2) {
    this.bridge = bridge;
    this.budgetMs = budgetMs;
  }

  hasFiber(id: string): boolean {
    return this.fibers.some((f) => f.id === id && !f.finished);
  }

  spawn(id: string, program: ScriptProgram): void {
    // Prevent duplicate singleton mission/ambient fibers
    if (this.hasFiber(id)) return;
    const regs = new Float64Array(8);
    const ctx: ScriptContext = {
      call: (hash, ...args) => this.bridge.invoke(hash, ...args),
      num: (hash, ...args) => Number(this.bridge.invoke(hash, ...args) ?? 0),
      bool: (hash, ...args) => Boolean(this.bridge.invoke(hash, ...args)),
      regs,
    };
    this.fibers.push({
      id,
      gen: program(ctx),
      regs,
      waitRemaining: 0,
      finished: false,
      yields: 0,
    });
  }

  stop(id: string): void {
    const idx = this.fibers.findIndex((f) => f.id === id);
    if (idx >= 0) {
      this.fibers[idx].finished = true;
      this.fibers.splice(idx, 1);
    }
  }

  tick(dt: number, paused: boolean): ScriptVmStats {
    this.bridge.beginFrame();
    if (paused || this.fibers.length === 0) {
      this.lastStats.activeFibers = this.fibers.length;
      this.lastStats.scriptTimeMs = 0;
      this.lastStats.yieldsThisFrame = 0;
      this.lastStats.nativeCallsThisFrame = 0;
      this.lastStats.registeredNatives = this.bridge.count();
      return this.lastStats;
    }

    const tStart = performance.now();
    let yields = 0;
    const count = this.fibers.length;
    let processed = 0;

    // Round-robin cooperative execution strictly capped to budgetMs slice of the 33ms frame
    while (processed < count) {
      if (processed > 0 && performance.now() - tStart >= this.budgetMs) {
        break; // Yield remaining fibers cleanly until next frame!
      }
      const idx = this.cursor % this.fibers.length;
      this.cursor = (this.cursor + 1) % Math.max(1, this.fibers.length);
      const fiber = this.fibers[idx];
      processed++;

      if (fiber.finished) continue;
      if (fiber.waitRemaining > 0) {
        fiber.waitRemaining -= dt;
        if (fiber.waitRemaining > 0) continue;
      }

      const step = fiber.gen.next(dt);
      if (step.done) {
        fiber.finished = true;
      } else {
        yields++;
        fiber.yields++;
        if (step.value?.kind === 'wait') {
          fiber.waitRemaining = Math.max(0, step.value.seconds);
        }
      }
    }

    // Reap completed fibers
    for (let i = this.fibers.length - 1; i >= 0; i--) {
      if (this.fibers[i].finished) {
        this.fibers.splice(i, 1);
      }
    }

    const missionFiber = this.fibers.find((f) => f.id.startsWith('mission_'));
    this.lastStats = {
      activeFibers: this.fibers.length,
      scriptTimeMs: performance.now() - tStart,
      yieldsThisFrame: yields,
      nativeCallsThisFrame: this.bridge.callsThisFrame,
      registeredNatives: this.bridge.count(),
      budgetMs: this.budgetMs,
      activeMission: missionFiber ? missionFiber.id : null,
    };
    return this.lastStats;
  }

  getStats(): ScriptVmStats {
    return this.lastStats;
  }

  clear(): void {
    this.fibers.length = 0;
  }
}

// ---------- Built-in Sandboxed Empire & Kin Scripts ----------

/** Ambient world watcher: reacts to rising heat & wanted status without touching engine internals. */
export function* scriptAmbientHeatWatch(ctx: ScriptContext): Generator<ScriptYield, void, number> {
  while (true) {
    yield { kind: 'wait', seconds: 4.5 };
    const heat = ctx.num(NATIVES.WORLD_GET_HEAT);
    const wanted = ctx.num(NATIVES.WORLD_GET_WANTED);
    const prevWarn = ctx.regs[0];
    if (wanted >= 3 && prevWarn < 3) {
      ctx.regs[0] = 3;
      ctx.call(NATIVES.HUD_PUSH_FEED, 'Dispatch: All units watch 9th Ave');
      ctx.call(NATIVES.HUD_SHOW_TOAST, 'Block lockdown — lay low', 2.2);
    } else if (heat > 60 && prevWarn < 2) {
      ctx.regs[0] = 2;
      ctx.call(NATIVES.HUD_PUSH_FEED, 'Word on the street: detectives asking questions');
    } else if (wanted === 0 && heat < 25) {
      ctx.regs[0] = 0;
    }
  }
}

/** Ambient atmosphere script: pushes noir street commentary when weather or dusk shifts. */
export function* scriptAmbientWeatherChatter(ctx: ScriptContext): Generator<ScriptYield, void, number> {
  ctx.regs[0] = -1;
  while (true) {
    yield { kind: 'wait', seconds: 8.0 };
    const weatherCode = ctx.num(NATIVES.WORLD_GET_WEATHER);
    if (weatherCode !== ctx.regs[0]) {
      ctx.regs[0] = weatherCode;
      if (weatherCode === 3) {
        ctx.call(NATIVES.HUD_PUSH_FEED, 'Squall rolling off the Hudson — watch traction');
      } else if (weatherCode === 2) {
        ctx.call(NATIVES.HUD_PUSH_FEED, 'Rain slicks the cobbles along 9th Ave');
      } else if (weatherCode === 0) {
        ctx.call(NATIVES.HUD_PUSH_FEED, 'Skies clearing over Hell’s Kitchen');
      }
    }
  }
}

/** Ambient racket script: rewards players holding territory control with periodic street tips. */
export function* scriptAmbientRacketPulse(ctx: ScriptContext): Generator<ScriptYield, void, number> {
  while (true) {
    yield { kind: 'wait', seconds: 38.0 };
    const control = ctx.num(NATIVES.WORLD_GET_CONTROL);
    if (control >= 45) {
      const tip = Math.min(240, 60 + Math.round(control * 1.6));
      ctx.call(NATIVES.PLAYER_ADD_CASH, tip);
      ctx.call(NATIVES.HUD_PUSH_FEED, `Block runners dropped $${tip}`);
    }
  }
}

/** Multi-stage cooperative story mission script driven 100% by hashed natives & yields. */
export function* scriptMissionBootlegRun(ctx: ScriptContext): Generator<ScriptYield, void, number> {
  ctx.call(NATIVES.HUD_SHOW_TOAST, 'Script: Bootleg Run started', 2.4);
  ctx.call(NATIVES.HUD_PUSH_FEED, 'Run north past W 46th to shake the lookout');
  ctx.regs[0] = ctx.num(NATIVES.PLAYER_GET_X);
  ctx.regs[1] = ctx.num(NATIVES.PLAYER_GET_Z);

  // Stage 1: Travel at least 24m from pickup point
  let traveled = 0;
  while (traveled < 24) {
    yield { kind: 'wait', seconds: 0.25 };
    const px = ctx.num(NATIVES.PLAYER_GET_X);
    const pz = ctx.num(NATIVES.PLAYER_GET_Z);
    traveled = Math.hypot(px - ctx.regs[0], pz - ctx.regs[1]);
  }

  // Stage 2: Rival ambush beat via native spawn
  ctx.call(NATIVES.HUD_SHOW_TOAST, 'Westies spotted the crates!', 2.2);
  ctx.call(NATIVES.WORLD_RAISE_HEAT, 8);
  ctx.call(NATIVES.WORLD_SPAWN_RIVAL);
  ctx.call(NATIVES.CROWD_ALERT_GUNFIRE, ctx.num(NATIVES.PLAYER_GET_X), ctx.num(NATIVES.PLAYER_GET_Z), 32);
  yield { kind: 'wait', seconds: 10.0 };

  // Stage 3: Survive the drop window and cash out
  const hp = ctx.num(NATIVES.PLAYER_GET_HP);
  if (hp > 0) {
    ctx.call(NATIVES.PLAYER_ADD_CASH, 450);
    ctx.call(NATIVES.PLAYER_ADD_RESPECT, 6);
    ctx.call(NATIVES.HUD_SHOW_TOAST, 'Bootleg delivered +$450', 2.6);
    ctx.call(NATIVES.HUD_PUSH_FEED, 'VM Mission complete: Bootleg Run');
  }
}
