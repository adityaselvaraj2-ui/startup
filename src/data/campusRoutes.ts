/**
 * Outdoor walkway/road networks for each campus.
 *
 * Each artery is an ordered chain of points. A point's `id` may reference a
 * building (its coordinates are resolved from `campus.buildings` at graph
 * build time) or be a junction waypoint with explicit `lat`/`lng`.
 * Buildings that sit on an artery connect directly; everything else is
 * auto-connected to the nearest segment by a short spur in `routeGraph.ts`.
 */

export interface ArteryPoint {
  /** Node id — either a building id or a junction id */
  id: string;
  /** Required for junction waypoints; ignored when id matches a building */
  lat?: number;
  lng?: number;
  /** Human label for junctions (buildings use their own names) */
  label?: string;
}

export interface Artery {
  id: string;
  name: string;
  points: ArteryPoint[];
}

const j = (id: string, lat: number, lng: number, label?: string): ArteryPoint => ({ id, lat, lng, label });
const b = (id: string): ArteryPoint => ({ id });

/* ------------------------------------------------------------------ */
/* SJCE — St. Joseph's College of Engineering                          */
/* ------------------------------------------------------------------ */
const sjceArteries: Artery[] = [
  {
    id: 'sjce-main-walkway',
    name: 'Main Walkway',
    points: [
      b('sjce-bus-bay'),
      b('sjce-exam-block'),
      b('sjce-mgr-statue'),
      b('sjce-it-block'),
      b('sjce-auditorium'),
      j('sjce-jn-south', 12.8672, 80.21602, 'South Junction'),
      b('sjce-new-hostel'),
      b('sjce-stadium'),
    ],
  },
  {
    id: 'sjce-east-walkway',
    name: 'East Walkway',
    points: [
      b('sjce-placement-block'),
      b('sjce-block7'),
      b('sjce-block9'),
      b('sjce-block10'),
      b('sjce-block11'),
      b('sjce-block12'),
      b('sjce-admin-lib'),
      b('sjce-hackathon'),
    ],
  },
  {
    id: 'sjce-west-walkway',
    name: 'West Walkway',
    points: [
      b('sjce-library'),
      j('sjce-jn-lib', 12.86935, 80.21492, 'Library Junction'),
      b('sjce-eg-drawing'),
      j('sjce-jn-eg', 12.86874, 80.21488, 'EG Junction'),
      b('sjce-mega-kitchen'),
      b('sjce-boys-mess'),
      j('sjce-jn-west', 12.8676, 80.2149, 'West Walk'),
      b('sjce-boys-old-hostel'),
      b('sjce-football-ground'),
    ],
  },
  {
    id: 'sjce-academic-cross',
    name: 'Academic Crossway',
    points: [
      b('sjce-block13'),
      b('sjce-chem-phy'),
      b('sjce-block11'),
      b('sjce-exam-block'),
      j('sjce-jn-exam', 12.87095, 80.2167, 'Exam Cross'),
      b('sjce-bus-bay'),
    ],
  },
  {
    id: 'sjce-cse-cross',
    name: 'CSE Crossway',
    points: [
      b('sjce-it-block'),
      b('sjce-cse-block'),
      b('sjce-block12'),
    ],
  },
  {
    id: 'sjce-mid-cross',
    name: 'Mid Crossway',
    points: [
      b('sjce-eg-drawing'),
      j('sjce-jn-mid', 12.86896, 80.2154, 'Mid Junction'),
      b('sjce-it-block'),
    ],
  },
  {
    id: 'sjce-lib-cross',
    name: 'Library Crossway',
    points: [
      b('sjce-mgr-statue'),
      b('sjce-library'),
    ],
  },
  {
    id: 'sjce-west-courtyard',
    name: 'Courtyard Walk',
    points: [
      b('sjce-block3'),
      b('sjce-block4'),
      b('sjce-block5'),
      j('sjce-jn-b5', 12.86928, 80.2151, 'Block 5 Junction'),
      b('sjce-xerox-shop'),
      b('sjce-mba-block'),
    ],
  },
  {
    id: 'sjce-lower-walk',
    name: 'Lower Walk',
    points: [
      b('sjce-auditorium'),
      b('sjce-outdoor-theatre'),
      b('sjce-indian-bank'),
      b('sjce-boys-mess'),
    ],
  },
  {
    id: 'sjce-entrance-road',
    name: 'Entrance Road',
    points: [
      b('sjce-bus-bay'),
      j('sjce-jn-east', 12.8710, 80.2172, 'East Gate Road'),
      b('sjce-placement-block'),
    ],
  },
  {
    id: 'sjce-courtyard-cross',
    name: 'Courtyard Crossway',
    points: [
      b('sjce-library'),
      j('sjce-jn-b5', 12.86928, 80.2151, 'Block 5 Junction'),
    ],
  },
  {
    id: 'sjce-mba-cross',
    name: 'MBA Crossway',
    points: [
      b('sjce-mba-block'),
      b('sjce-block13'),
    ],
  },
];

/* ------------------------------------------------------------------ */
/* SJIT — St. Joseph's Institute of Technology                         */
/* ------------------------------------------------------------------ */
const sjitArteries: Artery[] = [
  {
    id: 'sjit-main-walkway',
    name: 'Main Walkway',
    points: [
      b('sjit-car-parking'),
      b('sjit-temples'),
      b('sjit-class-block-1'),
      j('sjit-jn-mid', 12.8694, 80.2186, 'Central Junction'),
      b('sjit-admin-lib'),
      b('sjit-1st-year-block'),
    ],
  },
  {
    id: 'sjit-south-walkway',
    name: 'South Walkway',
    points: [
      b('sjit-aud-exam'),
      b('sjit-sports-gnd'),
      b('sjit-class-block-1'),
    ],
  },
  {
    id: 'sjit-hostel-walkway',
    name: 'Hostel Walkway',
    points: [
      b('sjit-admin-lib'),
      b('sjit-boys-hostel'),
      b('sjit-bus-bay'),
      j('sjit-jn-south', 12.86755, 80.21895, 'South Gate'),
      b('sjit-football-ground'),
      b('sjit-girls-hostel'),
      b('sjit-aud-exam'),
    ],
  },
  {
    id: 'sjit-lab-walkway',
    name: 'Lab Walkway',
    points: [
      b('sjit-1st-year-block'),
      b('sjit-lab-block'),
      j('sjit-jn-east', 12.8686, 80.22025, 'East Junction'),
      b('sjit-boys-hostel'),
    ],
  },
];

/* ------------------------------------------------------------------ */
/* CIT — Coimbatore Institute of Technology                            */
/* ------------------------------------------------------------------ */
const citArteries: Artery[] = [
  {
    id: 'cit-entrance-spine',
    name: 'Entrance Road',
    points: [
      b('cit-main-entrance'),
      b('cit-security'),
      b('cit-vehicle-parking'),
      b('cit-main-building'),
      b('cit-auditorium'),
      b('cit-stadium'),
      b('cit-poly-parking'),
      b('cit-polytechnic-entry'),
    ],
  },
  {
    id: 'cit-polytechnic-walk',
    name: 'Polytechnic Walkway',
    points: [
      b('cit-polytechnic-entry'),
      j('cit-jn-poly', 11.02845, 77.02835, 'Polytechnic Junction'),
      b('cit-polytechnic'),
      b('cit-workshop'),
    ],
  },
  {
    id: 'cit-academic-loop',
    name: 'Academic Loop',
    points: [
      b('cit-main-building'),
      b('cit-it-block'),
      b('cit-library'),
      b('cit-labs'),
      b('cit-mse-block'),
      b('cit-conference-hall'),
      b('cit-placement'),
      b('cit-poly-placement'),
      b('cit-placement-annex'),
      b('cit-auditorium'),
    ],
  },
  {
    id: 'cit-heritage-walk',
    name: 'Heritage Walk',
    points: [
      b('cit-it-block'),
      b('cit-civil-lab'),
      b('cit-old-buildings'),
      b('cit-main-building'),
    ],
  },
  {
    id: 'cit-south-road',
    name: 'South Road',
    points: [
      b('cit-vehicle-parking'),
      j('cit-jn-south', 11.02725, 77.02625, 'South Junction'),
      b('cit-canteen'),
      b('cit-atm-services'),
      b('cit-dispensary'),
      b('cit-girls-hostel'),
      b('cit-girls-cooking'),
      j('cit-jn-hostel', 11.02495, 77.02695, 'Hostel Junction'),
      b('cit-boys-hostel-1'),
      b('cit-boys-mess-2'),
      b('cit-boys-hostel-5'),
      b('cit-boys-hostel-3'),
      b('cit-boys-hostel-4'),
      b('cit-boys-hostel-6'),
      b('cit-boys-hostel-7'),
    ],
  },
  {
    id: 'cit-grounds-walk',
    name: 'Grounds Walkway',
    points: [
      b('cit-bakery'),
      b('cit-temple'),
      b('cit-kabaddi-ground'),
      b('cit-ball-badminton'),
      b('cit-volleyball'),
      b('cit-basketball'),
      b('cit-cricket-ground'),
      b('cit-mse-block'),
    ],
  },
  {
    id: 'cit-canteen-cross',
    name: 'Canteen Crossway',
    points: [
      b('cit-bakery'),
      b('cit-canteen'),
    ],
  },
];

/* ------------------------------------------------------------------ */
/* KPR — KPR Institute of Technology                                   */
/* ------------------------------------------------------------------ */
const kprArteries: Artery[] = [
  {
    id: 'kpr-main-road',
    name: 'Main Road',
    points: [
      b('kpr-security'),
      b('kpr-bike-parking'),
      b('kpr-cafeteria'),
      b('kpr-food-court'),
      b('kpr-stationery'),
      j('kpr-jn-main', 11.07775, 77.14135, 'Main Junction'),
      b('kpr-kalaiarangam'),
      j('kpr-jn-admin', 11.0769, 77.1422, 'Admin Junction'),
      b('kpr-admin-office'),
      b('kpr-aids-block'),
      b('kpr-rnd-block'),
      b('kpr-exam-cell'),
      b('kpr-tnp-block'),
      b('kpr-imperial-hall'),
      b('kpr-cas2'),
      b('kpr-cas1'),
      b('kpr-library'),
      j('kpr-jn-lib', 11.07605, 77.14195, 'Library Junction'),
      b('kpr-garden-cafe'),
      j('kpr-jn-east', 11.07685, 77.14295, 'East Junction'),
      b('kpr-open-theatre'),
    ],
  },
  {
    id: 'kpr-academic-block',
    name: 'Academic Block Road',
    points: [
      j('kpr-jn-east', 11.07685, 77.14295, 'East Junction'),
      b('kpr-mech-block'),
      b('kpr-civil-eee'),
      b('kpr-workshop'),
      b('kpr-struct-lab'),
      j('kpr-jn-cse', 11.0769, 77.14325, 'CSE Junction'),
      b('kpr-cse-block'),
      b('kpr-ece-block'),
      b('kpr-biomed'),
      b('kpr-sh-block'),
      b('kpr-chem-block'),
      j('kpr-jn-north', 11.07772, 77.1426, 'North Junction'),
      b('kpr-kalaiarangam'),
    ],
  },
  {
    id: 'kpr-girls-hostel-road',
    name: 'Girls Hostel Road',
    points: [
      b('kpr-cas1'),
      j('kpr-jn-girls', 11.07505, 77.14235, 'Girls Hostel Junction'),
      b('kpr-kaveri-hostel'),
      b('kpr-yamuna-hostel'),
      b('kpr-girls-mess'),
      b('kpr-ganga-hostel'),
    ],
  },
  {
    id: 'kpr-boys-hostel-road',
    name: 'Boys Hostel Road',
    points: [
      b('kpr-stationery'),
      j('kpr-jn-boys', 11.07825, 77.1415, 'Boys Hostel Junction'),
      b('kpr-celebration-zone'),
      b('kpr-multipurpose'),
      b('kpr-gym'),
      j('kpr-jn-sports', 11.07905, 77.14155, 'Sports Junction'),
      b('kpr-pandian-hostel'),
      b('kpr-cholan-hostel'),
      b('kpr-pallavan-hostel'),
      b('kpr-cheran-hostel'),
      b('kpr-bharathi-hostel'),
      b('kpr-boys-mess'),
    ],
  },
  {
    id: 'kpr-sports-road',
    name: 'Sports Road',
    points: [
      j('kpr-jn-sports', 11.07905, 77.14155, 'Sports Junction'),
      b('kpr-basketball'),
      b('kpr-tennis'),
      b('kpr-volleyball'),
      b('kpr-indoor-badminton'),
      b('kpr-cricket'),
      b('kpr-football'),
      j('kpr-jn-mess', 11.0801, 77.14255, 'Mess Junction'),
      b('kpr-boys-mess'),
    ],
  },
  {
    id: 'kpr-north-cross',
    name: 'North Crossway',
    points: [
      j('kpr-jn-north', 11.07772, 77.1426, 'North Junction'),
      b('kpr-boys-mess'),
    ],
  },
  {
    id: 'kpr-parking-cross',
    name: 'Parking Crossway',
    points: [
      b('kpr-car-parking'),
      b('kpr-food-court'),
    ],
  },
];

export const campusArteries: Record<string, Artery[]> = {
  sjce: sjceArteries,
  sjit: sjitArteries,
  cit: citArteries,
  kpr: kprArteries,
};
