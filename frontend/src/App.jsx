import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import AuthGate from './components/auth/AuthGate';
import Unauthorized from './components/auth/Unauthorized';
import AppShell from './components/ui/AppShell';
import LoadingState from './components/layout/LoadingState';
import Dashboard from './pages/Dashboard';
import { canControlRover } from './lib/rbac';

const ImagesPage = lazy(() => import('./pages/ImagesPage'));
const MapComingSoon = lazy(() => import('./pages/MapComingSoon'));
const EncoderComingSoon = lazy(() => import('./pages/EncoderComingSoon'));
const LoraLinkComingSoon = lazy(() => import('./pages/LoraLinkComingSoon'));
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
                <Route path="/map" element={<MapComingSoon />} />
                <Route path="/encoder" element={<EncoderComingSoon />} />
                <Route path="/lora" element={<LoraLinkComingSoon />} />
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
