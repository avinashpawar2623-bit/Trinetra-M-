import { memo } from 'react';
import { useRoverSensors } from '../../hooks/useRoverSensors';
import { useRoverStatus } from '../../hooks/useRoverStatus';
import { useDetections } from '../../hooks/useDetections';
import { useNow } from '../../hooks/useNow';
import { useLinkMode } from '../../hooks/useLinkMode';
import { isRoverOnline } from '../../lib/levels';
import MainViewPanel from '../MainViewPanel';
import RoverControlPanel from '../camera/RoverControlPanel';

/**
 * Camera/3D viewport and drive/arm controls on one screen.
 */
export default memo(function Cockpit({ onStreamStatus, controls = true }) {
  const sensors = useRoverSensors();
  const status = useRoverStatus();
  const detections = useDetections();
  const now = useNow();
  const linkInfo = useLinkMode();
  const online = isRoverOnline(status.data, now, linkInfo.staleStatusMs);

  return (
    <div className={controls ? 'cockpit-grid' : ''}>
      <div className={controls ? 'cockpit-stage' : ''}>
        <MainViewPanel
          sensors={sensors.data}
          online={online}
          lastSeen={status.data?.lastSeen ?? null}
          detections={detections}
          now={now}
          onStreamStatus={onStreamStatus}
          linkInfo={linkInfo}
        />
      </div>
      {controls && <RoverControlPanel />}
    </div>
  );
});
