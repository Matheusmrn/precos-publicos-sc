// Fontes além da Conab: ANP (diesel em SC), Banco Central (dólar) e Banco Mundial (preços
// internacionais). Funções puras: sem rede e sem disco, para poder testar.
import { dataExcel } from './xlsx.mjs'

export const URL_ANP = 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/shlp/semanal/semanal-estados-desde-2013.xlsx'
export const PAGINA_ANP = 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/serie-historica-do-levantamento-de-precos'
export const PAGINA_BANCO_MUNDIAL = 'https://www.worldbank.org/en/research/commodity-markets'
export const PAGINA_BCB = 'https://www.bcb.gov.br/estabilidadefinanceira/historicocotacoes'
export const PAGINA_CONAB = 'https://portaldeinformacoes.conab.gov.br/download-arquivos.html'

/** Mês mais antigo guardado das fontes novas (as séries vão crescendo a cada coleta). */
export const DESDE = '2023-01'

/** Cotação do dólar (venda, PTAX), série 1 do SGS do Banco Central. */
export function urlPtax(hojeISO, desde = DESDE) {
  const [a, m] = desde.split('-')
  const [ha, hm, hd] = hojeISO.split('-')
  return `https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=01/${m}/${a}&dataFinal=${hd}/${hm}/${ha}`
}

export const FONTES = {
  conab: { nome: 'Conab', descricao: 'Preços agropecuários mensais por estado (Portal de Informações)', link: PAGINA_CONAB },
  anp: { nome: 'ANP', descricao: 'Levantamento semanal de preços de combustíveis nos postos, média do estado', link: PAGINA_ANP },
  bcb: { nome: 'Banco Central', descricao: 'Dólar PTAX de venda (série 1 do SGS), média do mês', link: PAGINA_BCB },
  'banco-mundial': { nome: 'Banco Mundial', descricao: 'Pink Sheet: preços internacionais mensais em dólar, convertidos pelo dólar médio do mês do Banco Central (licença CC BY 4.0)', link: PAGINA_BANCO_MUNDIAL },
}

/** Séries da ANP: produto exatamente como a ANP escreve. */
export const SERIES_ANP = [
  { id: 'diesel-s10-anp', produto: 'OLEO DIESEL S10', nome: 'Óleo diesel S10' },
  { id: 'diesel-comum-anp', produto: 'OLEO DIESEL', nome: 'Óleo diesel comum' },
]

/** Séries do Banco Mundial: começo do nome da coluna na aba "Monthly Prices". */
export const SERIES_BM = [
  { id: 'ureia-mundo', coluna: 'Urea', nome: 'Ureia (mercado internacional)', nivel: 'Oriente Médio, embarcada (FOB)', mostrar: 't' },
  { id: 'cloreto-potassio-mundo', coluna: 'Potassium chloride', nome: 'Cloreto de potássio (mercado internacional)', nivel: 'Chegando ao Brasil (CFR)', mostrar: 't' },
  { id: 'dap-mundo', coluna: 'DAP', nome: 'Fosfato diamônico, DAP (mercado internacional)', nivel: 'Golfo dos EUA, embarcado (FOB)', mostrar: 't' },
  { id: 'milho-mundo', coluna: 'Maize', nome: 'Milho (mercado internacional)', nivel: 'Golfo dos EUA, embarcado (FOB)', mostrar: 'saca' },
  { id: 'soja-mundo', coluna: 'Soybeans', nome: 'Soja (mercado internacional)', nivel: 'Golfo dos EUA, embarcada (FOB)', mostrar: 'saca' },
  { id: 'farelo-soja-mundo', coluna: 'Soybean meal', nome: 'Farelo de soja (mercado internacional)', nivel: 'Roterdã, embarcado (FOB)', mostrar: 't' },
]

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()

/** Decimal (número ou texto "6,93") → inteiro com 4 casas, sem erro de ponto flutuante. */
export function valor4(v) {
  if (v === null || v === undefined || v === '' || v === '-' || v === '..') return null
  const t = typeof v === 'number' ? v.toFixed(6) : String(v).trim().replace(',', '.')
  const m = /^(\d+)(?:\.(\d+))?$/.exec(t)
  if (!m) return null
  const dec = (m[2] ?? '').padEnd(5, '0')
  return Number(m[1]) * 10_000 + Number(dec.slice(0, 4)) + (Number(dec[4]) >= 5 ? 1 : 0)
}

function media(mapa) {
  const pontos = []
  for (const [mes, { soma, n }] of mapa) pontos.push({ mes, valor4: Math.round(soma / n), n })
  return pontos.sort((a, b) => a.mes.localeCompare(b.mes))
}

/**
 * ANP, planilha "semanal-estados-desde-2013": média do mês das médias semanais do estado
 * (a semana entra no mês em que começa). n = número de semanas.
 */
export function lerAnp(linhas, estado = 'SANTA CATARINA', desde = DESDE) {
  const iCab = linhas.findIndex((l) => l.some((c) => semAcento(c) === 'DATA INICIAL'))
  if (iCab < 0) throw new Error('Cabeçalho da planilha da ANP não encontrado')
  const cab = linhas[iCab].map(semAcento)
  const col = (nome) => {
    const i = cab.indexOf(nome)
    if (i < 0) throw new Error(`Coluna "${nome}" sumiu da planilha da ANP`)
    return i
  }
  const cData = col('DATA INICIAL'), cEstado = col('ESTADO'), cProduto = col('PRODUTO'), cUnidade = col('UNIDADE DE MEDIDA'), cPreco = col('PRECO MEDIO REVENDA')
  const somas = new Map(SERIES_ANP.map((s) => [s.id, new Map()]))
  for (const l of linhas.slice(iCab + 1)) {
    if (semAcento(l[cEstado]) !== estado) continue
    const serie = SERIES_ANP.find((s) => s.produto === semAcento(l[cProduto]))
    if (!serie || !String(l[cUnidade] ?? '').includes('/l')) continue
    const d = l[cData]
    const data = typeof d === 'number' ? dataExcel(d) : /^\d{4}-\d{2}-\d{2}/.test(String(d)) ? String(d).slice(0, 10) : null
    const v = valor4(l[cPreco])
    if (!data || v === null || v <= 0) continue
    const mes = data.slice(0, 7)
    if (mes < desde) continue
    const m = somas.get(serie.id)
    const s = m.get(mes) ?? { soma: 0, n: 0 }
    s.soma += v
    s.n += 1
    m.set(mes, s)
  }
  return new Map([...somas].map(([id, m]) => [id, media(m)]))
}

/** Banco Central (SGS, série 1): [{data:"24/12/2026", valor:"5.6779"}] → média por mês. n = dias. */
export function lerPtax(json, desde = DESDE) {
  if (!Array.isArray(json)) throw new Error('Resposta do Banco Central fora do formato')
  const m = new Map()
  for (const x of json) {
    const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(x?.data ?? ''))
    const v = valor4(x?.valor)
    if (!d || v === null || v <= 0) continue
    const mes = `${d[3]}-${d[2]}`
    if (mes < desde) continue
    const s = m.get(mes) ?? { soma: 0, n: 0 }
    s.soma += v
    s.n += 1
    m.set(mes, s)
  }
  return media(m)
}

/** Acha o link da planilha mensal na página de dados de commodities do Banco Mundial. */
export function linkPlanilhaBancoMundial(html) {
  const m = /href="(https:\/\/thedocs\.worldbank\.org\/[^"]*CMO-Historical-Data-Monthly\.xlsx)"/.exec(html)
  return m ? m[1] : null
}

/**
 * Banco Mundial, aba "Monthly Prices": US$ por tonelada → usd4 = US$ por kg com 4 casas.
 * Linhas "2026M11"; ".." = sem dado.
 */
export function lerBancoMundial(linhas, desde = DESDE) {
  const iCab = linhas.findIndex((l) => l.some((c) => String(c ?? '').startsWith('Crude oil')))
  if (iCab < 0) throw new Error('Cabeçalho da planilha do Banco Mundial não encontrado')
  const cab = linhas[iCab].map((c) => String(c ?? '').trim())
  const unid = linhas[iCab + 1] ?? []
  const saida = new Map()
  for (const s of SERIES_BM) {
    const i = cab.findIndex((c) => c === s.coluna || c.startsWith(s.coluna + ' ') || c.startsWith(s.coluna + ','))
    if (i < 0) throw new Error(`Coluna "${s.coluna}" sumiu da planilha do Banco Mundial`)
    if (!/\$\/mt/.test(String(unid[i] ?? ''))) throw new Error(`Unidade de "${s.coluna}" mudou: ${unid[i]}`)
    const pontos = []
    for (const l of linhas.slice(iCab + 2)) {
      const r = /^(\d{4})M(\d{2})$/.exec(String(l[0] ?? ''))
      if (!r) continue
      const mes = `${r[1]}-${r[2]}`
      if (mes < desde) continue
      const usdT4 = valor4(l[i])
      if (usdT4 === null || usdT4 <= 0) continue
      pontos.push({ mes, usd4: Math.round(usdT4 / 1000) })
    }
    saida.set(s.id, pontos)
  }
  return saida
}

const MESES_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** "Updated on December 02, 2026" (topo da planilha do Banco Mundial) → "2026-12-02". */
export function atualizacaoBancoMundial(linhas) {
  for (const l of linhas.slice(0, 10)) {
    const m = /Updated on (\w+) (\d{1,2}), (\d{4})/.exec(String(l[0] ?? ''))
    const i = m ? MESES_EN.indexOf(m[1]) : -1
    if (m && i >= 0) return `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}`
  }
  return null
}

/** US$/kg × dólar do mês → R$/kg (4 casas). Mês sem dólar fica de fora. */
export function converter(pontosUsd, ptax) {
  const dolar = new Map(ptax.map((p) => [p.mes, p.valor4]))
  return pontosUsd.flatMap((p) => {
    const d = dolar.get(p.mes)
    return d ? [{ mes: p.mes, valor4: Math.round((p.usd4 * d) / 10_000), n: 1, usd4: p.usd4, dolar4: d }] : []
  })
}

/** Junta meses antigos (já publicados) com os novos; mês repetido é substituído pelo novo. */
export function juntarPontos(antes, novos) {
  const porMes = new Map((antes ?? []).map((p) => [p.mes, p]))
  for (const p of novos ?? []) porMes.set(p.mes, p)
  return [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes))
}

/** Unidade em que a série é mostrada no app. */
function mostrarConab(id) {
  if (/^(milho|soja|trigo)-/.test(id)) return 'saca'
  if (['ureia', 'superfosfato-simples', 'cloreto-potassio', 'calcario-dolomitico'].includes(id)) return 't'
  return 'kg'
}

/**
 * Monta o arquivo versão 2. `partes` traz o que foi lido agora em cada fonte;
 * uma fonte que falhou vem como null e mantém o que já estava publicado.
 */
export function montarV2(anterior, conab, partes, { coletadoEm }) {
  const antes = new Map((anterior?.series ?? []).map((s) => [s.id, s]))
  const fontesAntes = new Map((anterior?.fontes ?? []).map((f) => [f.id, f]))
  const series = []
  const atualizada = {}
  const manter = (id) => antes.get(id)?.pontos ?? []

  for (const s of conab?.series ?? []) {
    series.push({ id: s.id, fonte: 'conab', regiao: 'SC', nome: s.nome, nivel: s.nivel, produtoApp: s.produtoApp, unidade: 'kg', mostrar: mostrarConab(s.id), pontos: s.pontos })
  }
  if (conab) atualizada.conab = conab.arquivoAtualizadoEm ?? null

  for (const s of SERIES_ANP) {
    const novos = partes.anp ? partes.anp.get(s.id) : null
    series.push({ id: s.id, fonte: 'anp', regiao: 'SC', nome: s.nome, nivel: 'Preço na bomba', produtoApp: null, unidade: 'L', mostrar: 'L', pontos: novos ? juntarPontos(manter(s.id), novos) : manter(s.id) })
  }
  if (partes.anp) atualizada.anp = coletadoEm.slice(0, 10)

  const dolar = partes.ptax ? juntarPontos(manter('dolar'), partes.ptax) : manter('dolar')
  series.push({ id: 'dolar', fonte: 'bcb', regiao: 'Brasil', nome: 'Dólar', nivel: 'PTAX de venda', produtoApp: null, unidade: 'US$', mostrar: 'US$', pontos: dolar })
  if (partes.ptax) atualizada.bcb = coletadoEm.slice(0, 10)

  for (const s of SERIES_BM) {
    const novos = partes.bancoMundial ? converter(partes.bancoMundial.get(s.id) ?? [], dolar) : null
    series.push({ id: s.id, fonte: 'banco-mundial', regiao: 'Mundo', nome: s.nome, nivel: s.nivel, produtoApp: null, unidade: 'kg', mostrar: s.mostrar, pontos: novos ? juntarPontos(manter(s.id), novos) : manter(s.id) })
  }
  if (partes.bancoMundial) atualizada['banco-mundial'] = partes.bancoMundialAtualizadoEm ?? coletadoEm.slice(0, 10)

  const fontes = Object.entries(FONTES).map(([id, f]) => ({ id, ...f, atualizadoEm: atualizada[id] !== undefined ? atualizada[id] : (fontesAntes.get(id)?.atualizadoEm ?? null) }))
  return { versao: 2, coletadoEm, fontes, series: series.filter((s) => s.pontos.length > 0) }
}

/** Mesmos dados = não precisa gravar. */
export function mesmosDadosV2(a, b) {
  return JSON.stringify(a?.series ?? null) === JSON.stringify(b?.series ?? null)
}
