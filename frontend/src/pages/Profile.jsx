import ErrorNotice from '../components/ErrorNotice'
import { errorMessage } from '../utils/errorFeedback'
/* Hallmark · designed-as-app · design-system: DESIGN.md */
import { useState, useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import {
  queryKeys,
  useProfileQuery,
  useUpdateProfileMutation,
} from "../api/queries";
import { uploadEntryPhoto, deleteStorageObject } from "../api/entries";
import { exportMyData } from "../api/users";
import { logout } from "../api/auth";
import AppLayout from "../components/AppLayout";
import HeaderBell from "../components/HeaderBell";
import { ProfileSkeleton } from "../components/skeleton/PageSkeletons";
import { useNotifications } from "../components/Notifications";
import { useTheme } from "../context/ThemeContext";
import { useLanguage } from "../context/LanguageContext";
import { getThemeById } from "../utils/themes";
import MoodIcon from "../components/MoodIcon";
import { getMoodInfo, getLocalizedTag } from "../utils/moods";
import ChangePasswordForm from "../components/ChangePasswordForm";
import DeleteAccountModal from "../components/DeleteAccountModal";
import LogoutModal from "../components/LogoutModal";
import AvatarCropModal from "../components/AvatarCropModal";
import FriendPrivacyModal from "../components/FriendPrivacyModal";
import NotificationSettingsModal from "../components/NotificationSettingsModal";
import BlockedUsersModal from "../components/BlockedUsersModal";
import VoiceNotePlayer from "../components/VoiceNotePlayer";
import ImageWithSkeleton from "../components/ImageWithSkeleton";
import { safeNavigateBack } from "../utils/navigation";
import { haptics, isHapticsEnabled, setHapticsEnabled, isPC } from "../utils/haptics";

export default function Profile() {
  const navigate = useNavigate();
  const profileQuery = useProfileQuery();
  const update = useUpdateProfileMutation();
  const { notify } = useNotifications();
  const { t, formatDate } = useLanguage();
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showFriendPrivacyModal, setShowFriendPrivacyModal] = useState(false);
  const [showBlockedUsersModal, setShowBlockedUsersModal] = useState(false);
  const [showNotificationSettingsModal, setShowNotificationSettingsModal] =
    useState(false);
  const [cropImageSrc, setCropImageSrc] = useState(null);
  const [isExporting, setIsExporting] = useState(false);

  const handleExport = async () => {
    haptics.selection();
    setIsExporting(true);
    try {
      await exportMyData();
      haptics.success();
      notify(t("profile.exportSuccess"));
    } catch (err) {
      haptics.error();
      notify(errorMessage(err, t), "error");
    } finally {
      setIsExporting(false);
    }
  };

  const handleLogout = async () => {
    haptics.warning();
    setIsLoggingOut(true);
    try {
      await logout().catch(() => {});
      queryClient.setQueryData(queryKeys.session, null);
      queryClient.removeQueries({ queryKey: queryKeys.session });
      queryClient.clear();
      navigate("/login", { replace: true });
    } catch {
      setIsLoggingOut(false);
      setShowLogoutModal(false);
    }
  };

  const [form, setForm] = useState(null);
  const [initialAvatarUrl, setInitialAvatarUrl] = useState("");
  const [avatarStatus, setAvatarStatus] = useState("");
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const profile = profileQuery.data;
  const user = profile?.user;

  const beginEdit = () => {
    haptics.selection();
    const currentAvatar = user?.avatar_url || "";
    setInitialAvatarUrl(currentAvatar);
    setForm({
      display_name: user?.display_name || "",
      avatar_url: currentAvatar,
      username: user?.username || "",
    });
    setAvatarStatus("");
    setEditing(true);
  };

  const cancelEdit = async () => {
    haptics.selection();
    const tempUrl = form?.avatar_url;
    setEditing(false);
    setAvatarStatus("");
    if (tempUrl && tempUrl !== initialAvatarUrl) {
      try {
        await deleteStorageObject(tempUrl);
      } catch (err) {
        console.warn("Could not delete temporary avatar on cancel:", err);
      }
    }
  };

  const save = (event) => {
    event.preventDefault();
    const newAvatar = form?.avatar_url || "";
    const oldAvatar = initialAvatarUrl;
    update.mutate(form, {
      onSuccess: () => {
        haptics.success();
        setEditing(false);
        setAvatarStatus("");
        notify(t("common.success"));
        if (oldAvatar && oldAvatar !== newAvatar) {
          deleteStorageObject(oldAvatar).catch((err) =>
            console.warn("Could not delete old avatar from storage:", err),
          );
        }
      },
      onError: () => {
        haptics.error();
      },
    });
  };

  const removeAvatar = async () => {
    haptics.warning();
    const currentAvatar = form?.avatar_url;
    setForm((current) => ({
      ...current,
      avatar_url: "",
    }));
    setAvatarStatus(t("profile.photoRemoved"));
    if (currentAvatar && currentAvatar !== initialAvatarUrl) {
      try {
        await deleteStorageObject(currentAvatar);
      } catch (err) {
        console.warn("Could not delete removed temp avatar:", err);
      }
    }
  };

  const selectAvatar = (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      haptics.error();
      const msg = t("addEntry.maxPhotoSize");
      setAvatarStatus(msg);
      notify(msg, "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      haptics.error();
      const msg = t("addEntry.maxPhotoSize");
      setAvatarStatus(msg);
      notify(msg, "error");
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setCropImageSrc(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleCropCancel = () => {
    haptics.selection();
    setCropImageSrc(null);
  };

  const handleCropComplete = async (croppedFile) => {
    setCropImageSrc(null);
    setIsUploadingAvatar(true);
    setAvatarStatus(t("common.uploading"));
    try {
      const avatarURL = await uploadEntryPhoto(croppedFile);
      const prevTemp = form?.avatar_url;
      if (prevTemp && prevTemp !== initialAvatarUrl) {
        deleteStorageObject(prevTemp).catch((err) =>
          console.warn("Could not delete previous temporary avatar:", err),
        );
      }
      setForm((current) => ({ ...current, avatar_url: avatarURL }));
      const readyMsg = t("profile.photoReady");
      setAvatarStatus(readyMsg);
      notify(readyMsg);
      haptics.success();
    } catch (error) {
      haptics.error();
      setAvatarStatus(errorMessage(error, t));
      notify(errorMessage(error, t), "error");
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  return (
    <AppLayout>
      <main className="mx-auto min-h-screen w-full max-w-md lg:max-w-5xl xl:max-w-6xl bg-background pb-32 text-on-background">
        <header className="flex items-center justify-between px-container-margin py-md">
          <button
            type="button"
            aria-label={t("common.back")}
            onClick={() => safeNavigateBack(navigate, "/home")}
            className="flex h-11 w-11 items-center justify-center rounded-full text-primary hover:bg-surface-container-low transition-colors duration-fast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span className="material-symbols-outlined">arrow_back</span>
          </button>
          <h1 className="text-headline-lg-mobile text-on-surface">
            {t("profile.title")}
          </h1>
          <div className="flex items-center gap-xs">
            <HeaderBell />
            <button
              type="button"
              aria-label={t("profile.editProfile")}
              onClick={beginEdit}
              disabled={!user}
              className="flex h-11 w-11 items-center justify-center rounded-full text-primary hover:bg-surface-container-low transition-colors duration-fast disabled:opacity-disabled focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <span className="material-symbols-outlined">edit</span>
            </button>
          </div>
        </header>

        <div className="px-container-margin pt-sm">
          {profileQuery.isLoading && <ProfileSkeleton />}
          {profileQuery.error && (
            <ErrorNotice error={profileQuery.error} onRetry={() => profileQuery.refetch()} retrying={profileQuery.isFetching} />
          )}
          {user && (
            <>
              <section className="mb-8 flex flex-col items-center">
                <div className="relative mb-md">
                  <Avatar user={editing ? form : user} large />
                  {editing && (
                    <label
                      className={`absolute bottom-1 right-1 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-primary-container text-on-primary-container shadow-subtle transition-transform duration-fast active:scale-95 focus-within:ring-2 focus-within:ring-primary ${
                        isUploadingAvatar ? "cursor-wait opacity-60" : ""
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {isUploadingAvatar ? "progress_activity" : "edit"}
                      </span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={selectAvatar}
                        disabled={isUploadingAvatar}
                        className="sr-only"
                      />
                      <span className="sr-only">
                        {t("profile.editProfile")}
                      </span>
                    </label>
                  )}
                </div>
                <h2 className="text-headline-xl text-on-surface">
                  {editing
                    ? form.display_name || user.username
                    : user.display_name || user.username}
                </h2>
                <p className="text-body-md text-on-surface-variant">
                  @{user.username}
                </p>
              </section>

              {editing && (
                <form
                  onSubmit={save}
                  className="mb-8 space-y-md rounded-xl lg:rounded-xxl bg-surface-container-lowest p-md sm:p-lg shadow-card border border-outline-variant/20"
                >
                  <div>
                    <p className="text-label-lg text-on-surface-variant">
                      {t("addEntry.photo")}
                    </p>
                    <p className="mt-xs text-body-sm text-on-surface-variant">
                      {t("profile.photoPrompt")}
                    </p>
                    {avatarStatus && (
                      <p
                        role="status"
                        className={`mt-xs text-body-sm ${
                          avatarStatus === t("profile.photoReady")
                            ? "text-primary"
                            : avatarStatus === t("common.uploading")
                              ? "text-on-surface-variant"
                              : "text-error"
                        }`}
                      >
                        {avatarStatus}
                      </p>
                    )}
                    {form.avatar_url && (
                      <button
                        type="button"
                        onClick={removeAvatar}
                        disabled={isUploadingAvatar}
                        className="mt-sm text-label-lg text-primary disabled:opacity-disabled focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-1"
                      >
                        {t("common.remove")}
                      </button>
                    )}
                  </div>
                  <label className="block text-label-sm text-on-surface-variant">
                    {t("profile.displayName")}
                    <input
                      value={form.display_name}
                      maxLength={60}
                      onChange={(e) =>
                        setForm({ ...form, display_name: e.target.value })
                      }
                      className="mt-xs w-full rounded-xl border border-outline-variant/40 bg-surface-container-low px-md py-sm text-body-md outline-none transition-colors focus:border-primary focus:ring-2 focus:ring-primary/20"
                      required
                    />
                  </label>
                  <div className="flex gap-sm pt-xs">
                    <button
                      type="button"
                      onClick={cancelEdit}
                      disabled={isUploadingAvatar}
                      className="flex-1 rounded-full bg-surface-container-highest py-sm text-label-lg text-on-surface-variant disabled:opacity-disabled transition-colors hover:bg-surface-container-high focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      {t("common.cancel")}
                    </button>
                    <button
                      type="submit"
                      disabled={update.isPending || isUploadingAvatar}
                      className="flex-1 rounded-full bg-primary py-sm text-label-lg text-on-primary shadow-subtle disabled:opacity-disabled transition-opacity hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      {isUploadingAvatar
                        ? t("common.uploading")
                        : update.isPending
                          ? t("common.saving")
                          : t("common.save")}
                    </button>
                  </div>
                  {update.error && (
                    <p role="alert" className="text-body-sm text-error">
                      {errorMessage(update.error, t)}
                    </p>
                  )}
                </form>
              )}

              <section className="mb-8">
                <div className="mb-md flex items-center justify-between">
                  <h2 className="text-headline-md text-on-surface">
                    {t("profile.recentEntries")}
                  </h2>
                  <Link
                    to="/calendar"
                    className="text-label-lg text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-1"
                  >
                    {t("common.seeAll")}
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-sm sm:gap-md">
                  {(profile.recent_entries || []).slice(0, 4).map((entry) => {
                    const isRich = Boolean(
                      entry.audio_url ||
                      (entry.photo_url && (entry.audio_url || entry.text)) ||
                      (entry.text && entry.text.length > 80),
                    );
                    return (
                      <Link
                        key={entry.id}
                        to={`/entries/new?date=${entry.date}`}
                        className={`flex min-h-[140px] flex-col justify-between rounded-xl lg:rounded-xxl bg-surface-container-lowest p-md sm:p-lg shadow-card border border-outline-variant/15 transition-all duration-normal hover:shadow-floating focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                          isRich ? "sm:col-span-2" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <span className="flex items-center gap-1 text-label-sm tabular-nums text-on-surface-variant">
                            {entry.is_hidden ? (
                              <span
                                className="material-symbols-outlined text-[13px]"
                                title={t("common.hiddenFromFriends")}
                              >
                                lock
                              </span>
                            ) : entry.has_custom_visibility ? (
                              <span
                                className="material-symbols-outlined text-[13px] text-primary"
                                title={t("addEntry.customVisibilityBadge")}
                              >
                                group
                              </span>
                            ) : null}
                            {formatDate(entry.date)}
                          </span>
                          <span
                            className={`flex h-8 w-8 items-center justify-center rounded-full ${getMoodInfo(entry.mood, t).bg}`}
                          >
                            <MoodIcon
                              mood={entry.mood}
                              className="text-[20px]"
                            />
                          </span>
                        </div>
                        {entry.photo_url && (
                          <div className="my-xs">
                            <ImageWithSkeleton
                              src={entry.photo_url}
                              alt="Entry photo"
                              className={`${isRich ? "h-36 sm:h-48" : "h-20"} w-full object-cover rounded-xl`}
                              containerClassName="rounded-xl"
                              skeletonHeightClass={
                                isRich ? "h-36 sm:h-48" : "h-20"
                              }
                            />
                          </div>
                        )}
                        {entry.audio_url && (
                          <div className="my-xs">
                            <VoiceNotePlayer
                              audioUrl={entry.audio_url}
                              duration={entry.audio_duration}
                            />
                          </div>
                        )}
                        <p className="line-clamp-2 text-body-sm text-on-surface">
                          {entry.text ||
                            getLocalizedTag(entry.tags?.[0], t) ||
                            t("home.noNote")}
                        </p>
                      </Link>
                    );
                  })}
                </div>
                {profile.recent_entries?.length === 0 && (
                  <p className="rounded-xl bg-surface-container-low p-md sm:p-lg text-center text-body-sm text-on-surface-variant border border-outline-variant/15">
                    {t("home.emptyRecent")}
                  </p>
                )}
              </section>

              <section className="mb-8 rounded-xl lg:rounded-xxl bg-surface-container-lowest p-md sm:p-lg shadow-card border border-outline-variant/20">
                <div className="mb-md flex items-center justify-between">
                  <h2 className="text-headline-md text-on-surface">
                    {t("friends.myFriends")}
                  </h2>
                  <div className="flex items-center gap-xs">
                    <Link
                      to="/friends"
                      className="flex items-center gap-xs rounded-full bg-primary-container px-md py-1.5 text-label-sm font-semibold text-on-primary-container transition-transform duration-fast active:scale-95 hover:bg-primary-container/90 shadow-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        person_add
                      </span>
                      <span>{t("friends.addFriend")}</span>
                    </Link>
                    {(profile.friends || []).length > 0 && (
                      <Link
                        to="/friends"
                        className="text-label-sm font-medium text-on-surface-variant hover:text-primary transition-colors px-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg"
                      >
                        {t("common.seeAll")}
                      </Link>
                    )}
                  </div>
                </div>
                {profile.friends && profile.friends.length > 0 ? (
                  <div className="space-y-sm">
                    {(profile.friends || []).slice(0, 5).map((friend) => (
                      <Link
                        key={friend.id}
                        to={`/profile/${friend.id}`}
                        className="flex items-center gap-sm rounded-xl p-xs transition-colors hover:bg-surface-container-low active:bg-surface-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                      >
                        <Avatar user={friend} />
                        <div>
                          <p className="text-body-md font-semibold text-on-surface">
                            {friend.display_name || friend.username}
                          </p>
                          <p className="text-label-sm text-on-surface-variant">
                            @{friend.username}
                          </p>
                        </div>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center rounded-2xl bg-surface-container-low p-md text-center border border-outline-variant/15 space-y-xs">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
                      <span className="material-symbols-outlined text-[20px]">
                        person_add
                      </span>
                    </div>
                    <p className="text-body-sm font-semibold text-on-surface">
                      {t("friends.noFriendsYet")}
                    </p>
                    <p className="text-label-sm text-on-surface-variant max-w-xs">
                      {t("friends.noFriendsDesc")}
                    </p>
                    <Link
                      to="/friends"
                      className="mt-xs inline-flex items-center gap-xs rounded-full bg-primary px-md py-xs text-label-sm font-semibold text-on-primary shadow-subtle hover:opacity-90 transition-transform duration-fast active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
                    >
                      <span className="material-symbols-outlined text-[16px]">
                        person_add
                      </span>
                      <span>{t("friends.addFriendBtn")}</span>
                    </Link>
                  </div>
                )}
              </section>

              <section className="space-y-md">
                <h2 className="text-headline-md text-on-surface">
                  {t("profile.appSettings")}
                </h2>

                {/* Category 1: Preferences */}
                <div className="rounded-xl lg:rounded-xxl bg-surface-container-lowest p-md sm:p-lg shadow-card border border-outline-variant/20">
                  <h3 className="mb-xs text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                    {t("profile.preferences")}
                  </h3>

                  {/* Language switch */}
                  <div className="flex items-center justify-between border-t border-surface-container-low py-sm">
                    <span className="flex items-center gap-sm text-body-md text-on-surface">
                      <span className="material-symbols-outlined text-on-surface-variant">
                        translate
                      </span>
                      {t("profile.language")}
                    </span>
                    <LanguageToggle />
                  </div>

                  {/* Theme setting row */}
                  <div className="flex items-center justify-between border-t border-surface-container-low py-sm gap-3 min-w-0">
                    <span className="flex items-center gap-sm text-body-md text-on-surface shrink-0 whitespace-nowrap">
                      <span className="material-symbols-outlined text-on-surface-variant">
                        palette
                      </span>
                      {t("profile.theme", "Тема")}
                    </span>
                    <ThemeSettingRow />
                  </div>

                  {/* Vibration toggle */}
                  {!isPC() && (
                    <div className="flex items-center justify-between border-t border-surface-container-low py-sm gap-3 min-w-0">
                      <span className="flex items-center gap-sm text-body-md text-on-surface min-w-0">
                        <span className="material-symbols-outlined text-on-surface-variant shrink-0">
                          vibration
                        </span>
                        <span className="truncate sm:whitespace-normal">
                          {t("profile.vibration")}
                        </span>
                      </span>
                      <HapticsToggle />
                    </div>
                  )}
                </div>

                {/* Category 2: Privacy & Security */}
                <div className="rounded-xl lg:rounded-xxl bg-surface-container-lowest p-md sm:p-lg shadow-card border border-outline-variant/20">
                  <h3 className="mb-xs text-label-sm font-bold uppercase tracking-wider text-on-surface-variant">
                    {t("profile.privacyAndSecurity")}
                  </h3>

                  {/* Friend privacy settings */}
                  <div className="border-t border-surface-container-low pt-xs">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setShowFriendPrivacyModal(true);
                      }}
                      className="flex w-full items-center justify-between py-sm text-left text-body-md font-medium text-on-surface hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-1"
                    >
                      <span className="flex items-center gap-sm">
                        <span className="material-symbols-outlined text-on-surface-variant">
                          visibility_off
                        </span>
                        {t("friendPrivacy.title")}
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                        chevron_right
                      </span>
                    </button>
                  </div>

                  {/* Push notification settings */}
                  <div className="border-t border-surface-container-low pt-xs">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setShowNotificationSettingsModal(true);
                      }}
                      className="flex w-full items-center justify-between py-sm text-left text-body-md font-medium text-on-surface hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-1"
                    >
                      <span className="flex items-center gap-sm">
                        <span className="material-symbols-outlined text-on-surface-variant">
                          notifications
                        </span>
                        {t("notificationSettings.title")}
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                        chevron_right
                      </span>
                    </button>
                  </div>

                  {/* Blocked users */}
                  <div className="border-t border-surface-container-low pt-xs">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setShowBlockedUsersModal(true);
                      }}
                      className="flex w-full items-center justify-between py-sm text-left text-body-md font-medium text-on-surface hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-1"
                    >
                      <span className="flex items-center gap-sm">
                        <span className="material-symbols-outlined text-on-surface-variant">
                          block
                        </span>
                        {t("profile.blockedUsers")}
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                        chevron_right
                      </span>
                    </button>
                  </div>

                  {/* Change password */}
                  <div className="border-t border-surface-container-low pt-xs">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setShowChangePassword((prev) => !prev);
                      }}
                      className="flex w-full items-center justify-between py-sm text-left text-body-md font-medium text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-1"
                    >
                      <span className="flex items-center gap-sm">
                        <span className="material-symbols-outlined text-on-surface-variant">
                          lock
                        </span>
                        {t("profile.changePassword")}
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant">
                        {showChangePassword ? "expand_less" : "expand_more"}
                      </span>
                    </button>
                    {showChangePassword && <ChangePasswordForm />}
                  </div>

                  {/* Export diary data */}
                  <div className="border-t border-surface-container-low pt-xs">
                    <button
                      type="button"
                      disabled={isExporting}
                      onClick={handleExport}
                      className="flex w-full items-center justify-between py-sm text-left text-body-md font-medium text-on-surface hover:opacity-80 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-lg px-1 disabled:opacity-50"
                    >
                      <span className="flex items-center gap-sm">
                        <span className="material-symbols-outlined text-on-surface-variant">
                          download
                        </span>
                        <span>
                          {isExporting ? t("profile.exporting") : t("profile.exportData")}
                        </span>
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                        {isExporting ? "hourglass_empty" : "file_download"}
                      </span>
                    </button>
                  </div>

                  {/* Privacy policy */}

                  {/* Terms of service */}
                </div>

                {/* Category 3: Account / Danger Zone */}
                <div className="rounded-xl lg:rounded-xxl bg-surface-container-lowest p-md sm:p-lg shadow-card border border-outline-variant/20">
                  <h3 className="mb-xs text-label-sm font-bold uppercase tracking-wider text-error">
                    {t("profile.account")}
                  </h3>

                  {/* Logout */}
                  <div className="border-t border-surface-container-low pt-xs">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.selection();
                        setShowLogoutModal(true);
                      }}
                      className="flex w-full items-center justify-between py-sm text-left text-body-md font-medium text-on-surface hover:text-error active:opacity-80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error rounded-lg px-1"
                    >
                      <span className="flex items-center gap-sm">
                        <span className="material-symbols-outlined text-on-surface-variant">
                          logout
                        </span>
                        {t("common.logout")}
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                        chevron_right
                      </span>
                    </button>
                  </div>

                  {/* Delete account */}
                  <div className="border-t border-surface-container-low pt-xs">
                    <button
                      type="button"
                      onClick={() => {
                        haptics.warning();
                        setShowDeleteModal(true);
                      }}
                      className="flex w-full items-center justify-between py-sm text-left text-body-md font-medium text-error hover:opacity-80 active:opacity-60 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-error rounded-lg px-1"
                    >
                      <span className="flex items-center gap-sm">
                        <span className="material-symbols-outlined text-error">
                          delete_forever
                        </span>
                        {t("profile.deleteAccount")}
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant text-[20px]">
                        chevron_right
                      </span>
                    </button>
                  </div>
                </div>
              </section>
              <NotificationSettingsModal
                isOpen={showNotificationSettingsModal}
                onClose={() => setShowNotificationSettingsModal(false)}
              />
              <FriendPrivacyModal
                isOpen={showFriendPrivacyModal}
                onClose={() => setShowFriendPrivacyModal(false)}
              />
              <BlockedUsersModal
                isOpen={showBlockedUsersModal}
                onClose={() => setShowBlockedUsersModal(false)}
              />
              <DeleteAccountModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
              />
              <LogoutModal
                isOpen={showLogoutModal}
                onClose={() => setShowLogoutModal(false)}
                onConfirm={handleLogout}
                isPending={isLoggingOut}
              />
              <AvatarCropModal
                imageSrc={cropImageSrc}
                onCropComplete={handleCropComplete}
                onCancel={handleCropCancel}
              />
            </>
          )}
        </div>
      </main>
    </AppLayout>
  );
}

function LanguageToggle() {
  const { language, toggleLanguage } = useLanguage();
  const isRu = language === "ru";

  const handleToggle = () => {
    haptics.selection();
    toggleLanguage();
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isRu}
      aria-label="Toggle language (English / Русский)"
      onClick={handleToggle}
      className="flex items-center gap-1 rounded-full bg-surface-container-highest p-1 text-label-sm font-semibold transition-colors duration-fast focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
    >
      <span
        className={`rounded-full px-2.5 py-1 transition-colors duration-fast ${
          !isRu
            ? "bg-primary text-on-primary shadow-subtle"
            : "text-on-surface-variant hover:text-on-surface"
        }`}
      >
        EN
      </span>
      <span
        className={`rounded-full px-2.5 py-1 transition-colors duration-fast ${
          isRu
            ? "bg-primary text-on-primary shadow-subtle"
            : "text-on-surface-variant hover:text-on-surface"
        }`}
      >
        RU
      </span>
    </button>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
  iconOn,
  iconOff,
  customIconOn,
  customIconOff,
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-normal ease-standard focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
        checked ? "bg-primary" : "bg-surface-container-highest"
      }`}
    >
      <span
        className={`flex h-6 w-6 items-center justify-center rounded-full bg-surface-container-lowest shadow-subtle transition-transform duration-normal ease-standard ${
          checked
            ? "translate-x-6 text-on-primary-container"
            : "translate-x-0 text-on-surface-variant"
        }`}
      >
        {checked
          ? customIconOn || (
              <span className="material-symbols-outlined text-[16px]">
                {iconOn}
              </span>
            )
          : customIconOff || (
              <span className="material-symbols-outlined text-[16px]">
                {iconOff}
              </span>
            )}
      </span>
    </button>
  );
}

function ThemeSettingRow() {
  const { theme, openThemePicker } = useTheme();
  const { language, t } = useLanguage();
  const isRu = language === "ru";
  const themeObj = getThemeById(theme);
  // Show family name on small mobile if desired or full name with flexible layout
  const themeName = isRu ? themeObj.nameRu : themeObj.nameEn;

  return (
    <button
      type="button"
      onClick={() => {
        haptics.selection();
        openThemePicker();
      }}
      className="flex items-center gap-2 rounded-xl py-1.5 px-3 bg-surface-container hover:bg-surface-container-high transition-colors focus-visible:outline-2 focus-visible:outline-primary cursor-pointer min-w-0 max-w-[65%] sm:max-w-none"
      aria-label={`${t("profile.theme", "Тема")}: ${themeName}`}
    >
      <span className="flex items-center shrink-0">
        <span
          className="h-3.5 w-3.5 rounded-full border border-black/10 dark:border-white/10"
          style={{ backgroundColor: themeObj.colors.primary }}
        />
        <span
          className="h-3.5 w-3.5 rounded-full border border-black/10 dark:border-white/10 -ml-1.5"
          style={{ backgroundColor: themeObj.colors.bg }}
        />
      </span>
      <span className="text-label-md font-semibold text-on-surface truncate min-w-0">
        {themeName}
      </span>
      <span className="material-symbols-outlined text-on-surface-variant text-[18px] shrink-0">
        chevron_right
      </span>
    </button>
  );
}

function HapticsToggle() {
  const [enabled, setEnabled] = useState(() => isHapticsEnabled());
  const { t } = useLanguage();

  if (isPC()) return null;

  const handleToggle = () => {
    const next = !enabled;
    setEnabled(next);
    setHapticsEnabled(next);
    if (next) {
      haptics.impact();
    }
  };

  return (
    <ToggleSwitch
      checked={enabled}
      onChange={handleToggle}
      label={t("profile.vibration")}
      iconOn="vibration"
      iconOff="smartphone"
    />
  );
}

function Avatar({ user, large = false }) {
  const [imgError, setImgError] = useState(false);
  const avatarUrl = user?.avatar_url;

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const classes = large
    ? "h-[112px] w-[112px] text-headline-lg shadow-card border border-outline-variant/30"
    : "h-10 w-10 text-body-md";
  const initials = (user?.display_name || user?.username || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();

  if (avatarUrl && !imgError) {
    return (
      <span
        className={`inline-block ${classes} shrink-0 overflow-hidden rounded-full`}
      >
        <img
          src={avatarUrl}
          alt={user?.display_name || user?.username || "Avatar"}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </span>
    );
  }

  return (
    <span
      className={`flex ${classes} shrink-0 items-center justify-center rounded-full bg-secondary-container font-semibold text-secondary`}
    >
      {initials}
    </span>
  );
}
