import { useCallback, useEffect, useState } from "react"
import { supabase } from "@/lib/supabase"
import { formatBRL, hasOptions, normalize, proposalSlug, proposalUrl, totalOf, type Line, type Proposal, type ProposalContent } from "@/lib/proposal"
import { btn, btnGhost, card, field } from "./ui"

const label = "mb-1 block text-xs font-semibold uppercase tracking-wide text-neutral-600"
const when = (iso: string) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit" })

/** Linhas editáveis (entregas, cronograma, opções, extras): cada linha tem os campos dados; o X remove. */
function Rows<T extends Record<string, string | number | Line[]>>({ rows, fields, blank, onChange, addLabel }: { rows: T[]; fields: { key: keyof T & string; ph: string; num?: boolean; wide?: boolean }[]; blank: T; onChange: (r: T[]) => void; addLabel: string }) {
  const set = (i: number, k: string, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: fields.find((f) => f.key === k)?.num ? Number(v.replace(",", ".")) || 0 : v } : r)))
  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={i} className="flex items-start gap-2 rounded-2xl bg-pink-50 p-2">
          <div className="grid flex-1 gap-2 sm:grid-cols-3">
            {fields.map((f) => (
              <input key={f.key} className={`${field} ${f.wide ? "sm:col-span-3" : ""}`} placeholder={f.ph} inputMode={f.num ? "decimal" : undefined} value={String(r[f.key] ?? "")} onChange={(e) => set(i, f.key, e.target.value)} />
            ))}
          </div>
          <button type="button" aria-label="Remover" className="min-h-11 px-2 text-lg text-neutral-500" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            ✕
          </button>
        </div>
      ))}
      <button type="button" className={btnGhost} onClick={() => onChange([...rows, blank])}>
        + {addLabel}
      </button>
    </div>
  )
}

function Editor({ p, onBack, onChange }: { p: Proposal; onBack: () => void; onChange: () => void }) {
  const [c, setC] = useState<ProposalContent>(() => normalize(p.content))
  const [brand, setBrand] = useState(p.brand_name)
  const [total, setTotal] = useState(String(p.total_value ?? ""))
  const [status, setStatus] = useState(p.status)
  const [publishedAt, setPublishedAt] = useState(p.published_at)
  const [msg, setMsg] = useState("")
  const [busy, setBusy] = useState(false)
  const up = <K extends keyof ProposalContent>(k: K, v: ProposalContent[K]) => setC((x) => ({ ...x, [k]: v }))
  const link = proposalUrl(p.slug)
  const twoOptions = hasOptions(c)

  const save = async (next: "draft" | "published" = status) => {
    setBusy(true)
    setMsg("")
    const value = totalOf(c, Number(total.replace(",", ".")) || null)
    if (next === "published" && (!c.headline.trim() || !value)) {
      setBusy(false)
      return setMsg("Para publicar, preencha o título e o valor.")
    }
    if (c.options.length === 1) {
      setBusy(false)
      return setMsg("Use 2 opções ou nenhuma (com 1 só, apague a opção e use o valor único).")
    }
    const at = next === "published" ? (publishedAt ?? new Date().toISOString()) : publishedAt
    const { error } = await supabase.from("proposals").update({ brand_name: brand.trim() || p.brand_name, content: c, total_value: value, status: next, published_at: at, updated_at: new Date().toISOString() }).eq("id", p.id)
    setBusy(false)
    if (error) return setMsg("Não consegui salvar agora.")
    setStatus(next)
    setPublishedAt(at)
    setMsg(next === "published" ? "Publicado. O link já funciona." : "Salvo.")
    onChange()
  }

  const copy = async () => {
    await navigator.clipboard.writeText(link).catch(() => null)
    setMsg("Link copiado.")
  }

  const remove = async () => {
    if (!confirm("Excluir este orçamento? O link deixa de funcionar.")) return
    const { error } = await supabase.from("proposals").delete().eq("id", p.id)
    if (error) return setMsg("Não consegui excluir.")
    onChange()
    onBack()
  }

  return (
    <div className="space-y-4">
      <button className="text-sm underline" onClick={onBack}>
        ← Orçamentos
      </button>
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-xs font-bold ${status === "published" ? "bg-pink-600 text-white" : "bg-neutral-200 text-neutral-700"}`}>{status === "published" ? "Publicado" : "Rascunho"}</span>
          {status === "published" && (
            <>
              <button className={btnGhost} onClick={copy}>
                Copiar link
              </button>
              <a className={btnGhost} href={link} target="_blank" rel="noopener">
                Abrir
              </a>
            </>
          )}
        </div>
        {c.price_rationale && (
          <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">
            <strong>Como a IA chegou no valor (só você vê):</strong> {c.price_rationale}
          </p>
        )}
        <div>
          <label className={label}>Marca</label>
          <input className={field} value={brand} onChange={(e) => setBrand(e.target.value)} />
        </div>
        <div>
          <label className={label}>Título</label>
          <input className={field} value={c.headline} onChange={(e) => up("headline", e.target.value)} />
        </div>
        <div>
          <label className={label}>Resumo</label>
          <textarea className={field} rows={3} value={c.summary} onChange={(e) => up("summary", e.target.value)} />
        </div>
        <div>
          <label className={label}>O que a marca precisa</label>
          <textarea className={field} rows={3} value={c.context} onChange={(e) => up("context", e.target.value)} />
        </div>
        <div>
          <label className={label}>Entregas</label>
          <Rows rows={c.deliverables} fields={[{ key: "quantity", ph: "Qtd" }, { key: "item", ph: "Entrega" }, { key: "details", ph: "Detalhes (duração, formato...)", wide: true }]} blank={{ item: "", quantity: "", details: "" }} onChange={(r) => up("deliverables", r)} addLabel="entrega" />
        </div>
        <div>
          <label className={label}>Cronograma</label>
          <Rows rows={c.schedule} fields={[{ key: "phase", ph: "Etapa" }, { key: "date", ph: "Data ou prazo" }]} blank={{ phase: "", date: "" }} onChange={(r) => up("schedule", r)} addLabel="etapa" />
        </div>
        <div>
          <label className={label}>Direitos de uso</label>
          <textarea className={field} rows={2} value={c.usage_rights} onChange={(e) => up("usage_rights", e.target.value)} />
        </div>
        <div>
          <label className={label}>Exclusividade</label>
          <input className={field} value={c.exclusivity} onChange={(e) => up("exclusivity", e.target.value)} />
        </div>
        <div>
          <label className={label}>Não incluso (um por linha)</label>
          <textarea className={field} rows={3} value={c.not_included.join("\n")} onChange={(e) => up("not_included", e.target.value.split("\n"))} />
        </div>
        <div>
          <label className={label}>Pagamento</label>
          <textarea className={field} rows={2} value={c.payment_terms} onChange={(e) => up("payment_terms", e.target.value)} />
        </div>
        <div>
          <label className={label}>Duas opções de pacote (deixe vazio para valor único)</label>
          <Rows rows={c.options} fields={[{ key: "name", ph: "Nome da opção" }, { key: "value", ph: "Valor (R$)", num: true }, { key: "description", ph: "O que inclui", wide: true }]} blank={{ name: "", description: "", value: 0, deliverables: [] }} onChange={(r) => up("options", r)} addLabel="opção" />
        </div>
        <div>
          <label className={label}>Extras opcionais</label>
          <Rows rows={c.addons} fields={[{ key: "name", ph: "Extra" }, { key: "value", ph: "Valor (R$)", num: true }, { key: "description", ph: "Descrição", wide: true }]} blank={{ name: "", description: "", value: 0 }} onChange={(r) => up("addons", r)} addLabel="extra" />
        </div>
        {!twoOptions && (
          <div>
            <label className={label}>Valor total (R$)</label>
            <input className={field} inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} />
          </div>
        )}
        {msg && <p className="text-sm text-pink-700">{msg}</p>}
        <div className="flex flex-wrap gap-2">
          <button className={btn} disabled={busy} onClick={() => save(status)}>
            Salvar
          </button>
          {status === "draft" ? (
            <button className={`${btn} !bg-pink-600`} disabled={busy} onClick={() => save("published")}>
              Publicar e gerar link
            </button>
          ) : (
            <button className={btnGhost} disabled={busy} onClick={() => save("draft")}>
              Despublicar
            </button>
          )}
          <button className={`${btnGhost} ml-auto !text-red-700`} onClick={remove}>
            Excluir
          </button>
        </div>
      </div>
    </div>
  )
}

function Prices() {
  const [open, setOpen] = useState(false)
  const [v, setV] = useState("")
  const [msg, setMsg] = useState("")
  useEffect(() => {
    if (open) void supabase.from("proposal_settings").select("value").eq("key", "prices").maybeSingle().then(({ data }) => setV(data?.value ?? ""))
  }, [open])
  const save = async () => {
    const { error } = await supabase.from("proposal_settings").upsert({ key: "prices", value: v, updated_at: new Date().toISOString() })
    setMsg(error ? "Não consegui salvar." : "Salvo. A IA já usa estes preços.")
  }
  return (
    <div className={card}>
      <button className="text-sm font-semibold underline" onClick={() => setOpen(!open)}>
        {open ? "Fechar" : "Meus preços de referência"}
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-sm text-neutral-600">Escreva do seu jeito, um preço por linha. Ex.: “Reels até 30s: R$ 1.200”, “Pacote 3 reels + stories: R$ 3.000”, “Uso em anúncios pagos por 3 meses: +30%”. Só a IA lê; a marca nunca vê.</p>
          <textarea className={field} rows={8} value={v} onChange={(e) => setV(e.target.value)} />
          <button className={btn} onClick={save}>
            Salvar preços
          </button>
          {msg && <p className="text-sm text-pink-700">{msg}</p>}
        </div>
      )}
    </div>
  )
}

/** Aba Orçamentos: cola a conversa com a marca, a IA monta o orçamento, você ajusta e publica um link (supabase/migrations/0004_orcamentos.sql). */
export default function Proposals() {
  const [rows, setRows] = useState<Proposal[] | null>(null)
  const [err, setErr] = useState("")
  const [openId, setOpenId] = useState<string | null>(null)
  const [brand, setBrand] = useState("")
  const [request, setRequest] = useState("")
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState(false)
  const [genErr, setGenErr] = useState("")

  const load = useCallback(async () => {
    const { data, error } = await supabase.from("proposals").select("*").order("created_at", { ascending: false }).limit(200)
    if (error) return setErr("Não consegui ler os orçamentos. Falta rodar a migração 0004_orcamentos.sql no Supabase?")
    setErr("")
    setRows(data as Proposal[])
  }, [])
  useEffect(() => void load(), [load])

  const generate = async () => {
    setBusy(true)
    setGenErr("")
    try {
      const { data: s } = await supabase.auth.getSession()
      const { data: pr } = await supabase.from("proposal_settings").select("value").eq("key", "prices").maybeSingle()
      const res = await fetch("/api/proposal", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token ?? ""}` },
        body: JSON.stringify({ brand, request, notes, prices: pr?.value ?? "" }),
        signal: AbortSignal.timeout(90_000),
      })
      const out = await res.json().catch(() => null)
      if (!res.ok || !out?.content) throw new Error(out?.error ?? "Não consegui gerar agora.")
      const { suggested_value, ...raw } = out.content as ProposalContent & { suggested_value?: number }
      const content = normalize(raw)
      const { data, error } = await supabase
        .from("proposals")
        .insert({ slug: proposalSlug(brand), brand_name: brand.trim(), request, content, total_value: totalOf(content, Number(suggested_value) || null), status: "draft" })
        .select("id")
        .single()
      if (error || !data) throw new Error("A IA gerou, mas não consegui salvar.")
      setBrand("")
      setRequest("")
      setNotes("")
      await load()
      setOpenId(data.id)
    } catch (e) {
      setGenErr(e instanceof Error ? e.message : "Não consegui gerar agora.")
    }
    setBusy(false)
  }

  if (err) return <p className={`${card} text-sm text-pink-700`}>{err}</p>
  if (!rows) return <p className="text-sm text-neutral-600">Carregando...</p>

  const open = rows.find((r) => r.id === openId)
  if (open) return <Editor key={open.id} p={open} onBack={() => setOpenId(null)} onChange={() => void load()} />

  return (
    <div className="space-y-4">
      <div className={`${card} space-y-3`}>
        <h2 className="text-lg font-black">Novo orçamento</h2>
        <input className={field} placeholder="Nome da marca" value={brand} onChange={(e) => setBrand(e.target.value)} />
        <textarea className={field} rows={7} placeholder="Cole aqui a conversa com a marca (WhatsApp, e-mail) ou descreva o que eles querem: entregas, datas, uso do conteúdo..." value={request} onChange={(e) => setRequest(e.target.value)} />
        <input className={field} placeholder="Observações para a IA (opcional): ex. duas opções de valor" value={notes} onChange={(e) => setNotes(e.target.value)} />
        {genErr && <p className="text-sm text-pink-700">{genErr}</p>}
        <button className={btn} disabled={busy || brand.trim().length < 2 || request.trim().length < 20} onClick={generate}>
          {busy ? "Montando com IA... (até 1 min)" : "Montar orçamento com IA"}
        </button>
      </div>
      <Prices />
      {rows.length === 0 ? (
        <p className={`${card} text-sm text-neutral-600`}>Nenhum orçamento ainda.</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id}>
              <button className={`${card} w-full text-left`} onClick={() => setOpenId(r.id)}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h3 className="font-bold">{r.brand_name}</h3>
                  <span className="text-xs text-neutral-500">{when(r.created_at)}</span>
                </div>
                <p className="text-sm text-neutral-600">{r.content?.headline || "Sem título"}</p>
                <p className="mt-1 text-sm">
                  <span className={`mr-2 rounded-full px-2 py-0.5 text-xs font-bold ${r.status === "published" ? "bg-pink-600 text-white" : "bg-neutral-200 text-neutral-700"}`}>{r.status === "published" ? "Publicado" : "Rascunho"}</span>
                  {hasOptions(normalize(r.content)) ? "a partir de " : ""}
                  {formatBRL(r.total_value)}
                </p>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
