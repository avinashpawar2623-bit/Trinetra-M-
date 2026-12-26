import { useState } from 'react';
import { Radio, Plug, Unplug, Camera, OctagonAlert } from 'lucide-react';
import { useLoraSerial } from '../hooks/useLoraSerial';
import { useNow } from '../hooks/useNow';
import { formatAge } from '../lib/levels';
import Panel from '../components/ui/Panel';
import StatusTag from '../components/ui/StatusTag';
import Readout from '../components/ui/Readout';

const QUICK_COMMANDS = [
  { cmd: 'STOP', label: 'STOP', danger: true },
  { cmd: 'RETURN_HOME', label: 'RETURN HOME' },
  { cmd: 'MODE,0', label: 'Mode 0: Off' },
  { cmd: 'MODE,4', label: 'Mode 4: Semi-Auto' },
  { cmd: 'MODE,5', label: 'Mode 5: Full Auto' },
];

export default function LoraLinkComingSoon() {
  const {
    supported,
    connected,
    connecting,
    error,
    rssi,
    snr,
    lastRxAt,
    lastCycleId,
    packetCount,
    packetCounts,
    sensors,
    latestImage,
    events,
    packetLog,
    connect,
    disconnect,
    sendCommand,
  } = useLoraSerial();
  const now = useNow();
  const [lastCmd, setLastCmd] = useState(null);
  const gatewayOnline = connected && Boolean(lastRxAt) && (now - lastRxAt) < 15_000;

  async function handleCmd(cmd) {
    const ok = await sendCommand(cmd);
    if (ok) setLastCmd({ cmd, at: Date.now() });
  }

  return (
    <div className="space-y-3">
      <Panel
        title="LoRa Base Station (USB Serial · NodeMCU 115200)"
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <StatusTag
              status={gatewayOnline ? 'nominal' : 'offline'}
              label={gatewayOnline ? 'GATEWAY ONLINE' : 'GATEWAY OFFLINE'}
            />
            <StatusTag
              status={connected ? 'nominal' : connecting ? 'warn' : 'offline'}
              label={connected ? 'USB CONNECTED' : connecting ? 'CONNECTING' : 'DISCONNECTED'}
            />
            {connected ? (
              <button
                type="button"
                onClick={() => disconnect()}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--danger)]/60 bg-[var(--alert-bg)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--danger)] hover:opacity-90"
              >
                <Unplug className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Disconnect</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={!supported || connecting}
                onClick={() => connect()}
                className="inline-flex items-center gap-1.5 rounded-[2px] border border-[var(--accent)]/60 bg-[var(--panel-2)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--bg)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Plug className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Connect USB (NodeMCU)</span>
              </button>
            )}
          </div>
        }
      >
        {!supported && (
          <div className="mb-3 rounded-[2px] border border-[var(--warn)]/50 bg-[var(--panel-2)] px-3 py-2 font-mono text-xs text-[var(--warn)]">
            Web Serial API is not supported in this browser. Open this page in Chrome or Edge (HTTPS or localhost) to connect the NodeMCU over USB.
          </div>
        )}

        {error && (
          <div className="mb-3 rounded-[2px] border border-[var(--danger)]/50 bg-[var(--alert-bg)] px-3 py-2 font-mono text-xs text-[var(--alert-text)]">
            {error}
          </div>
        )}

        {/* Radio parameters & RF spec strip */}
        <div className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[10px]">
            <div className="uppercase text-[var(--muted)]">Frequency</div>
            <div className="font-semibold text-[var(--text)]">866 MHz (IN 865–867)</div>
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[10px]">
            <div className="uppercase text-[var(--muted)]">Spreading Factor</div>
            <div className="font-semibold text-[var(--text)]">SF7</div>
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[10px]">
            <div className="uppercase text-[var(--muted)]">Bandwidth</div>
            <div className="font-semibold text-[var(--text)]">BW 125 kHz</div>
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[10px]">
            <div className="uppercase text-[var(--muted)]">Coding Rate</div>
            <div className="font-semibold text-[var(--text)]">CR 4/5</div>
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] px-2.5 py-1.5 font-mono text-[10px]">
            <div className="uppercase text-[var(--muted)]">Sync Word</div>
            <div className="font-semibold text-[var(--text)]">0x12</div>
          </div>
        </div>

        {/* Link metrics & synchronized 4-packet priority queue counters */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
            <Readout label="RSSI" size="sm" value={rssi !== null ? Math.round(rssi) : '--'} unit="dBm" />
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
            <Readout label="SNR" size="sm" value={snr !== null ? snr.toFixed(1) : '--'} unit="dB" />
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
            <Readout
              label="Total / Cycle"
              size="sm"
              value={`${packetCount}${lastCycleId != null ? ` · #${lastCycleId}` : ''}`}
              sub={lastRxAt ? `last ${formatAge(now - lastRxAt)}` : 'no RX yet'}
            />
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
            <Readout label="1.Img / 2.Gas" size="sm" value={`${packetCounts.img} / ${packetCounts.gas}`} />
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
            <Readout label="3.Flame / 4.Dist" size="sm" value={`${packetCounts.flame} / ${packetCounts.dist}`} />
          </div>
          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
            <Readout label="Events / Stats" size="sm" value={`${packetCounts.event} / ${packetCounts.stats}`} />
          </div>
        </div>
      </Panel>

      <div className="grid gap-3 lg:grid-cols-12">
        {/* Latest LoRa JPEG Snapshot */}
        <div className="lg:col-span-6">
          <Panel
            title="Latest LoRa JPEG Snapshot"
            meta={
              latestImage ? (
                <span className="font-mono text-[10px] text-[var(--muted)]">
                  ID {latestImage.id ?? '--'} · {latestImage.bytes ?? '--'} B · {formatAge(now - latestImage.timestamp)}
                </span>
              ) : null
            }
          >
            <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-[2px] border border-[var(--line)] bg-[var(--viewport-bg)]">
              {latestImage?.dataUrl ? (
                <img
                  src={latestImage.dataUrl}
                  alt="Latest LoRa JPEG snapshot"
                  className="h-full w-full object-contain"
                />
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-[var(--muted)]">
                  <Camera className="h-6 w-6" strokeWidth={1.5} />
                  <span className="font-mono text-[11px]">NO LORA SNAPSHOT RECEIVED</span>
                </div>
              )}
            </div>
          </Panel>
        </div>

        {/* Quick Commands & Live Telemetry */}
        <div className="space-y-3 lg:col-span-6">
          <Panel
            title="LoRa Uplink Commands"
            meta={
              lastCmd ? (
                <span className="font-mono text-[10px] text-[var(--ok)]">
                  SENT: {lastCmd.cmd} ({formatAge(now - lastCmd.at)})
                </span>
              ) : null
            }
          >
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {QUICK_COMMANDS.map((item) => (
                <button
                  key={item.cmd}
                  type="button"
                  disabled={!connected}
                  onClick={() => handleCmd(item.cmd)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-[2px] border px-2.5 py-2 font-mono text-[11px] font-semibold disabled:cursor-not-allowed disabled:opacity-40 ${
                    item.danger
                      ? 'border-[var(--danger)] bg-[var(--alert-bg)] text-[var(--danger)] hover:opacity-90'
                      : 'border-[var(--line)] bg-[var(--panel-2)] text-[var(--text)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
                  }`}
                >
                  {item.danger ? <OctagonAlert className="h-3.5 w-3.5" strokeWidth={1.5} /> : <Radio className="h-3.5 w-3.5" strokeWidth={1.5} />}
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </Panel>

          <Panel title="Latest Synchronized LoRa Cycle">
            <dl className="grid grid-cols-2 gap-2 font-mono text-[11px] sm:grid-cols-3">
              <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
                <dt className="text-[9px] uppercase text-[var(--muted)]">Front / Rear</dt>
                <dd className="font-semibold text-[var(--text)]">
                  {sensors?.distanceFront != null ? `${sensors.distanceFront.toFixed(1)} cm` : '--'} / {sensors?.distanceRear != null ? `${sensors.distanceRear.toFixed(1)} cm` : '--'}
                </dd>
              </div>
              <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
                <dt className="text-[9px] uppercase text-[var(--muted)]">Temp / Hum</dt>
                <dd className="font-semibold text-[var(--text)]">
                  {sensors?.temperature != null ? `${sensors.temperature.toFixed(1)}°C` : '--'} / {sensors?.humidity != null ? `${sensors.humidity.toFixed(0)}%` : '--'}
                </dd>
              </div>
              <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
                <dt className="text-[9px] uppercase text-[var(--muted)]">MQ2 / MQ6 / MQ7 / 135</dt>
                <dd className="truncate font-semibold text-[var(--text)]">
                  {[sensors?.mq2V, sensors?.mq6V, sensors?.mq7V, sensors?.mq135V]
                    .map((v) => (v != null ? `${v.toFixed(2)}V` : '--'))
                    .join(' · ')}
                </dd>
              </div>
              <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
                <dt className="text-[9px] uppercase text-[var(--muted)]">Flame / Fire / Pump</dt>
                <dd className="font-semibold text-[var(--text)]">
                  {sensors?.flame === true ? 'ALARM' : sensors?.flame === false ? 'CLEAR' : '--'}
                  {sensors?.fireScore != null ? ` (${sensors.fireScore})` : ''} / {sensors?.pump === true ? 'ON' : sensors?.pump === false ? 'OFF' : '--'}
                </dd>
              </div>
              <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
                <dt className="text-[9px] uppercase text-[var(--muted)]">Gas / Tilt</dt>
                <dd className="font-semibold text-[var(--text)]">
                  {sensors?.gasAlert === true ? 'ALERT' : sensors?.gasAlert === false ? 'OK' : '--'} / {sensors?.tiltAlert === true ? 'TILT' : sensors?.tiltAlert === false ? 'OK' : '--'}
                </dd>
              </div>
              <div className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-2">
                <dt className="text-[9px] uppercase text-[var(--muted)]">GPS</dt>
                <dd className="truncate font-semibold text-[var(--text)]">
                  {sensors?.gpsFix ? `${sensors.gpsLat?.toFixed(4)}, ${sensors.gpsLon?.toFixed(4)}` : 'NO FIX'}
                </dd>
              </div>
            </dl>
            {events.length > 0 && (
              <div className="mt-2 max-h-28 space-y-1 overflow-y-auto border-t border-[var(--line)] pt-2 font-mono text-[10px]">
                {events.slice(0, 5).map((ev, idx) => (
                  <div key={`${ev.receivedAt}-${idx}`} className="text-[var(--muted)]">
                    [{new Date(ev.receivedAt).toLocaleTimeString()}] {JSON.stringify(ev)}
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </div>
      </div>

      {/* Live Synchronized Packet Log (v2_prio) */}
      <Panel
        title="Live Synchronized Packet Log (v2_prio)"
        meta={
          <span className="font-mono text-[10px] text-[var(--muted)]">
            {packetLog.length} recent packets · 1.img · 2.gas · 3.flame · 4.dist
          </span>
        }
      >
        {packetLog.length === 0 ? (
          <div className="py-4 text-center font-mono text-xs text-[var(--muted)]">
            No LoRa packets received yet. Connect the NodeMCU via USB (115200 baud) to stream live `v2_prio` packets. Wi-Fi mode continues working normally without it.
          </div>
        ) : (
          <div className="max-h-72 overflow-x-auto overflow-y-auto">
            <table className="w-full border-collapse font-mono text-[11px]">
              <thead>
                <tr className="border-b border-[var(--line)] text-left text-[10px] uppercase text-[var(--muted)]">
                  <th className="py-1.5 pr-3">Timestamp</th>
                  <th className="py-1.5 pr-3">Cycle</th>
                  <th className="py-1.5 pr-3">Type / Order</th>
                  <th className="py-1.5 pr-3">Payload Summary</th>
                  <th className="py-1.5 pr-3 text-right">RSSI</th>
                  <th className="py-1.5 text-right">SNR</th>
                </tr>
              </thead>
              <tbody>
                {packetLog.map((row, idx) => (
                  <tr
                    key={`${row.timestamp}-${row.type}-${idx}`}
                    className="border-b border-[var(--line)]/50 hover:bg-[var(--panel-2)]"
                  >
                    <td className="whitespace-nowrap py-1.5 pr-3 text-[var(--muted)]">
                      {new Date(row.timestamp).toLocaleTimeString()}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3 text-[var(--accent)]">
                      {row.cycleId != null ? `#${row.cycleId}` : '--'}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3 font-semibold text-[var(--text)]">
                      {row.type} (order {row.order ?? '--'})
                    </td>
                    <td className="py-1.5 pr-3 text-[var(--text)]">{row.summary}</td>
                    <td className="whitespace-nowrap py-1.5 pr-3 text-right text-[var(--muted)]">
                      {row.rssi != null ? `${Math.round(row.rssi)} dBm` : '--'}
                    </td>
                    <td className="whitespace-nowrap py-1.5 text-right text-[var(--muted)]">
                      {row.snr != null ? `${row.snr.toFixed(1)} dB` : '--'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
