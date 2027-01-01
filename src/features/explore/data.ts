export const treasures = [
  { id: 'terracotta', title: 'Terracotta Relief No. 4', category: 'Ceramic', distance: 180, radius: 35, image: '/artworks/terracotta.jpg', story: 'Fired from raw stoneware and unglazed so it weathers alongside the courtyard concrete.' },
  { id: 'zine', title: 'South Terrace Zine', category: 'Print', distance: 220, radius: 30, image: '/artworks/zine.jpg', story: 'A small printed field journal left along the terrace.' },
  { id: 'brass', title: 'Courtyard Brass Plaque', category: 'Metalwork', distance: 260, radius: 40, image: '/artworks/brass.jpg', story: 'An etched brass study placed near the courtyard.' },
  { id: 'basalt', title: 'East Lawn Monolith', category: 'Sculpture', distance: 310, radius: 45, image: '/artworks/basalt.jpg', story: 'A faceted stone study resting near the lawn.' },
] as const
export type Treasure = typeof treasures[number]
