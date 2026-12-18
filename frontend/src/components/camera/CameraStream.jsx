import { memo, useEffect, useRef } from 'react';
import { getPiStreamUrl } from '../../lib/piConnection';

export const STREAM_URL = getPiStreamUrl();

/**
 * Single-connection native MJPEG <img>.
 *
 * Guarantees at most ONE /stream request is open at a time:
 *  - Defers assigning `img.src` briefly so React StrictMode's immediate
 *    mount/unmount/remount cycle never opens a duplicate HTTP socket on the Pi.
 *  - On unmount, URL change, or reconnect, explicitly clears `img.src = ''`
 *    and removes the attribute so the browser immediately closes the old MJPEG
 *    TCP connection.
 */
const CameraStream = memo(function CameraStream({ url, onLoad, onError, fitMode = 'contain' }) {
  const imgRef = useRef(null);

  useEffect(() => {
    const img = imgRef.current;
    if (!img || !url) return undefined;

    // Clear any lingering previous stream before scheduling the new one.
    img.src = '';
    img.removeAttribute('src');

    let cancelled = false;
    const startTimer = setTimeout(() => {
      if (!cancelled && imgRef.current) {
        imgRef.current.src = url;
      }
    }, 40);

    return () => {
      cancelled = true;
      clearTimeout(startTimer);
      if (imgRef.current) {
        imgRef.current.src = '';
        imgRef.current.removeAttribute('src');
      }
    };
  }, [url]);

  return (
    <img
      ref={imgRef}
      alt="Live rover camera feed"
      fetchPriority="high"
      decoding="async"
      onLoad={onLoad}
      onError={onError}
      style={{
        width: '100%',
        height: '100%',
        objectFit: fitMode === 'cover' ? 'cover' : 'contain',
        objectPosition: 'center',
        display: 'block',
        background: 'var(--viewport-bg)',
      }}
      draggable={false}
    />
  );
});

export default CameraStream;
