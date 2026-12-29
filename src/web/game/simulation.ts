// Unified simulation engine porting game_state.gd, empire.gd, world_sim.gd,
// interact_catalog.gd activate(), and save_system.gd (localStorage F5/F9).

import { BALANCE } from './balance';
import { createAllDistricts, displayDistrictName, DistrictData, DistrictId } from './districts';
import { SATIRICAL_NEWS_LINES } from './parodyAds';

export enum RacketKind {
  SPEAKEASY = 0,
  PROTECTION = 1,
  SMUGGLING = 2,
  NUMBERS = 3,
  DOCKS = 4,
  LABOR_UNION = 5,
}

export interface Racket {
  kind: RacketKind;
  districtId: DistrictId;
  level: number;
  crewAssigned: number;
  heatOnCollect: number;
}

export interface CrewMember {
  name: string;
  muscle: number;
  morale: number;
  assignedRacket: number;
}

export interface HudSnapshot {
  eraName: string;
  bossName: string;
  districtId: DistrictId;
  districtName: string;
  day: number;
  clockHours: number;
  clockString: string;
  weatherLabel: string;
  treasury: number;
  health: number;
  calm: number;
  controlNeed: number;
  control: number;
  heat: number;
  wantedLevel: number;
  rivalPressure: number;
  stashCash: number;
  loanDue: number;
  streetRespect: number;
  familyFavor: number;
  crewCount: number;
  crew: CrewMember[];
  rackets: Racket[];
  aspirationTier: number;
  aspirationControlTarget: number;
  aspirationCashTarget: number;
  toastText: string;
  feedLines: string[];
  promptText: string;
  inVehicle: boolean;
  vehicleSpeedKmh: number;
  vehicleHealth: number;
  collectCooldown: number;
  dead: boolean;
}

const SAVE_KEY = 'empire_and_kin_save_v1';
const CREW_NAMES = ['Vito', 'Nicky', 'Paulie', 'Angelo', 'Frankie', 'Sonny', 'Rocco', 'Mikey'];

export function racketKindName(kind: RacketKind): string {
  switch (kind) {
    case RacketKind.SPEAKEASY: return 'Speakeasy';
    case RacketKind.PROTECTION: return 'Protection';
    case RacketKind.SMUGGLING: return 'Smuggling';
    case RacketKind.NUMBERS: return 'Numbers';
    case RacketKind.DOCKS: return 'Docks';
    case RacketKind.LABOR_UNION: return 'Labor union';
  }
}

export class GameSimulation {
  eraName = '1930s New York';
  bossName = 'Vinnie "The Chin"';
  treasury: number = BALANCE.STARTING_TREASURY;
  health = 100;
  calm = 70;
  controlNeed = 50;
  wantedLevel = 0;
  day = 1;
  clockHours = 17.25; // warm golden-dusk crime-drama opener
  elapsed = 0;

  aspirationTier = 1;
  aspirationControlTarget = 60;
  aspirationCashTarget = 5000;

  currentDistrictId: DistrictId = 'hells_kitchen';
  districts: Record<DistrictId, DistrictData> = createAllDistricts();

  rackets: Racket[] = [];
  crew: CrewMember[] = [];
  streetRespect = 10;
  familyFavor = 5;
  collectCooldown = 0;

  rivalPressure = 20;
  loanDue = 0;
  stashCash = 0;
  paydayDays = 0;

  private streetEventCd: number = BALANCE.STREET_EVENT_INTERVAL;
  private ambushCd: number = BALANCE.AMBUSH_CHECK_INTERVAL;
  private rivalCd: number = BALANCE.RIVAL_INTERVAL;
  private rivalSpawnCd: number = BALANCE.RIVAL_INTERVAL;
  private newsCd = 75.0;
  private healAccum = 0;

  toastText = '';
  private toastTime = 0;
  feedLines: string[] = [];
  promptText = '';
  weatherLabel = 'Overcast';
  inVehicle = false;
  vehicleSpeedKmh = 0;
  vehicleHealth = 100;
  dead = false;

  onSpawnRivalEnforcer?: () => void;
  onTaxiHome?: () => void;
  onTuneVehicle?: () => void;

  constructor() {
    this.seedStarter();
    this.pushFeed(`Welcome to ${displayDistrictName(this.currentDistrictId, this.districts)}`);
    this.pushFeed("Hell's Kitchen — watch the heat");
    this.pushFeed('40 street spots live — walk and press E');
    this.pushFeed('Safehouse marked (green pad west)');
  }

  private seedStarter(): void {
    this.crew = [
      { name: 'Vito', muscle: 2, morale: 70, assignedRacket: -1 },
      { name: 'Sal', muscle: 1, morale: 70, assignedRacket: -1 },
      { name: 'Tommy', muscle: 1, morale: 70, assignedRacket: -1 },
    ];
    this.rackets = [];
    this.addRacket(RacketKind.SPEAKEASY, 'little_italy');
    this.addRacket(RacketKind.PROTECTION, 'hells_kitchen');
    this.assignCrew(0, 1);
  }

  reset(): void {
    this.treasury = BALANCE.STARTING_TREASURY;
    this.health = 100;
    this.calm = 70;
    this.controlNeed = 50;
    this.wantedLevel = 0;
    this.day = 1;
    this.clockHours = 8.0;
    this.elapsed = 0;
    this.currentDistrictId = 'hells_kitchen';
    this.districts = createAllDistricts();
    this.streetRespect = 10;
    this.familyFavor = 5;
    this.collectCooldown = 0;
    this.rivalPressure = 20;
    this.loanDue = 0;
    this.stashCash = 0;
    this.paydayDays = 0;
    this.dead = false;
    this.feedLines = [];
    this.seedStarter();
    this.showToast('Back on the street', 2.0);
    this.pushFeed("Fresh start in Hell's Kitchen");
  }

  clockString(): string {
    const h = Math.floor(this.clockHours) % 24;
    const m = Math.floor((this.clockHours - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  currentHeat(): number {
    return this.districts[this.currentDistrictId]?.heat ?? 0;
  }

  currentControl(): number {
    return this.districts[this.currentDistrictId]?.control ?? 0;
  }

  showToast(msg: string, duration = 2.0): void {
    this.toastText = msg;
    this.toastTime = duration;
  }

  pushFeed(text: string): void {
    this.feedLines.push(text);
    if (this.feedLines.length > 6) {
      this.feedLines = this.feedLines.slice(this.feedLines.length - 6);
    }
  }

  addCash(amount: number): void {
    this.treasury = Math.max(0, Math.round(this.treasury + amount));
  }

  setWanted(level: number): void {
    const next = Math.max(0, Math.min(5, Math.round(level)));
    if (next !== this.wantedLevel) {
      if (next > 0 && this.wantedLevel === 0) {
        this.showToast('Police in pursuit!', 2.5);
        this.pushFeed('Wanted — lose the heat');
      } else if (next === 0 && this.wantedLevel > 0) {
        this.showToast('Lost the cops', 2.0);
      }
      this.wantedLevel = next;
    }
  }

  damage(amount: number): void {
    if (this.dead) return;
    this.health = Math.max(0, Math.min(100, this.health - Math.round(amount)));
    if (this.health <= 0) {
      this.dead = true;
      this.showToast('Pinched / Down — Click Respawn', 10.0);
      this.pushFeed('Down on the avenue');
    }
  }

  heal(amount: number): void {
    this.health = Math.max(0, Math.min(100, this.health + Math.round(amount)));
  }

  raiseDistrictHeat(id: DistrictId, amount: number): void {
    const d = this.districts[id];
    if (!d) return;
    d.heat = Math.max(0, Math.min(100, Math.round(d.heat + amount)));
  }

  addRacket(kind: RacketKind, districtId: DistrictId): number {
    this.rackets.push({
      kind,
      districtId,
      level: 1,
      crewAssigned: 0,
      heatOnCollect: 4,
    });
    return this.rackets.length - 1;
  }

  assignCrew(racketI: number, count: number): void {
    const r = this.rackets[racketI];
    if (!r) return;
    r.crewAssigned = Math.max(0, count);
    let left = count;
    for (const m of this.crew) {
      if (left > 0 && m.assignedRacket < 0) {
        m.assignedRacket = racketI;
        left--;
      }
    }
  }

  upgradeRacket(i: number): boolean {
    const r = this.rackets[i];
    if (!r || this.treasury < BALANCE.RACKET_UPGRADE_COST) {
      this.showToast(`Need $${BALANCE.RACKET_UPGRADE_COST}`, 1.5);
      return false;
    }
    this.addCash(-BALANCE.RACKET_UPGRADE_COST);
    r.level += 1;
    this.showToast('Racket upgraded', 2.0);
    return true;
  }

  collectAll(): number {
    if (this.collectCooldown > 0) {
      this.showToast('Collections cooling off', 1.5);
      return 0;
    }
    let total = 0;
    for (const r of this.rackets) {
      const base = BALANCE.COLLECT_BASE * r.level;
      const crewN = Math.max(1, r.crewAssigned);
      total += Math.floor((base * crewN) / 2);
      this.raiseDistrictHeat(r.districtId, r.heatOnCollect);
    }
    if (total > 0) {
      this.addCash(total);
      this.showToast(`Collected $${total}`, 2.5);
      this.collectCooldown = 20.0;
    }
    return total;
  }

  recruit(memberName: string): boolean {
    if (this.treasury < BALANCE.RECRUIT_COST || this.crew.length >= 12) return false;
    this.addCash(-BALANCE.RECRUIT_COST);
    this.crew.push({
      name: memberName,
      muscle: 1 + Math.floor(Math.random() * 3),
      morale: 70,
      assignedRacket: -1,
    });
    this.showToast(`Recruited ${memberName}`, 2.0);
    return true;
  }

  payday(): number {
    let cost = 0;
    for (const m of this.crew) cost += 80 + m.muscle * 40;
    if (cost <= 0) return 0;
    this.addCash(-cost);
    for (const m of this.crew) m.morale = Math.min(100, m.morale + 8);
    this.showToast(`Crew payday -$${cost}`, 2.5);
    this.pushFeed('Crew payday');
    return cost;
  }

  bribeCops(): boolean {
    if (this.treasury < BALANCE.BRIBE_COST || this.wantedLevel <= 0) return false;
    this.addCash(-BALANCE.BRIBE_COST);
    this.setWanted(0);
    this.showToast('Bribed cops', 2.5);
    this.pushFeed('Bribe paid');
    return true;
  }

  borrow(amount: number): boolean {
    if (this.loanDue > 0) return this.repay();
    const capped = Math.min(BALANCE.LOAN_MAX, amount);
    this.loanDue = capped + Math.floor(capped / 5);
    this.addCash(capped);
    this.showToast(`Borrowed $${capped}`, 2.0);
    return true;
  }

  repay(): boolean {
    if (this.loanDue <= 0 || this.treasury < this.loanDue) return false;
    this.addCash(-this.loanDue);
    this.loanDue = 0;
    this.showToast('Loan repaid', 2.0);
    return true;
  }

  earnStreetRespect(amount: number): void {
    this.streetRespect = Math.max(0, Math.min(100, this.streetRespect + amount));
  }

  earnFavor(amount: number): void {
    this.familyFavor = Math.max(0, Math.min(100, this.familyFavor + amount));
  }

  easeRival(amount: number): void {
    this.rivalPressure = Math.max(0, this.rivalPressure - amount);
  }

  depositStash(amount: number): boolean {
    if (this.treasury < amount) return false;
    this.addCash(-amount);
    this.stashCash += amount;
    return true;
  }

  withdrawStash(amount: number): number {
    const take = Math.min(amount, this.stashCash);
    this.stashCash -= take;
    this.addCash(take);
    return take;
  }

  dailyIncome(id: DistrictId): number {
    const d = this.districts[id];
    if (!d) return 0;
    const heatPenalty = Math.floor(d.heat / 5);
    if (d.control <= heatPenalty) return 0;
    return Math.floor((d.racketIncome * (d.control - heatPenalty)) / 100);
  }

  randomCrewName(): string {
    return CREW_NAMES[Math.floor(Math.random() * CREW_NAMES.length)];
  }

  travelTo(dest: DistrictId): void {
    this.currentDistrictId = dest;
    const name = displayDistrictName(dest, this.districts);
    this.pushFeed(`Arrived: ${name}`);
    this.showToast(name, 2.0);
  }

  step(delta: number, paused = false): void {
    if (this.toastTime > 0) {
      this.toastTime -= delta;
      if (this.toastTime <= 0) this.toastText = '';
    }
    if (paused || this.dead) return;

    this.elapsed += delta;
    if (this.collectCooldown > 0) this.collectCooldown = Math.max(0, this.collectCooldown - delta);

    // Match day cycle progression from game_state.gd
    this.clockHours += (delta * BALANCE.TIME_SCALE_DEMO) / 60.0;
    if (this.clockHours >= 24.0) {
      this.clockHours -= 24.0;
      this.day += 1;
      this.onNewDay();
    }

    // Heat decay
    if (this.wantedLevel === 0) {
      (Object.keys(this.districts) as DistrictId[]).forEach((id) => {
        const d = this.districts[id];
        if (d.heat > 0 && Math.random() < delta * 0.02) {
          d.heat -= 1;
        }
      });
    }

    // Passive healing when heat is low
    if (this.currentHeat() < BALANCE.HEAL_MAX_HEAT && this.health < 100) {
      this.healAccum += BALANCE.HEAL_PER_SEC * delta;
      if (this.healAccum >= 1.0) {
        const amt = Math.min(Math.floor(this.healAccum), 5);
        this.heal(amt);
        this.healAccum -= amt;
      }
    }

    // Street events
    this.streetEventCd -= delta;
    if (this.streetEventCd <= 0) {
      this.streetEventCd = BALANCE.STREET_EVENT_INTERVAL;
      const roll = Math.floor(Math.random() * 5);
      if (roll === 0) {
        this.raiseDistrictHeat(this.currentDistrictId, 8);
        this.showToast('HEAT SPIKE!', 2.5);
        this.pushFeed('Police heat spike');
      } else if (roll === 1) {
        this.showToast('Rival crew spotted', 2.0);
        this.pushFeed('Rival pressure');
      } else if (roll === 2) {
        this.pushFeed('Street talk: cops circling the avenue');
      } else if (roll === 3) {
        this.addCash(50);
        this.showToast('Small protection take +$50', 2.0);
      } else {
        this.pushFeed('Quiet on the block');
      }
    }

    // Wanted escalation / cooling
    const heat = this.currentHeat();
    if (heat >= 70 && this.wantedLevel < 3 && Math.random() < delta * 0.04) {
      this.setWanted(this.wantedLevel + 1);
      this.showToast('Wanted rose', 1.8);
    } else if (heat < 20 && this.wantedLevel > 0 && Math.random() < delta * 0.015) {
      this.setWanted(this.wantedLevel - 1);
    }

    // Rival pressure tick
    this.rivalCd -= delta;
    if (this.rivalCd <= 0) {
      this.rivalCd = BALANCE.RIVAL_INTERVAL;
      if (this.rivalPressure > 40 && Math.random() < 0.35) {
        this.raiseDistrictHeat(this.currentDistrictId, 5);
        this.pushFeed('Rival crew working your block');
      }
    }

    // Rival event script (rival_event.gd)
    this.rivalSpawnCd -= delta;
    if (this.rivalSpawnCd <= 0) {
      this.rivalSpawnCd = BALANCE.RIVAL_INTERVAL + (Math.random() * 12 - 4);
      const roll = Math.floor(Math.random() * 3);
      if (roll === 0) {
        this.showToast('RIVAL ENFORCER nearby', 2.5);
        this.pushFeed('Rival crew on the avenue');
        this.raiseDistrictHeat(this.currentDistrictId, 4);
        this.onSpawnRivalEnforcer?.();
      } else if (roll === 1) {
        this.showToast('Rival shakes a shop', 2.0);
        this.pushFeed('Protection contested');
        if (this.treasury > 100) this.addCash(-80);
      } else {
        this.pushFeed("Word is the Westies are moving");
      }
    }

    // Ambush check
    this.ambushCd -= delta;
    if (this.ambushCd <= 0) {
      this.ambushCd = BALANCE.AMBUSH_CHECK_INTERVAL;
      const chance = 0.08 + heat * 0.002 + this.wantedLevel * 0.04;
      if (Math.random() < chance) {
        this.damage(12 + Math.floor(Math.random() * 10));
        this.raiseDistrictHeat(this.currentDistrictId, 8);
        this.showToast('AMBUSH!', 2.5);
        this.pushFeed('Ambushed');
      }
    }

    // News ticker with satirical parody brand headlines
    this.newsCd -= delta;
    if (this.newsCd <= 0) {
      this.newsCd = 42.0;
      const lines = [
        'Paper: raids on the waterfront',
        'Paper: new captain in the 1-0',
        'Radio: keep your head down tonight',
        "Word is Dutch's boys are restless",
        ...SATIRICAL_NEWS_LINES,
      ];
      this.pushFeed(lines[Math.floor(Math.random() * lines.length)]);
    }

    // Check aspiration progression
    if (
      this.currentControl() >= this.aspirationControlTarget &&
      this.treasury >= this.aspirationCashTarget
    ) {
      this.aspirationTier += 1;
      this.aspirationControlTarget = Math.min(100, this.aspirationControlTarget + 15);
      this.aspirationCashTarget += 4000;
      this.earnStreetRespect(10);
      this.showToast(`Aspiration Tier ${this.aspirationTier}!`, 3.0);
      this.pushFeed(`Empire rose to Tier ${this.aspirationTier}`);
    }
  }

  private onNewDay(): void {
    let income = 0;
    (Object.keys(this.districts) as DistrictId[]).forEach((id) => {
      income += this.dailyIncome(id);
    });
    if (income > 0) {
      this.addCash(income);
      this.showToast(`Collections +$${income}`, 2.5);
    }
    this.pushFeed('A new day');

    this.paydayDays += 1;
    if (this.paydayDays % 7 === 0) this.payday();
    if (this.loanDue > 0) {
      this.loanDue += Math.floor(this.loanDue / 10);
      this.pushFeed(`Loan still due $${this.loanDue}`);
    }
    this.rivalPressure = Math.min(100, this.rivalPressure + 3);
    if (this.rivalPressure > 60) {
      this.raiseDistrictHeat(this.currentDistrictId, 6);
      this.pushFeed('Rival pressure — control slips');
    }
  }

  activateSpot(spotId: string): void {
    const pay = (cost: number, ok: () => void) => {
      if (this.treasury < cost) {
        this.showToast(`Need $${cost}`, 1.4);
        return;
      }
      this.addCash(-cost);
      ok();
    };
    const gamble = (ante: number, winP: number, payout: number) => {
      if (this.treasury < ante) {
        this.showToast(`Need $${ante}`, 1.4);
        return;
      }
      this.addCash(-ante);
      if (Math.random() < winP) {
        this.addCash(payout);
        this.showToast(`Hit +$${payout}`, 1.8);
      } else {
        this.showToast('Miss', 1.4);
      }
    };

    switch (spotId) {
      case 'fence':
        pay(BALANCE.FENCE_HEAT_COST, () => {
          this.raiseDistrictHeat(this.currentDistrictId, -15);
          this.showToast('Fence: heat down', 2.0);
        });
        break;
      case 'stash':
        if (this.depositStash(BALANCE.STASH_CHUNK)) {
          this.showToast('Stashed $250', 1.8);
        } else if (this.withdrawStash(BALANCE.STASH_CHUNK) > 0) {
          this.showToast('Withdrew $250', 1.8);
        } else {
          this.showToast('Stash empty / no cash', 1.5);
        }
        break;
      case 'doc':
        pay(300, () => { this.heal(40); this.showToast('Doc patched you', 2.0); });
        break;
      case 'numbers':
      case 'numbers2':
        gamble(100, 0.42, 280);
        break;
      case 'bar':
        pay(50, () => { this.calm = Math.min(100, this.calm + 8); this.showToast('Had a drink', 1.6); });
        break;
      case 'vendor':
        pay(200, () => { this.heal(25); this.showToast('Bought medkit', 1.6); });
        break;
      case 'phone':
        pay(25, () => { this.addCash(55); this.showToast('Phone tip +$55', 1.8); });
        break;
      case 'paper':
      case 'newsstand2':
        pay(spotId === 'paper' ? 5 : 8, () => {
          this.pushFeed('Read the sheet');
          this.showToast('Read the morning sheet', 1.4);
        });
        break;
      case 'church':
        this.raiseDistrictHeat(this.currentDistrictId, -8);
        if (this.wantedLevel > 0) this.setWanted(this.wantedLevel - 1);
        this.showToast('Confessed', 2.0);
        break;
      case 'dock': {
        const p = 120 + this.currentControl();
        this.addCash(p);
        this.showToast(`Dock payout $${p}`, 2.0);
        break;
      }
      case 'blackjack':
      case 'bookie':
        gamble(spotId === 'blackjack' ? 100 : 80, 0.45, 220);
        break;
      case 'informant':
        pay(250, () => { this.easeRival(18); this.showToast('Rival eased', 2.0); });
        break;
      case 'warehouse':
        if (this.depositStash(500)) this.showToast('Warehouse $500', 2.0);
        else this.showToast('Need $500 cash', 1.5);
        break;
      case 'arcade':
        pay(10, () => { this.calm = Math.min(100, this.calm + 4); this.showToast('Arcade', 1.4); });
        break;
      case 'taxi':
        pay(40, () => {
          this.onTaxiHome?.();
          this.showToast('Taxi home', 1.8);
        });
        break;
      case 'bakery':
        pay(15, () => { this.earnFavor(2); this.showToast('Cannoli run', 1.6); });
        break;
      case 'barber':
        pay(20, () => { this.raiseDistrictHeat(this.currentDistrictId, -4); this.showToast('Clean cut', 1.6); });
        break;
      case 'laundry':
        pay(30, () => { this.raiseDistrictHeat(this.currentDistrictId, -10); this.showToast('Laundry cools heat', 1.8); });
        break;
      case 'perfume':
        pay(75, () => { this.earnFavor(5); this.showToast('Gift for the family', 1.8); });
        break;
      case 'cigar':
        pay(40, () => { this.earnStreetRespect(3); this.showToast('Cigar lounge', 1.6); });
        break;
      case 'post':
        if (Math.random() < 0.3) {
          this.addCash(40);
          this.showToast('Letter with cash +$40', 1.8);
        } else {
          this.showToast('Nothing in the box', 1.4);
        }
        break;
      case 'recruit':
        if (!this.recruit(this.randomCrewName())) this.showToast("Can't recruit", 1.5);
        break;
      case 'alley':
        gamble(80, 0.5, 160);
        this.raiseDistrictHeat(this.currentDistrictId, 6);
        break;
      case 'hospital':
        pay(400, () => { this.heal(100); this.showToast('Hospital', 2.0); });
        break;
      case 'intimidate':
        if (this.crew.length < 2) {
          this.showToast('Need more muscle', 1.5);
        } else {
          this.raiseDistrictHeat(this.currentDistrictId, 10);
          const d = this.districts[this.currentDistrictId];
          d.control = Math.min(100, d.control + 6);
          this.earnStreetRespect(4);
          this.showToast('Enforcers on the street', 2.0);
        }
        break;
      case 'lookout':
        this.raiseDistrictHeat(this.currentDistrictId, -5);
        this.showToast('Lookout posted', 1.8);
        break;
      case 'speak':
        this.collectAll();
        break;
      case 'garage':
        pay(120, () => {
          this.onTuneVehicle?.();
          this.showToast('Ride tuned', 1.6);
        });
        break;
      case 'pawn':
        this.addCash(150);
        this.raiseDistrictHeat(this.currentDistrictId, 4);
        this.showToast('Pawned goods +$150', 1.8);
        break;
      case 'florist':
        pay(20, () => { this.earnFavor(1); this.showToast('Flowers', 1.4); });
        break;
      case 'butcher':
        this.addCash(70);
        this.showToast('Drop collected +$70', 1.6);
        break;
      case 'tailor':
        pay(60, () => { this.earnStreetRespect(2); this.showToast('New threads', 1.6); });
        break;
      case 'union':
        this.addRacket(RacketKind.LABOR_UNION, this.currentDistrictId);
        this.showToast('Union hall tied in', 2.0);
        break;
      case 'fireescape':
        this.raiseDistrictHeat(this.currentDistrictId, -3);
        this.showToast('Rooftop — heat eases', 1.6);
        break;
      case 'piers':
        this.pushFeed('Dark water. Quiet night.');
        this.showToast('Dark water. Quiet night.', 1.6);
        break;
      case 'club':
        pay(35, () => { this.calm = Math.min(100, this.calm + 10); this.showToast('After hours', 1.6); });
        break;
      case 'safe_stash': {
        const amt = this.withdrawStash(this.stashCash);
        this.showToast(amt > 0 ? `Emptied stash $${amt}` : 'Stash empty', 1.8);
        break;
      }
      default:
        this.showToast(spotId, 1.2);
    }
  }

  save(): boolean {
    try {
      const payload = {
        treasury: this.treasury,
        health: this.health,
        calm: this.calm,
        wantedLevel: this.wantedLevel,
        day: this.day,
        clockHours: this.clockHours,
        currentDistrictId: this.currentDistrictId,
        districts: this.districts,
        aspirationTier: this.aspirationTier,
        rackets: this.rackets,
        crew: this.crew,
        streetRespect: this.streetRespect,
        familyFavor: this.familyFavor,
        rivalPressure: this.rivalPressure,
        loanDue: this.loanDue,
        stashCash: this.stashCash,
        paydayDays: this.paydayDays,
      };
      localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
      this.showToast('Saved', BALANCE.TOAST_SAVE_SEC);
      this.pushFeed('Game saved');
      return true;
    } catch {
      this.showToast('Save failed', 2.0);
      return false;
    }
  }

  load(): boolean {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) {
        this.showToast('No save found', 1.6);
        return false;
      }
      const d = JSON.parse(raw);
      this.treasury = d.treasury ?? this.treasury;
      this.health = d.health ?? this.health;
      this.calm = d.calm ?? this.calm;
      this.wantedLevel = d.wantedLevel ?? 0;
      this.day = d.day ?? 1;
      this.clockHours = d.clockHours ?? 8.0;
      this.currentDistrictId = d.currentDistrictId ?? 'hells_kitchen';
      if (d.districts) this.districts = d.districts;
      this.aspirationTier = d.aspirationTier ?? 1;
      if (d.rackets) this.rackets = d.rackets;
      if (d.crew) this.crew = d.crew;
      this.streetRespect = d.streetRespect ?? 10;
      this.familyFavor = d.familyFavor ?? 5;
      this.rivalPressure = d.rivalPressure ?? 20;
      this.loanDue = d.loanDue ?? 0;
      this.stashCash = d.stashCash ?? 0;
      this.paydayDays = d.paydayDays ?? 0;
      this.dead = this.health <= 0;
      this.showToast('Loaded', BALANCE.TOAST_SAVE_SEC);
      this.pushFeed('Save loaded');
      return true;
    } catch {
      this.showToast('Load failed', 2.0);
      return false;
    }
  }

  snapshot(): HudSnapshot {
    return {
      eraName: this.eraName,
      bossName: this.bossName,
      districtId: this.currentDistrictId,
      districtName: displayDistrictName(this.currentDistrictId, this.districts),
      day: this.day,
      clockHours: this.clockHours,
      clockString: this.clockString(),
      weatherLabel: this.weatherLabel,
      treasury: this.treasury,
      health: this.health,
      calm: this.calm,
      controlNeed: this.controlNeed,
      control: this.currentControl(),
      heat: this.currentHeat(),
      wantedLevel: this.wantedLevel,
      rivalPressure: this.rivalPressure,
      stashCash: this.stashCash,
      loanDue: this.loanDue,
      streetRespect: this.streetRespect,
      familyFavor: this.familyFavor,
      crewCount: this.crew.length,
      crew: this.crew.map((m) => ({ ...m })),
      rackets: this.rackets.map((r) => ({ ...r })),
      aspirationTier: this.aspirationTier,
      aspirationControlTarget: this.aspirationControlTarget,
      aspirationCashTarget: this.aspirationCashTarget,
      toastText: this.toastText,
      feedLines: [...this.feedLines],
      promptText: this.promptText,
      inVehicle: this.inVehicle,
      vehicleSpeedKmh: this.vehicleSpeedKmh,
      vehicleHealth: this.vehicleHealth,
      collectCooldown: this.collectCooldown,
      dead: this.dead,
    };
  }
}
