import { Suspense, lazy, memo, useState } from 'react';
import { isDetectionFresh } from '../lib/detections';
import CameraPanel from './camera/CameraPanel';
import LoRaCameraStub from './camera/LoRaCameraStub';
import Panel from './ui/Panel';
import LoadingState from './layout/LoadingState';

const Rover3DView = lazy(() => import('./rover3d/Rover3DView'));

const STORAGE_KEY = 'trinetra.mainView';

function readSavedTab() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === '3d' || saved === 'camera' ? saved : 'camera';
  } catch {
    return 'camera';
  }
}

/**
 * Main viewport toggling between Camera (or LoRa Still Stub) and 3D Rover View.
 * In LORA mode, the live MJPEG CameraPanel is never mounted.
 */
export default memo(function MainViewPanel({
  sensors,
  online,
  lastSeen,
  detections,
  now,
  onStreamStatus,
  linkInfo,
}) {
  const [tab, setTab] = useState(readSavedTab);
  const isLora = linkInfo?.mode === 'LORA';

  function selectTab(id) {
    setTab(id);
    try {
      localStorage.setItem(STORAGE_KEY, id);
    } catch {
      // Ignore storage errors
    }
  }

  const tabs = [
    { id: 'camera', label: isLora ? 'Camera (LoRa)' : 'Camera' },
    { id: '3d', label: '3D Rover' },
  ];

  return (
    <Panel
      title="Optical / Spatial Viewport"
      meta={
        <div role="tablist" aria-label="Main view" className="inline-flex rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-0.5">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => selectTab(t.id)}
              className={`rounded-[1px] px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] ${
                tab === t.id
                  ? 'bg-[var(--panel-2)] text-[var(--accent)] border border-[var(--accent)]/50'
                  : 'border border-transparent text-[var(--muted)] hover:text-[var(--text)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      }
    >
      {tab === 'camera' ? (
        <div className="transition-opacity duration-150">
          {isLora ? (
            <LoRaCameraStub linkInfo={linkInfo} now={now} />
          ) : (
            <CameraPanel detections={detections} onStreamStatus={onStreamStatus} />
          )}
        </div>
      ) : (
        <Suspense fallback={<LoadingState label="Initializing WebGL viewport…" />}>
          <Rover3DView
            sensors={sensors}
            online={online}
            lastSeen={lastSeen}
            now={now}
            detections={detections.data}
            fresh={isDetectionFresh(detections.data, now)}
          />
        </Suspense>
      )}
    </Panel>
  );
});
