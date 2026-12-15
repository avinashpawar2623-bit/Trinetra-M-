import ClimateCard from './ClimateCard';
import {
  BATTERY_THRESHOLDS,
  HUMIDITY_THRESHOLDS,
  TEMP_THRESHOLDS,
} from '../../config/constants';
import { batteryLevel, humidityLevel, temperatureLevel } from '../../lib/levels';

/** Temperature, humidity, and battery telemetry cards with 60s sparklines. */
export default function ClimatePanel({ sensors, history = {}, stats = {} }) {
  const temperature = sensors?.temperature ?? null;
  const humidity = sensors?.humidity ?? null;
  const battery = sensors?.battery ?? null;

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <ClimateCard
        title="Temperature"
        value={temperature}
        unit="°C"
        level={temperatureLevel(temperature)}
        min={0}
        max={100}
        threshold={TEMP_THRESHOLDS.warning}
        thresholdLabel={`WARN ${TEMP_THRESHOLDS.warning}°C`}
        history={history.temperature}
        stats={stats.temperature}
      />
      <ClimateCard
        title="Humidity"
        value={humidity}
        unit="%"
        level={humidityLevel(humidity)}
        decimals={0}
        min={0}
        max={100}
        threshold={HUMIDITY_THRESHOLDS.high}
        thresholdLabel={`BAND ${HUMIDITY_THRESHOLDS.low}–${HUMIDITY_THRESHOLDS.high}%`}
        history={history.humidity}
        stats={stats.humidity}
      />
      <ClimateCard
        title="Battery"
        value={battery}
        unit="%"
        level={batteryLevel(battery)}
        decimals={0}
        min={0}
        max={100}
        threshold={BATTERY_THRESHOLDS.warning}
        thresholdLabel={`LOW <=${BATTERY_THRESHOLDS.warning}%`}
        history={history.battery}
        stats={stats.battery}
      />
    </div>
  );
}
