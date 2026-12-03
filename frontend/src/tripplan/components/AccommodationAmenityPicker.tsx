import type { AccommodationAmenity } from '../api/tripPlanning';
import AccommodationMultiSelectPicker, { type AccommodationFilterOption } from './AccommodationMultiSelectPicker';

const OPTIONS: AccommodationFilterOption<AccommodationAmenity>[] = [
  { value: 'FREE_WIFI', label: 'Free Wi-Fi' },
  { value: 'FREE_BREAKFAST', label: 'Free breakfast' },
  { value: 'AIR_CONDITIONED', label: 'Air conditioning' },
  { value: 'FREE_PARKING', label: 'Free parking' },
  { value: 'PARKING', label: 'Parking' },
  { value: 'PET_FRIENDLY', label: 'Pet-friendly' },
  { value: 'WHEELCHAIR_ACCESSIBLE', label: 'Wheelchair accessible' },
  { value: 'FITNESS_CENTER', label: 'Fitness center' },
  { value: 'RESTAURANT', label: 'Restaurant' },
  { value: 'BAR', label: 'Bar' },
  { value: 'ROOM_SERVICE', label: 'Room service' },
  { value: 'POOL', label: 'Pool' },
  { value: 'INDOOR_POOL', label: 'Indoor pool' },
  { value: 'OUTDOOR_POOL', label: 'Outdoor pool' },
  { value: 'SPA', label: 'Spa' },
  { value: 'BEACH_ACCESS', label: 'Beach access' },
  { value: 'CHILD_FRIENDLY', label: 'Child-friendly' },
  { value: 'ALL_INCLUSIVE_AVAILABLE', label: 'All-inclusive available' },
  { value: 'EV_CHARGER', label: 'EV charger' },
];

export default function AccommodationAmenityPicker({ value, onChange }: {
  value: AccommodationAmenity[];
  onChange(value: AccommodationAmenity[]): void;
}) {
  return <AccommodationMultiSelectPicker label="Amenities" title="Choose amenities"
    emptyLabel="Any amenities" options={OPTIONS} value={value} onChange={onChange} />;
}
