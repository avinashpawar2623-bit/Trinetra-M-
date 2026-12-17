import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import Panel from '../components/ui/Panel';
import StatusTag from '../components/ui/StatusTag';

/**
 * Animated Coming Soon placeholder for the /map (Localisation) route,
 * styled to match the TRINETRA-M ground-control UI tokens and layout.
 */
export default function MapComingSoon() {
  return (
    <div className="flex min-h-[calc(100vh-9.5rem)] items-center justify-center p-2">
      <style>{`
        @keyframes tmFloat {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
        }
        @keyframes tmFadeIn {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes tmScan {
          0% { transform: translateY(-100%); opacity: 0; }
          30%, 70% { opacity: 0.45; }
          100% { transform: translateY(100%); opacity: 0; }
        }
        @keyframes tmDots {
          0%, 20% { content: ""; }
          40% { content: "."; }
          60% { content: ".."; }
          80%, 100% { content: "..."; }
        }
        .tm-coming-wrap {
          animation: tmFadeIn 450ms ease-out;
        }
        .tm-coming-float {
          animation: tmFloat 3.4s ease-in-out infinite;
        }
        .tm-coming-scan {
          animation: tmScan 3.2s linear infinite;
        }
        .tm-coming-dots::after {
          content: "";
          animation: tmDots 1.5s steps(1) infinite;
        }
        @media (prefers-reduced-motion: reduce) {
          .tm-coming-wrap,
          .tm-coming-float,
          .tm-coming-scan,
          .tm-coming-dots::after {
            animation: none !important;
          }
        }
      `}</style>

      <div className="tm-coming-wrap w-full max-w-xl">
        <Panel
          title="Localisation & 2D Map"
          crosshair
          meta={<StatusTag status="accent" label="MODULE STANDBY" />}
          bodyClassName="relative overflow-hidden p-8 sm:p-10"
        >
          {/* Subtle animated telemetry scanline */}
          <div
            className="tm-coming-scan pointer-events-none absolute inset-x-0 top-0 h-12 border-b border-[var(--accent)]/40 bg-[var(--accent)]/5"
            aria-hidden="true"
          />

          <div className="tm-coming-float relative z-10 flex flex-col items-center text-center">
            <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] text-[var(--accent)]">
              <Compass className="h-5 w-5" strokeWidth={1.5} aria-hidden="true" />
            </div>

            <h1 className="font-mono text-2xl font-semibold tracking-[0.18em] text-[var(--text)] sm:text-4xl">
              COMING SOON<span className="text-[var(--accent)]">.</span>
            </h1>

            <p className="mt-3 font-mono text-xs tracking-[0.06em] text-[var(--muted)] sm:text-sm">
              GPS &amp; local grid localisation module is calibrating
              <span className="tm-coming-dots text-[var(--accent)]" />
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              <Link
                to="/"
                className="rounded-[2px] border border-[var(--accent)] bg-[var(--panel-2)] px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--bg)]"
              >
                Return to Dashboard
              </Link>
              <Link
                to="/images"
                className="rounded-[2px] border border-[var(--line)] bg-[var(--panel-2)] px-3 py-1.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text)] hover:border-[var(--accent)]"
              >
                Open Images
              </Link>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
