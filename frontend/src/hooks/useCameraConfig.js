import {
  CAMERA_PROXY_PATH,
  FORCE_CAMERA_PROXY,
  PI_STREAM_URL,
  RTDB_PATHS,
} from '../config/constants';
import { normalizeCamera } from '../lib/normalize';
import { useRtdbValue } from './useRtdbValue';

function isMixedContentBlocked(url) {
  if (!url || typeof window === 'undefined') return false;
  return window.location.protocol === 'https:' && /^http:\/\//i.test(url);
}

/**
 * Resolve the MJPEG stream URL. Priority:
 *   1. FORCE_CAMERA_PROXY → backend proxy (only if CAMERA_PROXY_PATH is configured)
 *   2. /rover/camera/streamUrl in RTDB (dynamic override without redeploying)
 *   3. VITE_CAMERA_STREAM_URL env var
 *   4. PI_STREAM_URL (http://<VITE_PI_HOST>:8000/stream)
 *   5. Backend proxy (when VITE_API_BASE_URL is configured or in dev)
 */
export function useCameraConfig() {
  const { data, loading } = useRtdbValue(RTDB_PATHS.camera, normalizeCamera);

  let streamUrl = null;
  let source = 'none';

  if (FORCE_CAMERA_PROXY && CAMERA_PROXY_PATH) {
    streamUrl = CAMERA_PROXY_PATH;
    source = 'proxy';
  } else if (!loading && data?.streamUrl) {
    streamUrl = data.streamUrl;
    source = 'rtdb';
  } else if (import.meta.env.VITE_CAMERA_STREAM_URL) {
    streamUrl = import.meta.env.VITE_CAMERA_STREAM_URL;
    source = 'env';
  } else if (PI_STREAM_URL) {
    streamUrl = PI_STREAM_URL;
    source = 'pi';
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
