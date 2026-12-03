// Consentimento de cookies/estatísticas (LGPD): nada é medido antes do "Aceitar".
// Guarda só a escolha ("granted" | "denied") no navegador; sem escolha (null) também não mede.
const KEY = "feca_consent"
const VISITOR_KEY = "feca_visitor"
const GTM_ID = "GTM-KTG388XN"
export const CONSENT_EVENT = "feca-consent-change"

export type Consent = "granted" | "denied" | null

export const getConsent = (): Consent => {
  try {
    const v = localStorage.getItem(KEY)
    return v === "granted" || v === "denied" ? v : null
  } catch {
    return null
  }
}

let googleLoaded = false

/** Apaga o id anônimo do contador próprio e os cookies do Google Analytics. */
const clearIdentifiers = () => {
  try {
    localStorage.removeItem(VISITOR_KEY)
  } catch {
    /* sem localStorage: nada a apagar */
  }
  const parts = location.hostname.split(".")
  const domains = ["", location.hostname, ...parts.map((_, i) => "." + parts.slice(i).join(".")).filter((d) => d.split(".").length > 2)]
  for (const name of document.cookie.split(";").map((c) => c.split("=")[0].trim())) {
    if (!/^(_ga|_gid|_gat|_gcl)/.test(name)) continue
    for (const d of domains) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? "; domain=" + d : ""}`
  }
}

export const setConsent = (value: "granted" | "denied") => {
  try {
    localStorage.setItem(KEY, value)
  } catch {
    /* sem localStorage: a escolha vale só nesta visita */
  }
  if (value === "denied") {
    clearIdentifiers()
    if (googleLoaded) return location.reload() // a tag já carregada não dá para descarregar
  }
  window.dispatchEvent(new Event(CONSENT_EVENT))
}

/** Abre o banner de novo (link "Preferências de cookies" no rodapé). Até escolher, nada é medido. */
export const reopenConsent = () => {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignora */
  }
  window.dispatchEvent(new Event(CONSENT_EVENT))
}

/** Carrega a tag do Google (GTM) só depois do aceite; Consent Mode libera apenas estatísticas. */
export const loadGoogleTag = () => {
  if (googleLoaded) return
  googleLoaded = true
  const w = window as unknown as { dataLayer: unknown[] }
  w.dataLayer = w.dataLayer || []
  // O GTM exige o objeto `arguments`, não um array.
  function gtag() {
    // eslint-disable-next-line prefer-rest-params
    w.dataLayer.push(arguments)
  }
  const call = gtag as (...args: unknown[]) => void
  call("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "denied" })
  call("consent", "update", { analytics_storage: "granted" })
  call("js", new Date())
  const s = document.createElement("script")
  s.async = true
  s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`
  document.head.appendChild(s)
}
