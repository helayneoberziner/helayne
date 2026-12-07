import { useEffect, useState } from "react"
import "@fontsource/inter/latin-400.css"
import "@fontsource/inter/latin-600.css"
import "@fontsource/inter/latin-900.css"
import { supabase } from "@/lib/supabase"
import { formatBRL, hasOptions, normalize, type ProposalContent } from "@/lib/proposal"

type Public = { brand_name: string; content: ProposalContent; total_value: number | null; published_at: string; expires_at: string }

const ink = "#f2efe9"
const accent = "#e2789a"
const muted = "rgb(242 239 233 / 0.62)"
const line = "1px solid rgb(242 239 233 / 0.14)"
const font = "Inter, ui-sans-serif, system-ui, sans-serif"
const date = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" })

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ borderTop: line, padding: "28px 0" }}>
      <h2 style={{ color: accent, fontSize: 12, fontWeight: 600, letterSpacing: "0.2em", textTransform: "uppercase", margin: "0 0 14px" }}>{title}</h2>
      {children}
    </section>
  )
}

function Items({ rows }: { rows: ProposalContent["deliverables"] }) {
  return (
    <div>
      {rows.map((d, i) => (
        <div key={i} style={{ display: "flex", gap: 14, padding: "10px 0", borderBottom: line }}>
          <strong style={{ color: accent, minWidth: 28 }}>{d.quantity}</strong>
          <span>
            <strong>{d.item}</strong>
            {d.details && <span style={{ display: "block", color: muted, fontSize: 14, marginTop: 2 }}>{d.details}</span>}
          </span>
        </div>
      ))}
    </div>
  )
}

/** Orçamento público da Helayne: /orcamento/<slug>. Só mostra o que foi publicado; o resto do sistema exige login. */
export default function ProposalPage() {
  const slug = decodeURIComponent(location.pathname.split("/")[2] ?? "")
  const [data, setData] = useState<Public | null | undefined>(undefined)

  useEffect(() => {
    document.title = "Orçamento · Helayne Oberziner"
    const robots = document.createElement("meta")
    robots.name = "robots"
    robots.content = "noindex,nofollow"
    document.head.appendChild(robots)
    document.body.style.background = "#111111"
    void supabase.rpc("get_proposal", { _slug: slug }).then(({ data: d }) => setData((d as Public | null) ?? null))
    return () => robots.remove()
  }, [slug])

  const wrap: React.CSSProperties = { minHeight: "100svh", background: "#111111", color: ink, fontFamily: font, padding: "32px 20px 64px" }

  if (data === undefined) return <div style={{ ...wrap, color: muted }}>Carregando...</div>
  if (!data)
    return (
      <div style={wrap}>
        <div style={{ maxWidth: 560, margin: "15vh auto 0" }}>
          <h1 style={{ fontSize: 40, fontWeight: 900, textTransform: "uppercase", margin: 0 }}>Orçamento não encontrado</h1>
          <p style={{ color: muted, marginTop: 12 }}>Esse link não existe ou foi retirado. Peça um novo para a Helayne.</p>
        </div>
      </div>
    )

  const c = normalize(data.content)
  const two = hasOptions(c)
  const expired = new Date(data.expires_at).getTime() < Date.now()
  const notIncluded = c.not_included.filter(Boolean)

  return (
    <div style={wrap}>
      <main style={{ maxWidth: 720, margin: "0 auto" }}>
        <p style={{ color: accent, fontSize: 12, fontWeight: 600, letterSpacing: "0.2em", textTransform: "uppercase", margin: 0 }}>Helayne Oberziner ✦ Orçamento</p>
        <h1 style={{ fontSize: "clamp(34px, 8vw, 64px)", fontWeight: 900, lineHeight: 0.98, letterSpacing: "-0.03em", textTransform: "uppercase", margin: "18px 0 12px" }}>{c.headline || `Parceria com ${data.brand_name}`}</h1>
        <p style={{ color: muted, margin: 0 }}>
          Para {data.brand_name} · {date(data.published_at)}
        </p>
        {c.summary && <p style={{ fontSize: 18, lineHeight: 1.55, margin: "24px 0 0" }}>{c.summary}</p>}

        {c.context && (
          <Section title="O que vocês precisam">
            <p style={{ margin: 0, lineHeight: 1.6, color: muted }}>{c.context}</p>
          </Section>
        )}

        {c.deliverables.length > 0 && (
          <Section title={two ? "Entregas em todas as opções" : "Entregas"}>
            <Items rows={c.deliverables} />
          </Section>
        )}

        {c.schedule.length > 0 && (
          <Section title="Cronograma">
            {c.schedule.map((s, i) => (
              <p key={i} style={{ margin: "0 0 8px" }}>
                <strong>{s.phase}</strong> <span style={{ color: muted }}>· {s.date}</span>
              </p>
            ))}
          </Section>
        )}

        {c.usage_rights && (
          <Section title="Direitos de uso">
            <p style={{ margin: 0, lineHeight: 1.6 }}>{c.usage_rights}</p>
          </Section>
        )}
        {c.exclusivity && (
          <Section title="Exclusividade">
            <p style={{ margin: 0, lineHeight: 1.6 }}>{c.exclusivity}</p>
          </Section>
        )}

        {notIncluded.length > 0 && (
          <Section title="Não incluso">
            <ul style={{ margin: 0, paddingLeft: 18, lineHeight: 1.7, color: muted }}>
              {notIncluded.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </Section>
        )}

        <Section title="Investimento">
          {two ? (
            <div style={{ display: "grid", gap: 12 }}>
              {c.options.map((o, i) => (
                <div key={i} style={{ border: line, borderRadius: 20, padding: 18, background: "#1d1a1b" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", alignItems: "baseline" }}>
                    <strong style={{ fontSize: 20, textTransform: "uppercase" }}>{o.name}</strong>
                    <span style={{ color: accent, fontSize: 24, fontWeight: 900 }}>{formatBRL(o.value)}</span>
                  </div>
                  {o.description && <p style={{ color: muted, margin: "8px 0 0" }}>{o.description}</p>}
                  {o.deliverables?.length > 0 && <Items rows={o.deliverables} />}
                </div>
              ))}
            </div>
          ) : (
            <p style={{ color: accent, fontSize: 44, fontWeight: 900, letterSpacing: "-0.03em", margin: 0 }}>{formatBRL(data.total_value)}</p>
          )}
          {c.payment_terms && <p style={{ margin: "16px 0 0", color: muted }}>{c.payment_terms}</p>}
        </Section>

        {c.addons.length > 0 && (
          <Section title="Extras opcionais">
            {c.addons.map((a, i) => (
              <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "10px 0", borderBottom: line }}>
                <span>
                  <strong>{a.name}</strong>
                  {a.description && <span style={{ color: muted }}> · {a.description}</span>}
                </span>
                <strong style={{ whiteSpace: "nowrap" }}>+ {formatBRL(a.value)}</strong>
              </div>
            ))}
          </Section>
        )}

        <p style={{ borderTop: line, paddingTop: 20, color: muted, fontSize: 14, margin: 0 }}>
          {expired ? `Este orçamento venceu em ${date(data.expires_at)}. Fale com a Helayne para atualizar.` : `Válido até ${date(data.expires_at)}.`}
        </p>
      </main>
    </div>
  )
}
