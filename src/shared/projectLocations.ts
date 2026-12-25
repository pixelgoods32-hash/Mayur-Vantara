export type ProjectMapStatus = 'live' | 'coming_soon';

export interface ProjectMapLocation {
  id: string;
  name: string;
  regionLabel: string;
  corridorNote: string;
  status: ProjectMapStatus;
  coordinates: {
    lat: number;
    lng: number;
  };
  zoomTarget: number;
  has3DModel: boolean;
  totalPlots?: number;
  summary: string;
}

/**
 * Single typed registry for the interactive Project Map.
 * Coordinates are grounded in verified regional locations along the
 * Dhandhuka–Fedra–Pipli corridor in Gujarat (approx. village/town centers).
 * Replace Coming Soon placeholders with real project details and gate pins
 * as future Mirrikh Group developments are announced.
 */
export const PROJECT_MAP_LOCATIONS: ProjectMapLocation[] = [
  {
    id: 'mayur-vantara',
    name: 'Mayur Vantara',
    regionLabel: 'Haripura, Dhandhuka · Gujarat',
    corridorNote: 'Dhandhuka–Fedra State Highway corridor',
    status: 'live',
    coordinates: { lat: 22.4112, lng: 72.0897 },
    zoomTarget: 16,
    has3DModel: true,
    totalPlots: 852,
    summary:
      '852-plot gated residential development with live availability, official area statement, and an interactive 3D master plan.',
  },
  {
    id: 'upcoming-dhandhuka',
    name: 'Dhandhuka Corridor',
    regionLabel: 'Dhandhuka · Gujarat',
    corridorNote: 'Placeholder pin · Details coming soon',
    status: 'coming_soon',
    coordinates: { lat: 22.3819, lng: 71.9866 },
    zoomTarget: 13,
    has3DModel: false,
    summary:
      'Future Mirrikh Group corridor location. Project specifications, plot counts, and layout will be published upon official launch.',
  },
  {
    id: 'upcoming-fedra',
    name: 'Fedra Corridor',
    regionLabel: 'Fedra · Gujarat',
    corridorNote: 'Placeholder pin · Details coming soon',
    status: 'coming_soon',
    coordinates: { lat: 22.4536, lng: 72.1600 },
    zoomTarget: 13,
    has3DModel: false,
    summary:
      'Upcoming regional site placeholder along the Fedra highway stretch. Register interest to receive launch updates.',
  },
  {
    id: 'upcoming-pipli',
    name: 'Pipli Gateway',
    regionLabel: 'Near Dholera Corridor · Gujarat',
    corridorNote: 'Placeholder pin · Details coming soon',
    status: 'coming_soon',
    coordinates: { lat: 22.4100, lng: 72.2350 },
    zoomTarget: 13,
    has3DModel: false,
    summary:
      'Future location placeholder near the Pipli expressway gateway. Official details will be shared once announced.',
  },
];
