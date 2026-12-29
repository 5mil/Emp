import React from 'react';
import { X } from 'lucide-react';

export interface EngineDebugStats {
  fps: number;
  frameMsEma: number;
  qualityScale: number;
  cloudSteps: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  heapMb: number | null;
  detailCells: number;
  hlodCells: number;
  culledCells: number;
  crowdPeds: number;
  crowdVehicles: number;
  destructiblesIntact: number;
  reverbWet: number;
  occluded: boolean;
  dopplerHz: number;
  clockHours: number;
  wetness: number;
  puddleDepth: number;
  gripScale: number;
  ragdollRecovery: number;
  kernelBytes: number;
  kernelActors: number;
  scriptFibers: number;
  scriptMs: number;
  nativeCalls: number;
  registeredNatives: number;
  activeMission: string | null;
  shaderCount: number;
  shaderCompileMs: number;
  streamedSectors: number;
  streamedKb: number;
  streamedAabbs: number;
  soaT0: number;
  soaT1: number;
  soaT2: number;
  batchInstances: number;
  fixedSubSteps: number;
  replayMode: 'idle' | 'recording' | 'replaying';
  replayFrames: number;
  replayChecksum: string;
  stressActive: boolean;
  stressPeakMs: number;
  stressSwaps: number;
  stressLeakMb: number;
}

interface DebugOverlayProps {
  stats: EngineDebugStats;
  onClose: () => void;
  onTune: (patch: {
    clockHours?: number;
    gripScale?: number;
    wetnessOverride?: number | null;
    ragdollRecovery?: number;
  }) => void;
  onRunBootlegScript: () => void;
  onToggleReplayRecord: () => void;
  onToggleReplayPlay: () => void;
  onToggleStressTest: () => void;
  wetnessOverride: number | null;
}

export const DebugOverlay: React.FC<DebugOverlayProps> = ({
  stats,
  onClose,
  onTune,
  onRunBootlegScript,
  onToggleReplayRecord,
  onToggleReplayPlay,
  onToggleStressTest,
  wetnessOverride,
}) => {
  return (
    <div className="hud-panel-solid fixed top-14 right-4 z-40 w-72 rounded-sm border border-amber-500/35 bg-neutral-950/92 p-3 text-[11px] text-amber-50 shadow-2xl">
      <div className="mb-2 flex items-center justify-between border-b border-amber-500/25 pb-1.5">
        <span className="font-telemetry font-bold tracking-wider text-amber-300 uppercase">
          Engine Tuner · F3
        </span>
        <button
          onClick={onClose}
          className="cursor-pointer rounded p-0.5 text-amber-100/70 hover:bg-amber-500/15 hover:text-amber-200"
          aria-label="Close debug overlay"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Live Memory, Draw Budget & Acoustic Telemetry */}
      <div className="font-telemetry mb-3 grid grid-cols-2 gap-x-3 gap-y-1 text-[10px] text-amber-100/85">
        <span>FPS: <strong className={stats.fps < 28 ? 'text-red-400' : 'text-emerald-400'}>{stats.fps}</strong></span>
        <span>Frame: <strong>{stats.frameMsEma.toFixed(1)}ms</strong></span>
        <span>Calls: <strong>{stats.drawCalls}</strong></span>
        <span>Tris: <strong>{(stats.triangles / 1000).toFixed(1)}k</strong></span>
        <span>Geo / Tex: <strong>{stats.geometries}/{stats.textures}</strong></span>
        <span>Heap: <strong>{stats.heapMb !== null ? `${stats.heapMb}MB` : 'n/a'}</strong></span>
        <span>HLOD: <strong>{stats.detailCells}D / {stats.hlodCells}H / {stats.culledCells}C</strong></span>
        <span>Clouds: <strong>{stats.cloudSteps} steps</strong></span>
        <span>Crowd: <strong>{stats.crowdPeds} / {stats.crowdVehicles}v</strong></span>
        <span>Props: <strong>{stats.destructiblesIntact} intact</strong></span>
        <span>Reverb: <strong>{Math.round(stats.reverbWet * 100)}%</strong></span>
        <span>Occl/Dop: <strong>{stats.occluded ? 'Y' : 'N'} / {stats.dopplerHz}Hz</strong></span>
        <span>Kernel: <strong>{(stats.kernelBytes / 1024).toFixed(1)}KB / {stats.kernelActors}a</strong></span>
        <span>GLSL: <strong>{stats.shaderCount} ({stats.shaderCompileMs}ms)</strong></span>
        <span>VM: <strong>{stats.scriptFibers} fib · {stats.scriptMs.toFixed(2)}ms</strong></span>
        <span>Natives: <strong>{stats.nativeCalls}/{stats.registeredNatives}</strong></span>
        <span>Sectors: <strong>{stats.streamedSectors} ({stats.streamedKb}KB)</strong></span>
        <span>AABB/Pud: <strong>{stats.streamedAabbs} / {Math.round(stats.puddleDepth * 100)}%</strong></span>
        <span>SoA T0/1/2: <strong>{stats.soaT0}/{stats.soaT1}/{stats.soaT2}</strong></span>
        <span>Batch: <strong>{stats.batchInstances} / 1dc</strong></span>
        <span>Step 60Hz: <strong>{stats.fixedSubSteps}x</strong></span>
        <span>Hash: <strong>0x{stats.replayChecksum}</strong></span>
        {stats.stressActive && (
          <>
            <span className="text-amber-300">Peak: <strong>{stats.stressPeakMs.toFixed(1)}ms</strong></span>
            <span className="text-amber-300">ΔHeap/Swp: <strong>{stats.stressLeakMb >= 0 ? `+${stats.stressLeakMb}` : stats.stressLeakMb}MB/{stats.stressSwaps}</strong></span>
          </>
        )}
      </div>

      <div className="mb-2 flex gap-1.5">
        <button
          onClick={onToggleReplayRecord}
          className={`flex-1 cursor-pointer rounded-sm border py-1 text-[10px] font-semibold tracking-wide ${
            stats.replayMode === 'recording'
              ? 'border-red-400 bg-red-500/25 text-red-200'
              : 'border-amber-400/35 bg-neutral-900 text-amber-100 hover:bg-amber-500/15'
          }`}
        >
          {stats.replayMode === 'recording' ? `Stop Rec (${stats.replayFrames})` : `Rec (${stats.replayFrames})`}
        </button>
        <button
          onClick={onToggleReplayPlay}
          className={`flex-1 cursor-pointer rounded-sm border py-1 text-[10px] font-semibold tracking-wide ${
            stats.replayMode === 'replaying'
              ? 'border-emerald-400 bg-emerald-500/25 text-emerald-200'
              : 'border-amber-400/35 bg-neutral-900 text-amber-100 hover:bg-amber-500/15'
          }`}
        >
          {stats.replayMode === 'replaying' ? 'Stop Replay' : 'Replay'}
        </button>
      </div>

      <button
        onClick={onToggleStressTest}
        className={`mb-2 w-full cursor-pointer rounded-sm border py-1 text-[10px] font-semibold tracking-wide ${
          stats.stressActive
            ? 'border-red-400/80 bg-red-500/25 text-red-100 hover:bg-red-500/35'
            : 'border-cyan-400/45 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25'
        }`}
      >
        {stats.stressActive ? 'Stop Chaos Stress (640 actors)' : 'Chaos Stress: 640 Actors + Sectors'}
      </button>

      <button
        onClick={onRunBootlegScript}
        className="mb-2.5 w-full cursor-pointer rounded-sm border border-amber-400/45 bg-amber-500/15 py-1 text-[10px] font-semibold tracking-wide text-amber-200 hover:bg-amber-500/25"
      >
        {stats.activeMission ? `Running: ${stats.activeMission}` : 'Run VM Mission: Bootleg Run'}
      </button>

      {/* Real-time Gameplay & Atmosphere Feel Sliders */}
      <div className="space-y-2 border-t border-amber-500/20 pt-2 text-[10px]">
        <label className="block">
          <div className="mb-0.5 flex justify-between text-amber-100/80">
            <span>Time of Day</span>
            <span className="font-telemetry text-amber-300">{stats.clockHours.toFixed(1)}h</span>
          </div>
          <input
            type="range"
            min={0}
            max={23.9}
            step={0.1}
            value={stats.clockHours}
            onChange={(e) => onTune({ clockHours: parseFloat(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-amber-400"
          />
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-amber-100/80">
            <span>Tire Grip Scale</span>
            <span className="font-telemetry text-amber-300">{stats.gripScale.toFixed(2)}×</span>
          </div>
          <input
            type="range"
            min={0.5}
            max={1.6}
            step={0.05}
            value={stats.gripScale}
            onChange={(e) => onTune({ gripScale: parseFloat(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-amber-400"
          />
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-amber-100/80">
            <span>Surface Wetness {wetnessOverride === null ? '(auto)' : '(lock)'}</span>
            <span className="font-telemetry text-amber-300">{Math.round((wetnessOverride ?? stats.wetness) * 100)}%</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={wetnessOverride ?? stats.wetness}
              onChange={(e) => onTune({ wetnessOverride: parseFloat(e.target.value) })}
              className="h-1.5 flex-1 cursor-pointer accent-amber-400"
            />
            {wetnessOverride !== null && (
              <button
                onClick={() => onTune({ wetnessOverride: null })}
                className="cursor-pointer rounded border border-amber-500/35 px-1.5 py-0.5 text-[9px] text-amber-200 hover:bg-amber-500/20"
              >
                Auto
              </button>
            )}
          </div>
        </label>

        <label className="block">
          <div className="mb-0.5 flex justify-between text-amber-100/80">
            <span>Ragdoll Recovery</span>
            <span className="font-telemetry text-amber-300">{stats.ragdollRecovery.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={3}
            max={18}
            step={0.5}
            value={stats.ragdollRecovery}
            onChange={(e) => onTune({ ragdollRecovery: parseFloat(e.target.value) })}
            className="h-1.5 w-full cursor-pointer accent-amber-400"
          />
        </label>
      </div>
    </div>
  );
};
