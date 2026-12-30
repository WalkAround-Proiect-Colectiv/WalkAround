export type LandingPhoto = {
  id: string; title: string; country: string; source: number; fx: number; fy: number;
  credit: string; license: string; licenseUrl: string; sourceUrl: string;
};

export const LANDING_PHOTOS: Record<string, LandingPhoto> = {
  hiker: {
    id: 'hiker', title: 'Ciucaș Peak', country: 'Romania', source: require('../../assets/landing/hiker.webp'), fx: 0.66, fy: 0.66,
    credit: 'David Marcu / Wikimedia Commons', license: 'CC0', licenseUrl: 'http://creativecommons.org/publicdomain/zero/1.0/deed.en',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Alone_in_the_unspoilt_wilderness_(Unsplash).jpg',
  },
  santorini: {
    id: 'santorini', title: 'Oia', country: 'Greece', source: require('../../assets/landing/santorini.webp'), fx: 0.68, fy: 0.35,
    credit: 'Giles Laurent / Wikimedia Commons', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:1000_Three_domes_of_Oia_in_Santorini_Photo_by_Giles_Laurent.jpg',
  },
  dolomites: {
    id: 'dolomites', title: 'Val di Funes', country: 'Italy', source: require('../../assets/landing/dolomites.webp'), fx: 0.6, fy: 0.55,
    credit: 'Matthias Süßen / Wikimedia Commons', license: 'CC BY-SA 4.0', licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Puez-Geisler-Odle_msu_2018_-7996.jpg',
  },
};

export const LANDING_SCENES = [
  { id: 'explore', title: 'Explore the map', text: 'Satellite, road and terrain views that stay calm.', photo: 'hiker' },
  { id: 'safe', title: 'Walk with confidence', text: 'Quiet safety, one tap away.', photo: 'santorini' },
  { id: 'plan', title: 'Plan together', text: 'Group plans and an instant chat.', photo: 'dolomites' },
] as const;
