export interface DeviceOrientation {
  alpha: number | null;
  beta: number | null;
  gamma: number | null;
  absolute: boolean;
}

export interface UserLocation {
  lat: number;
  lng: number;
  accuracy: number;
  heading: number | null;
}

export interface ARBuildingOverlay {
  buildingId: string;
  buildingName: string;
  buildingIcon: string;
  screenX: number;
  screenY: number;
  distance: number;
  bearing: number;
  status: 'open' | 'closing' | 'closed' | 'always' | 'restricted';
  statusLabel: string;
  category: string;
}

// Minimal WebXR surface — the full spec types aren't in TS's DOM lib
// yet, and this project only needs the support probe + session end.
export interface XRNavigator {
  xr?: {
    isSessionSupported: (mode: string) => Promise<boolean>;
  };
}

export interface XRSessionLike {
  end: () => Promise<unknown>;
}

export type XRMode = 'idle' | 'ar-outdoor' | 'ar-indoor' | 'vr-campus' | 'vr-building' | 'panorama-360';

export interface XRSessionState {
  mode: XRMode;
  isLoading: boolean;
  error: string | null;
  hasCamera: boolean;
  hasGPS: boolean;
  hasCompass: boolean;
  hasXR: boolean;
}
