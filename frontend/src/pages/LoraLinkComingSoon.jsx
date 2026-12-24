import { Link } from 'react-router-dom';
import { Radio } from 'lucide-react';
import Panel from '../components/ui/Panel';
import StatusTag from '../components/ui/StatusTag';

/**
 * Coming Soon page for the base-station LoRa link (no live dependency).
 * The dashboard never waits for or errors without base-station LoRa data.
 */
export default function LoraLinkComingSoon() {
  return (
    <div className="flex min-h-[calc(100vh-9.5rem)] items-center justify-center p-2">
      <div className="w-full max-w-2xl">
        <Panel
          title="Base-Station LoRa Link"
          crosshair
          meta={<StatusTag status="accent" label="COMING SOON" />}
          bodyClassName="p-6 sm:p-8 space-y-5"
        >
          <div className="flex flex-col items-center text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] text-[var(--accent)]">
              <Radio className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </div>
            <h1 className="font-mono text-xl font-semibold tracking-[0.1em] text-[var(--text)] sm:text-2xl">
              Base-station LoRa link: coming soon
            </h1>
            <p className="mt-2 max-w-md font-mono text-xs text-[var(--muted)]">
              Planned companion receiver using a 2nd Ra-01H (SX1276) module on ESP32 / ESP8266.
              The dashboard operates normally without base-station LoRa telemetry.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 font-mono">
            {[
              { label: 'RSSI', value: '-- dBm' },
              { label: 'SNR', value: '-- dB' },
              { label: 'Packets RX', value: '--' },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] p-3 text-center"
              >
                <span className="block text-[10px] uppercase tracking-[0.06em] text-[var(--muted)]">
                  {item.label}
                </span>
                <span className="mt-1 block text-base font-semibold tabular-nums text-[var(--text)]">
                  {item.value}
                </span>
              </div>
            ))}
          </div>

          <div className="rounded-[2px] border border-[var(--line)] bg-[var(--bg)] p-3 font-mono text-[11px] text-[var(--muted)]">
            <span className="font-semibold text-[var(--text)]">Planned hardware:</span>{' '}
            2nd Ai-Thinker Ra-01H (866 MHz, SF7, BW 125 kHz) bridged via ESP32 / ESP8266 USB-Serial.
          </div>

          <div className="flex justify-center">
            <Link
              to="/"
              className="rounded-[2px] border border-[var(--accent)] bg-[var(--panel-2)] px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--bg)]"
            >
              Return to Dashboard
            </Link>
          </div>
        </Panel>
      </div>
    </div>
  );
}
