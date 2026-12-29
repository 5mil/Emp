import React from 'react';
import { VEHICLE_ORDER, VEHICLE_SPECS, VehicleId } from '../game/vehiclePhysics';

interface GaragePanelProps {
  activeVehicleId: VehicleId;
  onSelect: (id: VehicleId) => void;
  onClose: () => void;
}

const Meter: React.FC<{ label: string; value: number; accent?: string }> = ({
  label,
  value,
  accent = 'bg-amber-400',
}) => (
  <div className="flex items-center gap-2 text-[10px]">
    <span className="w-11 text-amber-200/70">{label}</span>
    <div className="h-1.5 flex-1 bg-white/10">
      <div className={`h-full ${accent}`} style={{ width: `${Math.max(10, Math.min(100, value))}%` }} />
    </div>
  </div>
);

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

export const GaragePanel: React.FC<GaragePanelProps> = ({ activeVehicleId, onSelect, onClose }) => {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4" onClick={onClose}>
      <div
        className="hud-panel-solid w-full max-w-2xl rounded-sm p-5 text-amber-50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between border-b border-amber-400/30 pb-2">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wider text-amber-300">Safehouse Garage</h2>
            <p className="text-[11px] text-amber-100/65">
              Tuned Sim-Cade chassis · SPACE drift assist · SHIFT Nitrous boost · C chase / low / hood cam
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-amber-400/40 px-3 py-1 text-xs text-amber-200 hover:bg-amber-400/15"
          >
            Close [G]
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {VEHICLE_ORDER.map((id) => {
            const sp = VEHICLE_SPECS[id];
            const active = activeVehicleId === id;
            const speedPct = (sp.maxSpeed / 53) * 100;
            const accelPct = (sp.peakTorqueForce / sp.mass / 14.5) * 100;
            const gripPct = (sp.cornerStiffness / 9.2) * 100;
            const driftPct = sp.driftControlAssist * 100;
            const nosPct = ((sp.nitroPowerMult - 1.0) / 1.05) * 100;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelect(id);
                  onClose();
                }}
                className={`flex flex-col gap-2 border p-3 text-left transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/15'
                    : 'border-white/15 bg-black/30 hover:border-amber-400/55'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-block h-3.5 w-3.5 rounded-full border border-white/40"
                      style={{ backgroundColor: hexToCss(sp.bodyColor) }}
                    />
                    <span className="font-display text-lg font-bold text-white">{sp.name}</span>
                  </div>
                  <span className="font-telemetry text-[10px] text-amber-300">
                    {active ? 'ACTIVE' : `${sp.gearRatios.length}-SPD`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-amber-100/65">
                  <span>{sp.tagline}</span>
                  <span className="font-telemetry text-[10px] text-amber-200/75">
                    {Math.round(sp.maxSpeed * 3.6)} km/h · {sp.mass} kg
                  </span>
                </div>
                <div className="space-y-1 pt-1">
                  <Meter label="Top" value={speedPct} />
                  <Meter label="Accel" value={accelPct} />
                  <Meter label="Grip" value={gripPct} />
                  <Meter label="Drift" value={driftPct} accent="bg-orange-400" />
                  <Meter label="NOS" value={nosPct} accent="bg-sky-400" />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
