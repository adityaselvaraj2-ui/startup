import { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import { Campus, Building, getBuildingStatus } from '@/data/campusData';
import {
  buildRouteGraph,
  RoutePointRef,
  RouteResult,
  routeBetweenBuildings,
  routeFromLocation,
} from '@/utils/routeGraph';
import { useGeolocation } from '@/hooks/useGeolocation';
import BuildingInfoCard from './BuildingInfoCard';
import BuildingDirectory from './BuildingDirectory';
import RoutePanel from './RoutePanel';

interface CampusMapProps {
  campus: Campus;
  onBack: () => void;
}

const CampusMap = ({ campus, onBack }: CampusMapProps) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [selectedBuilding, setSelectedBuilding] = useState<Building | null>(null);
  const [showDirectory, setShowDirectory] = useState(false);
  const markersRef = useRef<L.Marker[]>([]);

  /* ---------- Routing state ---------- */
  const graph = useMemo(() => buildRouteGraph(campus), [campus]);
  const [origin, setOrigin] = useState<RoutePointRef | null>(null);
  const [destination, setDestination] = useState<RoutePointRef | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);
  const [locateEnabled, setLocateEnabled] = useState(false);
  const { location: userLocation, error: locationError } = useGeolocation(locateEnabled);

  const route = useMemo<RouteResult | null>(() => {
    if (!origin || !destination) return null;
    if (destination.kind !== 'building') return null;
    const destId = destination.building.id;
    if (!graph.nodes.has(destId)) return null;
    if (origin.kind === 'location') {
      if (!userLocation) return null;
      return routeFromLocation(graph, userLocation.lat, userLocation.lng, destId);
    }
    const fromId = origin.building.id;
    if (fromId === destId) return null;
    if (!graph.nodes.has(fromId)) return null;
    return routeBetweenBuildings(graph, fromId, destId);
  }, [graph, origin, destination, userLocation]);

  const routeUnderlayRef = useRef<L.Polyline | null>(null);
  const routeLineRef = useRef<L.Polyline | null>(null);
  const routeStartRef = useRef<L.Marker | null>(null);
  const routeEndRef = useRef<L.Marker | null>(null);
  const fittedKeyRef = useRef<string | null>(null);
  const userMarkerRef = useRef<L.Marker | null>(null);
  const userCircleRef = useRef<L.Circle | null>(null);

  // Topology key — only re-render layers + refit bounds when this changes,
  // so live GPS updates mutate the polyline in place instead of jarring the map.
  const routeKey = route
    ? `${origin?.kind === 'building' ? origin.building.id : 'location'}|${destination?.kind === 'building' ? destination.building.id : ''}`
    : null;

  const defaultOriginBuilding = useMemo(() => {
    return (
      campus.buildings.find((b) => /entrance|gate/i.test(b.id)) ??
      campus.buildings.find((b) => /bus-bay|security/i.test(b.id)) ??
      campus.buildings[0]
    );
  }, [campus]);

  const flyToBuilding = useCallback((building: Building) => {
    setSelectedBuilding(building);
    mapInstanceRef.current?.flyTo([building.lat, building.lng], 19, { duration: 0.8 });
  }, []);

  /* ---------- Map creation ---------- */
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;

    const map = L.map(mapRef.current, {
      center: campus.center,
      zoom: campus.id === 'cit' || campus.id === 'kpr' ? 16 : 17,
      zoomControl: true,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      maxZoom: 20,
    }).addTo(map);

    mapInstanceRef.current = map;
    setMapReady(true);

    // Add markers
    campus.buildings.forEach((building) => {
      const status = getBuildingStatus(building);
      const statusColor = status.status === 'open' ? '#00FF88' : status.status === 'closing' ? '#FFB830' : '#FF4757';

      const icon = L.divIcon({
        className: 'campus-marker',
        html: `
          <div class="marker-icon" style="background: hsl(var(--depth)); border-color: ${campus.color}; box-shadow: 0 0 12px ${campus.color}40;">
            <span>${building.icon}</span>
          </div>
          <div class="pulse-ring beacon-ring" style="border-color: ${campus.color}40;"></div>
          <div class="pulse-ring beacon-ring beacon-ring-delay-1" style="border-color: ${campus.color}20;"></div>
          <div class="pulse-ring beacon-ring beacon-ring-delay-2" style="border-color: ${campus.color}10;"></div>
          <div style="position:absolute;top:-2px;right:-2px;width:10px;height:10px;border-radius:50%;background:${statusColor};z-index:10;${status.status === 'open' ? 'animation:status-breathe 2s infinite;' : ''}"></div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      });

      const marker = L.marker([building.lat, building.lng], { icon })
        .addTo(map)
        .on('click', () => flyToBuilding(building));

      marker.bindTooltip(
        `<div style="font-family:Orbitron,sans-serif;font-size:10px;font-weight:700;letter-spacing:0.1em;padding:4px 8px;">${building.name}</div>`,
        {
          direction: 'top',
          offset: [0, -24],
          className: 'custom-tooltip',
        }
      );

      markersRef.current.push(marker);
    });

    // Add tooltip styles
    const style = document.createElement('style');
    style.textContent = `
      .custom-tooltip {
        background: hsl(var(--depth)) !important;
        border: 1px solid ${campus.color}60 !important;
        border-radius: 8px !important;
        box-shadow: 0 0 20px ${campus.color}20 !important;
        color: hsl(var(--text-1)) !important;
        padding: 0 !important;
      }
      .custom-tooltip::before {
        border-top-color: ${campus.color}60 !important;
      }
    `;
    document.head.appendChild(style);

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      markersRef.current = [];
      style.remove();
      // Clear layer refs so a re-created map doesn't re-target detached layers.
      routeUnderlayRef.current = null;
      routeLineRef.current = null;
      routeStartRef.current = null;
      routeEndRef.current = null;
      fittedKeyRef.current = null;
      userMarkerRef.current = null;
      userCircleRef.current = null;
      setMapReady(false);
    };
  }, [campus, flyToBuilding]);

  /* ---------- Route rendering ---------- */
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;

    if (!route) {
      routeUnderlayRef.current?.remove();
      routeLineRef.current?.remove();
      routeStartRef.current?.remove();
      routeEndRef.current?.remove();
      routeUnderlayRef.current = null;
      routeLineRef.current = null;
      routeStartRef.current = null;
      routeEndRef.current = null;
      fittedKeyRef.current = null;
      return;
    }

    const latlngs: L.LatLngExpression[] = route.points.map((p) => [p.lat, p.lng]);

    if (fittedKeyRef.current === routeKey) {
      // Same origin/destination — mutate layers in place on GPS movement.
      routeLineRef.current?.setLatLngs(latlngs);
      routeUnderlayRef.current?.setLatLngs(latlngs);
      routeStartRef.current?.setLatLng(latlngs[0]);
      routeEndRef.current?.setLatLng(latlngs[latlngs.length - 1]);
      return;
    }

    // New route topology — (re)build layers and fit bounds once.
    routeUnderlayRef.current?.remove();
    routeLineRef.current?.remove();
    routeStartRef.current?.remove();
    routeEndRef.current?.remove();

    const underlay = L.polyline(latlngs, { color: campus.color, weight: 10, opacity: 0.14, lineCap: 'round', lineJoin: 'round' });
    const line = L.polyline(latlngs, {
      color: campus.color,
      weight: 4,
      opacity: 0.95,
      dashArray: '12 8',
      lineCap: 'round',
      lineJoin: 'round',
      className: 'route-line',
    });

    const startIcon = L.divIcon({
      className: '',
      html: `<div class="route-start-pin" style="background:${campus.color};box-shadow:0 0 14px ${campus.color}aa;"></div>`,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
    });
    const endIcon = L.divIcon({
      className: '',
      html: `<div class="route-end-pin" style="border-color:${campus.color};">🏁</div>`,
      iconSize: [28, 28],
      iconAnchor: [14, 14],
    });

    const startMarker = L.marker(latlngs[0], { icon: startIcon, zIndexOffset: 900 }).addTo(map);
    const endMarker = L.marker(latlngs[latlngs.length - 1], { icon: endIcon, zIndexOffset: 900 }).addTo(map);
    underlay.addTo(map);
    line.addTo(map);

    routeUnderlayRef.current = underlay;
    routeLineRef.current = line;
    routeStartRef.current = startMarker;
    routeEndRef.current = endMarker;
    fittedKeyRef.current = routeKey;

    map.fitBounds(line.getBounds(), { padding: [70, 70], maxZoom: 18 });
  }, [route, routeKey, campus.color, mapReady]);

  /* ---------- Live user location dot ---------- */
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !mapReady) return;

    if (!userLocation) {
      // GPS lost/denied — clear the dot instead of leaving it frozen.
      userMarkerRef.current?.remove();
      userCircleRef.current?.remove();
      userMarkerRef.current = null;
      userCircleRef.current = null;
      return;
    }

    if (!userMarkerRef.current) {
      const icon = L.divIcon({
        className: '',
        html: '<div class="user-dot"><span class="user-dot-core"></span></div>',
        iconSize: [22, 22],
        iconAnchor: [11, 11],
      });
      const marker = L.marker([userLocation.lat, userLocation.lng], { icon, zIndexOffset: 1000 }).addTo(map);
      const circle = L.circle([userLocation.lat, userLocation.lng], {
        radius: Math.max(userLocation.accuracy, 15),
        color: campus.color,
        weight: 1,
        opacity: 0.35,
        fillColor: campus.color,
        fillOpacity: 0.08,
      }).addTo(map);
      userMarkerRef.current = marker;
      userCircleRef.current = circle;
    } else {
      userMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng]);
      userCircleRef.current?.setLatLng([userLocation.lat, userLocation.lng]);
      userCircleRef.current?.setRadius(Math.max(userLocation.accuracy, 15));
    }
  }, [userLocation, campus.color, mapReady]);

  /* ---------- Handlers ---------- */
  const handleLocateToggle = useCallback(() => {
    const next = !locateEnabled;
    setLocateEnabled(next);
    if (next) {
      setOrigin((o) => o ?? { kind: 'location' });
    } else {
      setOrigin((o) => (o?.kind === 'location' ? null : o));
    }
  }, [locateEnabled]);

  const handleOriginChange = useCallback((ref: RoutePointRef | null) => {
    setOrigin(ref);
    if (ref?.kind === 'location') setLocateEnabled(true);
  }, []);

  const handleDestinationChange = useCallback((ref: RoutePointRef | null) => {
    setDestination(ref);
  }, []);

  const handleSwap = useCallback(() => {
    if (!origin || origin.kind === 'location') return;
    if (!destination || destination.kind !== 'building') return;
    setOrigin({ kind: 'building', building: destination.building });
    setDestination({ kind: 'building', building: origin.building });
  }, [origin, destination]);

  const handleClearRoute = useCallback(() => {
    setOrigin(null);
    setDestination(null);
  }, []);

  const handleRouteHere = useCallback(
    (building: Building) => {
      setDestination({ kind: 'building', building });
      setPanelOpen(true);
      setOrigin((o) => {
        if (o) return o;
        return userLocation ? { kind: 'location' } : { kind: 'building', building: defaultOriginBuilding };
      });
    },
    [userLocation, defaultOriginBuilding]
  );

  return (
    <div
      className="relative w-full h-[calc(100vh-70px)] tab-enter"
      style={{ animation: 'map-iris-open 900ms cubic-bezier(0.16,1,0.3,1) 200ms both' }}
    >
      {/* Top bar */}
      <div className="absolute top-4 left-4 right-4 z-[1000] flex items-center justify-between">
        <button
          onClick={onBack}
          className="glass-card px-4 py-2 font-ui text-xs tracking-wider text-muted-foreground hover:text-primary hover:-translate-y-0.5 active:translate-y-0 transition-all"
        >
          ← BACK
        </button>

        <div className="glass-card px-5 py-2 font-ui text-xs tracking-widest font-bold" style={{ color: campus.color }}>
          {campus.shortName} · NAVIGATE
        </div>

        <button
          onClick={() => setShowDirectory(!showDirectory)}
          className="glass-card px-4 py-2 font-ui text-xs tracking-wider text-muted-foreground hover:text-primary transition-all"
        >
          {showDirectory ? '✕ CLOSE' : '☰ DIRECTORY'}
        </button>
      </div>

      {/* Map */}
      <div ref={mapRef} className="w-full h-full" />

      {/* Locate button */}
      <button
        onClick={handleLocateToggle}
        title={locateEnabled ? 'Stop location tracking' : 'Show my location'}
        className={`absolute bottom-4 right-4 z-[1000] w-11 h-11 rounded-xl glass-card flex items-center justify-center transition-all
          hover:-translate-y-0.5 active:translate-y-0 ${locateEnabled ? 'text-aurora-3 border-aurora-3/40' : 'text-muted-foreground hover:text-primary'}`}
      >
        <span className="relative flex items-center justify-center">
          <span
            className={`absolute inline-flex h-4 w-4 rounded-full bg-aurora-3/40 ${locateEnabled && userLocation ? 'animate-ping' : ''}`}
          />
          <span className={`relative text-lg leading-none ${locateEnabled && userLocation ? 'animate-pulse' : ''}`}>📍</span>
        </span>
      </button>

      {/* Route panel / reopen pill */}
      {panelOpen ? (
        <RoutePanel
          campus={campus}
          origin={origin}
          destination={destination}
          route={route}
          hasLocation={!!userLocation}
          isLocating={locateEnabled}
          locationError={locationError}
          onOriginChange={handleOriginChange}
          onDestinationChange={handleDestinationChange}
          onToggleLocate={handleLocateToggle}
          onSwap={handleSwap}
          onClear={handleClearRoute}
          onClose={() => setPanelOpen(false)}
        />
      ) : (
        <button
          onClick={() => setPanelOpen(true)}
          className="absolute bottom-4 left-4 z-[1000] glass-card px-4 py-2.5 font-ui text-[10px] tracking-widest font-bold flex items-center gap-2 hover:-translate-y-0.5 active:translate-y-0 transition-all"
          style={{ color: campus.color }}
        >
          <span className="text-sm leading-none">🗺️</span> PLAN ROUTE
        </button>
      )}

      {/* Building Directory */}
      {showDirectory && (
        <BuildingDirectory
          campus={campus}
          onSelectBuilding={flyToBuilding}
          onClose={() => setShowDirectory(false)}
        />
      )}

      {/* Building Info Card */}
      {selectedBuilding && (
        <BuildingInfoCard
          building={selectedBuilding}
          campus={campus}
          onRouteHere={handleRouteHere}
          onClose={() => setSelectedBuilding(null)}
        />
      )}
    </div>
  );
};

export default CampusMap;
