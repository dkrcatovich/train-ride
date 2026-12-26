// Drawings: the train car on each card, and the little shape that goes with each color
// (so the colors can be told apart without relying on color alone).
const Art = (() => {
  const COLORS = {
    red: { name: 'Red', car: 'Boxcar', fill: '#cf3a30', ink: '#fff' },
    orange: { name: 'Orange', car: 'Caboose', fill: '#ee7f2b', ink: '#2a1a0c' },
    yellow: { name: 'Yellow', car: 'Hopper', fill: '#f3ca35', ink: '#33290a' },
    green: { name: 'Green', car: 'Coach', fill: '#3f9b50', ink: '#fff' },
    blue: { name: 'Blue', car: 'Tanker', fill: '#2f76c6', ink: '#fff' },
    purple: { name: 'Purple', car: 'Circus car', fill: '#8d50b3', ink: '#fff' },
    black: { name: 'Black', car: 'Coal car', fill: '#34383f', ink: '#fff' },
    white: { name: 'White', car: 'Milk car', fill: '#fbfaf5', ink: '#2b3338' },
    any: { name: 'Any color', car: '', fill: '#a7a79c', ink: '#2b3338' },
    wild: { name: 'Engine', car: 'Any color', fill: '#23424d', ink: '#fff' },
  };

  // Shapes drawn around (0, 0), about 7 units across.
  const SHAPES = {
    red: 'M-3.2 0a3.2 3.2 0 1 0 6.4 0a3.2 3.2 0 1 0-6.4 0Z',
    orange: 'M0-3.6L3.8 3H-3.8Z',
    yellow: 'M0-4L1.1-1.3L4-1.2L1.8.6L2.5 3.4L0 1.8L-2.5 3.4L-1.8.6L-4-1.2L-1.1-1.3Z',
    green: 'M0-3.9L3.3 0L0 3.9L-3.3 0Z',
    blue: 'M-2.8-2.8H2.8V2.8H-2.8Z',
    purple: 'M-1.2-3.6H1.2V-1.2H3.6V1.2H1.2V3.6H-1.2V1.2H-3.6V-1.2H-1.2Z',
    black: 'M-3.8-1.3H3.8V1.3H-3.8Z',
    white: 'M-3.4 0a3.4 3.4 0 1 0 6.8 0a3.4 3.4 0 1 0-6.8 0ZM-1.5 0a1.5 1.5 0 1 1 3 0a1.5 1.5 0 1 1-3 0Z',
  };

  const wheels = (xs) => xs.map((x) => `<circle cx="${x}" cy="30" r="3.6" fill="#1d2226"/><circle cx="${x}" cy="30" r="1.3" fill="#c9cdc8"/>`).join('');
  const deck = '<path d="M3 26H57" stroke="#1d2226" stroke-width="2.4"/><path d="M0 26.5H4M56 26.5H60" stroke="#1d2226" stroke-width="2"/>';
  const body = (d, c) => `<path d="${d}" fill="${c}" stroke="#1d2226" stroke-width="1.4" stroke-linejoin="round"/>`;
  const thin = (d, o = 0.55) => `<path d="${d}" fill="none" stroke="#1d2226" stroke-width="1.1" opacity="${o}"/>`;

  // Each car sits in a 60 x 36 box, wheels at the bottom.
  const CARS = {
    red: (c) => body('M5 8H55V25H5Z', c) + body('M22 8H38V25H22Z', '#e8655a') + thin('M10 8V25M15 8V25M45 8V25M50 8V25M22 8L38 25M38 8L22 25'),
    orange: (c) => body('M7 10H53V25H7Z', c) + body('M22 3H38V10H22Z', '#f6a45f') + body('M12 14H19V20H12ZM41 14H48V20H41Z', '#fff3d6') + body('M25 5H35V8H25Z', '#fff3d6') + thin('M4 14V25M56 14V25M4 16H7M53 16H56', 1),
    yellow: (c) => body('M5 7H55L50 21H43L40 25H34L31 21H29L26 25H20L17 21H10Z', c) + thin('M14 7V20M22 7V21M30 7V21M38 7V21M46 7V20'),
    green: (c) => body('M4 9Q4 6 8 6H52Q56 6 56 9V25H4Z', c) + body('M9 11H15V17H9ZM18 11H24V17H18ZM27 11H33V17H27ZM36 11H42V17H36ZM45 11H51V17H45Z', '#fff3d6') + thin('M4 21H56', 0.8),
    blue: (c) => body('M11 8H49Q55 8 55 16Q55 24 49 24H11Q5 24 5 16Q5 8 11 8Z', c) + body('M26 3H34V8H26Z', '#79aee6') + thin('M17 8V24M43 8V24') + '<path d="M11 11.5H49" stroke="#fff" stroke-width="1.8" opacity=".45" stroke-linecap="round"/>',
    purple: (c) => body('M5 7H55V25H5Z', c) + body('M11 11H49V21H11Z', '#f0dff8') + thin('M16 11V21M21 11V21M26 11V21M31 11V21M36 11V21M41 11V21M45 11V21', 0.9) + body('M5 7Q10 2 15 7Q20 2 25 7Q30 2 35 7Q40 2 45 7Q50 2 55 7Z', '#f3ca35'),
    black: (c) => '<path d="M8 12Q12 5 18 8Q22 3 29 7Q36 2 41 7Q48 4 52 12Z" fill="#15181b"/>' + body('M5 11H55L53 25H7Z', c) + '<path d="M15 12V25M25 12V25M35 12V25M45 12V25" stroke="#7a828c" stroke-width="1.1"/>',
    white: (c) => body('M5 8H55V25H5Z', c) + body('M4 5H56V8H4Z', '#9fb6bd') + body('M24 10H36V25H24Z', '#dfe9e8') + thin('M30 10V25M8 12H20M8 16H20M40 12H52M40 16H52', 0.45),
    wild: () => body('M36 6H56V25H36Z', '#d9483e') + body('M40 10H51V16H40Z', '#fff3d6') + body('M9 12H37V24H9Z', '#f0b43c') + body('M34 3H58V7H34Z', '#23424d')
      + body('M12 4H18L17 12H13Z', '#34383f') + body('M23 8H30V12H23Z', '#3f9b50') + body('M9 24L2 30H12V24Z', '#2f76c6') + thin('M20 12V24M29 12V24', 0.7) + '<circle cx="10" cy="15" r="2.4" fill="#fff3d6" stroke="#1d2226"/>',
  };

  function car(kind) {
    const w = kind === 'wild' ? wheels([17, 27, 43, 52]) : wheels([12, 20, 40, 48]);
    return `<svg class="car" viewBox="0 0 60 36" aria-hidden="true">${deck}${CARS[kind](COLORS[kind].fill)}${w}</svg>`;
  }
  const shape = (kind) => (SHAPES[kind]
    ? `<svg class="shape" viewBox="-5 -5 10 10" aria-hidden="true"><path d="${SHAPES[kind]}" fill="${COLORS[kind].ink}" fill-rule="evenodd"/></svg>`
    : `<svg class="shape" viewBox="-5 -5 10 10" aria-hidden="true"><path d="${SHAPES.yellow}" fill="#f0b43c"/></svg>`);

  return { COLORS, SHAPES, car, shape };
})();
