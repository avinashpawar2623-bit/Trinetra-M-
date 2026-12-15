import { memo } from 'react';
import { PI_STREAM_URL } from '../../config/constants';

export const STREAM_URL = PI_STREAM_URL;

/**
 * Lag-free native MJPEG <img>.
 * memo() ensures React skips re-renders when `url` and stable callbacks are unchanged.
 */
const CameraStream = memo(function CameraStream({ url, onLoad, onError }) {
  return (
    <img
      src={url}
      alt="Live rover camera feed"
      onLoad={onLoad}
      onError={onError}
      style={{
        width: '100%',
        height: '100%',
        objectFit: 'contain',
        objectPosition: 'center',
        display: 'block',
        background: 'var(--viewport-bg)',
      }}
      draggable={false}
    />
  );
});

export default CameraStream;
