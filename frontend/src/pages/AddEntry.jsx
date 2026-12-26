import ErrorNotice from '../components/ErrorNotice'
import { errorMessage } from '../utils/errorFeedback'
/* Hallmark · designed-as-app · design-system: DESIGN.md */
import { useEffect, useState, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { getLocalDate } from '../api/client'
import { useDeleteEntryMutation, useEntryQuery, useFriendVisibilityDefaultsQuery, useSaveEntryMutation, useSessionQuery, useUpdateEntryVisibilityMutation } from '../api/queries'
import { uploadEntryPhoto, uploadEntryAudio, deleteStorageObject } from '../api/entries'
import AppLayout from '../components/AppLayout'
import { useNotifications } from '../components/Notifications'
import VoiceNotePlayer from '../components/VoiceNotePlayer'
import ImageWithSkeleton from '../components/ImageWithSkeleton'
import MoodIcon from '../components/MoodIcon'
import DatePickerModal from '../components/DatePickerModal'
import { MOODS, TAG_CATEGORIES, getLocalizedTag, getMoodInfo } from '../utils/moods'
import { useLanguage } from '../context/LanguageContext'
import { AddEntrySkeleton } from '../components/skeleton/PageSkeletons'
import { useModalKeyboard } from '../hooks/useModalKeyboard'
import { safeNavigateBack } from '../utils/navigation'
import { haptics } from '../utils/haptics'
import { readEntryDraft, writeEntryDraft } from '../utils/entryDraft'
import { SUPPORT_PREFERENCES } from '../utils/supportPreferences'

const createEmptyEntryForm = (date, text = '') => ({
  date,
  mood: 0,
  tags: [],
  text,
  photo_url: null,
  audio_url: null,
  audio_duration: null,
  is_hidden: false,
  support_preference: '',
})

export default function AddEntry() {
  const [params, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  const { notify } = useNotifications()
  const { t, formatDate } = useLanguage()
  const date = params.get('date') || getLocalDate()
  const futureDate = date > getLocalDate()
  const sessionQuery = useSessionQuery(true)
  const userId = sessionQuery.data?.user_id
  const [form, setForm] = useState(() => createEmptyEntryForm(date))
  const [friendOverridesMap, setFriendOverridesMap] = useState({})
  const [isFriendVisibilityOpen, setIsFriendVisibilityOpen] = useState(false)
  const [status, setStatus] = useState('')
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [showDatePicker, setShowDatePicker] = useState(false)
  const deleteModalRef = useRef(null)
  const textareaRef = useRef(null)

  useModalKeyboard(() => setShowDeleteModal(false), showDeleteModal, deleteModalRef)
  const entryQuery = useEntryQuery(date, !futureDate)
  const entryLoadFailed = !entryQuery.data && entryQuery.isError && entryQuery.error.status !== 404
  const friendDefaultsQuery = useFriendVisibilityDefaultsQuery(!futureDate)
  const saveMutation = useSaveEntryMutation()
  const visibilityMutation = useUpdateEntryVisibilityMutation()
  const deleteMutation = useDeleteEntryMutation()

  const [isUploadingPhoto, setIsUploadingPhoto] = useState(false)
  const [isRecording, setIsRecording] = useState(false)


  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto'
      textareaRef.current.style.height = `${Math.max(210, textareaRef.current.scrollHeight)}px`
    }
  }, [form.text])

  const selectPhoto = async (event) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      haptics.error()
      const msg = t('addEntry.maxPhotoSize')
      setStatus(msg)
      notify(msg, 'error')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      haptics.error()
      const msg = t('addEntry.maxPhotoSize')
      setStatus(msg)
      notify(msg, 'error')
      return
    }
    setStatus(t('common.uploading'))
    setIsUploadingPhoto(true)
    try {
      const photoURL = await uploadEntryPhoto(file)
      const persistedPhotoUrl = entryQuery.data?.photo_url || null
      const prevTempPhoto = form.photo_url
      if (prevTempPhoto && prevTempPhoto !== persistedPhotoUrl && prevTempPhoto !== photoURL) {
        deleteStorageObject(prevTempPhoto).catch((err) => {
          console.warn('Could not delete previous temporary photo from storage:', err)
        })
      }
      setForm((current) => ({ ...current, photo_url: photoURL }))
      setStatus(t('addEntry.photoUploaded'))
      notify(t('addEntry.photoUploaded'))
      haptics.success()
    } catch (error) {
      haptics.error()
      const message = errorMessage(error, t)
      setStatus(message)
      notify(message, 'error')
    } finally {
      setIsUploadingPhoto(false)
    }
  }

  const pastePhoto = (event) => {
    const imageItem = Array.from(event.clipboardData?.items || []).find(
      (item) => item.kind === 'file' && item.type.startsWith('image/'),
    )
    if (!imageItem) return

    const file = imageItem.getAsFile()
    if (!file) return
    event.preventDefault()
    const extension = file.type.split('/')[1]?.replace('jpeg', 'jpg') || 'png'
    const imageFile = new File([file], `pasted-image.${extension}`, { type: file.type })
    void selectPhoto({ target: { files: [imageFile], value: '' } })
  }

  const [recordingTime, setRecordingTime] = useState(0)
  const [audioBlob, setAudioBlob] = useState(null)
  const [audioDuration, setAudioDuration] = useState(null)
  const mediaRecorderRef = useRef(null)
  const recordingTimerRef = useRef(null)
  const audioChunksRef = useRef([])

  useEffect(() => {
    if (futureDate) {
      setStatus(t('errors.futureEntry'))
    }
  }, [futureDate, t])

  useEffect(() => {
    if (futureDate) return
    if (entryQuery.data) {
      const { mood, tags, text, photo_url: photoURL, audio_url: audioURL, audio_duration: audioDur, is_hidden: isHidden, friend_overrides: overrides } = entryQuery.data
      setForm({ date, mood, tags, text: readEntryDraft(userId, date) ?? text, photo_url: photoURL || null, audio_url: audioURL || null, audio_duration: audioDur || null, is_hidden: Boolean(isHidden), support_preference: entryQuery.data.support_preference || '' })
      setAudioBlob(null)
      setAudioDuration(audioDur || null)
      const map = {}
      if (Array.isArray(overrides)) {
        overrides.forEach((ov) => {
          map[ov.friend_id] = ov.is_hidden
        })
      }
      setFriendOverridesMap(map)
      setStatus('')
    } else if (!entryLoadFailed && !entryQuery.isLoading) {
      setForm(createEmptyEntryForm(date, readEntryDraft(userId, date) ?? ''))
      setAudioBlob(null)
      setAudioDuration(null)
      setFriendOverridesMap({})
      setStatus('')
    }
  }, [date, userId, futureDate, entryQuery.data, entryLoadFailed, entryQuery.isLoading])

  const friendsList = friendDefaultsQuery.data || []

  const isFriendHidden = (friend) => {
    if (friendOverridesMap[friend.id] !== undefined) {
      return friendOverridesMap[friend.id]
    }
    return Boolean(friend.hide_by_default)
  }

  const toggleFriendOverride = (friend) => {
    haptics.selection()
    const currentHidden = isFriendHidden(friend)
    const nextHidden = !currentHidden
    setFriendOverridesMap((prev) => ({
      ...prev,
      [friend.id]: nextHidden,
    }))
  }

  const resetFriendOverrides = () => {
    haptics.selection()
    setFriendOverridesMap({})
  }

  const toggleTag = (tag) => {
    haptics.selection()
    setForm((current) => ({
      ...current,
      tags: current.tags.includes(tag)
        ? current.tags.filter((item) => item !== tag)
        : [...current.tags, tag],
    }))
  }

  const getSupportedMimeType = () => {
    if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return ''
    const candidateTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/mp4',
      'audio/aac',
      'audio/ogg;codecs=opus',
    ]
    for (const type of candidateTypes) {
      if (MediaRecorder.isTypeSupported(type)) return type
    }
    return ''
  }

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      haptics.error()
      notify(t('errors.microphoneUnsupported'), 'error')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      haptics.recordStart()
      audioChunksRef.current = []
      const mimeType = getSupportedMimeType()
      const recorderOptions = mimeType ? { mimeType } : undefined
      const recorder = new MediaRecorder(stream, recorderOptions)
      mediaRecorderRef.current = recorder

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data)
        }
      }

      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop())
        const finalMime = recorder.mimeType || mimeType || 'audio/webm'
        const blob = new Blob(audioChunksRef.current, { type: finalMime })
        setAudioBlob(blob)
        clearInterval(recordingTimerRef.current)
        setIsRecording(false)
      }

      recorder.start(100)
      setIsRecording(true)
      setRecordingTime(0)

      const startTime = Date.now()
      recordingTimerRef.current = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000)
        setRecordingTime(elapsed)
        setAudioDuration(elapsed)
        if (elapsed >= 30) {
          if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop()
          }
          clearInterval(recordingTimerRef.current)
          setIsRecording(false)
        }
      }, 200)
    } catch (err) {
      haptics.error()
      console.error('Microphone error:', err)
      notify(t('errors.microphone'), 'error')
    }
  }

  const stopRecording = () => {
    haptics.recordStop()
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop()
    }
    clearInterval(recordingTimerRef.current)
    setIsRecording(false)
  }

  const clearAudio = () => {
    haptics.warning()
    setAudioBlob(null)
    setAudioDuration(null)
    setForm((current) => ({ ...current, audio_url: null, audio_duration: null }))
  }

  const submit = async (event) => {
    event.preventDefault()
    if (futureDate) {
      haptics.error()
      notify(t('errors.futureEntry'), 'error')
      return
    }
    if (!form.mood) {
      haptics.error()
      const msg = t('addEntry.selectMood')
      setStatus(msg)
      notify(msg, 'error')
      return
    }

    const payload = { ...form, save_source: 'full_form' }

    const overridesPayload = []
    friendsList.forEach((friend) => {
      if (friendOverridesMap[friend.id] !== undefined) {
        overridesPayload.push({
          friend_id: friend.id,
          is_hidden: friendOverridesMap[friend.id],
        })
      }
    })
    payload.friend_overrides = overridesPayload

    if (audioBlob) {
      setStatus(t('common.uploading'))
      try {
        const uploadedAudioUrl = await uploadEntryAudio(audioBlob)
        payload.audio_url = uploadedAudioUrl
        payload.audio_duration = audioDuration || 1
      } catch (err) {
        haptics.error()
        setStatus(errorMessage(err, t))
        notify(errorMessage(err, t), 'error')
        return
      }
    }

    setStatus(t('addEntry.savingEntry'))
    saveMutation.mutate(payload, {
      onSuccess: (saved) => {
        writeEntryDraft(userId, payload.date, null)
        haptics.success()
        notify(t('common.success'))
        if (state?.returnToDiary) navigate(-1)
        else navigate(`/calendar?month=${saved.date.slice(0, 7)}`, { replace: true })
      },
      onError: (error) => {
        haptics.error()
        setStatus(errorMessage(error, t))
      },
    })
  }

  const removePhoto = async () => {
    haptics.warning()
    const urlToRemove = form.photo_url
    const persistedPhotoUrl = entryQuery.data?.photo_url || null
    setForm((current) => ({ ...current, photo_url: null }))
    // Only delete unsaved temporary uploads immediately; persisted photos are
    // cleaned up by Entries.Save once the edit is committed.
    if (urlToRemove && urlToRemove !== persistedPhotoUrl) {
      try {
        await deleteStorageObject(urlToRemove)
      } catch (err) {
        console.warn('Could not delete photo from storage:', err)
      }
    }
  }

  return (
    <AppLayout>
      <main className="mx-auto min-h-screen w-full max-w-md lg:max-w-4xl xl:max-w-5xl bg-background pb-32 lg:pb-12 text-on-surface px-0 lg:px-6 py-0 lg:py-6">
        <header className="flex items-center justify-between px-container-margin py-md lg:px-0">
          <button
            type="button"
            onClick={() => safeNavigateBack(navigate, '/home')}
            aria-label={t('common.back')}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-surface-container hover:bg-surface-container-high transition-colors"
          >
            <span className="material-symbols-outlined">arrow_back</span>
          </button>
          <div className="flex flex-col items-center">
            <h1 className="text-headline-lg font-headline-lg">
              {entryQuery.data ? t('addEntry.editTitle') : t('addEntry.title')}
            </h1>
            <button
              type="button"
              onClick={() => {
                haptics.selection()
                setShowDatePicker(true)
              }}
              className="relative mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-surface-container px-3.5 py-1 text-label-sm font-label-sm text-on-surface-variant hover:bg-surface-container-high active:scale-[0.98] transition-colors duration-fast ease-out cursor-pointer group shadow-xs"
            >
              <span className="material-symbols-outlined text-[16px] text-primary">calendar_today</span>
              <span>{formatDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}</span>
              <span className="material-symbols-outlined text-[14px] text-on-surface-variant/60 group-hover:text-on-surface-variant">edit</span>
            </button>
          </div>
          <div className="w-11" />
        </header>

        {entryQuery.isLoading || sessionQuery.isLoading ? (
          <AddEntrySkeleton />
        ) : (
          <form onSubmit={submit} className="space-y-lg px-container-margin lg:px-0 mt-4">
        <section className="winter-snow rounded-xl lg:rounded-xxl bg-surface-container-lowest p-lg shadow-card border border-outline-variant/20">
          <h2 className="mb-md text-label-lg font-bold text-on-surface-variant">
            {t('addEntry.title')}
          </h2>
          <div className="mb-lg flex items-center justify-between">
            {Object.values(MOODS).map((item) => {
              const selected = form.mood === item.value
              const moodInfo = getMoodInfo(item.value, t)
              return (
                <button
                  key={item.value}
                  type="button"
                  aria-label={`${moodInfo.label}`}
                  title={moodInfo.label}
                  aria-pressed={selected}
                  onClick={() => {
                    haptics.impact()
                    setForm((current) => ({ ...current, mood: item.value }))
                  }}
                  className={`flex h-12 w-12 items-center justify-center rounded-full transition-[opacity,transform,box-shadow] duration-normal ease-out active:scale-95 ${item.bg} ${
                    selected ? 'ring-4 ring-primary/40 shadow-card' : 'opacity-80 hover:opacity-100 hover:-translate-y-0.5'
                  }`}
                >
                  <MoodIcon mood={item.value} className="text-[28px]" filled={selected} />
                </button>
              )
            })}
          </div>
          <div className="space-y-sm border-t border-outline-variant/15 pt-md">
            {TAG_CATEGORIES.map((category) => (
              <div key={category.key}>
                <span className="mb-xs block text-overline font-bold uppercase tracking-wider text-on-surface-variant/70">
                  {t(`moods.categories.${category.key}`, category.label)}
                </span>
                <div className="flex flex-wrap gap-xs">
                  {category.tags.map((tag) => {
                    const selected = form.tags.includes(tag)
                    return (
                      <button
                        key={tag}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleTag(tag)}
                        className={`rounded-full px-md py-xs text-label-sm font-medium transition-colors duration-fast ${
                          selected
                            ? 'bg-primary-container text-on-primary-container shadow-xs'
                            : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                        }`}
                      >
                        {getLocalizedTag(tag, t)}
                      </button>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="winter-snow rounded-xl lg:rounded-xxl bg-surface-container-lowest p-lg shadow-card border border-outline-variant/20">
          <label htmlFor="entry-text" className="mb-md block text-label-lg font-label-lg text-on-surface-variant">
            {t('addEntry.optionalNote')}
          </label>
          <textarea
            ref={textareaRef}
            id="entry-text"
            value={form.text}
            maxLength={5000}
            onPaste={pastePhoto}
            onChange={(event) => {
              const text = event.target.value
              setForm((current) => ({ ...current, text }))
              if (!writeEntryDraft(userId, date, text)) {
                notify(t('addEntry.draftSaveError'), 'error')
              }
            }}
            placeholder={t('addEntry.notePlaceholder')}
            className="min-h-[210px] w-full resize-none overflow-hidden bg-transparent p-0 text-body-md font-body-md text-on-surface outline-none placeholder:text-on-surface-variant/40"
          />
          <div className="mt-1 flex justify-end">
            <span
              className={`text-label-sm transition-colors duration-300 tabular-nums ${
                (5000 - (form.text?.length || 0)) <= 50
                  ? "text-error font-semibold"
                  : (5000 - (form.text?.length || 0)) <= 100
                  ? "text-warning font-medium"
                  : "text-on-surface-variant/60"
              }`}
            >
              {form.text?.length || 0} / 5000
            </span>
          </div>
          <fieldset className="mt-lg border-t border-outline-variant/30 pt-lg" aria-describedby="support-optional">
            <legend className="sr-only">{t('support.title')}</legend>
            <div className="flex flex-wrap items-center justify-between gap-xs">
              <h2 className="text-label-lg font-semibold text-on-surface">{t('support.title')}</h2>
              {form.support_preference && (
                <button type="button" onClick={() => setForm((current) => ({ ...current, support_preference: '' }))}
                  className="min-h-11 rounded-full px-sm text-body-sm text-primary hover:bg-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
                  {t('support.clear')}
                </button>
              )}
            </div>
            <p id="support-optional" className="mt-xs text-body-sm text-on-surface-variant">{t('support.optional')}</p>
            <div className="mt-sm space-y-xs">
              {SUPPORT_PREFERENCES.map((value) => (
                <label key={value} className={`flex cursor-pointer items-start gap-sm rounded-md p-sm transition-colors hover:bg-surface-container ${form.support_preference === value ? 'bg-surface-container' : ''}`}>
                  <input type="radio" name="support_preference" value={value} checked={form.support_preference === value}
                    onChange={() => setForm((current) => ({ ...current, support_preference: value }))}
                    aria-describedby={value === 'no_discussion' && form.support_preference === value ? 'support-close-hint' : undefined}
                    className="mt-1 h-4 w-4 shrink-0 accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2" />
                  <span>
                    <span className="block text-body-sm font-semibold text-on-surface">{t(`support.${value}`)}</span>
                    <span className="mt-xs block text-body-sm text-on-surface-variant">{t(`support.${value}Hint`)}</span>
                  </span>
                </label>
              ))}
            </div>
            {form.support_preference === 'no_discussion' && (
              <p id="support-close-hint" className="mt-sm text-body-sm leading-relaxed text-on-surface-variant">{t('support.closeHint')}</p>
            )}
          </fieldset>
          {(form.photo_url || isUploadingPhoto) && (
            <div className="mb-md">
              <ImageWithSkeleton
                src={form.photo_url}
                alt="Selected entry photo"
                className="w-full h-auto rounded-2xl object-contain"
                skeletonHeightClass="h-56 sm:h-64"
                isUploading={isUploadingPhoto}
                uploadingText={t('common.uploading')}
              >
                {form.photo_url && !isUploadingPhoto && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      removePhoto()
                    }}
                    aria-label={t('addEntry.removePhoto')}
                    className="absolute right-sm top-sm z-10 flex h-11 w-11 items-center justify-center rounded-full bg-background/90 text-on-surface shadow-sm hover:bg-background"
                  >
                    <span className="material-symbols-outlined text-[20px]">close</span>
                  </button>
                )}
              </ImageWithSkeleton>
            </div>
          )}


          {/* Voice Note Preview or Live Recording */}
          {isRecording ? (
            <div className="mb-md flex items-center justify-between rounded-2xl bg-error-container/30 p-md border border-error/20">
              <div className="flex items-center gap-sm">
                <span className="h-3 w-3 rounded-full bg-error animate-pulse" />
                <span className="text-label-lg font-medium text-error">
                  0:{recordingTime < 10 ? '0' : ''}{recordingTime} / 0:30
                </span>
              </div>
              <button
                type="button"
                onClick={stopRecording}
                className="flex h-9 px-md items-center gap-1 rounded-full bg-error text-on-error text-label-sm font-semibold shadow-sm hover:bg-error/90"
              >
                <span className="material-symbols-outlined text-[18px]">stop</span>
                {t('addEntry.stopRecording')}
              </button>
            </div>
          ) : (audioBlob || form.audio_url) ? (
            <div className="mb-md">
              <VoiceNotePlayer
                blob={audioBlob}
                audioUrl={form.audio_url}
                duration={audioDuration || form.audio_duration}
                onDelete={clearAudio}
              />
            </div>
          ) : null}

          <div className="mt-lg flex items-center gap-md border-t border-surface-container pt-md">
            <label className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container">
              <span className="material-symbols-outlined text-[20px]">image</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif" onChange={selectPhoto} className="sr-only" />
              <span className="sr-only">{t('addEntry.addPhoto')}</span>
            </label>

            {/* Active Mic Button */}
            <button
              type="button"
              onClick={isRecording ? stopRecording : startRecording}
              title={isRecording ? t('addEntry.stopRecording') : t('addEntry.recordVoice')}
              aria-label={isRecording ? t('addEntry.stopRecording') : t('addEntry.recordVoice')}
              className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors ${
                isRecording
                  ? 'bg-error text-on-error animate-pulse'
                  : (audioBlob || form.audio_url)
                  ? 'bg-primary-container text-primary'
                  : 'text-on-surface-variant hover:bg-surface-container'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]">{isRecording ? 'stop' : 'mic'}</span>
            </button>
          </div>
        </section>

        <section className="winter-snow flex items-center justify-between rounded-xl lg:rounded-xxl bg-surface-container-lowest p-lg shadow-card border border-outline-variant/20">
          <div className="flex items-center gap-md">
            <span className="material-symbols-outlined text-[24px] text-on-surface-variant">
              {form.is_hidden ? 'lock' : 'public'}
            </span>
            <div>
              <span className="block text-body-md font-bold text-on-surface">
                {t('addEntry.hideFromFriends')}
              </span>
              <span className="block text-body-sm text-on-surface-variant">
                {t('addEntry.hideDescription')}
              </span>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={form.is_hidden}
            aria-label={t('addEntry.hideFromFriends')}
            onClick={() => {
              const nextHidden = !form.is_hidden
              setForm((current) => ({ ...current, is_hidden: nextHidden }))
              if (entryQuery.data?.id) {
                visibilityMutation.mutate({ entryId: entryQuery.data.id, isHidden: nextHidden }, {
                  onSuccess: () => notify(nextHidden ? t('common.hiddenFromFriends') : t('common.success')),
                  onError: (err) => notify(errorMessage(err, t), 'error'),
                })
              }
            }}
            className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-normal focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              form.is_hidden ? 'bg-primary' : 'bg-surface-container-highest'
            }`}
          >
            <span
              className={`flex h-6 w-6 items-center justify-center rounded-full bg-surface-container-lowest shadow-subtle transition-transform duration-normal ${
                form.is_hidden ? 'translate-x-6 text-on-primary-container' : 'translate-x-0 text-on-surface-variant'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {form.is_hidden ? 'lock' : 'public'}
              </span>
            </span>
          </button>
        </section>

        {!form.is_hidden && friendsList.length > 0 && (
          <section className="winter-snow rounded-xl lg:rounded-xxl bg-surface-container-lowest p-lg shadow-card border border-outline-variant/20 space-y-md animate-in fade-in duration-200">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setIsFriendVisibilityOpen((prev) => !prev)}
                className="flex items-center gap-md text-left flex-1"
              >
                <span className="material-symbols-outlined text-[24px] text-primary">
                  group
                </span>
                <div>
                  <span className="block text-body-md font-label-lg text-on-surface">
                    {t('addEntry.friendVisibility')}
                  </span>
                  <span className="block text-body-sm text-on-surface-variant">
                    {friendsList.filter((f) => !isFriendHidden(f)).length} / {friendsList.length} {t('addEntry.visibleToFriend').toLowerCase()}
                  </span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setIsFriendVisibilityOpen((prev) => !prev)}
                aria-label={t('addEntry.friendVisibility')}
                className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container-low transition-colors"
              >
                <span className="material-symbols-outlined text-[20px]">
                  {isFriendVisibilityOpen ? 'expand_less' : 'expand_more'}
                </span>
              </button>
            </div>

            {isFriendVisibilityOpen && (
              <div className="space-y-sm border-t border-surface-container pt-md">
                <div className="flex items-center justify-between text-body-xs text-on-surface-variant">
                  <span>{t('addEntry.friendVisibilityDesc')}</span>
                  {Object.keys(friendOverridesMap).length > 0 && (
                    <button
                      type="button"
                      onClick={resetFriendOverrides}
                      className="text-label-sm text-primary hover:underline whitespace-nowrap ml-sm"
                    >
                      {t('addEntry.resetDefaults')}
                    </button>
                  )}
                </div>

                <div className="max-h-60 overflow-y-auto space-y-xs pr-1">
                  {friendsList.map((friend) => {
                    const hidden = isFriendHidden(friend)
                    const hasOverride = friendOverridesMap[friend.id] !== undefined && friendOverridesMap[friend.id] !== friend.hide_by_default
                    return (
                      <div
                        key={friend.id}
                        className="flex items-center justify-between gap-sm rounded-xl bg-surface-container-low p-xs px-sm transition-colors hover:bg-surface-container"
                      >
                        <div className="flex items-center gap-sm min-w-0">
                          <FriendAvatar user={friend} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-xs">
                              <p className="truncate text-body-sm font-semibold text-on-surface">
                                {friend.display_name || friend.username}
                              </p>
                              {hasOverride && (
                                <span className="rounded-full bg-primary-container px-2 py-0.5 text-[10px] font-semibold text-primary">
                                  {t('addEntry.overrideBadge')}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-[11px] text-on-surface-variant">
                              @{friend.username}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={!hidden}
                          aria-label={`${friend.display_name || friend.username}: ${hidden ? t('addEntry.hiddenFromFriend') : t('addEntry.visibleToFriend')}`}
                          onClick={() => toggleFriendOverride(friend)}
                          className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full p-1 transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                            !hidden ? 'bg-primary' : 'bg-surface-container-highest'
                          }`}
                        >
                          <span
                            className={`flex h-5 w-5 items-center justify-center rounded-full bg-surface-container-lowest shadow-sm transition-transform duration-200 ease-in-out ${
                              !hidden ? 'translate-x-5 text-on-primary-container' : 'translate-x-0 text-on-surface-variant'
                            }`}
                          >
                            <span className="material-symbols-outlined text-[13px]">
                              {!hidden ? 'visibility' : 'visibility_off'}
                            </span>
                          </span>
                        </button>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </section>
        )}


        {entryLoadFailed && <ErrorNotice error={entryQuery.error} onRetry={() => entryQuery.refetch()} retrying={entryQuery.isFetching} />}


        {status && (
          <p
            role="status"
            className={`text-center text-body-sm font-body-sm ${
              status === t('common.success') ? 'text-primary' : 'text-error'
            }`}
          >
            {status}
          </p>
        )}
        <button
          type="submit"
          disabled={futureDate || saveMutation.isPending}
          className="h-14 w-full rounded-full bg-primary text-label-lg font-bold text-on-primary shadow-card hover:opacity-95 active:scale-[0.99] transition-all duration-normal disabled:opacity-disabled"
        >
          {saveMutation.isPending ? t('addEntry.savingEntry') : t('addEntry.saveEntry')}
        </button>

        {entryQuery.data && (
          <button
            type="button"
            onClick={() => {
              haptics.warning()
              setShowDeleteModal(true)
            }}
            className="flex h-14 w-full items-center justify-center gap-xs rounded-full border border-error/30 bg-error-container/30 text-label-lg font-bold text-on-error-container hover:bg-error-container/50 transition-all duration-fast"
          >
            <span className="material-symbols-outlined text-[20px]">delete</span>
            <span>{t('common.delete')}</span>
          </button>
        )}

        {showDeleteModal && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => {
              haptics.selection()
              setShowDeleteModal(false)
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-inverse-surface/56 p-container-margin backdrop-blur-xs animate-in fade-in duration-fast"
          >
            <div
              ref={deleteModalRef}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-xl lg:rounded-xxl bg-surface-container-lowest border border-outline-variant/20 p-lg shadow-modal space-y-md text-center"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-error-container text-on-error-container">
                <span className="material-symbols-outlined text-[28px]">delete</span>
              </div>
              <h2 className="text-headline-lg font-bold text-on-surface">{t('common.delete')}?</h2>
              <div className="flex gap-sm pt-xs">
                <button
                  type="button"
                  onClick={() => {
                    haptics.selection()
                    setShowDeleteModal(false)
                  }}
                  className="flex-1 rounded-full bg-surface-container-high py-3 text-label-lg font-bold text-on-surface hover:bg-surface-container-highest transition-colors duration-fast"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  disabled={deleteMutation.isPending}
                  onClick={() => {
                    haptics.warning()
                    const targetId = entryQuery.data?.id
                    deleteMutation.mutate({ id: targetId, date }, {
                      onSuccess: () => {
                        writeEntryDraft(userId, date, null)
                        haptics.success()
                        notify(t('common.success'))
                        if (state?.returnToDiary) navigate(-1)
                        else navigate('/calendar', { replace: true })
                      },
                      onError: (err) => {
                        haptics.error()
                        notify(errorMessage(err, t), 'error')
                        setShowDeleteModal(false)
                      },
                    })
                  }}
                  className="flex-1 rounded-full bg-error py-3 text-label-lg font-bold text-on-error shadow-card hover:opacity-95 transition-opacity duration-fast disabled:opacity-disabled"
                >
                  {deleteMutation.isPending ? t('common.loading') : t('common.delete')}
                </button>
              </div>
            </div>
          </div>
        )}
        </form>
      )}

        <DatePickerModal
          isOpen={showDatePicker}
          onClose={() => setShowDatePicker(false)}
          selectedDate={date}
          onSelectDate={(newDate) => {
            setSearchParams({ date: newDate }, { replace: true })
          }}
          maxDate={getLocalDate()}
        />
      </main>
    </AppLayout>
  )
}

function FriendAvatar({ user }) {
  const initials = (user.display_name || user.username || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()

  if (user.avatar_url) {
    return (
      <span className="inline-block h-8 w-8 shrink-0 overflow-hidden rounded-full">
        <img
          src={user.avatar_url}
          alt=""
          className="h-full w-full object-cover"
        />
      </span>
    )
  }

  return (
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary-container text-label-xs font-semibold text-secondary">
      {initials}
    </span>
  )
}

