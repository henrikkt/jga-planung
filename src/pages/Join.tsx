import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { Empty } from '../ui'

export default function JoinPage() {
  const { token = '' } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    supabase.rpc('accept_invite', { p_token: token }).then(({ data, error }) => {
      if (cancelled) return
      if (error) setError(error.message)
      else navigate(`/e/${data}`, { replace: true })
    })
    return () => { cancelled = true }
  }, [token, navigate])

  return (
    <div className="mx-auto max-w-lg p-4 pt-10">
      {error ? (
        <Empty>
          {error}<br />Bitte die Orga um einen neuen Link.
          <br /><a className="mt-3 inline-block text-baby-700 underline" href="#/">Zur Übersicht</a>
        </Empty>
      ) : <p className="text-center text-baby-400">Einladung wird angenommen …</p>}
    </div>
  )
}
