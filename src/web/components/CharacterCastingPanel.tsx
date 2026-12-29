import React, { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Download,
  RotateCcw,
  RotateCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ANIM_STATES,
  AnimState,
  CHARACTER_ROLES,
  CharacterAssetSummary,
  CharacterRole,
  ROLE_META,
} from '../game/characterStore';
import { downloadMpfb2ExportScript, MPFB2_CHECKLIST } from '../game/mpfb2Script';
import {
  CHARACTER_VAT_CHECKLIST,
  downloadCharacterVatScript,
} from '../game/characterVatScript';
import {
  WORLD_ASSET_SLOTS,
  WORLD_SLOT_META,
  WorldAssetCategory,
  WorldAssetSlot,
  WorldAssetSummary,
} from '../game/worldAssetStore';
import { downloadWorldExportScript, WORLD_EXPORT_CHECKLIST } from '../game/worldExportScript';
import {
  downloadVehiclePipelineScript,
  VEHICLE_PIPELINE_CHECKLIST,
} from '../game/vehiclePipelineScript';

interface CharacterCastingPanelProps {
  summaries: Record<CharacterRole, CharacterAssetSummary[]>;
  worldSummaries: Partial<Record<WorldAssetSlot, WorldAssetSummary>>;
  onUpload: (role: CharacterRole, file: File) => Promise<void>;
  onUpdateTweaks: (
    id: string,
    patch: Partial<{ scaleMult: number; yOffset: number; attachFedora: boolean }>
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onResetRole: (role: CharacterRole) => Promise<void>;
  onPreviewAnim: (role: CharacterRole, state: AnimState) => void;
  onUploadWorld: (slot: WorldAssetSlot, file: File) => Promise<void>;
  onUpdateWorldTweaks: (
    slot: WorldAssetSlot,
    patch: Partial<{ scaleMult: number; yOffset: number; rotYDeg: number }>
  ) => Promise<void>;
  onResetWorldSlot: (slot: WorldAssetSlot) => Promise<void>;
  onClose: () => void;
}

const PREVIEW_STATES: AnimState[] = ['idle', 'walk', 'run', 'aim', 'crouch'];

const WORLD_GROUPS: { category: WorldAssetCategory; title: string }[] = [
  { category: 'vehicle', title: 'Vehicles' },
  { category: 'prop', title: 'Street Props' },
  { category: 'building', title: 'Architecture' },
];

function formatKb(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatTris(tris: number): string {
  if (tris >= 1000) return `${(tris / 1000).toFixed(1)}k`;
  return `${tris}`;
}

function rigLabel(kind: CharacterAssetSummary['rigKind']): string {
  if (kind === 'mixamo') return 'Mixamo';
  if (kind === 'game_engine') return 'Game Engine';
  return 'Custom';
}

export const CharacterCastingPanel: React.FC<CharacterCastingPanelProps> = ({
  summaries,
  worldSummaries,
  onUpload,
  onUpdateTweaks,
  onDelete,
  onResetRole,
  onPreviewAnim,
  onUploadWorld,
  onUpdateWorldTweaks,
  onResetWorldSlot,
  onClose,
}) => {
  const [tab, setTab] = useState<'characters' | 'world'>('characters');
  const [dragRole, setDragRole] = useState<CharacterRole | null>(null);
  const [busyRole, setBusyRole] = useState<CharacterRole | null>(null);
  const [errorByRole, setErrorByRole] = useState<Partial<Record<CharacterRole, string>>>({});
  const [guideOpen, setGuideOpen] = useState(true);
  const fileInputs = useRef<Partial<Record<CharacterRole, HTMLInputElement | null>>>({});

  const [dragSlot, setDragSlot] = useState<WorldAssetSlot | null>(null);
  const [busySlot, setBusySlot] = useState<WorldAssetSlot | null>(null);
  const [errorBySlot, setErrorBySlot] = useState<Partial<Record<WorldAssetSlot, string>>>({});
  const [worldGuideOpen, setWorldGuideOpen] = useState(true);
  const worldFileInputs = useRef<Partial<Record<WorldAssetSlot, HTMLInputElement | null>>>({});

  const handleFile = async (role: CharacterRole, file: File | undefined) => {
    if (!file) return;
    setErrorByRole((prev) => ({ ...prev, [role]: undefined }));
    setBusyRole(role);
    try {
      await onUpload(role, file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to parse .glb model.';
      setErrorByRole((prev) => ({ ...prev, [role]: msg }));
    } finally {
      setBusyRole(null);
    }
  };

  const handleWorldFile = async (slot: WorldAssetSlot, file: File | undefined) => {
    if (!file) return;
    setErrorBySlot((prev) => ({ ...prev, [slot]: undefined }));
    setBusySlot(slot);
    try {
      await onUploadWorld(slot, file);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to parse .glb asset.';
      setErrorBySlot((prev) => ({ ...prev, [slot]: msg }));
    } finally {
      setBusySlot(null);
    }
  };

  const customWorldCount = WORLD_ASSET_SLOTS.filter((s) => Boolean(worldSummaries[s])).length;

  return (
    <aside
      className="hud-panel-solid fixed top-0 right-0 bottom-0 z-40 flex w-full max-w-[420px] flex-col border-l border-amber-400/40 text-amber-50"
      aria-label="Asset Studio"
    >
      {/* Header */}
      <div className="flex items-start justify-between border-b border-amber-400/30 px-4 py-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-wider text-amber-300">
            Asset Studio
          </h2>
          <p className="text-[11px] text-amber-100/65">
            MPFB2 characters &amp; wet-noir world .glb overrides · Saved locally
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-1 border border-amber-400/40 px-2.5 py-1 text-[11px] text-amber-200 hover:bg-amber-400/15"
        >
          <X className="h-3.5 w-3.5" /> Close [K]
        </button>
      </div>

      {/* Category Tabs */}
      <div className="grid grid-cols-2 border-b border-white/10 bg-black/30 text-[11px] font-semibold tracking-wider uppercase">
        <button
          type="button"
          onClick={() => setTab('characters')}
          className={`border-b-2 px-3 py-2 transition-colors ${
            tab === 'characters'
              ? 'border-amber-400 text-amber-200 bg-amber-500/10'
              : 'border-transparent text-amber-100/55 hover:text-amber-100/85'
          }`}
        >
          Characters (MPFB2)
        </button>
        <button
          type="button"
          onClick={() => setTab('world')}
          className={`border-b-2 px-3 py-2 transition-colors ${
            tab === 'world'
              ? 'border-amber-400 text-amber-200 bg-amber-500/10'
              : 'border-transparent text-amber-100/55 hover:text-amber-100/85'
          }`}
        >
          World ({customWorldCount}/{WORLD_ASSET_SLOTS.length})
        </button>
      </div>

      {/* Characters Tab */}
      {tab === 'characters' && (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {/* Blender 4.x Export Script & Checklist */}
          <div className="border border-amber-400/25 bg-black/35">
            <button
              type="button"
              onClick={() => setGuideOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-[11px] font-semibold tracking-wider text-amber-300 uppercase hover:bg-amber-400/10"
            >
              <span>Blender 4.x / MPFB2 Export Pipeline</span>
              {guideOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            {guideOpen && (
              <div className="space-y-2 border-t border-white/10 px-3 py-2.5 text-[11px]">
                <button
                  type="button"
                  onClick={downloadMpfb2ExportScript}
                  className="flex w-full items-center justify-center gap-2 border border-amber-300/60 bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download Blender Character Script (.py)
                </button>
                <ol className="space-y-1.5 text-[10px] leading-relaxed text-amber-100/75">
                  {MPFB2_CHECKLIST.map((item) => (
                    <li key={item.step}>
                      <span className="font-semibold text-amber-200">{item.step}: </span>
                      {item.detail}
                    </li>
                  ))}
                </ol>
                <div className="border-t border-white/10 pt-2">
                  <button
                    type="button"
                    onClick={downloadCharacterVatScript}
                    className="flex w-full items-center justify-center gap-2 border border-sky-400/60 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download 28-Bone Rig + VAT Baker CLI (.py)
                  </button>
                  <ol className="mt-2 space-y-1 text-[10px] leading-relaxed text-sky-100/75">
                    {CHARACTER_VAT_CHECKLIST.map((item) => (
                      <li key={item.step}>
                        <span className="font-semibold text-sky-200">{item.step}: </span>
                        {item.detail}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </div>

          {/* 4 Role Slots */}
          {CHARACTER_ROLES.map((role) => {
            const meta = ROLE_META[role];
            const assets = summaries[role] ?? [];
            const hasCustom = assets.length > 0;
            const isDrag = dragRole === role;
            const isBusy = busyRole === role;
            const errMsg = errorByRole[role];

            return (
              <div
                key={role}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragRole(role);
                }}
                onDragLeave={() => setDragRole((cur) => (cur === role ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragRole(null);
                  const file = e.dataTransfer.files?.[0];
                  void handleFile(role, file);
                }}
                className={`border p-3 transition-colors ${
                  isDrag
                    ? 'border-amber-300 bg-amber-500/15'
                    : 'border-white/15 bg-black/35'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-display text-lg leading-tight font-bold text-white">
                      {meta.label}
                    </div>
                    <div className="font-telemetry text-[10px] text-amber-300/90">
                      {hasCustom
                        ? `MPFB2 GLB · ${assets.length} ${assets.length === 1 ? 'model' : 'variants'}`
                        : 'Procedural Fallback Active'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {hasCustom && (
                      <button
                        type="button"
                        onClick={() => void onResetRole(role)}
                        title="Reset role to procedural fallback"
                        className="flex items-center gap-1 border border-white/20 px-2 py-1 text-[10px] text-amber-100/80 hover:border-red-400/60 hover:text-red-300"
                      >
                        <RotateCcw className="h-3 w-3" /> Reset
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => fileInputs.current[role]?.click()}
                      className="flex items-center gap-1 border border-amber-400/50 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                    >
                      <Upload className="h-3 w-3" />
                      {isBusy ? 'Parsing...' : hasCustom && meta.multiVariant ? 'Add .glb' : 'Load .glb'}
                    </button>
                    <input
                      ref={(el) => {
                        fileInputs.current[role] = el;
                      }}
                      type="file"
                      accept=".glb"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        void handleFile(role, f);
                      }}
                    />
                  </div>
                </div>

                <p className="mt-1 text-[10px] leading-snug text-amber-100/60">{meta.hint}</p>

                {errMsg && (
                  <div className="mt-2 border border-red-400/50 bg-red-950/60 px-2 py-1 text-[10px] text-red-200">
                    {errMsg}
                  </div>
                )}

                {assets.length > 0 && (
                  <div className="mt-2 space-y-2 border-t border-white/10 pt-2">
                    {assets.map((asset) => {
                      const matchedStates = ANIM_STATES.filter((st) => Boolean(asset.clipMap[st]));
                      return (
                        <div key={asset.id} className="space-y-1.5 border border-white/10 bg-neutral-950/70 p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-telemetry text-[11px] font-semibold text-amber-100">
                              {asset.filename}
                            </span>
                            <button
                              type="button"
                              onClick={() => void onDelete(asset.id)}
                              aria-label={`Remove ${asset.filename}`}
                              className="text-amber-100/55 hover:text-red-400"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="font-telemetry flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-amber-100/70">
                            <span>Rig: {rigLabel(asset.rigKind)}</span>
                            <span>Bones: {asset.boneCount}</span>
                            <span>Size: {formatKb(asset.byteSize)}</span>
                            <span className={asset.hasWeaponSocket ? 'text-emerald-400' : 'text-amber-400'}>
                              Weapon Socket: {asset.hasWeaponSocket ? 'Bound' : 'Fallback'}
                            </span>
                          </div>

                          <div className="font-telemetry text-[10px] text-amber-100/65">
                            Clips:{' '}
                            {matchedStates.length > 0
                              ? matchedStates.map((s) => s.toUpperCase()).join(' · ')
                              : 'None detected (static rig fallback)'}
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-1 text-[10px]">
                            <label className="flex flex-col gap-0.5 text-amber-100/75">
                              <span className="font-telemetry flex justify-between">
                                <span>Scale</span>
                                <span>{asset.scaleMult.toFixed(2)}x</span>
                              </span>
                              <input
                                type="range"
                                min={0.75}
                                max={1.3}
                                step={0.01}
                                value={asset.scaleMult}
                                onChange={(e) =>
                                  void onUpdateTweaks(asset.id, { scaleMult: Number(e.target.value) })
                                }
                                className="accent-amber-400"
                              />
                            </label>
                            <label className="flex flex-col gap-0.5 text-amber-100/75">
                              <span className="font-telemetry flex justify-between">
                                <span>Ground Offset</span>
                                <span>{asset.yOffset.toFixed(2)}m</span>
                              </span>
                              <input
                                type="range"
                                min={-0.3}
                                max={0.3}
                                step={0.01}
                                value={asset.yOffset}
                                onChange={(e) =>
                                  void onUpdateTweaks(asset.id, { yOffset: Number(e.target.value) })
                                }
                                className="accent-amber-400"
                              />
                            </label>
                          </div>

                          <label className="flex cursor-pointer items-center gap-2 pt-0.5 text-[10px] text-amber-100/80">
                            <input
                              type="checkbox"
                              checked={asset.attachFedora}
                              onChange={(e) =>
                                void onUpdateTweaks(asset.id, { attachFedora: e.target.checked })
                              }
                              className="accent-amber-400"
                            />
                            <span>Attach procedural fedora accessory to head bone</span>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-white/10 pt-2">
                  <span className="mr-1 text-[10px] text-amber-100/55">Test pose:</span>
                  {PREVIEW_STATES.map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onPreviewAnim(role, st)}
                      className="border border-white/15 px-1.5 py-0.5 font-telemetry text-[10px] text-amber-100/85 hover:border-amber-400/60 hover:text-amber-200"
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* World Tab */}
      {tab === 'world' && (
        <div className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {/* Blender 4.x World Export Script & Checklist */}
          <div className="border border-amber-400/25 bg-black/35">
            <button
              type="button"
              onClick={() => setWorldGuideOpen((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-[11px] font-semibold tracking-wider text-amber-300 uppercase hover:bg-amber-400/10"
            >
              <span>Blender 4.x World Asset Pipeline</span>
              {worldGuideOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
            {worldGuideOpen && (
              <div className="space-y-2 border-t border-white/10 px-3 py-2.5 text-[11px]">
                <button
                  type="button"
                  onClick={downloadWorldExportScript}
                  className="flex w-full items-center justify-center gap-2 border border-amber-300/60 bg-amber-500/15 px-3 py-1.5 font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download World Export Script (.py)
                </button>
                <ol className="space-y-1.5 text-[10px] leading-relaxed text-amber-100/75">
                  {WORLD_EXPORT_CHECKLIST.map((item) => (
                    <li key={item.step}>
                      <span className="font-semibold text-amber-200">{item.step}: </span>
                      {item.detail}
                    </li>
                  ))}
                </ol>
                <div className="border-t border-white/10 pt-2">
                  <button
                    type="button"
                    onClick={downloadVehiclePipelineScript}
                    className="flex w-full items-center justify-center gap-2 border border-sky-400/60 bg-sky-500/15 px-3 py-1.5 font-semibold text-sky-200 hover:bg-sky-500/25"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download CAD-to-Scan Vehicle CLI (.py)
                  </button>
                  <ol className="mt-2 space-y-1 text-[10px] leading-relaxed text-sky-100/75">
                    {VEHICLE_PIPELINE_CHECKLIST.map((item) => (
                      <li key={item.step}>
                        <span className="font-semibold text-sky-200">{item.step}: </span>
                        {item.detail}
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </div>

          {WORLD_GROUPS.map(({ category, title }) => {
            const slots = WORLD_ASSET_SLOTS.filter((s) => WORLD_SLOT_META[s].category === category);
            return (
              <section key={category} className="space-y-2">
                <h3 className="border-b border-amber-400/25 pb-1 text-[10px] font-semibold tracking-[0.18em] text-amber-300/90 uppercase">
                  {title}
                </h3>
                {slots.map((slot) => {
                  const meta = WORLD_SLOT_META[slot];
                  const summary = worldSummaries[slot];
                  const isDrag = dragSlot === slot;
                  const isBusy = busySlot === slot;
                  const errMsg = errorBySlot[slot];

                  return (
                    <div
                      key={slot}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragSlot(slot);
                      }}
                      onDragLeave={() => setDragSlot((cur) => (cur === slot ? null : cur))}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragSlot(null);
                        const file = e.dataTransfer.files?.[0];
                        void handleWorldFile(slot, file);
                      }}
                      className={`border p-3 transition-colors ${
                        isDrag
                          ? 'border-amber-300 bg-amber-500/15'
                          : 'border-white/15 bg-black/35'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-display text-lg leading-tight font-bold text-white">
                            {meta.label}
                          </div>
                          <div className="font-telemetry text-[10px] text-amber-300/90">
                            {summary
                              ? `Custom GLB · ${formatTris(summary.triCount)} tris`
                              : 'High-Detail Procedural Active'}
                          </div>
                        </div>
                        <div className="flex items-center gap-1">
                          {summary && (
                            <button
                              type="button"
                              onClick={() => void onResetWorldSlot(slot)}
                              title="Reset to high-detail procedural mesh"
                              className="flex items-center gap-1 border border-white/20 px-2 py-1 text-[10px] text-amber-100/80 hover:border-red-400/60 hover:text-red-300"
                            >
                              <RotateCcw className="h-3 w-3" /> Reset
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => worldFileInputs.current[slot]?.click()}
                            className="flex items-center gap-1 border border-amber-400/50 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
                          >
                            <Upload className="h-3 w-3" />
                            {isBusy ? 'Parsing...' : summary ? 'Replace' : 'Load .glb'}
                          </button>
                          <input
                            ref={(el) => {
                              worldFileInputs.current[slot] = el;
                            }}
                            type="file"
                            accept=".glb"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              void handleWorldFile(slot, f);
                            }}
                          />
                        </div>
                      </div>

                      <p className="mt-1 text-[10px] leading-snug text-amber-100/60">{meta.hint}</p>

                      {errMsg && (
                        <div className="mt-2 border border-red-400/50 bg-red-950/60 px-2 py-1 text-[10px] text-red-200">
                          {errMsg}
                        </div>
                      )}

                      {summary && (
                        <div className="mt-2 space-y-2 border-t border-white/10 pt-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate font-telemetry text-[11px] font-semibold text-amber-100">
                              {summary.filename}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                void onUpdateWorldTweaks(slot, {
                                  rotYDeg: (summary.rotYDeg + 90) % 360,
                                })
                              }
                              className="flex shrink-0 items-center gap-1 border border-white/20 px-2 py-0.5 font-telemetry text-[10px] text-amber-100/85 hover:border-amber-400/60 hover:text-amber-200"
                            >
                              <RotateCw className="h-3 w-3" /> {summary.rotYDeg}°
                            </button>
                          </div>

                          <div className="font-telemetry flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-amber-100/70">
                            <span>Meshes: {summary.meshCount}</span>
                            <span>Tris: {formatTris(summary.triCount)}</span>
                            <span>Size: {formatKb(summary.byteSize)}</span>
                            {category === 'vehicle' && (
                              <span className={summary.wheelCount > 0 ? 'text-emerald-400' : 'text-amber-400'}>
                                Wheels: {summary.wheelCount > 0 ? `${summary.wheelCount} bound` : 'Static'}
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-2 gap-2 pt-0.5 text-[10px]">
                            <label className="flex flex-col gap-0.5 text-amber-100/75">
                              <span className="font-telemetry flex justify-between">
                                <span>Scale</span>
                                <span>{summary.scaleMult.toFixed(2)}x</span>
                              </span>
                              <input
                                type="range"
                                min={0.5}
                                max={1.8}
                                step={0.02}
                                value={summary.scaleMult}
                                onChange={(e) =>
                                  void onUpdateWorldTweaks(slot, { scaleMult: Number(e.target.value) })
                                }
                                className="accent-amber-400"
                              />
                            </label>
                            <label className="flex flex-col gap-0.5 text-amber-100/75">
                              <span className="font-telemetry flex justify-between">
                                <span>Ground Offset</span>
                                <span>{summary.yOffset.toFixed(2)}m</span>
                              </span>
                              <input
                                type="range"
                                min={-1.0}
                                max={1.0}
                                step={0.02}
                                value={summary.yOffset}
                                onChange={(e) =>
                                  void onUpdateWorldTweaks(slot, { yOffset: Number(e.target.value) })
                                }
                                className="accent-amber-400"
                              />
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}

      {/* Footer Note */}
      <div className="border-t border-white/10 px-4 py-2 text-[10px] text-amber-100/55">
        Drop .glb files directly onto any slot above. All assets live locally in IndexedDB.
      </div>
    </aside>
  );
};

