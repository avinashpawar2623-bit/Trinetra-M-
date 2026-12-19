import {
  CAMERA_PROXY_PATH,
  FORCE_CAMERA_PROXY,
  RTDB_PATHS,
} from '../config/constants';
import { normalizeCamera } from '../lib/normalize';
import { usePiConnection } from './usePiConnection';
import { useRtdbValue } from './useRtdbValue';

function isMixedContentBlocked(url) {
  if (!url || typeof window === 'undefined') return false;
  return window.location.protocol === 'https:' && /^http:\/\//i.test(url);
}

/**
 * Resolve the MJPEG stream URL. Priority:
 *   1. FORCE_CAMERA_PROXY → backend proxy (only if CAMERA_PROXY_PATH is configured)
 *   2. Active Pi connection switcher URL (PUBLIC / LAN / TS / Custom)
 *   3. /rover/camera/streamUrl in RTDB
 *   4. VITE_CAMERA_STREAM_URL env var
 *   5. Backend proxy (when VITE_API_BASE_URL is configured or in dev)
 */
export function useCameraConfig() {
  const { streamUrl: piStreamUrl, presetId, source: connSource } = usePiConnection();
  const { data, loading } = useRtdbValue(RTDB_PATHS.camera, normalizeCamera);

  let streamUrl = null;
  let source = 'none';

  const envUrl = import.meta.env.VITE_CAMERA_STREAM_URL;
  const rtdbUrl = !loading ? data?.streamUrl : null;

  if (FORCE_CAMERA_PROXY && CAMERA_PROXY_PATH) {
    streamUrl = CAMERA_PROXY_PATH;
    source = 'proxy';
  } else if (piStreamUrl) {
    streamUrl = piStreamUrl;
    if (presetId === 'public') {
      source = connSource === 'firestore' ? 'auto-fs' : 'public';
    } else if (presetId === 'wifi') {
      source = 'lan';
    } else if (presetId === 'tailscale') {
      source = 'tailscale';
    } else {
      source = 'custom';
    }
  } else if (rtdbUrl) {
    streamUrl = rtdbUrl;
    source = 'rtdb';
  } else if (envUrl) {
    streamUrl = envUrl;
    source = 'env';
  } else if (CAMERA_PROXY_PATH) {
    streamUrl = CAMERA_PROXY_PATH;
    source = 'proxy';
  }

  return {
    streamUrl,
    source,
    mixedContentBlocked: isMixedContentBlocked(streamUrl),
    loading: false,
    error: null,
  };
}
