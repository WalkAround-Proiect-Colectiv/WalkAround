export type TransitMode = 'BUS' | 'TRAM' | 'SUBWAY' | 'TRAIN';
export type TravelMode = 'walk' | 'transit';

export type TransitPoint = { lat: number; lng: number };

export type TransitLeg = {
  /** null when walking */
  mode: TransitMode | null;
  line: string | null;
  headsign: string | null;
  color: string | null;
  /** null at the start of the journey */
  fromName: string | null;
  /** null at the end of the journey */
  toName: string | null;
  departure: string;
  arrival: string;
  durationSeconds: number;
  distanceMeters: number | null;
  stopCount: number;
  operatorName: string | null;
  operatorUrl: string | null;
  geometry: string;
  geometryPrecision: number;
  realTime: boolean;
};

export type TransitJourney = {
  departure: string;
  arrival: string;
  durationSeconds: number;
  transfers: number;
  legs: TransitLeg[];
};

export type TransitRoutes = { journeys: TransitJourney[]; holidayWarning: boolean };
