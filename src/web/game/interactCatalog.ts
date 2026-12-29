// Port of godot/scripts/autoload/interact_catalog.gd (~40 street spots)

export interface InteractSpotSpec {
  id: string;
  prompt: string;
  pos: [number, number, number];
  color: string;
}

const rgb = (r: number, g: number, b: number): string => {
  const hex = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
};

export const INTERACT_CATALOG: InteractSpotSpec[] = [
  { id: 'fence', prompt: '[E] Fence — cool heat $200', pos: [8, 0, 18], color: rgb(0.47, 0.35, 0.16) },
  { id: 'stash', prompt: '[E] Stash $250', pos: [-6, 0, 16], color: rgb(0.24, 0.2, 0.16) },
  { id: 'doc', prompt: '[E] Doc $300', pos: [18, 0, 6], color: rgb(0.78, 0.78, 0.82) },
  { id: 'numbers', prompt: '[E] Numbers $100', pos: [-12, 0, 8], color: rgb(0.35, 0.27, 0.43) },
  { id: 'bar', prompt: '[E] Drink $50', pos: [4, 0, -8], color: rgb(0.39, 0.24, 0.16) },
  { id: 'vendor', prompt: '[E] Medkit $200', pos: [-4, 0, -12], color: rgb(0.7, 0.55, 0.24) },
  { id: 'phone', prompt: '[E] Phone tip $25', pos: [10, 0, 2], color: rgb(0.16, 0.2, 0.31) },
  { id: 'paper', prompt: '[E] Paper $5', pos: [-2, 0, 4], color: rgb(0.59, 0.39, 0.2) },
  { id: 'church', prompt: '[E] Confess', pos: [22, 0, -18], color: rgb(0.7, 0.68, 0.63) },
  { id: 'dock', prompt: '[E] Dock collect', pos: [28, 0, 22], color: rgb(0.35, 0.27, 0.2) },
  { id: 'blackjack', prompt: '[E] Gamble $100', pos: [-16, 0, -6], color: rgb(0.31, 0.16, 0.24) },
  { id: 'informant', prompt: '[E] Informant $250', pos: [14, 0, 20], color: rgb(0.27, 0.27, 0.2) },
  { id: 'warehouse', prompt: '[E] Warehouse $500', pos: [-22, 0, 18], color: rgb(0.39, 0.37, 0.33) },
  { id: 'arcade', prompt: '[E] Arcade $10', pos: [6, 0, 24], color: rgb(0.78, 0.2, 0.31) },
  { id: 'taxi', prompt: '[E] Taxi home $40', pos: [0, 0, 28], color: rgb(0.86, 0.7, 0.16) },
  { id: 'bakery', prompt: '[E] Bakery $15', pos: [-10, 0, -16], color: rgb(0.82, 0.7, 0.47) },
  { id: 'barber', prompt: '[E] Barber $20', pos: [16, 0, -6], color: rgb(0.63, 0.63, 0.67) },
  { id: 'laundry', prompt: '[E] Laundry $30', pos: [-18, 0, 4], color: rgb(0.55, 0.63, 0.7) },
  { id: 'perfume', prompt: '[E] Perfume $75', pos: [20, 0, 12], color: rgb(0.78, 0.47, 0.63) },
  { id: 'cigar', prompt: '[E] Cigar $40', pos: [-8, 0, 22], color: rgb(0.35, 0.24, 0.16) },
  { id: 'post', prompt: '[E] Mail', pos: [12, 0, -20], color: rgb(0.7, 0.2, 0.16) },
  { id: 'recruit', prompt: '[E] Recruit $600', pos: [15, 0, 22], color: rgb(0.39, 0.31, 0.24) },
  { id: 'alley', prompt: '[E] Alley deal', pos: [-14, 0, 12], color: rgb(0.2, 0.22, 0.18) },
  { id: 'hospital', prompt: '[E] Hospital $400', pos: [24, 0, 8], color: rgb(0.85, 0.85, 0.9) },
  { id: 'intimidate', prompt: '[E] Lean on the block', pos: [-20, 0, -10], color: rgb(0.4, 0.15, 0.15) },
  { id: 'lookout', prompt: '[E] Post lookout', pos: [2, 0, 14], color: rgb(0.3, 0.35, 0.2) },
  { id: 'numbers2', prompt: '[E] Policy bank $100', pos: [8, 0, -16], color: rgb(0.32, 0.22, 0.4) },
  { id: 'speak', prompt: '[E] Speakeasy back room', pos: [-24, 0, -4], color: rgb(0.28, 0.18, 0.12) },
  { id: 'garage', prompt: '[E] Garage — tune ride', pos: [26, 0, -8], color: rgb(0.25, 0.25, 0.28) },
  { id: 'pawn', prompt: '[E] Pawn $150', pos: [-26, 0, 8], color: rgb(0.45, 0.4, 0.2) },
  { id: 'bookie', prompt: '[E] Bookie $80', pos: [18, 0, 26], color: rgb(0.2, 0.35, 0.25) },
  { id: 'florist', prompt: '[E] Flowers $20', pos: [-5, 0, -22], color: rgb(0.5, 0.7, 0.4) },
  { id: 'butcher', prompt: '[E] Butcher drop', pos: [11, 0, 10], color: rgb(0.55, 0.2, 0.2) },
  { id: 'tailor', prompt: '[E] Tailor $60', pos: [-11, 0, 26], color: rgb(0.2, 0.25, 0.45) },
  { id: 'union', prompt: '[E] Union hall', pos: [30, 0, 4], color: rgb(0.35, 0.3, 0.25) },
  { id: 'newsstand2', prompt: '[E] Racing form $8', pos: [-28, 0, -14], color: rgb(0.5, 0.35, 0.15) },
  { id: 'fireescape', prompt: '[E] Climb fire escape', pos: [7, 0, -24], color: rgb(0.4, 0.4, 0.42) },
  { id: 'piers', prompt: '[E] Night pier', pos: [32, 0, 16], color: rgb(0.15, 0.2, 0.3) },
  { id: 'club', prompt: '[E] After-hours club', pos: [-30, 0, 16], color: rgb(0.45, 0.1, 0.35) },
  { id: 'safe_stash', prompt: '[E] Empty safe stash', pos: [-20, 0, -12], color: rgb(0.2, 0.4, 0.25) },
];
