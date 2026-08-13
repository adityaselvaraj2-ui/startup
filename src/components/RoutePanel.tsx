import { Navigation, X, ArrowUpDown, LocateFixed, MapPin } from 'lucide-react';
import { Campus, categoryLabels, BuildingCategory } from '@/data/campusData';
import { RoutePointRef, RouteResult, formatEta } from '@/utils/routeGraph';
import { formatDistance } from '@/utils/spatialMath';

interface RoutePanelProps {
  campus: Campus;
  origin: RoutePointRef | null;
  destination: RoutePointRef | null;
  route: RouteResult | null;
  hasLocation: boolean;
  isLocating: boolean;
  locationError: string | null;
  onOriginChange: (ref: RoutePointRef | null) => void;
  onDestinationChange: (ref: RoutePointRef | null) => void;
  onToggleLocate: () => void;
  onSwap: () => void;
  onClear: () => void;
  onClose: () => void;
}

const categories: BuildingCategory[] = ['academic', 'residential', 'facility', 'recreation'];

const selectClass =
  'w-full h-10 px-3 rounded-lg bg-depth border border-border text-foreground text-xs font-body ' +
  'focus:outline-none focus:border-primary/50 transition-all appearance-none';

function BuildingOptions({ campus }: { campus: Campus }) {
  return (
    <>
      {categories.map((cat) => {
        const buildings = campus.buildings.filter((b) => b.category === cat);
        if (buildings.length === 0) return null;
        return (
          <optgroup key={cat} label={categoryLabels[cat]}>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.icon} {b.name}
              </option>
            ))}
          </optgroup>
        );
      })}
    </>
  );
}

const RoutePanel = ({
  campus,
  origin,
  destination,
  route,
  hasLocation,
  isLocating,
  locationError,
  onOriginChange,
  onDestinationChange,
  onToggleLocate,
  onSwap,
  onClear,
  onClose,
}: RoutePanelProps) => {
  const originIsLocation = origin?.kind === 'location';
  const destBuilding = destination?.kind === 'building' ? destination.building : null;

  return (
    <div
      className="absolute bottom-4 left-4 z-[1000] w-[calc(100%-2rem)] sm:w-[360px] max-h-[60vh] flex flex-col"
      style={{ animation: 'slide-up 400ms cubic-bezier(0.16,1,0.3,1) both' }}
    >
      <div className="glass-card flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-border flex items-center gap-2">
          <Navigation className="w-3.5 h-3.5" style={{ color: campus.color }} />
          <span className="font-ui text-[10px] tracking-widest font-bold flex-1" style={{ color: campus.color }}>
            ROUTE PLANNER
          </span>
          <button
            onClick={onClear}
            title="Clear route"
            className="w-7 h-7 rounded-md flex items-center justify-center text-text-3 hover:text-foreground hover:bg-muted/60 transition-all"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onClose}
            title="Collapse"
            className="w-7 h-7 rounded-md flex items-center justify-center text-text-3 hover:text-foreground hover:bg-muted/60 transition-all"
          >
            <span className="text-[10px] font-mono">▾</span>
          </button>
        </div>

        <div className="p-4 space-y-3">
          {/* Origin */}
          <div>
            <label className="font-ui text-[9px] tracking-widest text-text-3 mb-1 block">FROM</label>
            <div className="relative">
              <select
                value={originIsLocation ? 'location' : (origin?.kind === 'building' ? origin.building.id : '')}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === 'location') {
                    onOriginChange({ kind: 'location' });
                  } else if (v) {
                    const building = campus.buildings.find((b) => b.id === v)!;
                    onOriginChange({ kind: 'building', building });
                  } else {
                    onOriginChange(null);
                  }
                }}
                className={selectClass}
              >
                <option value="">Select start…</option>
                {navigator.geolocation && (
                  <option value="location">📍 My current location</option>
                )}
                <BuildingOptions campus={campus} />
              </select>
              <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-3 pointer-events-none" />
            </div>
          </div>

          {/* Swap + locate */}
          <div className="flex items-center gap-2">
            <button
              onClick={onSwap}
              disabled={originIsLocation || !origin || !destination}
              title="Swap start and destination"
              className="flex-1 h-8 rounded-md border border-border text-text-3 hover:text-primary hover:border-primary/40 hover:bg-primary/5 transition-all flex items-center justify-center gap-1.5 disabled:opacity-30 disabled:pointer-events-none"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span className="font-ui text-[9px] tracking-wider">SWAP</span>
            </button>
            <button
              onClick={onToggleLocate}
              title={locationError ? 'Location unavailable — click to retry' : 'Show my location'}
              className={`flex-1 h-8 rounded-md border transition-all flex items-center justify-center gap-1.5 font-ui text-[9px] tracking-wider ${
                locationError && isLocating
                  ? 'border-nova/40 bg-nova/10 text-nova'
                  : isLocating
                    ? 'border-aurora-3/40 bg-aurora-3/10 text-aurora-3'
                    : 'border-border text-text-3 hover:text-foreground hover:border-primary/40'
              }`}
            >
              <LocateFixed className={`w-3.5 h-3.5 ${isLocating && hasLocation ? 'animate-pulse' : ''}`} />
              {isLocating
                ? hasLocation
                  ? 'TRACKING'
                  : locationError
                    ? 'GPS BLOCKED · RETRY'
                    : 'SEARCHING…'
                : 'MY LOCATION'}
            </button>
          </div>

          {/* Destination */}
          <div>
            <label className="font-ui text-[9px] tracking-widest text-text-3 mb-1 block">TO</label>
            <div className="relative">
              <select
                value={destBuilding?.id ?? ''}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v) {
                    const building = campus.buildings.find((b) => b.id === v)!;
                    onDestinationChange({ kind: 'building', building });
                  } else {
                    onDestinationChange(null);
                  }
                }}
                className={selectClass}
              >
                <option value="">Select destination…</option>
                <BuildingOptions campus={campus} />
              </select>
              <Navigation className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-text-3 pointer-events-none" />
            </div>
          </div>

          {/* Waiting for GPS */}
          {originIsLocation && !hasLocation && (
            <div className="text-[11px] font-body text-solar flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-solar animate-pulse" />
              {locationError ? `Location unavailable: ${locationError}` : 'Waiting for GPS fix…'}
            </div>
          )}

          {/* Route summary */}
          {route && (
            <div className="border-t border-border pt-3 space-y-3" style={{ animation: 'fade-up 350ms ease-out both' }}>
              <div className="flex items-center justify-between">
                <div className="flex items-baseline gap-2">
                  <span className="font-ui text-lg font-bold text-foreground">{formatDistance(route.distanceM)}</span>
                  <span className="font-ui text-[10px] tracking-wider text-text-3">{formatEta(route.etaMin)} WALK</span>
                </div>
                <div className="font-mono text-[9px] text-text-3 tracking-wider text-right">
                  {route.nodeIds.length - 1} segments
                </div>
              </div>

              {/* Steps */}
              <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {route.steps.map((step, i) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <span
                      className={`w-4 h-4 rounded-full flex items-center justify-center font-mono text-[8px] mt-0.5 flex-shrink-0 ${
                        i === route.steps.length - 1
                          ? 'bg-aurora-3/20 text-aurora-3'
                          : 'bg-primary/15 text-primary'
                      }`}
                    >
                      {i + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-text-1 leading-snug">{step.instruction}</div>
                      <div className="font-mono text-[9px] text-text-3">
                        {i === route.steps.length - 1 ? 'You have arrived' : formatDistance(step.distance)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Empty states */}
          {!destination && !route && (
            <p className="text-[11px] text-text-3 font-body">Pick a destination to plan your walk.</p>
          )}
          {destination && !route && !originIsLocation && (
            <p className="text-[11px] text-nova font-body">Choose a start point to compute the route.</p>
          )}
        </div>
      </div>
    </div>
  );
};

export default RoutePanel;
