const ARCHETYPE_ICONS = {
  quiet_harbor: 'waves',
  roller_coaster: 'show_chart',
  night_chronicler: 'bedtime',
  morning_writer: 'light_mode',
  voice_of_the_moment: 'mic',
  visual_archivist: 'photo_library',
  deep_writer: 'edit_note',
  steady_explorer: 'explore',
}

const OPENNESS_ICONS = {
  open_book: 'menu_book',
  secret_diary: 'lock',
  just_listen: 'headphones',
  self_reliant: 'person',
  circle_of_trust: 'group',
}

export default function WrappedStoryIcon({ kind, name }) {
  const icon = kind === 'openness'
    ? OPENNESS_ICONS[name] ?? 'lock'
    : ARCHETYPE_ICONS[name] ?? 'auto_stories'

  return (
    <span aria-hidden="true" className="grid size-16 shrink-0 place-items-center rounded-2xl bg-primary-container text-on-primary-container">
      <span className="material-symbols-outlined text-[32px]">{icon}</span>
    </span>
  )
}
