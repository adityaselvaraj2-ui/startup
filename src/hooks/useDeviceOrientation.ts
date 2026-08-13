import { useState, useEffect, useCallback } from 'react';
import type { DeviceOrientation } from '@/types/xr.types';

// iOS 13+ requires an explicit user-gesture permission prompt that the
// standard DOM types don't include.
type DeviceOrientationEventWithPermission = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<string>;
};

export function useDeviceOrientation() {
  const [orientation, setOrientation] = useState<DeviceOrientation>({
    alpha: null, beta: null, gamma: null, absolute: false,
  });
  const [hasPermission, setHasPermission] = useState(false);
  const [isSupported] = useState(() => typeof window !== 'undefined' && 'DeviceOrientationEvent' in window);

  const requestPermission = useCallback(async () => {
    const DOE = DeviceOrientationEvent as DeviceOrientationEventWithPermission;
    if (typeof DOE.requestPermission === 'function') {
      try {
        const result = await DOE.requestPermission();
        if (result === 'granted') setHasPermission(true);
        return result === 'granted';
      } catch {
        return false;
      }
    }
    setHasPermission(true);
    return true;
  }, []);

  useEffect(() => {
    if (!hasPermission) return;
    const handler = (e: DeviceOrientationEvent) => {
      setOrientation({
        alpha: e.alpha,
        beta: e.beta,
        gamma: e.gamma,
        absolute: e.absolute ?? false,
      });
    };
    window.addEventListener('deviceorientationabsolute', handler as EventListener, true);
    window.addEventListener('deviceorientation', handler, true);
    return () => {
      window.removeEventListener('deviceorientationabsolute', handler as EventListener, true);
      window.removeEventListener('deviceorientation', handler, true);
    };
  }, [hasPermission]);

  return { orientation, hasPermission, isSupported, requestPermission };
}
