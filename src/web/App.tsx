import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Briefcase, Car, ChevronDown, ChevronUp, Crosshair, FolderOpen, Layers, Save, Volume2, VolumeX } from 'lucide-react';
import { CharacterCastingPanel } from './components/CharacterCastingPanel';
import { DebugOverlay, EngineDebugStats } from './components/DebugOverlay';
import { EmpirePanel } from './components/EmpirePanel';
import { GaragePanel } from './components/GaragePanel';
import { Minimap } from './components/Minimap';
import { Tachometer } from './components/Tachometer';
import { WeaponWheel } from './components/WeaponWheel';
import { CharacterAssetSummary, CharacterRole } from './game/characterStore';
import { EmpireEngine, MinimapState } from './game/EmpireEngine';
import { HudSnapshot } from './game/simulation';
import { VehicleId, VehicleTelemetry } from './game/vehiclePhysics';
import { CombatSnapshot } from './game/weapons';
import { WorldAssetSlot, WorldAssetSummary } from './game/worldAssetStore';

function WeaponSilhouette({ id }: { id: 'pistol' | 'shotgun' | 'thompson' }) {
  if (id === 'shotgun') {
    return (
      <svg viewBox="0 0 108 26" className="h-5 w-24 text-stone-100 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]" fill="currentColor" aria-hidden="true">
        <path d="M4 17l13-3 10-1h4l1-2h45v2h26v2.2H77v1.8H43l-3 1.2H27l-2.5 5.8h-5l1.6-5.2L6 20.5z" />
        <rect x="44" y="13.2" width="16" height="3.2" rx="0.6" className="text-amber-300/90" />
      </svg>
    );
  }
  if (id === 'thompson') {
    return (
      <svg viewBox="0 0 108 28" className="h-5 w-24 text-stone-100 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]" fill="currentColor" aria-hidden="true">
        <path d="M5 18l14-4.5 14-1h41v1.4h23v2H74v1.6H60l-1 5.2h-3.6l-.8-5.2H47a6.5 6.5 0 11-11.2-1.8H32l-2.2 6.8h-4.4l1.2-6.1-19 5.5z" />
        <circle cx="43.5" cy="18.2" r="5.2" className="text-amber-300/85" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 74 28" className="h-5 w-16 text-stone-100 drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]" fill="currentColor" aria-hidden="true">
      <path d="M10 6h46v5.2h-6l-.6 1.5H31l-2.2 1.8L25 25h-9l4.2-11.6-6.2-.9V10H10z" />
      <rect x="29" y="12.2" width="6" height="2.2" rx="0.4" className="text-amber-300/90" />
    </svg>
  );
}

export function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<EmpireEngine | null>(null);
  const minimapRef = useRef<MinimapState | null>(null);

  const [snap, setSnap] = useState<HudSnapshot | null>(null);
  const [combat, setCombat] = useState<CombatSnapshot | null>(null);
  const [telemetry, setTelemetry] = useState<VehicleTelemetry | null>(null);
  const [activeVehicleId, setActiveVehicleId] = useState<VehicleId>('coupe');
  const [empireOpen, setEmpireOpen] = useState(false);
  const [garageOpen, setGarageOpen] = useState(false);
  const [castingOpen, setCastingOpen] = useState(false);
  const [charSummaries, setCharSummaries] = useState<Record<CharacterRole, CharacterAssetSummary[]>>({
    player: [],
    pedestrian: [],
    rival: [],
    police: [],
  });
  const [worldSummaries, setWorldSummaries] = useState<Partial<Record<WorldAssetSlot, WorldAssetSummary>>>({});
  const [wheelOpen, setWheelOpen] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [isTouch, setIsTouch] = useState(false);
  const [debugOpen, setDebugOpen] = useState(false);
  const [debugStats, setDebugStats] = useState<EngineDebugStats | null>(null);
  const [wetOverride, setWetOverride] = useState<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'F3') {
        e.preventDefault();
        setDebugOpen((prev) => {
          const next = !prev;
          engineRef.current?.setDebugOpen(next);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!debugOpen) return;
    const sample = () => {
      if (engineRef.current) setDebugStats(engineRef.current.getDebugStats());
    };
    sample();
    const id = window.setInterval(sample, 200);
    return () => window.clearInterval(id);
  }, [debugOpen]);

  useEffect(() => {
    setIsTouch('ontouchstart' in window || navigator.maxTouchPoints > 0);
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const engine = new EmpireEngine({
      mount,
      onHud: (next) => setSnap(next),
      onMinimap: (mm) => { minimapRef.current = mm; },
      onTelemetry: (tel, vid) => {
        setTelemetry(tel);
        setActiveVehicleId(vid);
      },
      onCombat: (c) => setCombat(c),
      onCharactersChange: (next) => setCharSummaries(next),
      onWorldAssetsChange: (next) => setWorldSummaries(next),
      onToggleEmpire: () => {
        setGarageOpen(false);
        setCastingOpen(false);
        engine.setCastingMode(false);
        setWheelOpen(false);
        setEmpireOpen((prev) => {
          const next = !prev;
          engine.setPaused(next);
          return next;
        });
      },
      onToggleGarage: () => {
        setEmpireOpen(false);
        setCastingOpen(false);
        engine.setCastingMode(false);
        setWheelOpen(false);
        setGarageOpen((prev) => {
          const next = !prev;
          engine.setPaused(next);
          return next;
        });
      },
      onToggleCasting: () => {
        setEmpireOpen(false);
        setGarageOpen(false);
        setWheelOpen(false);
        engine.setPaused(false);
        setCastingOpen((prev) => {
          const next = !prev;
          engine.setCastingMode(next);
          return next;
        });
      },
      onWeaponWheelChange: (open) => setWheelOpen(open),
      onContextLost: () => setContextLost(true),
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const closeOverlays = useCallback(() => {
    setEmpireOpen(false);
    setGarageOpen(false);
    setCastingOpen(false);
    setWheelOpen(false);
    engineRef.current?.setPaused(false);
    engineRef.current?.setCastingMode(false);
  }, []);

  const refreshSnap = useCallback(() => {
    if (engineRef.current) setSnap(engineRef.current.sim.snapshot());
  }, []);

  const toggleMute = useCallback(() => {
    const eng = engineRef.current;
    if (!eng) return;
    eng.audio.unlock();
    const next = !eng.audio.muted;
    eng.audio.setMuted(next);
    setMuted(next);
  }, []);

  const handleTouchMove = (x: number, y: number) => {
    engineRef.current?.setTouchInput({ moveX: x, moveY: y });
  };

  const gap = combat ? Math.max(6, Math.min(24, combat.spreadPx)) : 8;
  const pipCount = combat ? Math.min(12, Math.max(4, combat.magSize)) : 0;
  const filledPips = combat
    ? combat.magSize <= 12
      ? combat.mag
      : Math.ceil((combat.mag / Math.max(1, combat.magSize)) * pipCount)
    : 0;
  const objectiveLine = snap
    ? snap.promptText
      ? snap.promptText.replace(/^\[E\]\s*/i, '')
      : `Tier ${snap.aspirationTier}: Control ${snap.aspirationControlTarget}% · $${snap.aspirationCashTarget}`
    : '';

  return (
    <div className="relative h-[100dvh] w-[100vw] overflow-hidden bg-neutral-950">
      {/* Isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full cursor-crosshair" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-950 text-center">
          <div className="hud-panel-solid rounded-sm px-6 py-5">
            <div className="font-display text-xl font-bold text-amber-300">WebGL Context Lost</div>
            <p className="mt-1 text-xs text-amber-100/75">Reload the page to restore the 3D scene.</p>
          </div>
        </div>
      )}

      {debugOpen && debugStats && (
        <DebugOverlay
          stats={debugStats}
          wetnessOverride={wetOverride}
          onClose={() => {
            setDebugOpen(false);
            engineRef.current?.setDebugOpen(false);
          }}
          onTune={(patch) => {
            if (patch.wetnessOverride !== undefined) setWetOverride(patch.wetnessOverride);
            engineRef.current?.applyDebugTune(patch);
            if (engineRef.current) setDebugStats(engineRef.current.getDebugStats());
          }}
          onRunBootlegScript={() => {
            engineRef.current?.startBootlegScript();
            if (engineRef.current) setDebugStats(engineRef.current.getDebugStats());
          }}
          onToggleReplayRecord={() => {
            engineRef.current?.toggleReplayRecord();
            if (engineRef.current) setDebugStats(engineRef.current.getDebugStats());
          }}
          onToggleReplayPlay={() => {
            engineRef.current?.toggleReplayPlay();
            if (engineRef.current) setDebugStats(engineRef.current.getDebugStats());
          }}
          onToggleStressTest={() => {
            engineRef.current?.toggleStressTest();
            if (engineRef.current) setDebugStats(engineRef.current.getDebugStats());
          }}
        />
      )}

      {snap && (
        <>
          {/* Top-Left Minimalist Prestige Crime-Drama Objective & Whisper Status */}
          <div className="text-cinema-shadow pointer-events-none fixed top-3 left-4 z-20 flex max-w-[65vw] flex-col gap-1">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-2.5 w-2.5 rotate-45 border border-amber-200/90 bg-amber-400 shadow-[0_0_8px_rgba(245,180,82,0.7)]" />
              <span className="font-display text-[17px] font-semibold tracking-wide text-amber-50">
                {objectiveLine}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pl-5 text-[11px] tracking-wide text-amber-100/80">
              <span className="font-medium text-amber-100/95">{snap.districtName}</span>
              <span className="text-amber-100/45">·</span>
              <span className="font-telemetry">Day {snap.day} {snap.clockString} · {snap.weatherLabel}</span>
              <span className="text-amber-100/45">·</span>
              <span className="font-telemetry font-bold text-amber-300">${snap.treasury}</span>
              <span className="text-amber-100/45">·</span>
              <span className={`font-telemetry font-semibold ${snap.wantedLevel >= 3 ? 'text-red-400' : 'text-amber-100/85'}`}>
                Wanted {snap.wantedLevel}/5
              </span>
            </div>
            <div className="flex items-center gap-3 pl-5">
              <div className="flex items-center gap-1.5">
                <div className="h-[3px] w-20 bg-black/55">
                  <div
                    className={`h-full transition-all duration-150 ${snap.health < 35 ? 'bg-red-500' : 'bg-stone-100'}`}
                    style={{ width: `${Math.max(0, Math.min(100, snap.health))}%` }}
                  />
                </div>
                <span className="font-telemetry text-[10px] text-amber-100/65">{snap.health}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-telemetry text-[9px] tracking-widest text-amber-200/65 uppercase">Ctrl</span>
                <div className="h-[3px] w-14 bg-black/55">
                  <div
                    className="h-full bg-amber-400/90 transition-all duration-200"
                    style={{ width: `${Math.max(0, Math.min(100, snap.control))}%` }}
                  />
                </div>
                <span className="font-telemetry text-[10px] text-amber-100/75">{snap.control}%</span>
              </div>
              {snap.heat > 0 && (
                <span className="font-telemetry text-[10px] text-amber-300/85">Heat {snap.heat}</span>
              )}
            </div>
          </div>

          {/* Top-Right Minimal Minimap */}
          <div className="pointer-events-none fixed top-3 right-4 z-20 flex flex-col items-end gap-1">
            <Minimap stateRef={minimapRef} />
            <div className="text-cinema-shadow font-telemetry text-[10px] text-amber-100/75">
              Crew {snap.crewCount} · Res {snap.streetRespect} · Rival {snap.rivalPressure}
            </div>
          </div>

          {/* Center Dynamic Recoil Crosshair & Hit-Marker */}
          {combat && !empireOpen && !garageOpen && !castingOpen && !wheelOpen && !snap.dead && (
            <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
              <div className="relative h-0 w-0">
                {combat.aiming ? (
                  <>
                    <div className="absolute h-[2px] w-2.5 -translate-y-1/2 bg-amber-100" style={{ right: `${gap}px` }} />
                    <div className="absolute h-[2px] w-2.5 -translate-y-1/2 bg-amber-100" style={{ left: `${gap}px` }} />
                    <div className="absolute h-2.5 w-[2px] -translate-x-1/2 bg-amber-100" style={{ bottom: `${gap}px` }} />
                    <div className="absolute h-2.5 w-[2px] -translate-x-1/2 bg-amber-100" style={{ top: `${gap}px` }} />
                  </>
                ) : (
                  <div className="h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-100/80 shadow-[0_0_4px_rgba(0,0,0,0.9)]" />
                )}
                {combat.hitMarker && (
                  <div className="absolute -top-2 -left-2 h-4 w-4 rotate-45 border-2 border-red-400" />
                )}
              </div>
            </div>
          )}

          {/* Bottom-Left Minimalist Weapon Silhouette + Segmented Brass Ammo Pips */}
          <div className="text-cinema-shadow pointer-events-none fixed bottom-[4.75rem] left-5 z-20 flex flex-col items-start gap-1.5">
            {snap.feedLines.length > 0 && !dockCollapsed && (
              <div className="hidden max-w-[300px] space-y-0.5 text-[10px] leading-snug text-amber-100/70 sm:block">
                {snap.feedLines.slice(-2).map((line, i) => (
                  <div key={i} className="truncate">{line}</div>
                ))}
              </div>
            )}
            {combat && !snap.dead && (
              <div className="flex flex-col items-start gap-1">
                <div className="flex items-end gap-2.5">
                  <span className="font-telemetry text-[11px] font-semibold tracking-wider text-amber-100/90">
                    {combat.reloading ? `${Math.round(combat.reloadProgress * 100)}%` : `${combat.mag}`}
                    <span className="text-amber-100/50"> / {combat.reserve}</span>
                  </span>
                  <span className="text-[10px] tracking-wider text-amber-200/70 uppercase">{combat.weaponName}</span>
                  {combat.inCover && (
                    <span className="font-telemetry text-[10px] font-bold tracking-widest text-amber-300 uppercase">Cover</span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <WeaponSilhouette id={combat.weaponId} />
                </div>
                <div className="flex items-center gap-1 pt-0.5">
                  {Array.from({ length: pipCount }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-[4px] ${pipCount > 8 ? 'w-2.5' : 'w-3.5'} transition-colors ${
                        combat.reloading
                          ? i / pipCount < combat.reloadProgress
                            ? 'bg-amber-300/80'
                            : 'bg-stone-900/65'
                          : i < filledPips
                            ? 'bg-amber-100 shadow-[0_0_4px_rgba(245,190,105,0.45)]'
                            : 'bg-stone-900/65'
                      }`}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Subtle peripheral NOS / high-speed edge rush */}
          {telemetry && (telemetry.boosting || telemetry.speedKmh > 135) && (
            <div
              className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-150"
              style={{
                opacity: telemetry.boosting ? 0.52 : Math.min(0.32, (telemetry.speedKmh - 135) / 140),
                background: telemetry.boosting
                  ? 'radial-gradient(ellipse at center, transparent 58%, rgba(56,189,248,0.28) 92%, rgba(14,165,233,0.42) 100%)'
                  : 'radial-gradient(ellipse at center, transparent 66%, rgba(245,158,11,0.16) 100%)',
              }}
            />
          )}

          {/* Bottom-Right Vehicle SVG Tachometer (when driving) */}
          {telemetry && (
            <div className="pointer-events-none fixed right-4 bottom-16 z-20 flex flex-col items-end">
              <Tachometer telemetry={telemetry} vehicleId={activeVehicleId} />
            </div>
          )}

          {/* Toast banner */}
          {snap.toastText && (
            <div className="hud-panel-solid pointer-events-none fixed top-5 left-1/2 z-30 -translate-x-1/2 rounded-sm px-4 py-1.5 text-xs font-medium tracking-wide text-amber-100">
              {snap.toastText}
            </div>
          )}

          {/* Contextual cinema-minimal diamond interact prompt */}
          {snap.promptText && !empireOpen && !garageOpen && !castingOpen && !wheelOpen && !snap.dead && (
            <button
              type="button"
              onClick={() => engineRef.current?.triggerInteract()}
              className="hud-panel-solid fixed bottom-20 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-sm px-4 py-1.5 text-xs font-medium tracking-wide text-amber-100 transition-colors hover:bg-amber-500/15"
            >
              <span className="inline-block h-2 w-2 rotate-45 bg-amber-400" />
              <span>{snap.promptText}</span>
            </button>
          )}

          {/* Unified collapsible bottom control dock */}
          <div className="fixed bottom-3 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="hud-panel flex items-center gap-1 rounded-t-sm border-b-0 px-2.5 py-0.5 text-[10px] tracking-wider text-amber-200/80 hover:text-amber-100"
            >
              {dockCollapsed ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
              {dockCollapsed ? 'Show Controls' : 'Hide Controls'}
            </button>
            {!dockCollapsed && (
              <div className="hud-panel flex max-w-[96vw] items-center gap-1.5 rounded-sm px-2.5 py-1.5 text-[10px] text-amber-100">
                <span className="hidden text-amber-200/60 lg:inline">
                  WASD Move/Drive · Q/RMB Aim · F/LMB Fire · C Cover · Shift Drift/Sprint
                </span>
                <button
                  type="button"
                  onClick={() => setWheelOpen(true)}
                  className="flex shrink-0 items-center gap-1 whitespace-nowrap border border-amber-400/35 px-2 py-0.5 hover:bg-amber-400/15"
                >
                  <Crosshair className="h-3 w-3" /> Arms [Tab]
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmpireOpen(false);
                    setCastingOpen(false);
                    engineRef.current?.setCastingMode(false);
                    setGarageOpen((v) => {
                      const next = !v;
                      engineRef.current?.setPaused(next);
                      return next;
                    });
                  }}
                  className="flex shrink-0 items-center gap-1 whitespace-nowrap border border-amber-400/35 px-2 py-0.5 hover:bg-amber-400/15"
                >
                  <Car className="h-3 w-3" /> Garage [G]
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEmpireOpen(false);
                    setGarageOpen(false);
                    engineRef.current?.setPaused(false);
                    setCastingOpen((v) => {
                      const next = !v;
                      engineRef.current?.setCastingMode(next);
                      return next;
                    });
                  }}
                  className="flex shrink-0 items-center gap-1 whitespace-nowrap border border-amber-400/35 px-2 py-0.5 hover:bg-amber-400/15"
                >
                  <Layers className="h-3 w-3" /> Studio [K]
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGarageOpen(false);
                    setCastingOpen(false);
                    engineRef.current?.setCastingMode(false);
                    setEmpireOpen((v) => {
                      const next = !v;
                      engineRef.current?.setPaused(next);
                      return next;
                    });
                  }}
                  className="flex shrink-0 items-center gap-1 whitespace-nowrap border border-amber-400/35 px-2 py-0.5 hover:bg-amber-400/15"
                >
                  <Briefcase className="h-3 w-3" /> Empire [Esc]
                </button>
                <button
                  type="button"
                  onClick={toggleMute}
                  className="flex shrink-0 items-center border border-amber-400/35 px-1.5 py-0.5 hover:bg-amber-400/15"
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {muted ? <VolumeX className="h-3 w-3 text-red-400" /> : <Volume2 className="h-3 w-3" />}
                </button>
                <button
                  type="button"
                  onClick={() => { engineRef.current?.sim.save(); refreshSnap(); }}
                  className="flex shrink-0 items-center gap-1 border border-amber-400/35 px-1.5 py-0.5 hover:bg-amber-400/15"
                >
                  <Save className="h-3 w-3" /> F5
                </button>
                <button
                  type="button"
                  onClick={() => { engineRef.current?.sim.load(); refreshSnap(); }}
                  className="flex shrink-0 items-center gap-1 border border-amber-400/35 px-1.5 py-0.5 hover:bg-amber-400/15"
                >
                  <FolderOpen className="h-3 w-3" /> F9
                </button>
              </div>
            )}
          </div>

          {/* Touch controls on mobile/tablet */}
          {isTouch && !empireOpen && !garageOpen && !castingOpen && !wheelOpen && !snap.dead && (
            <div className="fixed bottom-16 left-4 z-20 flex flex-col items-center gap-1 opacity-85">
              <button
                type="button"
                onPointerDown={() => handleTouchMove(0, -1)}
                onPointerUp={() => handleTouchMove(0, 0)}
                onPointerLeave={() => handleTouchMove(0, 0)}
                className="hud-panel h-10 w-10 rounded-sm text-xs font-bold"
              >
                W
              </button>
              <div className="flex gap-1">
                <button
                  type="button"
                  onPointerDown={() => handleTouchMove(-1, 0)}
                  onPointerUp={() => handleTouchMove(0, 0)}
                  onPointerLeave={() => handleTouchMove(0, 0)}
                  className="hud-panel h-10 w-10 rounded-sm text-xs font-bold"
                >
                  A
                </button>
                <button
                  type="button"
                  onPointerDown={() => handleTouchMove(0, 1)}
                  onPointerUp={() => handleTouchMove(0, 0)}
                  onPointerLeave={() => handleTouchMove(0, 0)}
                  className="hud-panel h-10 w-10 rounded-sm text-xs font-bold"
                >
                  S
                </button>
                <button
                  type="button"
                  onPointerDown={() => handleTouchMove(1, 0)}
                  onPointerUp={() => handleTouchMove(0, 0)}
                  onPointerLeave={() => handleTouchMove(0, 0)}
                  className="hud-panel h-10 w-10 rounded-sm text-xs font-bold"
                >
                  D
                </button>
              </div>
            </div>
          )}

          {wheelOpen && combat && (
            <WeaponWheel
              combat={combat}
              onSelect={(id) => engineRef.current?.selectWeapon(id)}
              onClose={() => setWheelOpen(false)}
            />
          )}

          {garageOpen && (
            <GaragePanel
              activeVehicleId={activeVehicleId}
              onSelect={(id) => engineRef.current?.selectGarageVehicle(id)}
              onClose={closeOverlays}
            />
          )}

          {castingOpen && (
            <CharacterCastingPanel
              summaries={charSummaries}
              worldSummaries={worldSummaries}
              onUpload={async (role, file) => {
                if (!engineRef.current) return;
                await engineRef.current.uploadCharacterGlb(role, file);
              }}
              onUpdateTweaks={async (id, patch) => {
                if (!engineRef.current) return;
                await engineRef.current.updateCharacterTweaks(id, patch);
              }}
              onDelete={async (id) => {
                if (!engineRef.current) return;
                await engineRef.current.deleteCharacterAsset(id);
              }}
              onResetRole={async (role) => {
                if (!engineRef.current) return;
                await engineRef.current.resetCharacterRole(role);
              }}
              onPreviewAnim={(role, state) => engineRef.current?.previewCharacterAnim(role, state)}
              onUploadWorld={async (slot, file) => {
                if (!engineRef.current) return;
                await engineRef.current.uploadWorldGlb(slot, file);
              }}
              onUpdateWorldTweaks={async (slot, patch) => {
                if (!engineRef.current) return;
                await engineRef.current.updateWorldTweaks(slot, patch);
              }}
              onResetWorldSlot={async (slot) => {
                if (!engineRef.current) return;
                await engineRef.current.resetWorldSlot(slot);
              }}
              onClose={closeOverlays}
            />
          )}

          {empireOpen && (
            <EmpirePanel
              snap={snap}
              onClose={closeOverlays}
              onCollect={() => { engineRef.current?.sim.collectAll(); refreshSnap(); }}
              onBribe={() => { engineRef.current?.sim.bribeCops(); refreshSnap(); }}
              onUpgradeRacket={() => { engineRef.current?.sim.upgradeRacket(0); refreshSnap(); }}
              onLoan={() => { engineRef.current?.sim.borrow(1000); refreshSnap(); }}
              onPayday={() => { engineRef.current?.sim.payday(); refreshSnap(); }}
            />
          )}

          {snap.dead && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70">
              <div className="hud-panel-solid flex flex-col items-center gap-3 rounded-sm px-8 py-6 text-center">
                <h2 className="font-display text-2xl font-bold tracking-widest text-red-400">Down on the Avenue</h2>
                <p className="font-telemetry text-xs text-amber-100/80">
                  Day {snap.day} · Treasury ${snap.treasury} · Respect {snap.streetRespect}
                </p>
                <button
                  type="button"
                  onClick={() => engineRef.current?.respawn()}
                  className="border border-amber-300/60 bg-amber-900/45 px-5 py-2 text-xs font-bold tracking-widest text-amber-100 hover:bg-amber-800/60"
                >
                  Respawn
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default App;
