export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-lg space-y-3 p-4 text-sm text-gray-700">
      <a href="#/" className="text-pink-700 underline">← Zurück</a>
      <h1 className="text-2xl font-bold text-gray-900">Datenschutz</h1>
      <p>Diese App ist ein privates Planungswerkzeug für einen geschlossenen Freundeskreis.</p>
      <p><b>Gespeicherte Daten:</b> Benutzername, Passwort (verschlüsselt), sowie alles, was ihr selbst eintragt (Ideen, Abstimmungen, Termine, Aufgaben, Ausgaben, freiwillige Angaben zu Ernährung/Allergien).</p>
      <p><b>Speicherort:</b> Supabase (Rechenzentrum Frankfurt, EU) als Auftragsverarbeiter. Die Webseite selbst wird über GitHub Pages ausgeliefert.</p>
      <p><b>Zugriff:</b> Nur eingeladene Mitglieder einer Planung können deren Inhalte sehen. Es gibt keine Werbung, kein Tracking und keine Weitergabe an Dritte.</p>
      <p><b>Löschen:</b> Die Orga kann eine Planung samt aller Inhalte löschen. Du kannst jederzeit austreten; für eine vollständige Kontolöschung wende dich an die Orga.</p>
    </div>
  )
}
