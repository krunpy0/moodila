export default function WrappedContours({ className }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 240 180" className={`pointer-events-none absolute fill-none stroke-primary/20 ${className}`}>
      <path d="M8 182C71 144 41 96 98 72s109 5 143-57M30 182C89 151 60 111 111 88s101 4 130-52M55 182c57-25 28-59 70-78s90 3 116-44" />
    </svg>
  )
}
