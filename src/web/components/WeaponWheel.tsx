import React from 'react';
import { CombatSnapshot, WEAPON_ORDER, WeaponId, WEAPONS } from '../game/weapons';

interface WeaponWheelProps {
  combat: CombatSnapshot;
  onSelect: (id: WeaponId) => void;
  onClose: () => void;
}

const WeaponSilhouette: React.FC<{ id: WeaponId }> = ({ id }) => {
  if (id === 'pistol') {
    return (
      <svg viewBox="0 0 64 36" className="h-7 w-12 fill-current">
        <path d="M8 10h36v6H28l-4 14h-9l4-14H8v-6zM44 10h10v4H44v-4z" />
      </svg>
    );
  }
  if (id === 'shotgun') {
    return (
      <svg viewBox="0 0 80 30" className="h-7 w-16 fill-current">
        <path d="M4 18l14-6h18v4H20l-10 8-6-6zm32-7h38v4H36v-4zm-4 5h16v4H32v-4z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 82 36" className="h-7 w-16 fill-current">
      <path d="M4 16l12-4h20v5H20l-8 8-8-9zm32-6h38v4H36v-4zm4 4h10v16H40V14zm-6 0a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm18 0h6l2 10h-6l-2-10z" />
    </svg>
  );
};

export const WeaponWheel: React.FC<WeaponWheelProps> = ({ combat, onSelect, onClose }) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/55"
      onClick={onClose}
    >
      <div
        className="hud-panel-solid flex w-full max-w-lg flex-col gap-4 rounded-sm p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-amber-400/25 pb-2">
          <div>
            <div className="font-display text-xl font-bold tracking-wider text-amber-300">Arsenal</div>
            <div className="text-[11px] text-amber-100/65">Select weapon · release Tab or click to equip</div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-amber-400/35 px-3 py-1 text-xs text-amber-200 hover:bg-amber-400/15"
          >
            Close
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {WEAPON_ORDER.map((id, idx) => {
            const w = WEAPONS[id];
            const st = combat.ammoByWeapon[id];
            const active = combat.weaponId === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelect(id);
                  onClose();
                }}
                className={`flex flex-col items-center gap-2 border p-3.5 text-center transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-amber-100'
                    : 'border-white/15 bg-black/30 text-amber-50/80 hover:border-amber-400/60 hover:bg-amber-500/10'
                }`}
              >
                <span className="font-telemetry text-[10px] text-amber-300/80">[{idx + 1}] {w.caliber}</span>
                <WeaponSilhouette id={id} />
                <span className="font-display text-base font-bold tracking-wide">{w.shortName}</span>
                <span className="font-telemetry text-xs text-white/90">
                  {st.mag} / {st.reserve}
                </span>
                <span className="text-[10px] text-amber-100/55">
                  DMG {w.damage * w.pellets} · {w.fireRate.toFixed(1)} rps
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
