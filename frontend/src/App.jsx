import { Navigate, Route, Routes } from 'react-router-dom';

import AppLayout from '@/components/layout/AppLayout';
import { RequireLogin, RequireOnboarding } from '@/components/layout/RouteGuards';
import LoginPage from '@/pages/Login/LoginPage';
import InvitationPage from '@/pages/Invitation/InvitationPage';
import ForgotPasswordPage from '@/pages/PasswordReset/ForgotPasswordPage';
import ResetPasswordPage from '@/pages/PasswordReset/ResetPasswordPage';
import OnboardingPage from '@/pages/Onboarding/OnboardingPage';
import HomePage from '@/pages/Home/HomePage';
import ChatPage from '@/pages/Chat/ChatPage';
import SettingsPage from '@/pages/Settings/SettingsPage';
import { ROUTES, settingsSection } from '@/routes';

export default function App() {
  return (
    <Routes>
      <Route path={ROUTES.login} element={<LoginPage />} />
      <Route path={ROUTES.invitation} element={<InvitationPage />} />
      <Route path={ROUTES.forgotPassword} element={<ForgotPasswordPage />} />
      <Route path={ROUTES.resetPassword} element={<ResetPasswordPage />} />

      <Route element={<RequireLogin />}>
        <Route element={<AppLayout variant="onboarding" />}>
          <Route path={ROUTES.onboarding} element={<OnboardingPage />} />
        </Route>

        <Route element={<RequireOnboarding />}>
          <Route element={<AppLayout />}>
            <Route path={ROUTES.home} element={<HomePage />} />
            <Route path={ROUTES.chat} element={<ChatPage />} />
            <Route path={`${ROUTES.chat}/:scenarioId`} element={<ChatPage />} />
            <Route path={`${ROUTES.chat}/verlauf/:conversationId`} element={<ChatPage />} />
            <Route path={ROUTES.settings} element={<Navigate to={settingsSection('ueber-dich')} replace />} />
            <Route path={`${ROUTES.settings}/:sectionId`} element={<SettingsPage />} />
            <Route path={ROUTES.legacyProfile} element={<Navigate to={settingsSection('ueber-dich')} replace />} />
            <Route
              path={ROUTES.legacyNotifications}
              element={<Navigate to={settingsSection('benachrichtigungen')} replace />}
            />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to={ROUTES.home} replace />} />
    </Routes>
  );
}
