import React from 'react';
import { VEHICLE_SPECS, VehicleId, VehicleTelemetry } from '../game/vehiclePhysics';

interface TachometerProps {
  telemetry: VehicleTelemetry;
  vehicleId: VehicleId;
}

const SHIFT_LEDS = 7;

export const Tachometer: React.FC<TachometerProps> = ({ telemetry, vehicleId }) => {
  const rpmNorm = Math.max(0, Math.min(1, telemetry.rpm / Math.max(1, telemetry.redlineRpm)));
  const startDeg = -215;
  const sweepDeg = 250;
  const needleDeg = startDeg + rpmNorm * sweepDeg;
  const r = 56;
  const cx = 74;
  const cy = 74;
  const circum = 2 * Math.PI * r;
  const arcLen = circum * (sweepDeg / 360);
  const fillLen = arcLen * rpmNorm;
  const spec = VEHICLE_SPECS[vehicleId];
  const nitroPct = Math.max(0, Math.min(100, Math.round(telemetry.nitro)));
  const redlining = rpmNorm > 0.84;
  const showDrift = telemetry.drifting || telemetry.driftCombo >= 80;

  return (
    <div className="pointer-events-none flex flex-col items-end gap-1.5">
      {/* Dynamic drift angle + combo badge */}
      {showDrift && (
        <div
          className={`hud-panel-solid font-telemetry flex items-center gap-2.5 rounded-sm border px-3 py-1 transition-colors ${
            telemetry.drifting
              ? 'border-amber-400/80 text-amber-300 shadow-[0_0_16px_rgba(245,158,11,0.3)]'
              : 'border-amber-200/35 text-amber-100/85'
          }`}
        >
          <span className="text-[10px] font-bold tracking-widest uppercase">Drift</span>
          <span className="text-sm font-bold text-white">+{telemetry.driftCombo}</span>
          <span className="text-[10px] text-amber-200/80">{Math.round(telemetry.driftAngleDeg)}°</span>
        </div>
      )}

      <div
        className={`hud-panel flex flex-col gap-1.5 rounded-sm border px-3 py-2 text-amber-50 transition-colors ${
          telemetry.boosting
            ? 'border-sky-400/85 shadow-[0_0_18px_rgba(56,189,248,0.35)]'
            : redlining
              ? 'border-red-400/60'
              : 'border-amber-200/20'
        }`}
      >
        {/* Shift-light LED bar */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1">
            {Array.from({ length: SHIFT_LEDS }).map((_, i) => {
              const thresh = 0.42 + (i / (SHIFT_LEDS - 1)) * 0.54;
              const lit = rpmNorm >= thresh;
              const color =
                i >= 5 ? 'bg-red-500 shadow-[0_0_6px_rgba(239,68,68,0.85)]' : i >= 3 ? 'bg-amber-400' : 'bg-sky-400';
              return (
                <span
                  key={i}
                  className={`h-1.5 w-3 rounded-[1px] transition-opacity duration-75 ${
                    lit ? `${color} opacity-100` : 'bg-white/15 opacity-60'
                  }`}
                />
              );
            })}
          </div>
          <span className="font-telemetry text-[9px] font-bold tracking-widest text-amber-200/70 uppercase">
            {telemetry.cameraMode}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <div className="relative h-[112px] w-[112px]">
            <svg viewBox="0 0 148 148" className="h-full w-full">
              {/* Background track arc */}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="8"
                strokeDasharray={`${arcLen} ${circum}`}
                strokeLinecap="round"
                transform={`rotate(${startDeg + 90} ${cx} ${cy})`}
              />
              {/* Redline segment */}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke="rgba(239,68,68,0.72)"
                strokeWidth="8"
                strokeDasharray={`${arcLen * 0.18} ${circum}`}
                strokeDashoffset={-arcLen * 0.82}
                transform={`rotate(${startDeg + 90} ${cx} ${cy})`}
              />
              {/* Active RPM arc */}
              <circle
                cx={cx}
                cy={cy}
                r={r}
                fill="none"
                stroke={telemetry.boosting ? '#38bdf8' : redlining ? '#ef4444' : '#f59e0b'}
                strokeWidth="8"
                strokeDasharray={`${fillLen} ${circum}`}
                strokeLinecap="round"
                transform={`rotate(${startDeg + 90} ${cx} ${cy})`}
              />
              {/* Needle */}
              <g transform={`rotate(${needleDeg} ${cx} ${cy})`}>
                <line
                  x1={cx}
                  y1={cy}
                  x2={cx + 46}
                  y2={cy}
                  stroke={telemetry.boosting ? '#7dd3fc' : '#f8fafc'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx={cx} cy={cy} r="5" fill={telemetry.boosting ? '#38bdf8' : '#f59e0b'} />
              </g>
            </svg>
            <div className="font-telemetry absolute inset-0 flex flex-col items-center justify-center pt-5">
              <span
                className={`text-2xl font-bold leading-none ${
                  telemetry.boosting ? 'text-sky-200' : 'text-white'
                }`}
              >
                {telemetry.speedKmh}
              </span>
              <span className="text-[9px] tracking-widest text-amber-200/70">KM/H</span>
            </div>
          </div>

          <div className="font-telemetry flex min-w-[92px] flex-col gap-1 text-right">
            <div className="truncate text-[10px] tracking-wider text-amber-200/75">
              {spec.name.split(' ').slice(0, 2).join(' ')}
            </div>
            <div className="flex items-baseline justify-end gap-1.5">
              <span className="text-[10px] text-amber-200/60">GEAR</span>
              <span
                className={`text-4xl font-bold leading-none transition-colors duration-100 ${
                  telemetry.shiftedFlash
                    ? 'text-white'
                    : telemetry.boosting
                      ? 'text-sky-300'
                      : redlining
                        ? 'text-red-400'
                        : 'text-amber-400'
                }`}
              >
                {telemetry.gearLabel}
              </span>
            </div>
            <div className="text-[10px] text-sky-300">{telemetry.rpm} RPM</div>

            {/* NOS Boost Bar */}
            <div className="mt-0.5 flex flex-col gap-0.5">
              <div className="flex items-center justify-between text-[9px] font-bold tracking-wider">
                <span className={telemetry.boosting ? 'text-sky-300' : 'text-sky-400/75'}>NOS</span>
                <span className={telemetry.boosting ? 'text-white' : 'text-amber-100/70'}>{nitroPct}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-[1px] bg-black/55">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    telemetry.boosting
                      ? 'bg-sky-300 shadow-[0_0_10px_rgba(56,189,248,0.95)]'
                      : 'bg-sky-500'
                  }`}
                  style={{ width: `${nitroPct}%` }}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-0.5 text-[9px] font-bold tracking-wider">
              <span className={telemetry.braking ? 'text-red-400' : 'text-white/25'}>BRK</span>
              <span className={telemetry.slipIntensity > 0.24 ? 'text-amber-400' : 'text-white/25'}>DRF</span>
              <span className={telemetry.boosting ? 'text-sky-300' : 'text-white/25'}>BOOST</span>
            </div>
          </div>
        </div>

        {/* Compact driving key legend */}
        <div className="font-telemetry flex items-center justify-between border-t border-white/10 pt-1 text-[9px] tracking-wider text-amber-100/55">
          <span>SPACE DRIFT</span>
          <span>SHIFT NOS</span>
          <span>C CAM</span>
        </div>
      </div>
    </div>
  );
};
