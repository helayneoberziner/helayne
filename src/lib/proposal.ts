// Orçamentos da Helayne: formato do conteúdo (coluna proposals.content) e utilitários usados pelo painel e pela página pública.

export type Line = { item: string; quantity: string; details: string }
export type Named = { name: string; description: string; value: number }

export type ProposalContent = {
  headline: string
  summary: string
  context: string
  deliverables: Line[]
  schedule: { phase: string; date: string }[]
  usage_rights: string
  exclusivity: string
  not_included: string[]
  payment_terms: string
  /** Duas versões do pacote (ex.: só reels x reels + stories). `deliverables` da opção é só o que ela acrescenta. */
  options: (Named & { deliverables: Line[] })[]
  /** Extras opcionais, cada um com o seu valor. */
  addons: Named[]
  /** Justificativa de preço: interna, a página pública não recebe. */
  price_rationale: string
}

export const emptyContent: ProposalContent = {
  headline: "",
  summary: "",
  context: "",
  deliverables: [],
  schedule: [],
  usage_rights: "",
  exclusivity: "",
  not_included: [],
  payment_terms: "50% na aprovação do orçamento e 50% na entrega do conteúdo.",
  options: [],
  addons: [],
  price_rationale: "",
}

export type Proposal = {
  id: string
  slug: string
  status: "draft" | "published"
  brand_name: string
  request: string
  content: ProposalContent
  total_value: number | null
  validity_days: number
  published_at: string | null
  created_at: string
}

export const formatBRL = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }))

export const hasOptions = (c: Pick<ProposalContent, "options">) => (c.options?.length ?? 0) >= 2

/** Com duas opções o total vira "a partir de" (a menor); senão vale o valor digitado. */
export const totalOf = (c: ProposalContent, typed: number | null) => (hasOptions(c) ? Math.min(...c.options.map((o) => Number(o.value) || 0)) : typed)

// O link abre sem login: o sufixo aleatório impede que alguém chegue nele chutando o nome da marca.
export const proposalSlug = (brand: string) => {
  const base =
    brand
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 40) || "orcamento"
  const token = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => "abcdefghijkmnpqrstuvwxyz23456789"[b % 32]).join("")
  return `${base}-${token}`
}

export const proposalUrl = (slug: string) => `${location.origin}/orcamento/${slug}`

/** Garante todos os campos (a IA ou um registro antigo pode omitir algum). */
export const normalize = (raw: Partial<ProposalContent> | null | undefined): ProposalContent => ({ ...emptyContent, ...(raw ?? {}) })
