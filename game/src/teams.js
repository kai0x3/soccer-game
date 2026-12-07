// teams.js — the two original clubs of the Lantern Derby, their kits,
// shirt numbers, named players and the 2-2-2 formation each side uses.
// Formation spots are fractions of the pitch for a team attacking right;
// the match mirrors them for a team attacking left.

export const FORMATION_222 = [
  { role: 'GK', x: 0.045, y: 0.5 },
  { role: 'DF', x: 0.24, y: 0.29 },
  { role: 'DF', x: 0.24, y: 0.71 },
  { role: 'MF', x: 0.46, y: 0.34 },
  { role: 'MF', x: 0.46, y: 0.66 },
  { role: 'FW', x: 0.68, y: 0.38 },
  { role: 'FW', x: 0.68, y: 0.62 },
];

export const TEAMS = [
  {
    id: 'rovers',
    name: 'Lantern Rovers',
    short: 'LAN',
    kit: '#12b5a5',
    kitTrim: '#ffffff',
    shorts: '#ffffff',
    socks: '#12b5a5',
    keeperKit: '#ffd257',
    players: [
      { number: 1, name: 'Okafor', pace: 0.8, shot: 0.3, pass: 0.6, tackle: 0.7 },
      { number: 4, name: 'Brandt', pace: 0.82, shot: 0.35, pass: 0.66, tackle: 0.9 },
      { number: 5, name: 'Ibarra', pace: 0.85, shot: 0.4, pass: 0.7, tackle: 0.88 },
      { number: 8, name: 'Kowalski', pace: 0.9, shot: 0.62, pass: 0.9, tackle: 0.6 },
      { number: 10, name: 'Marlowe', pace: 0.93, shot: 0.78, pass: 0.92, tackle: 0.45 },
      { number: 9, name: 'Ferran', pace: 0.95, shot: 0.9, pass: 0.7, tackle: 0.35 },
      { number: 11, name: 'Whitlock', pace: 0.97, shot: 0.84, pass: 0.74, tackle: 0.3 },
    ],
  },
  {
    id: 'ember',
    name: 'Ember City',
    short: 'EMB',
    kit: '#ff6f61',
    kitTrim: '#232946',
    shorts: '#232946',
    socks: '#ff6f61',
    keeperKit: '#7bd88f',
    players: [
      { number: 1, name: 'Petrov', pace: 0.8, shot: 0.3, pass: 0.58, tackle: 0.72 },
      { number: 3, name: 'Haddad', pace: 0.84, shot: 0.34, pass: 0.64, tackle: 0.91 },
      { number: 6, name: 'Rios', pace: 0.83, shot: 0.42, pass: 0.68, tackle: 0.87 },
      { number: 7, name: 'Tanaka', pace: 0.91, shot: 0.6, pass: 0.88, tackle: 0.62 },
      { number: 14, name: 'Novak', pace: 0.9, shot: 0.7, pass: 0.85, tackle: 0.5 },
      { number: 9, name: 'Barros', pace: 0.94, shot: 0.92, pass: 0.68, tackle: 0.33 },
      { number: 17, name: 'Ellery', pace: 0.96, shot: 0.82, pass: 0.72, tackle: 0.32 },
    ],
  },
];
