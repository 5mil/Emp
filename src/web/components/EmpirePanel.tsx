import React, { useEffect } from 'react';
import { BALANCE } from '../game/balance';
import { displayDistrictName } from '../game/districts';
import { HudSnapshot, racketKindName } from '../game/simulation';

interface EmpirePanelProps {
  snap: HudSnapshot;
  onClose: () => void;
  onCollect: () => void;
  onBribe: () => void;
  onUpgradeRacket: () => void;
  onLoan: () => void;
  onPayday: () => void;
}

export const EmpirePanel: React.FC<EmpirePanelProps> = ({
  snap,
  onClose,
  onCollect,
  onBribe,
  onUpgradeRacket,
  onLoan,
  onPayday,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === '1') onCollect();
      else if (e.key === '2') onBribe();
      else if (e.key === '3') onUpgradeRacket();
      else if (e.key === '4') onLoan();
      else if (e.key === '5') onPayday();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onCollect, onBribe, onUpgradeRacket, onLoan, onPayday]);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-4">
      <div className="hud-panel-solid w-full max-w-xl rounded-sm p-5 text-amber-50 shadow-2xl">
        <div className="mb-3 flex items-center justify-between border-b border-amber-400/30 pb-2">
          <div>
            <h2 className="text-base font-bold tracking-widest text-amber-300 uppercase">
              EMPIRE — {snap.districtName}
            </h2>
            <p className="text-[11px] text-amber-100/65">
              {snap.eraName} · {snap.bossName}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="border border-amber-400/40 px-2.5 py-1 text-xs uppercase tracking-wider text-amber-200 hover:bg-amber-400/20"
          >
            Esc Close
          </button>
        </div>

        <div className="mb-4 grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-3">
          <div><span className="text-amber-300/75">Treasury</span> ${snap.treasury}</div>
          <div><span className="text-amber-300/75">Respect</span> {snap.streetRespect}</div>
          <div><span className="text-amber-300/75">Favor</span> {snap.familyFavor}</div>
          <div><span className="text-amber-300/75">Control</span> {snap.control}%</div>
          <div><span className="text-amber-300/75">Heat</span> {snap.heat}</div>
          <div><span className="text-amber-300/75">Wanted</span> {snap.wantedLevel}/5</div>
          <div><span className="text-amber-300/75">Rival</span> {snap.rivalPressure}</div>
          <div><span className="text-amber-300/75">Stash</span> ${snap.stashCash}</div>
          <div><span className="text-amber-300/75">Loan due</span> ${snap.loanDue}</div>
        </div>

        <div className="mb-3 grid gap-3 sm:grid-cols-2">
          <div className="border border-amber-400/20 bg-black/25 p-2.5">
            <div className="mb-1.5 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
              Rackets ({snap.rackets.length})
            </div>
            <div className="space-y-1 text-xs text-amber-50/90">
              {snap.rackets.map((r, i) => (
                <div key={i} className="flex justify-between">
                  <span>{racketKindName(r.kind)} @ {displayDistrictName(r.districtId)}</span>
                  <span className="text-amber-300/80">Lv{r.level} · c{r.crewAssigned}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="border border-amber-400/20 bg-black/25 p-2.5">
            <div className="mb-1.5 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
              Crew ({snap.crew.length})
            </div>
            <div className="max-h-32 space-y-1 overflow-y-auto text-xs text-amber-50/90">
              {snap.crew.map((m, i) => (
                <div key={i} className="flex justify-between">
                  <span>{m.name}</span>
                  <span className="text-amber-300/80">m{m.muscle} · {m.morale}%</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={onCollect}
            className="border border-amber-400/45 bg-amber-900/35 px-3 py-1.5 text-xs uppercase tracking-wider hover:bg-amber-800/50"
          >
            [1] Collect {snap.collectCooldown > 0 ? `(${Math.ceil(snap.collectCooldown)}s)` : ''}
          </button>
          <button
            type="button"
            onClick={onBribe}
            className="border border-amber-400/45 bg-amber-900/25 px-3 py-1.5 text-xs uppercase tracking-wider hover:bg-amber-800/40"
          >
            [2] Bribe ${BALANCE.BRIBE_COST}
          </button>
          <button
            type="button"
            onClick={onUpgradeRacket}
            className="border border-amber-400/45 bg-amber-900/25 px-3 py-1.5 text-xs uppercase tracking-wider hover:bg-amber-800/40"
          >
            [3] Upgrade R0 ${BALANCE.RACKET_UPGRADE_COST}
          </button>
          <button
            type="button"
            onClick={onLoan}
            className="border border-amber-400/45 bg-amber-900/25 px-3 py-1.5 text-xs uppercase tracking-wider hover:bg-amber-800/40"
          >
            [4] {snap.loanDue > 0 ? `Repay $${snap.loanDue}` : 'Loan $1000'}
          </button>
          <button
            type="button"
            onClick={onPayday}
            className="border border-amber-400/45 bg-amber-900/25 px-3 py-1.5 text-xs uppercase tracking-wider hover:bg-amber-800/40"
          >
            [5] Payday
          </button>
        </div>
      </div>
    </div>
  );
};
