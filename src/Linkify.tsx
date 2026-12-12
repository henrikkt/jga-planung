const URL_RE = /(https?:\/\/[^\s<]+[^\s<.,;:!?)"'\]])/g

/** Text mit klickbaren Links (nur http/https) */
export function Linkify({ text }: { text: string }) {
  const parts = text.split(URL_RE)
  return (
    <>
      {parts.map((p, i) =>
        i % 2 === 1 ? (
          <a key={i} href={p} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="break-all text-baby-700 underline">{p.replace(/^https?:\/\/(www\.)?/, '').slice(0, 40)}{p.replace(/^https?:\/\/(www\.)?/, '').length > 40 ? '…' : ''}</a>
        ) : p,
      )}
    </>
  )
}
