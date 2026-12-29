import React from 'react';
import { VEHICLE_SPECS, VehicleId, VehicleTelemetry } from '../game/vehiclePhysics';

interface TachometerProps {
  telemetry: VehicleTelemetry;
  vehicleId: VehicleId;
}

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

  return (
    <div className="hud-panel pointer-events-none flex items-center gap-3 rounded-sm px-3 py-2 text-amber-50">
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
            stroke="rgba(239,68,68,0.65)"
            strokeWidth="8"
            strokeDasharray={`${arcLen * 0.2} ${circum}`}
            strokeDashoffset={-arcLen * 0.8}
            transform={`rotate(${startDeg + 90} ${cx} ${cy})`}
          />
          {/* Active RPM arc */}
          <circle
            cx={cx}
            cy={cy}
            r={r}
            fill="none"
            stroke={rpmNorm > 0.82 ? '#ef4444' : '#38bdf8'}
            strokeWidth="8"
            strokeDasharray={`${fillLen} ${circum}`}
            strokeLinecap="round"
            transform={`rotate(${startDeg + 90} ${cx} ${cy})`}
          />
          {/* Needle */}
          <g transform={`rotate(${needleDeg} ${cx} ${cy})`}>
            <line x1={cx} y1={cy} x2={cx + 46} y2={cy} stroke="#f59e0b" strokeWidth="2.5" strokeLinecap="round" />
            <circle cx={cx} cy={cy} r="5" fill="#f59e0b" />
          </g>
        </svg>
        <div className="font-telemetry absolute inset-0 flex flex-col items-center justify-center pt-5">
          <span className="text-xl font-bold leading-none text-white">{telemetry.speedKmh}</span>
          <span className="text-[9px] tracking-widest text-amber-200/70">KM/H</span>
        </div>
      </div>

      <div className="font-telemetry flex min-w-[82px] flex-col gap-1 text-right">
        <div className="text-[10px] tracking-wider text-amber-200/70">{spec.name.split(' ').slice(0, 2).join(' ')}</div>
        <div className="flex items-baseline justify-end gap-1.5">
          <span className="text-[10px] text-amber-200/60">GEAR</span>
          <span className="text-3xl font-bold leading-none text-amber-400">{telemetry.gearLabel}</span>
        </div>
        <div className="text-[10px] text-sky-300">{telemetry.rpm} RPM</div>
        <div className="flex justify-end gap-2 pt-0.5 text-[9px] font-bold tracking-wider">
          <span className={telemetry.braking ? 'text-red-400' : 'text-white/25'}>BRK</span>
          <span className={telemetry.slipIntensity > 0.24 ? 'text-amber-400' : 'text-white/25'}>DRIFT</span>
        </div>
      </div>
    </div>
  );
};
