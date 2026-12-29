import { useEffect } from 'react'
import { MotionConfig } from 'framer-motion'
import { useTranslation } from 'react-i18next'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './features/auth/auth-context'
import { ProtectedRoute } from './components/auth/ProtectedRoute'
import { PublicLayout } from './components/common/PublicLayout'
import { DashboardLayout } from './components/dashboard/DashboardLayout'
import { LandingPage } from './pages/LandingPage'
import { LoginPage } from './pages/LoginPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { PsychologistProfilePage } from './pages/PsychologistProfilePage'
import { TeamPage } from './pages/TeamPage'
import { PsychologistsPage } from './pages/PsychologistsPage'
import { PreviewLandingPage } from './pages/PreviewLandingPage'
import { ArticlesPage } from './pages/ArticlesPage'
import { ArticleDetailPage } from './pages/ArticleDetailPage'
import { FreeSessionPage } from './pages/FreeSessionPage'
import { FeedbackPage } from './pages/FeedbackPage'
import { FeedbackReportsPage } from './pages/dashboard/FeedbackReportsPage'
import { EmailChatsPage } from './pages/dashboard/EmailChatsPage'
import { EmailContactsPage } from './pages/dashboard/EmailContactsPage'
import { EmailSendPage } from './pages/dashboard/EmailSendPage'
import { UpdateLogPage } from './pages/dashboard/UpdateLogPage'
import { AdTrackerPage } from './pages/dashboard/AdTrackerPage'
import { LetThereBeLightPage } from './pages/LetThereBeLightPage'
import { PageViewTracker } from './components/common/PageViewTracker'
import { BrowserTabManager } from './components/common/BrowserTabManager'
import { FeaturedProductsCmsPage } from './pages/dashboard/FeaturedProductsCmsPage'
import { SharePreviewsCmsPage } from './pages/dashboard/SharePreviewsCmsPage'
import { OurServicesPage } from './pages/OurServicesPage'
import { AssessmentsPage } from './pages/AssessmentsPage'
import { AssessmentPaymentPage } from './pages/AssessmentPaymentPage'
import { AssessmentsCmsPage } from './pages/dashboard/AssessmentsCmsPage'
import { MhcuDashboardPage } from './pages/dashboard/MhcuDashboardPage'
import { FormsHubPage } from './pages/dashboard/FormsHubPage'
import { MhcuWikiPage } from './pages/dashboard/MhcuWikiPage'
import { MhcuInvitesPage } from './pages/dashboard/MhcuInvitesPage'
import { MhcuSettingsPage } from './pages/dashboard/MhcuSettingsPage'
import { AccountSettingsPage } from './pages/dashboard/AccountSettingsPage'
import { TrafficMonitorPage } from './pages/dashboard/TrafficMonitorPage'
import { PrayersCmsPage } from './pages/dashboard/PrayersCmsPage'
import { QrGeneratorPage } from './pages/dashboard/QrGeneratorPage'
import { SiteSettingsPage } from './pages/dashboard/SiteSettingsPage'
import { SciBriefPage } from './pages/SciBriefPage'
import { SciBriefDetailPage } from './pages/SciBriefDetailPage'
import { BookingPage } from './pages/BookingPage'
import { captureAttribution } from './features/booking/attribution'
import { fromGoogleAd, loadGoogleTag } from './features/tracking/google-tag'
import { BookingThankYouPage } from './pages/BookingThankYouPage'
import { DashboardOverviewPage } from './pages/dashboard/DashboardOverviewPage'
import { LandingCmsPage } from './pages/dashboard/LandingCmsPage'
import { TestimonialsCmsPage } from './pages/dashboard/TestimonialsCmsPage'
import { PsychologistsCmsPage } from './pages/dashboard/PsychologistsCmsPage'
import { ArticlesCmsPage } from './pages/dashboard/ArticlesCmsPage'
import { PsychologistProfileSelfPage } from './pages/dashboard/PsychologistProfileSelfPage'
import { UsersManagementPage } from './pages/dashboard/UsersManagementPage'
import { MhcuLaporanPage } from './pages/dashboard/MhcuLaporanPage'
import { RolesAccessPage } from './pages/dashboard/RolesAccessPage'
import { FreeSessionCmsPage } from './pages/dashboard/FreeSessionCmsPage'
import { BookingsCmsPage } from './pages/dashboard/BookingsCmsPage'
import { SciBriefCmsPage } from './pages/dashboard/SciBriefCmsPage'
import { TeamCmsPage } from './pages/dashboard/TeamCmsPage'
import { LabCmsPage } from './pages/dashboard/LabCmsPage'
import { LaboratoryPage } from './pages/LaboratoryPage'
import { PublicationPage } from './pages/PublicationPage'
import { PublicationsCmsPage } from './pages/dashboard/PublicationsCmsPage'
import { MeasureRequestPage } from './pages/MeasureRequestPage'
import { MeasureDownloadPage } from './pages/MeasureDownloadPage'
import { MeasuresCmsPage } from './pages/dashboard/MeasuresCmsPage'
import { ExperimentalFormsPage } from './pages/dashboard/ExperimentalPages'
import { SystemMapPage } from './pages/dashboard/SystemMapPage'
import { EXPERIMENTAL_EMAILS } from './features/experimental/access'
import type { LandingContentLoader } from './features/content/service'

/** Sends the browser to a standalone HTML page in /public (a full page load, outside the single-page app). */
function StaticFormRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to)
  }, [to])
  return null
}

export function AppRoutes({
  landingContentLoader,
  previewLandingLoader,
}: {
  landingContentLoader?: LandingContentLoader
  previewLandingLoader?: LandingContentLoader
} = {}) {
  return (
    <MotionConfig reducedMotion="user">
      <PageViewTracker />
      <BrowserTabManager />
      <Routes>
        {/* Public Routes */}
        <Route element={<PublicLayout />}>
          <Route index element={<LandingPage loader={landingContentLoader} />} />
          <Route path="preview/landing" element={<PreviewLandingPage loader={previewLandingLoader} />} />
          <Route path="psychologists" element={<PsychologistsPage />} />
          <Route path="psychologists/:slug" element={<PsychologistProfilePage />} />
          <Route path="teams/:slug" element={<TeamPage />} />
          <Route path="articles" element={<ArticlesPage />} />
          <Route path="articles/:slug" element={<ArticleDetailPage />} />
          <Route path="free-session" element={<FreeSessionPage />} />
          <Route path="feedback" element={<FeedbackPage />} />
          <Route path="our-services/:slug?" element={<OurServicesPage />} />
          <Route path="assessments" element={<AssessmentsPage />} />
          <Route path="assessments/payment" element={<AssessmentPaymentPage />} />
          {/* The form itself is a standalone page the web server serves; this keeps the address working in development. */}
          <Route path="assessments/mhcu" element={<StaticFormRedirect to="/assessments-static/mhcu.html" />} />
          {/* Reached by its address only; no page links to it. */}
          <Route path="mhcu-laporan" element={<StaticFormRedirect to={`/assessments-static/mhcu-laporan.html${window.location.search}`} />} />
          <Route path="assessments/goal-compass" element={<StaticFormRedirect to="/assessments-static/gsc.html" />} />
          <Route path="assessments/goal-compass/konselor" element={<StaticFormRedirect to={`/assessments-static/gsc-konselor.html${window.location.hash}`} />} />
          <Route path="let-there-be-light" element={<LetThereBeLightPage />} />
          <Route path="sci-brief" element={<SciBriefPage />} />
          <Route path="sci-brief/:slug" element={<SciBriefDetailPage />} />
          <Route path="laboratory" element={<LaboratoryPage />} />
          <Route path="laboratory/publications/:slug" element={<PublicationPage />} />
          <Route path="alat-ukur/unduh" element={<MeasureDownloadPage />} />
          <Route path="alat-ukur/:slug" element={<MeasureRequestPage />} />
        </Route>

        {/* Native Consultation Booking Wizard (No Public Navbar/Footer Chrome) */}
        <Route path="/booking" element={<BookingPage />} />
        <Route path="/booking/thank-you" element={<BookingThankYouPage />} />

        {/* Obscured Staff Authentication Gate (Decommissioned /login) */}
        <Route path="portal-gate" element={<LoginPage />} />
        <Route path="login" element={<NotFoundPage />} />

        {/* Protected Master Dashboard Portal Routes */}
        <Route
          path="dashboard"
          element={
            <ProtectedRoute allowedRoles={['admin', 'psychologist']} shell>
              <DashboardLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardOverviewPage />} />
          <Route path="mhcu-laporan" element={<MhcuLaporanPage />} />
          <Route
            path="landing"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <LandingCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="testimonials"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <TestimonialsCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="psychologists"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <PsychologistsCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="team"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <TeamCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="bookings"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <BookingsCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="articles"
            element={
              <ProtectedRoute allowedRoles={['admin', 'psychologist']}>
                <ArticlesCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="profile"
            element={
              <ProtectedRoute allowedRoles={['admin', 'psychologist']}>
                <PsychologistProfileSelfPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="laboratory"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <LabCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="publications"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <PublicationsCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="measures"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <MeasuresCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="test-tracking"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdTrackerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="sci-brief"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <SciBriefCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="featured-products"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <FeaturedProductsCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="site-settings"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <SiteSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="share-previews"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <SharePreviewsCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="traffic"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <TrafficMonitorPage />
              </ProtectedRoute>
            }
          />
          <Route path="experimental/traffic" element={<Navigate to="/dashboard/traffic" replace />} />
          <Route path="account" element={<AccountSettingsPage />} />
          <Route
            path="assessments"
            element={
              <ProtectedRoute allowedRoles={['admin', 'psychologist']}>
                <AssessmentsCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="forms"
            element={
              <ProtectedRoute allowedRoles={['admin', 'psychologist']}>
                <FormsHubPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="assessments/gsc"
            element={
              <ProtectedRoute allowedRoles={['admin', 'psychologist']}>
                <AssessmentsCmsPage initialInstrument="gsc" />
              </ProtectedRoute>
            }
          />
          <Route
            path="wiki/mhcu"
            element={
              <ProtectedRoute allowedRoles={['admin', 'psychologist']}>
                <MhcuWikiPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="assessments/mhcu/settings"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <MhcuSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="assessments/mhcu/invites"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <MhcuInvitesPage />
              </ProtectedRoute>
            }
          />
          {['assessments/mhcu', 'assessments/mhcu/:id'].map((path) => (
            <Route
              key={path}
              path={path}
              element={
                <ProtectedRoute allowedRoles={['admin', 'psychologist']}>
                  <MhcuDashboardPage />
                </ProtectedRoute>
              }
            />
          ))}
          <Route
            path="prayers"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <PrayersCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="qr-generator"
            element={
              <ProtectedRoute allowedRoles={['admin', 'psychologist']}>
                <QrGeneratorPage />
              </ProtectedRoute>
            }
          />
          <Route path="experimental/qr-generator" element={<Navigate to="/dashboard/qr-generator" replace />} />
          <Route
            path="users"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <UsersManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="roles"
            element={
              <ProtectedRoute allowedRoles={['superadmin']}>
                <RolesAccessPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="free-session"
            element={
              <ProtectedRoute allowedRoles={['admin']} allowedEmails={EXPERIMENTAL_EMAILS}>
                <FreeSessionCmsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="reports"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <FeedbackReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="email/contacts"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <EmailContactsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="email/send"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <EmailSendPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="email/chats"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <EmailChatsPage />
              </ProtectedRoute>
            }
          />
          <Route path="email" element={<Navigate to="/dashboard/email/contacts" replace />} />
          <Route path="experimental/reports" element={<Navigate to="/dashboard/reports" replace />} />
          <Route
            path="updates"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <UpdateLogPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="experimental/system-map"
            element={
              <ProtectedRoute allowedRoles={['admin']} allowedEmails={EXPERIMENTAL_EMAILS}>
                <SystemMapPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="experimental/forms"
            element={
              <ProtectedRoute allowedRoles={['admin']} allowedEmails={EXPERIMENTAL_EMAILS}>
                <ExperimentalFormsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        {/* Catch-all 404 Route */}
        <Route path="*" element={<PublicLayout />}>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </MotionConfig>
  )
}

function App() {
  const { i18n } = useTranslation()

  useEffect(() => {
    captureAttribution()
    // A visit from a Google ad: load the tag on the landing page too, so a later booking can be tied to the click.
    if (fromGoogleAd(window.location.search) && !window.location.pathname.startsWith('/dashboard')) void loadGoogleTag()
  }, [])

  useEffect(() => {
    document.documentElement.lang = i18n.language
  }, [i18n.language])

  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  )
}

export default App
