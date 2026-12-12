import { useRef, type RefObject } from 'react'
import { PIN_LENGTH } from './lib/auth'

/**
 * PIN-Eingabe wie beim Handy: 6 Punkte, Ziffernblock auf dem Handy.
 * Das echte Eingabefeld ist unsichtbar und bewusst kein Passwortfeld,
 * damit iPhone & Co. keine „starken Passwörter“ vorschlagen.
 */
export function PinInput({ label, value, onChange, inputRef }: { label: string; value: string; onChange: (v: string) => void; inputRef?: RefObject<HTMLInputElement | null> }) {
  const ownRef = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? ownRef
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-gray-700">{label}</span>
      <div className="relative" onClick={() => ref.current?.focus()}>
        <input
          ref={ref}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={PIN_LENGTH}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          name="pin-code"
          data-1p-ignore
          data-lpignore="true"
          data-form-type="other"
          value={value}
          onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, PIN_LENGTH))}
          className="peer absolute inset-0 h-full w-full cursor-pointer text-base text-transparent caret-transparent opacity-0"
          aria-label={label}
        />
        <div className="flex justify-center gap-3 rounded-xl border border-baby-200 bg-white py-4 peer-focus:border-baby-500 peer-focus:ring-2 peer-focus:ring-baby-200">
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
            <span key={i} className={`h-4 w-4 rounded-full border-2 transition ${i < value.length ? 'border-baby-600 bg-baby-600' : 'border-baby-300'}`} />
          ))}
        </div>
      </div>
    </div>
  )
}

