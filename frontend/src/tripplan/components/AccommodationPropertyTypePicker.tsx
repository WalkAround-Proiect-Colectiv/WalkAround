import type { AccommodationPropertyType } from '../api/tripPlanning';
import AccommodationMultiSelectPicker, { type AccommodationFilterOption } from './AccommodationMultiSelectPicker';

const OPTIONS: AccommodationFilterOption<AccommodationPropertyType>[] = [
  { value: 'BEACH_HOTEL', label: 'Beach hotel' },
  { value: 'BOUTIQUE_HOTEL', label: 'Boutique hotel' },
  { value: 'HOSTEL', label: 'Hostel' },
  { value: 'INN', label: 'Inn' },
  { value: 'MOTEL', label: 'Motel' },
  { value: 'RESORT', label: 'Resort' },
  { value: 'SPA_HOTEL', label: 'Spa hotel' },
  { value: 'BED_AND_BREAKFAST', label: 'Bed and breakfast' },
  { value: 'APARTMENT_HOTEL', label: 'Apartment hotel' },
  { value: 'OTHER', label: 'Other hotel type' },
  { value: 'MINSHUKU', label: 'Minshuku' },
  { value: 'JAPANESE_BUSINESS_HOTEL', label: 'Japanese business hotel' },
  { value: 'RYOKAN', label: 'Ryokan' },
];

export default function AccommodationPropertyTypePicker({ value, onChange }: {
  value: AccommodationPropertyType[];
  onChange(value: AccommodationPropertyType[]): void;
}) {
  return <AccommodationMultiSelectPicker label="Property type" title="Choose property types"
    emptyLabel="Any hotel type" options={OPTIONS} value={value} onChange={onChange} />;
}
