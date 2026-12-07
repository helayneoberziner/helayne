/*
 * Monta o orçamento da Helayne com IA (POST /api/proposal). SÓ para quem está logado no painel /feca e é admin:
 * o navegador manda o token da sessão em `authorization`; a função confere o token e o `is_admin()` no Supabase antes de gastar IA.
 * Não grava nada: devolve o conteúdo e o painel salva (com as regras RLS de admin).
 *
 * Variáveis na Vercel:
 *   GEMINI_API_KEY   chave do Google Gemini (a mesma do site da Racun serve; o plano gratuito basta)
 */
const SB = process.env.VITE_SUPABASE_URL ?? "https://ejledeusgkdwfnxydbku.supabase.co"
const ANON = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "sb_publishable_oMk7EO8dhmI6p8PjN4772A_EgkWp7Uy"

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })
const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\r\n/g, "\n").trim().slice(0, max) : "")

/** Token válido e usuário na tabela admins. Sem isso, nenhuma IA roda. */
const isAdmin = async (token: string) => {
  if (!token) return false
  const headers = { apikey: ANON, authorization: `Bearer ${token}`, "content-type": "application/json" }
  const user = await fetch(`${SB}/auth/v1/user`, { headers, signal: AbortSignal.timeout(8000) }).catch(() => null)
  if (!user?.ok) return false
  const r = await fetch(`${SB}/rest/v1/rpc/is_admin`, { method: "POST", headers, body: "{}", signal: AbortSignal.timeout(8000) }).catch(() => null)
  return r?.ok === true && (await r.json().catch(() => false)) === true
}

const str = { type: "string" }
const obj = (props: Record<string, unknown>) => ({ type: "object", additionalProperties: false, required: Object.keys(props), properties: props })
const lines = { type: "array", items: obj({ item: str, quantity: str, details: str }) }
const named = { name: str, description: str, value: { type: "number" } }

const schema = obj({
  headline: str,
  summary: str,
  context: str,
  deliverables: lines,
  schedule: { type: "array", items: obj({ phase: str, date: str }) },
  usage_rights: str,
  exclusivity: str,
  not_included: { type: "array", items: str },
  payment_terms: str,
  options: { type: "array", items: obj({ ...named, deliverables: lines }) },
  addons: { type: "array", items: obj(named) },
  suggested_value: { type: "number" },
  price_rationale: str,
})

const buildPrompt = (b: { brand: string; notes: string; request: string; prices: string }) => {
  const today = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })
  return `Você é a assistente comercial da Helayne Oberziner, criadora de conteúdo (UGC, reels, fotos e parcerias com marcas) de Santa Catarina.
A partir da conversa abaixo com a marca, monte um orçamento claro, objetivo e profissional, escrito na voz da Helayne (primeira pessoa do plural ou impessoal, nunca "a agência").

Regras OBRIGATÓRIAS:
- Português do Brasil com acentuação correta, tom simpático e direto, frases curtas. Nunca use o caractere hífen "-" nos textos.
- Use SOMENTE o que a marca pediu e o que a Helayne entrega. Não invente datas, quantidades, produtos ou nomes que não estejam na conversa. Se algo não foi dito, use "" ou "A combinar".
- headline: título curto da parceria (ex.: "3 reels para o lançamento da Marca X").
- summary: 2 frases sobre o que será feito e entregue. context: o que a marca precisa, em 1 parágrafo curto.
- deliverables: cada item é algo que a marca recebe e pode conferir. quantity só o número ("3") ou "" quando não se conta; item com nome objetivo ("Reels", "Stories com link", "Fotos editadas"); details com duração, formato e proporção (ex.: 9:16), rodadas de ajuste, se publica no perfil dela ou só entrega o arquivo, quando a conversa disser.
- schedule: marcos com data ou prazo contado a partir de um evento claro (ex.: "Até 5 dias úteis após o recebimento do produto"). Nunca "imediato" ou "logo após".
- usage_rights: onde e por quanto tempo a marca pode usar o conteúdo (ex.: "Uso orgânico no perfil da marca por 6 meses"). Tráfego pago só se a conversa disser; senão "Uso no perfil da Helayne e repost orgânico pela marca. Uso em anúncios pagos a combinar".
- exclusivity: se a marca pediu exclusividade, descreva a categoria e o prazo; senão "Sem exclusividade".
- not_included: itens concretos que costumam gerar dúvida (ex.: "Envio e custo do produto para gravação", "Uso do conteúdo em anúncios pagos", "Viagens fora de Santa Catarina").
- payment_terms: frase completa. Padrão: "50% na aprovação do orçamento e 50% na entrega do conteúdo." Use outra condição só se a conversa disser.
- Valor: sugira suggested_value em reais com base na tabela de preços abaixo, comparando volume, formato e direitos de uso. Sem tabela, estime pelo mercado brasileiro de creators e diga isso em price_rationale. price_rationale: 1 a 3 frases INTERNAS (a marca não vê) explicando de onde veio o valor.
- options: monte DUAS opções só quando a conversa ou as observações pedirem duas versões ou dois valores (a opção 1 é a mais enxuta, a 2 a mais completa). Senão options fica []. Com duas opções, deliverables do topo recebem SÓ o que está nas duas; o que existe em uma opção só vai em options[].deliverables dela. suggested_value é o da opção 1.
- addons: extras opcionais citados na conversa (ex.: stories extras, uso em anúncios, entrega de arquivos brutos), cada um com value em reais. Senão addons fica []. Extra nunca entra em deliverables, options nem suggested_value.

Data de hoje: ${today}
Marca: ${b.brand}
Observações da Helayne: ${b.notes || "nenhuma"}

Tabela de preços da Helayne:
${b.prices || "nenhuma cadastrada"}

Conversa com a marca:
"""
${b.request}
"""`
}

// Em ordem de preferência; pula para o próximo quando um modelo está sobrecarregado ou sem cota.
const MODELS = ["gemini-3.5-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-flash-lite-latest"]

const askAi = async (prompt: string, key: string): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> => {
  let last = "A IA não respondeu"
  for (const model of MODELS) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, ...(model.startsWith("gemini-3") ? { thinkingConfig: { thinkingLevel: "low" } } : {}) },
      }),
      signal: AbortSignal.timeout(40_000),
    }).catch(() => null)
    if (!res) {
      last = "tempo esgotado"
      continue
    }
    const out = await res.json().catch(() => null)
    if ([404, 429, 503].includes(res.status)) {
      last = out?.error?.message ?? `Gemini respondeu ${res.status}`
      continue
    }
    if (res.status === 400 || res.status === 403) return { ok: false, status: 500, error: "Chave do Gemini inválida ou sem acesso. Confira GEMINI_API_KEY na Vercel." }
    if (!res.ok) return { ok: false, status: 502, error: "Erro na IA. Tente de novo." }
    const cand = out?.candidates?.[0]
    if (!cand || cand.finishReason === "SAFETY") return { ok: false, status: 422, error: "A IA recusou este pedido. Reformule o texto." }
    if (cand.finishReason === "MAX_TOKENS") return { ok: false, status: 502, error: "A resposta ficou longa demais. Tente com um texto menor." }
    const raw = (cand.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("")
    try {
      return { ok: true, data: JSON.parse(raw) }
    } catch {
      return { ok: false, status: 502, error: "A IA devolveu uma resposta ilegível. Tente de novo." }
    }
  }
  return { ok: false, status: 503, error: `A IA está sobrecarregada agora. Tente de novo em instantes. (${last})` }
}

export const POST = async (req: Request): Promise<Response> => {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "")
  if (!(await isAdmin(token))) return json({ error: "Sem acesso." }, 401)

  const key = process.env.GEMINI_API_KEY ?? ""
  if (!key) return json({ error: "Falta configurar GEMINI_API_KEY na Vercel." }, 500)

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null
  const brand = text(body?.brand, 120)
  const request = text(body?.request, 20000)
  if (brand.length < 2) return json({ error: "Informe o nome da marca." }, 400)
  if (request.length < 20) return json({ error: "Cole a conversa ou descreva o pedido com um pouco mais de detalhe." }, 400)

  const ai = await askAi(buildPrompt({ brand, request, notes: text(body?.notes, 3000), prices: text(body?.prices, 6000) }), key)
  if (!ai.ok) return json({ error: ai.error }, ai.status)
  return json({ ok: true, content: ai.data })
}
