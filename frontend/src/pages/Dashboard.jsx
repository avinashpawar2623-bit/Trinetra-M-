import { useState } from 'react';
import { useRoverSensors } from '../hooks/useRoverSensors';
import { useRoverStatus } from '../hooks/useRoverStatus';
import { useDetections } from '../hooks/useDetections';
import { useEventLogger } from '../hooks/useEventLogger';
import { useNow } from '../hooks/useNow';
import { usePiApi } from '../hooks/usePiApi';
import { useLinkMode } from '../hooks/useLinkMode';
import { useSensorHistory } from '../hooks/useSensorHistory';
import { useMongoMirror } from '../hooks/useMongoMirror';
import { canControlRover } from '../lib/rbac';
import { isRoverOnline } from '../lib/levels';
import LoadingState from '../components/layout/LoadingState';
import ErrorState from '../components/layout/ErrorState';
import GasFlamePanel from '../components/sensors/GasFlamePanel';
import GasArrayPanel from '../components/sensors/GasArrayPanel';
import DistancePanel from '../components/sensors/DistancePanel';
import ClimatePanel from '../components/sensors/ClimatePanel';
import WaterPumpCard from '../components/sensors/WaterPumpCard';
import HardwareTelemetryPanel from '../components/sensors/HardwareTelemetryPanel';
import PhaseOperationsPanel from '../components/sensors/PhaseOperationsPanel';
import EventLog from '../components/events/EventLog';
import SystemHealth from '../components/layout/SystemHealth';
import SensorDebugPanel from '../components/layout/SensorDebugPanel';
import Cockpit from '../components/operate/Cockpit';
import Panel from '../components/ui/Panel';

export default function Dashboard({ role }) {
  const sensors = useRoverSensors();
  const status = useRoverStatus();
  const detections = useDetections();
  const { link, diagnostics } = usePiApi();
  const linkInfo = useLinkMode();
  const now = useNow();
  const online = isRoverOnline(status.data, now, linkInfo.staleStatusMs);
  const [camera, setCamera] = useState(null);
  const showController = canControlRover(role);
  const { series, stats } = useSensorHistory(sensors.data);

  useEventLogger({ detections: detections.data, sensors: sensors.data });
  useMongoMirror(sensors.data, linkInfo.mode);

  return (
    <div className="space-y-3">
      <Cockpit onStreamStatus={setCamera} controls={showController} />

      {(status.error || sensors.error) && (
        <div className="grid gap-3 md:grid-cols-2">
          {status.error && <ErrorState title="Status feed error" message={status.error} />}
          {sensors.error && <ErrorState title="Sensor feed error" message={sensors.error} />}
        </div>
      )}

      {/* Asymmetric 12-column telemetry layout */}
      <section id="sensors" className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="space-y-3 lg:col-span-5">
          <GasFlamePanel
            sensors={sensors.data}
            online={status.loading ? null : online}
          />
          <GasArrayPanel
            sensors={sensors.data}
            gasHistory={series.gas}
          />
          <DistancePanel
            sensors={sensors.data}
            history={series}
            stats={stats}
          />
        </div>

        <div className="space-y-3 lg:col-span-7">
          {sensors.loading && !sensors.data ? (
            <Panel title="Environmental & Power Telemetry">
              <LoadingState label="Awaiting sensor telemetry…" />
            </Panel>
          ) : (
            <ClimatePanel
              sensors={sensors.data}
              history={series}
              stats={stats}
            />
          )}
          <PhaseOperationsPanel sensors={sensors.data} />
          <WaterPumpCard sensors={sensors.data} link={link} now={now} />
          <HardwareTelemetryPanel sensors={sensors.data} canControl={showController} />
        </div>
      </section>

      {/* Bottom diagnostics & event log row (7/5 split) */}
      <section className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <EventLog now={now} maxHeightClass="max-h-[20rem]" />
        </div>
        <div className="space-y-3 lg:col-span-5">
          <SystemHealth
            link={link}
            diagnostics={diagnostics}
            camera={camera}
            linkInfo={linkInfo}
          />
          <SensorDebugPanel sensors={sensors.data} diagnostics={diagnostics} />
        </div>
      </section>
    </div>
  );
}
