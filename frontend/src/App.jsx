import ErrorNotice from './components/ErrorNotice'
import { lazy, Suspense, useEffect, useRef } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useSessionQuery, queryKeys } from "./api/queries";
import { syncOfflineEntriesWithBackend } from "./api/entries";
import { updateNotificationSettings } from "./api/notifications";
import { useLanguage } from "./context/LanguageContext";
import { handlePushMessage } from "./utils/feedUpdates";
import { clearRuntimeEntryCaches, clearUserQueryCache } from "./utils/sessionCleanup";
import { setSentryUser, clearSentryUser } from "./sentry";
import { notifySuccess } from "./components/Notifications";
import AnnouncementQueue from "./components/AnnouncementQueue";
import PWAInstallPrompt from "./components/PWAInstallPrompt";
import ErrorBoundary from "./components/ErrorBoundary";
import SplashScreen from "./components/SplashScreen";

function SessionUserSync() {
  const { data: session, error } = useSessionQuery(true);
  const queryClient = useQueryClient();
  const { language } = useLanguage();
  const userID = session?.user_id;
  const previousUserIdRef = useRef(null);
  const lastSyncedSettingsRef = useRef(null);

  useEffect(() => {
    const prevUserID = previousUserIdRef.current;
    if (prevUserID && userID && prevUserID !== userID) {
      clearUserQueryCache(queryClient);
      void clearRuntimeEntryCaches();
      lastSyncedSettingsRef.current = null;
    } else if (prevUserID && (!userID || error?.status === 401)) {
      clearUserQueryCache(queryClient);
      void clearRuntimeEntryCaches();
      lastSyncedSettingsRef.current = null;
    }
    previousUserIdRef.current = userID || null;
  }, [userID, error, queryClient]);

  useEffect(() => {
    const user =
      session?.user || (session?.user_id ? { user_id: session.user_id } : null);
    if (user) {
      setSentryUser(user);
    } else {
      clearSentryUser();
    }
  }, [session]);

  useEffect(() => {
    if (!userID) return;
    const syncNotificationSettings = () => {
      if (document.visibilityState !== "visible") return;
      const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const key = `${userID}:${language}:${timeZone}`;
      if (lastSyncedSettingsRef.current === key) return;
      lastSyncedSettingsRef.current = key;
      updateNotificationSettings({ locale: language, time_zone: timeZone }).catch(() => {
        if (lastSyncedSettingsRef.current === key) {
          lastSyncedSettingsRef.current = null;
        }
      });
    };
    syncNotificationSettings();
    document.addEventListener("visibilitychange", syncNotificationSettings);
    return () =>
      document.removeEventListener("visibilitychange", syncNotificationSettings);
  }, [userID, language]);

  useEffect(() => {
    if (!userID) return;
    let active = true;
    const runSync = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        const result = await syncOfflineEntriesWithBackend(userID);
        if (active && result?.synced > 0) {
          notifySuccess(`Synced ${result.synced} offline entry(ies)!`);
          queryClient.invalidateQueries({ queryKey: ["entries", "me"] });
          queryClient.invalidateQueries({ queryKey: ["entries", "summary"] });
          queryClient.invalidateQueries({ queryKey: ["stats"] });
          queryClient.invalidateQueries({ queryKey: queryKeys.profile });
          queryClient.invalidateQueries({ queryKey: ["feed"] });
        }
      } catch (err) {
        console.error("Offline sync error:", err);
      }
    };

    void runSync();
    window.addEventListener("online", runSync);
    return () => {
      active = false;
      window.removeEventListener("online", runSync);
    };
  }, [userID, queryClient]);
  return null;
}

function usePushMessages() {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const handleMessage = (event) => handlePushMessage(queryClient, event.data);
    navigator.serviceWorker.addEventListener("message", handleMessage);
    return () => navigator.serviceWorker.removeEventListener("message", handleMessage);
  }, [queryClient]);
}

const Home = lazy(() => import("./pages/Home"));
const Auth = lazy(() => import("./pages/Auth"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const ConfirmAccountDeletion = lazy(
  () => import("./pages/ConfirmAccountDeletion"),
);
const VerifyEmail = lazy(() => import("./pages/VerifyEmail"));
const AddEntry = lazy(() => import("./pages/AddEntry"));
const EntrySearch = lazy(() => import("./pages/EntrySearch"));
const Calendar = lazy(() => import("./pages/Calendar"));
const Stats = lazy(() => import("./pages/Stats"));
const Wrapped = lazy(() => import("./pages/Wrapped"));
const Friends = lazy(() => import("./pages/Friends"));
const Invite = lazy(() => import("./pages/Invite"));
const Feed = lazy(() => import("./pages/Feed"));
const Profile = lazy(() => import("./pages/Profile"));
const FriendProfile = lazy(() => import("./pages/FriendProfile"));
const Admin = lazy(() => import("./pages/Admin"));
const Landing = lazy(() => import("./pages/Landing"));
const RootRoute = lazy(() => import("./pages/RootRoute"));

function PageFallback() {
  return <SplashScreen />;
}

export default function App() {
  usePushMessages();
  return (
    <ErrorBoundary>
      <SessionUserSync />
      <BrowserRouter>
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route path="/landing" element={<Landing />} />
            <Route path="/login" element={<Auth />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/invite/:token" element={<Invite />} />
            <Route path="/invite" element={<Invite />} />
            <Route
              path="/account/confirm-delete"
              element={<ConfirmAccountDeletion />}
            />
            <Route path="/" element={<RootRoute />} />
            <Route path="/entries/search" element={<RequireAuth><EntrySearch /></RequireAuth>} />
            <Route
              path="/home"
              element={
                <RequireAuth>
                  <Home />
                </RequireAuth>
              }
            />
            <Route
              path="/entries/new"
              element={
                <RequireAuth>
                  <AddEntry />
                </RequireAuth>
              }
            />
            <Route
              path="/calendar"
              element={
                <RequireAuth>
                  <Calendar />
                </RequireAuth>
              }
            />
            <Route
              path="/stats"
              element={
                <RequireAuth>
                  <Stats />
                </RequireAuth>
              }
            />
            <Route
              path="/wrapped/:year"
              element={<RequireAuth immersive><Wrapped /></RequireAuth>}
            />
            <Route
              path="/friends"
              element={
                <RequireAuth>
                  <Friends />
                </RequireAuth>
              }
            />
            <Route
              path="/feed"
              element={
                <RequireAuth>
                  <Feed />
                </RequireAuth>
              }
            />
            <Route
              path="/profile"
              element={
                <RequireAuth>
                  <Profile />
                </RequireAuth>
              }
            />
            <Route
              path="/profile/:id"
              element={
                <RequireAuth>
                  <FriendProfile />
                </RequireAuth>
              }
            />
            <Route
              path="/admin"
              element={
                <RequireAuth>
                  <Admin />
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}

function RequireAuth({ children, immersive = false }) {
  const { isLoading, error, refetch, isFetching } = useSessionQuery(true);
  if (error?.status === 401) return <Navigate to="/login" replace />;
  if (error) {
    return (
      <main className="mx-auto flex min-h-screen max-w-md items-center px-container-margin">
        <ErrorNotice error={error} onRetry={() => refetch()} retrying={isFetching} />
      </main>
    );
  }
  if (isLoading) {
    return <SplashScreen />;
  }
  return (
    <>
      {!immersive && <PWAInstallPrompt />}
      {!immersive && <AnnouncementQueue />}
      {children}
    </>
  );
}
