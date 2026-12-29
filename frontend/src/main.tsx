import React from 'react';
import ReactDOM from 'react-dom/client';
import { FIELD_APP_DISPLAY_NAME } from './appIdentity';
import { sharedBidTokenFromPath } from './domain/sharedBidRoute';
import { sharedReportTokenFromPath } from './domain/sharedReportRoute';
import { organizationInvitationTokenFromPath } from './domain/organizationInvitationRoute';
import { RouteLoadBoundary } from './components/RouteLoadBoundary';
import { NetworkStatusBanner } from './components/NetworkStatusBanner';
import { ApiStatusBanner } from './components/ApiStatusBanner';
import { registerProductionServiceWorker } from './registerServiceWorker';
import { ServiceWorkerUpdateBanner } from './components/ServiceWorkerUpdateBanner';
import { InstallAppBanner } from './components/InstallAppBanner';
import { isDiagnosticsPath } from './domain/diagnosticsRoute';
import { isApplicationPath } from './domain/applicationRoute';
import { marketingPersonaFromPath } from './domain/marketingRoute';
import { isProviderEntryPath } from './domain/providerEntryRoute';
import './styles.css';

registerProductionServiceWorker();

const CustomerBidReviewPage = React.lazy(
  () => import('./components/CustomerBidReviewPage')
    .then((module) => ({ default: module.CustomerBidReviewPage })),
);
const CustomerCompletionReportPage = React.lazy(
  () => import('./components/CustomerCompletionReportPage')
    .then((module) => ({ default: module.CustomerCompletionReportPage })),
);
const AuthenticatedExperience = React.lazy(
  () => import('./auth/AuthenticatedExperience')
    .then((module) => ({ default: module.AuthenticatedExperience })),
);
const MobileDiagnosticsPage = React.lazy(
  () => import('./components/MobileDiagnosticsPage')
    .then((module) => ({ default: module.MobileDiagnosticsPage })),
);
const PublicLandingPage = React.lazy(
  () => import('./components/PublicLandingPage')
    .then((module) => ({ default: module.PublicLandingPage })),
);
const ProviderEntryPage = React.lazy(
  () => import('./components/ProviderEntryPage')
    .then((module) => ({ default: module.ProviderEntryPage })),
);

const diagnosticsRoute = isDiagnosticsPath(window.location.pathname);
const applicationRoute = isApplicationPath(window.location.pathname);
const sharedBidToken = sharedBidTokenFromPath(window.location.pathname);
const sharedReportToken = sharedReportTokenFromPath(window.location.pathname);
const organizationInvitationToken = organizationInvitationTokenFromPath(window.location.pathname);
const marketingPersona = marketingPersonaFromPath(window.location.pathname);
const providerEntryRoute = isProviderEntryPath(window.location.pathname);
const showOperationalBanners = diagnosticsRoute
  || applicationRoute
  || Boolean(sharedBidToken)
  || Boolean(sharedReportToken)
  || Boolean(organizationInvitationToken);

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {showOperationalBanners ? (
      <>
        <NetworkStatusBanner />
        <ApiStatusBanner />
        <ServiceWorkerUpdateBanner />
        {!applicationRoute && !organizationInvitationToken && <InstallAppBanner />}
      </>
    ) : null}
    <RouteLoadBoundary>
      <React.Suspense fallback={(
        <main className="grid min-h-screen place-items-center bg-slate-50 p-6">
          <p className="text-sm font-semibold text-slate-700" role="status">
            Loading {FIELD_APP_DISPLAY_NAME}…
          </p>
        </main>
      )}>
        {diagnosticsRoute ? (
          <MobileDiagnosticsPage />
        ) : sharedBidToken ? (
          <CustomerBidReviewPage shareToken={sharedBidToken} />
        ) : sharedReportToken ? (
          <CustomerCompletionReportPage shareToken={sharedReportToken} />
        ) : applicationRoute || organizationInvitationToken ? (
          <AuthenticatedExperience organizationInvitationToken={organizationInvitationToken} />
        ) : providerEntryRoute ? (
          <ProviderEntryPage />
        ) : (
          <PublicLandingPage initialPersonaId={marketingPersona} />
        )}
      </React.Suspense>
    </RouteLoadBoundary>
  </React.StrictMode>,
);
