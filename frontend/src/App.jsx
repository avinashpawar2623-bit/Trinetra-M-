import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AuthGate from './components/auth/AuthGate';
import Unauthorized from './components/auth/Unauthorized';
import AppShell from './components/ui/AppShell';
import LoadingState from './components/layout/LoadingState';
import Dashboard from './pages/Dashboard';
import { canControlRover } from './lib/rbac';

const ImagesPage = lazy(() => import('./pages/ImagesPage'));
const MapPage = lazy(() => import('./pages/MapPage'));
const EventsPage = lazy(() => import('./pages/EventsPage'));
const ControllerScreen = lazy(() => import('./pages/ControllerScreen'));

export default function App() {
  return (
    <BrowserRouter>
      <AuthGate>
        {({ user, role, sessionError }) => (
          <AppShell user={user} role={role} sessionError={sessionError}>
            <Suspense fallback={<LoadingState label="Loading module…" />}>
              <Routes>
                <Route path="/" element={<Dashboard role={role} />} />
                <Route path="/images" element={<ImagesPage />} />
                <Route
  path="/map"
  element={
    <div
      style={{
        position: "fixed",
        inset: 0,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        background: "linear-gradient(135deg, #0f172a, #1e1b4b, #312e81)",
        overflow: "hidden",
      }}
    >
      <style>
        {`
          @keyframes float {
            0%, 100% {
              transform: translateY(0);
            }
            50% {
              transform: translateY(-15px);
            }
          }

          @keyframes glow {
            0%, 100% {
              text-shadow: 0 0 10px #818cf8, 0 0 20px #6366f1;
            }
            50% {
              text-shadow: 0 0 25px #a5b4fc, 0 0 45px #818cf8;
            }
          }

          @keyframes fadeIn {
            from {
              opacity: 0;
              transform: translateY(30px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }

          @keyframes dots {
            0%, 20% { content: ""; }
            40% { content: "."; }
            60% { content: ".."; }
            80%, 100% { content: "..."; }
          }

          .coming-soon {
            text-align: center;
            animation: float 3s ease-in-out infinite,
                       fadeIn 1.5s ease-out;
          }

          .coming-title {
            color: white;
            font-size: clamp(35px, 7vw, 65px);
            font-weight: 800;
            letter-spacing: 4px;
            animation: glow 2s ease-in-out infinite;
          }

          .coming-subtitle {
            color: #c7d2fe;
            font-size: 18px;
            margin-top: 15px;
            letter-spacing: 2px;
          }

          .coming-dots::after {
            content: "";
            animation: dots 1.5s steps(1) infinite;
          }
        `}
      </style>

      <div className="coming-soon">
        <h1 className="coming-title">
          COMING SOON<span style={{ color: "#818cf8" }}>.</span>
        </h1>

        <p className="coming-subtitle">
          Something amazing is on its way<span className="coming-dots"></span>
        </p>
      </div>
    </div>
  }
/>
                {/* <Route path="/map" element={<MapPage />} /> */}
                <Route path="/events" element={<EventsPage />} />
                <Route
                  path="/control"
                  element={
                    canControlRover(role) ? (
                      <ControllerScreen />
                    ) : (
                      <Unauthorized />
                    )
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </AppShell>
        )}
      </AuthGate>
    </BrowserRouter>
  );
}
