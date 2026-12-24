// Mercado do leite no Brasil: leite comprado pelos laticínios (IBGE) e importações de lácteos (Comex Stat).
// Funções puras: sem rede e sem disco, para poder testar.

export const PAGINA_IBGE = 'https://www.ibge.gov.br/estatisticas/economicas/agricultura-e-pecuaria/9209-pesquisa-trimestral-do-leite.html'
export const PAGINA_COMEX = 'https://comexstat.mdic.gov.br/'
export const URL_COMEX = 'https://api-comexstat.mdic.gov.br/general'
export const URL_COMEX_DATA = 'https://api-comexstat.mdic.gov.br/general/dates/updated'

/** SIDRA, tabela 1086: leite adquirido (mil litros), 3 meses de cada trimestre, total das inspeções, Brasil e UFs. */
export function urlIbge(trimestres = 5) {
  return `https://apisidra.ibge.gov.br/values/t/1086/n1/all/n3/all/v/282/p/last%20${trimestres}/c12716/115233,115234,115235/c12529/118225?formato=json`
}

const SIGLAS = { 1: 'BR', 11: 'RO', 12: 'AC', 13: 'AM', 14: 'RR', 15: 'PA', 16: 'AP', 17: 'TO', 21: 'MA', 22: 'PI', 23: 'CE', 24: 'RN', 25: 'PB', 26: 'PE', 27: 'AL', 28: 'SE', 29: 'BA', 31: 'MG', 32: 'ES', 33: 'RJ', 35: 'SP', 41: 'PR', 42: 'SC', 43: 'RS', 50: 'MS', 51: 'MT', 52: 'GO', 53: 'DF' }
const MES_NO_TRIMESTRE = { 115233: 1, 115234: 2, 115235: 3 }

/** Posições (4 dígitos do SH) de lácteos e o nome curto mostrado no app. */
export const POSICOES = [
  { codigo: '0401', nome: 'Leite e creme (líquido)' },
  { codigo: '0402', nome: 'Leite em pó e condensado' },
  { codigo: '0403', nome: 'Iogurte e leites fermentados' },
  { codigo: '0404', nome: 'Soro de leite' },
  { codigo: '0405', nome: 'Manteiga' },
  { codigo: '0406', nome: 'Queijos' },
]

/**
 * Valor do SIDRA: número (mil litros); "-" = zero; "X" = sigilo (poucos informantes);
 * ".." / "..." = sem dado.
 */
export function lerValorIbge(v) {
  const t = String(v ?? '').trim()
  if (/^\d+$/.test(t)) return { milLitros: Number(t) }
  if (t === '-') return { milLitros: 0 }
  if (t === 'X') return { milLitros: null, sigilo: true }
  return { milLitros: null }
}

/** Linhas do SIDRA → { meses, locais: [{ sigla, nome, valores: { 'AAAA-MM': { milLitros, sigilo? } } }] } */
export function lerIbge(linhas) {
  if (!Array.isArray(linhas) || linhas.length < 2) throw new Error('Resposta do IBGE vazia')
  const cab = linhas[0]
  if (cab.D1C === undefined || cab.D3C === undefined || cab.D4C === undefined) throw new Error('Formato do IBGE mudou')
  const locais = new Map()
  const meses = new Set()
  for (const r of linhas.slice(1)) {
    const sigla = SIGLAS[Number(r.D1C)]
    const k = MES_NO_TRIMESTRE[Number(r.D4C)]
    const tri = /^(\d{4})(0[1-4])$/.exec(String(r.D3C))
    if (!sigla || !k || !tri) continue
    const mes = `${tri[1]}-${String((Number(tri[2]) - 1) * 3 + k).padStart(2, '0')}`
    meses.add(mes)
    const l = locais.get(sigla) ?? { sigla, nome: String(r.D1N), valores: {} }
    l.valores[mes] = lerValorIbge(r.V)
    locais.set(sigla, l)
  }
  if (!locais.has('BR')) throw new Error('IBGE sem o total do Brasil')
  const ordem = [...meses].sort()
  // Meses em que o Brasil ainda não tem número (trimestre não divulgado) ficam de fora.
  const comDado = ordem.filter((m) => locais.get('BR').valores[m]?.milLitros != null)
  return {
    meses: comDado,
    locais: [...locais.values()]
      .map((l) => ({ ...l, valores: Object.fromEntries(comDado.map((m) => [m, l.valores[m] ?? { milLitros: null }])) }))
      .sort((a, b) => (a.sigla === 'BR' ? -1 : b.sigla === 'BR' ? 1 : a.nome.localeCompare(b.nome, 'pt-BR'))),
  }
}

/** Período do Comex: os `n` meses até o último divulgado ("AAAA-MM"). */
export function periodoComex(ultimo, n = 24) {
  const [a, m] = ultimo.split('-').map(Number)
  const t = a * 12 + (m - 1) - (n - 1)
  return { from: `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`, to: ultimo }
}

/**
 * A API do Comex aplica o intervalo de meses a CADA ano (2025-12 a 2026-11 volta vazio),
 * então um período que atravessa o ano vira uma consulta por ano.
 */
export function periodosPorAno(periodo) {
  const [a1] = periodo.from.split('-').map(Number)
  const [a2] = periodo.to.split('-').map(Number)
  const lista = []
  for (let a = a1; a <= a2; a++) lista.push({ from: a === a1 ? periodo.from : `${a}-01`, to: a === a2 ? periodo.to : `${a}-12` })
  return lista
}

export function consultaComexMensal(periodo) {
  return { flow: 'import', monthDetail: true, period: periodo, filters: [{ filter: 'heading', values: POSICOES.map((p) => p.codigo) }], details: ['heading'], metrics: ['metricFOB', 'metricKG'] }
}

export function consultaComexPaises(mes) {
  return { flow: 'import', monthDetail: false, period: { from: mes, to: mes }, filters: [{ filter: 'heading', values: POSICOES.map((p) => p.codigo) }], details: ['country'], metrics: ['metricFOB', 'metricKG'] }
}

const inteiro = (v) => {
  const n = Number(v)
  if (!Number.isFinite(n) || n < 0) throw new Error('Valor do Comex inválido: ' + v)
  return Math.round(n)
}

/** Resposta mensal por posição → [{ mes, posicoes: { '0401': { kg, usd } } }] (mês sem compra = zero). */
export function lerComexMensal(resposta, periodo) {
  const lista = resposta?.data?.list
  if (!Array.isArray(lista)) throw new Error('Resposta do Comex sem lista')
  const meses = []
  for (let [a, m] = periodo.from.split('-').map(Number); `${a}-${String(m).padStart(2, '0')}` <= periodo.to; m === 12 ? (a++, m = 1) : m++) {
    meses.push({ mes: `${a}-${String(m).padStart(2, '0')}`, posicoes: Object.fromEntries(POSICOES.map((p) => [p.codigo, { kg: 0, usd: 0 }])) })
  }
  for (const r of lista) {
    const mes = `${r.year}-${String(r.monthNumber).padStart(2, '0')}`
    const alvo = meses.find((x) => x.mes === mes)?.posicoes[r.headingCode]
    if (!alvo) continue
    alvo.kg += inteiro(r.metricKG)
    alvo.usd += inteiro(r.metricFOB)
  }
  return meses
}

/** Resposta por país → [{ pais, kg, usd }] do maior para o menor (kg). */
export function lerComexPaises(resposta) {
  const lista = resposta?.data?.list
  if (!Array.isArray(lista)) throw new Error('Resposta do Comex sem lista')
  return lista.map((r) => ({ pais: String(r.country), kg: inteiro(r.metricKG), usd: inteiro(r.metricFOB) })).sort((a, b) => b.kg - a.kg)
}

export function montarLeite({ producao, importacoes, coletadoEm }) {
  return {
    versao: 1,
    coletadoEm,
    producao: producao && {
      fonte: 'IBGE, Pesquisa Trimestral do Leite (tabela 1086)',
      link: PAGINA_IBGE,
      oQueE: 'Leite cru comprado pelos laticínios com inspeção sanitária (federal, estadual ou municipal), em mil litros. Não inclui o leite consumido na fazenda nem vendido sem inspeção.',
      ...producao,
    },
    importacoes: importacoes && {
      fonte: 'Comex Stat (Ministério do Desenvolvimento, Indústria, Comércio e Serviços)',
      link: PAGINA_COMEX,
      oQueE: 'Importações brasileiras de lácteos (capítulo 04, posições 0401 a 0406), em kg e em dólares (valor FOB).',
      posicoes: POSICOES,
      ...importacoes,
    },
  }
}

export function mesmosDadosLeite(a, b) {
  const tirar = (x) => JSON.stringify({ p: x?.producao ?? null, i: x?.importacoes ?? null })
  return tirar(a) === tirar(b)
}
