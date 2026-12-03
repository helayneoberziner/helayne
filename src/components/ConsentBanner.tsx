import { useEffect, useState } from "react"
import { CONSENT_EVENT, getConsent, setConsent } from "@/lib/consent"

// Banner LGPD: "Aceitar" e "Recusar" com o mesmo peso visual; sem escolha, nada é medido.
export default function ConsentBanner() {
  const [open, setOpen] = useState(() => getConsent() === null)
  useEffect(() => {
    const sync = () => setOpen(getConsent() === null)
    window.addEventListener(CONSENT_EVENT, sync)
    return () => window.removeEventListener(CONSENT_EVENT, sync)
  }, [])
  if (!open) return null

  const btn = "rounded-full border border-white/70 px-5 py-2 text-sm font-semibold text-white transition hover:bg-white hover:text-black focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
  return (
    <div role="dialog" aria-label="Aviso de cookies" className="fixed inset-x-3 bottom-3 z-[9999] mx-auto flex max-w-3xl flex-col gap-3 rounded-2xl bg-neutral-900/95 p-4 text-sm text-white shadow-2xl backdrop-blur sm:flex-row sm:items-center sm:gap-5">
      <p className="flex-1 leading-relaxed">
        Uso cookies de estatística (Google) e um contador próprio para saber quantas pessoas visitam o site. Só começo a medir se você aceitar. Veja a{" "}
        <a href="/privacidade" className="underline underline-offset-2">política de privacidade</a>.
      </p>
      <div className="flex gap-2">
        <button type="button" className={btn} onClick={() => setConsent("denied")}>Recusar</button>
        <button type="button" className={btn} onClick={() => setConsent("granted")}>Aceitar</button>
      </div>
    </div>
  )
}
