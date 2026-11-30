import { errorMessage } from '../utils/errorFeedback'
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { login, register } from "../api/auth";
import { queryKeys, useSessionQuery } from "../api/queries";
import { clearSessionArtifacts } from "../utils/sessionCleanup";
import { useLanguage } from "../context/LanguageContext";
import AppLogo from "../components/AppLogo";

export default function Auth() {
  const location = useLocation();
  const rawReturnTo = location.state?.returnTo;
  const returnTo =
    typeof rawReturnTo === "string" &&
    /^\/invite\/[A-Za-z0-9_-]{1,128}$/.test(rawReturnTo)
      ? rawReturnTo
      : "/home";
  const [mode, setMode] = useState(() =>
    location.state?.mode === "register" ? "register" : "login",
  );
  const [form, setForm] = useState({
    email: "",
    password: "",
    username: "",
  });
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const sessionQuery = useSessionQuery(true);

  const authMutation = useMutation({
    meta: { suppressToast: true },
    mutationFn: (data) => (mode === "login" ? login(data) : register(data)),
    onSuccess: async (data) => {
      await clearSessionArtifacts({
        queryClient,
        clearAllQueries: true,
        clearDrafts: false,
        clearOffline: false,
      });
      if (data?.user) {
        queryClient.setQueryData(queryKeys.session, { user_id: data.user.id });
      }
      queryClient.invalidateQueries({ queryKey: queryKeys.session });
      navigate(returnTo, { replace: true });
    },
    onError: (requestError) => setError(errorMessage(requestError, t)),
  });

  if (sessionQuery.data && !sessionQuery.isError)
    return <Navigate to={returnTo} replace />;

  const update = ({ target }) =>
    setForm((current) => ({ ...current, [target.name]: target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    authMutation.mutate(form);
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError("");
  };

  const infoMessage = location.state?.message;

  return (
    <main className="min-h-screen bg-background text-on-background px-container-margin pt-[max(2rem,calc(env(safe-area-inset-top,0px)+1rem))] pb-[max(2rem,calc(env(safe-area-inset-bottom,0px)+1rem))] flex items-center justify-center">
      <section
        className="w-full max-w-md lg:max-w-4xl lg:grid lg:grid-cols-2 bg-surface-container-lowest rounded-xl lg:rounded-xxl shadow-modal border border-outline-variant/20 overflow-hidden"
        aria-labelledby="auth-title"
      >
        {/* Left Side Branding Card (Desktop) */}
        <div className="hidden lg:flex flex-col justify-between p-10 bg-primary-container/30 border-r border-outline-variant/15 select-none">
          <div className="flex items-center gap-3">
            <AppLogo className="w-12 h-12 rounded-2xl shadow-xs shrink-0" />
            <div>
              <h1 className="text-headline-lg font-bold text-on-surface">
                Moodila
              </h1>
              <span className="text-label-sm text-on-surface-variant font-medium">
                Mood & Social Journal
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-headline-xl font-bold text-on-surface leading-tight">
              Keep your days close.
              <br />
              Share them gently.
            </h2>
            <p className="text-body-md text-on-surface-variant/80">
              Track your emotional wellness, share memories with friends, and
              reflect on your personal journey.
            </p>
          </div>

          <div className="flex items-center gap-2 text-label-sm text-on-surface-variant/70 font-semibold"></div>
        </div>

        {/* Right Side Auth Form */}
        <div className="p-6 lg:p-10 flex flex-col justify-center">
          <div className="mb-lg text-center lg:hidden">
            <AppLogo className="mx-auto mb-md w-16 h-16 rounded-2xl shadow-xs" />
            <h1
              id="auth-title"
              className="text-headline-xl font-headline-xl text-on-surface"
            >
              Moodila
            </h1>
            <p className="mt-xs text-body-sm font-body-sm text-on-surface-variant">
              Keep your days close. Share them gently.
            </p>
          </div>

          <div>
            {infoMessage && (
              <div className="mb-md p-sm rounded-2xl bg-primary-container/40 text-on-primary-container text-body-sm font-body-sm text-center">
                {infoMessage}
              </div>
            )}

            <div className="grid grid-cols-2 gap-xs p-1 mb-lg bg-surface-container-low rounded-full">
              {["login", "register"].map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => switchMode(item)}
                  className={`h-11 rounded-full text-label-lg font-label-lg transition-colors ${
                    mode === item
                      ? "bg-surface-container-lowest text-on-surface shadow-subtle font-semibold"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {item === "login"
                    ? t("auth.loginBtn")
                    : t("auth.registerBtn")}
                </button>
              ))}
            </div>

            <form onSubmit={submit} className="flex flex-col gap-md">
              {mode === "register" && (
                <div>
                  <Field
                    label={t("auth.username")}
                    name="username"
                    value={form.username}
                    onChange={update}
                    autoComplete="username"
                    minLength="2"
                    maxLength="32"
                    pattern="[a-z0-9_.-]+"
                    required
                  />
                  <p className="mt-xs text-label-sm text-on-surface-variant/70">
                    {t("auth.usernameHint")}
                  </p>
                </div>
              )}
              <Field
                label={t("auth.email")}
                name="email"
                type="email"
                value={form.email}
                onChange={update}
                autoComplete="email"
                required
              />
              <div>
                <Field
                  label={t("auth.password")}
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={update}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength="8"
                  maxLength="72"
                  required
                />
                {mode === "login" && (
                  <div className="mt-xs text-right">
                    <Link
                      to="/forgot-password"
                      className="text-label-sm font-label-sm text-primary hover:underline"
                    >
                      {t("auth.forgotPassword")}
                    </Link>
                  </div>
                )}
              </div>

              {error && (
                <p
                  className="px-sm py-xs rounded-xl bg-error-container text-on-error-container text-body-sm font-body-sm border border-error/20"
                  role="alert"
                >
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={authMutation.isPending}
                className="mt-xs h-12 rounded-full bg-primary text-on-primary text-label-lg font-bold shadow-sm hover:bg-primary/90 disabled:opacity-60 transition-all active:scale-[0.99]"
              >
                {authMutation.isPending
                  ? t("common.loading")
                  : mode === "login"
                    ? t("auth.loginBtn")
                    : t("auth.createAccount")}
              </button>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}

function Field({ label, ...props }) {
  return (
    <label className="flex flex-col gap-xs text-label-sm font-label-sm text-on-surface-variant">
      {label}
      <input
        {...props}
        className="h-12 w-full rounded-xl bg-surface-container-low border border-outline-variant/20 px-md text-body-md font-body-md text-on-surface outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
      />
    </label>
  );
}
