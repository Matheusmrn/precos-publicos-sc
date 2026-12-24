// Fontes além da Conab mensal: Conab semanal e por município, ANP (diesel em SC), ANEEL (tarifa
// rural da Celesc), Banco Central (dólar e Selic), IBGE (IPCA) e Banco Mundial (preços
// internacionais). Funções puras: sem rede e sem disco, para poder testar.
import { dataExcel } from './xlsx.mjs'

export const URL_ANP = 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/shlp/semanal/semanal-estados-desde-2013.xlsx'
export const PAGINA_ANP = 'https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/precos-revenda-e-de-distribuicao-combustiveis/serie-historica-do-levantamento-de-precos'
export const PAGINA_BANCO_MUNDIAL = 'https://www.worldbank.org/en/research/commodity-markets'
export const PAGINA_BCB = 'https://www.bcb.gov.br/estabilidadefinanceira/historicocotacoes'
export const PAGINA_CONAB = 'https://portaldeinformacoes.conab.gov.br/download-arquivos.html'
export const URL_CONAB_SEMANAL = 'https://portaldeinformacoes.conab.gov.br/downloads/arquivos/PrecosSemanalUF.txt'
export const URL_CONAB_INSUMOS = 'https://portaldeinformacoes.conab.gov.br/downloads/arquivos/PrecosInsumosMensalMunicipio.txt'
export const PAGINA_ANEEL = 'https://dadosabertos.aneel.gov.br/dataset/tarifas-distribuidoras-energia-eletrica'
export const RECURSO_ANEEL = 'fcf2906c-7c32-4b9b-a637-054e7a5234f4'
export const PAGINA_IBGE_IPCA = 'https://sidra.ibge.gov.br/tabela/1737'
export const URL_IPCA = 'https://apisidra.ibge.gov.br/values/t/1737/n1/all/v/63,2265/p/last%2048'

/** Mês mais antigo guardado das fontes novas (as séries vão crescendo a cada coleta). */
export const DESDE = '2023-01'

/** Cotação do dólar (venda, PTAX), série 1 do SGS do Banco Central. */
export function urlPtax(hojeISO, desde = DESDE) {
  const [a, m] = desde.split('-')
  const [ha, hm, hd] = hojeISO.split('-')
  return `https://api.bcb.gov.br/dados/serie/bcdata.sgs.1/dados?formato=json&dataInicial=01/${m}/${a}&dataFinal=${hd}/${hm}/${ha}`
}

/** Selic meta (% ao ano), série 432 do SGS. */
export function urlSelic(hojeISO, desde = DESDE) {
  return urlPtax(hojeISO, desde).replace('bcdata.sgs.1/', 'bcdata.sgs.432/')
}

/** Consulta da ANEEL: tarifas da Celesc, baixa tensão (B2), rural, modalidade convencional. */
export function urlAneel() {
  const filtros = JSON.stringify({ SigAgente: 'CELESC', DscSubGrupo: 'B2', DscClasse: 'Rural', DscModalidadeTarifaria: 'Convencional' })
  return `https://dadosabertos.aneel.gov.br/api/3/action/datastore_search?resource_id=${RECURSO_ANEEL}&limit=1000&filters=${encodeURIComponent(filtros)}`
}

export const FONTES = {
  conab: { nome: 'Conab (mensal)', descricao: 'Preços agropecuários mensais por estado (Portal de Informações)', link: PAGINA_CONAB },
  'conab-semanal': { nome: 'Conab (semanal)', descricao: 'Preços agropecuários semanais por estado; aqui, média das semanas do mês', link: PAGINA_CONAB },
  'conab-municipios': { nome: 'Conab (municípios)', descricao: 'Preços de insumos e serviços pesquisados em municípios de SC; aqui, média dos municípios no mês', link: PAGINA_CONAB },
  anp: { nome: 'ANP', descricao: 'Levantamento semanal de preços de combustíveis nos postos, média do estado', link: PAGINA_ANP },
  aneel: { nome: 'ANEEL', descricao: 'Tarifa homologada da Celesc para consumidor rural em baixa tensão (B2, convencional), sem impostos e sem bandeira (licença ODbL)', link: PAGINA_ANEEL },
  bcb: { nome: 'Banco Central', descricao: 'Dólar PTAX de venda (série 1 do SGS, média do mês) e Selic meta (série 432, valor no fim do mês)', link: PAGINA_BCB },
  ibge: { nome: 'IBGE', descricao: 'IPCA, a inflação oficial: variação do mês e acumulada em 12 meses (tabela 1737 do SIDRA)', link: PAGINA_IBGE_IPCA },
  'banco-mundial': { nome: 'Banco Mundial', descricao: 'Pink Sheet: preços internacionais mensais em dólar, convertidos pelo dólar médio do mês do Banco Central (licença CC BY 4.0)', link: PAGINA_BANCO_MUNDIAL },
}

/** Séries da ANP: produto exatamente como a ANP escreve. */
export const SERIES_ANP = [
  { id: 'diesel-s10-anp', produto: 'OLEO DIESEL S10', nome: 'Óleo diesel S10' },
  { id: 'diesel-comum-anp', produto: 'OLEO DIESEL', nome: 'Óleo diesel comum' },
]

/** Séries do Banco Mundial: começo do nome da coluna na aba "Monthly Prices". */
export const SERIES_BM = [
  { id: 'ureia-mundo', coluna: 'Urea', nome: 'Ureia', nivel: 'Oriente Médio, embarcada (FOB)', mostrar: 't' },
  { id: 'cloreto-potassio-mundo', coluna: 'Potassium chloride', nome: 'Cloreto de potássio', nivel: 'Chegando ao Brasil (CFR)', mostrar: 't' },
  { id: 'dap-mundo', coluna: 'DAP', nome: 'Fosfato diamônico (DAP)', nivel: 'Golfo dos EUA, embarcado (FOB)', mostrar: 't' },
  { id: 'milho-mundo', coluna: 'Maize', nome: 'Milho', nivel: 'Golfo dos EUA, embarcado (FOB)', mostrar: 'saca' },
  { id: 'soja-mundo', coluna: 'Soybeans', nome: 'Soja', nivel: 'Golfo dos EUA, embarcada (FOB)', mostrar: 'saca' },
  { id: 'farelo-soja-mundo', coluna: 'Soybean meal', nome: 'Farelo de soja', nivel: 'Roterdã, embarcado (FOB)', mostrar: 't' },
  { id: 'trigo-mundo', coluna: 'Wheat, US HRW', nome: 'Trigo', nivel: 'Golfo dos EUA, embarcado (FOB)', mostrar: 'saca' },
  { id: 'tsp-mundo', coluna: 'TSP', nome: 'Superfosfato triplo (TSP)', nivel: 'Golfo dos EUA, embarcado (FOB)', mostrar: 't' },
  { id: 'carne-bovina-mundo', coluna: 'Beef', nome: 'Carne bovina', nivel: 'Austrália e Nova Zelândia, desossada congelada', mostrar: 'kg', porKg: true },
]

/** Conab semanal: produto e nível como no arquivo (o nível vem cortado em 20 letras). */
export const SERIES_CONAB_SEMANAL = [
  { id: 'leite-produtor-sem', produto: 'LEITE DE VACA', nivel: 'PREÇO RECEBIDO P/ PR', nome: 'Leite de vaca', nomeNivel: 'Recebido pelo produtor', produtoApp: 'leite', mostrar: 'kg' },
  { id: 'milho-produtor-sem', produto: 'MILHO', nivel: 'PREÇO RECEBIDO P/ PR', nome: 'Milho em grão', nomeNivel: 'Recebido pelo produtor', produtoApp: 'milho', mostrar: 'saca' },
  { id: 'milho-atacado-sem', produto: 'MILHO', nivel: 'ATACADO', nome: 'Milho em grão', nomeNivel: 'Atacado', produtoApp: 'milho', mostrar: 'saca' },
  { id: 'soja-produtor-sem', produto: 'SOJA', nivel: 'PREÇO RECEBIDO P/ PR', nome: 'Soja em grão', nomeNivel: 'Recebido pelo produtor', produtoApp: 'soja', mostrar: 'saca' },
  { id: 'soja-atacado-sem', produto: 'SOJA', nivel: 'ATACADO', nome: 'Soja em grão', nomeNivel: 'Atacado', produtoApp: 'soja', mostrar: 'saca' },
  { id: 'trigo-produtor-sem', produto: 'TRIGO', nivel: 'PREÇO RECEBIDO P/ PR', nome: 'Trigo em grão', nomeNivel: 'Recebido pelo produtor', produtoApp: null, mostrar: 'saca' },
  { id: 'suino-produtor-sem', produto: 'SUINO', nivel: 'PREÇO RECEBIDO P/ PR', nome: 'Suíno vivo', nomeNivel: 'Recebido pelo produtor (independente)', produtoApp: null, mostrar: 'kg' },
]
export const CABECALHO_CONAB_SEMANAL = 'produto;classificao_produto;id_produto;uf;regiao;ano;mes;data_inicial_final_semana;semana;dsc_nivel_comercializacao;valor_produto_kg'

/**
 * Conab por município: só itens com unidade e descrição comparáveis entre municípios.
 * (Arame, estacas e tratorista ficaram de fora: cada município cota um tipo diferente.)
 */
export const SERIES_CONAB_INSUMOS = [
  { id: 'energia-conab', produtos: ['ENERGIA ELETRICA'], unidade: 'KWH', nome: 'Energia elétrica', nomeNivel: 'Pago pelo produtor, com impostos', unidadeApp: 'kWh' },
  { id: 'diaria-conab', produtos: ['DIARISTA', 'DIARISTA SEM ENCARGOS'], classificacao: 'SERVICOS GERAIS', unidade: 'DIARIA', nome: 'Diária de serviços gerais', nomeNivel: 'Pago pelo produtor, sem encargos', unidadeApp: 'dia' },
  { id: 'terra-nua-conab', produtos: ['TERRA NUA'], unidade: 'HA', nome: 'Terra nua', nomeNivel: 'Valor por hectare', unidadeApp: 'ha' },
]
export const CABECALHO_CONAB_INSUMOS = 'produto;classificao_produto;id_produto;nom_municipio;cod_ibge;uf;regiao;ano;mes;dsc_nivel_comercializacao;valor_unidade_comercializacao;unidade_comercializacao;valor_produto_kg'

const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase()

/** Decimal (número ou texto "6,93") → inteiro com 4 casas, sem erro de ponto flutuante. */
export function valor4(v) {
  if (v === null || v === undefined || v === '' || v === '-' || v === '..') return null
  const t = typeof v === 'number' ? v.toFixed(6) : String(v).trim().replace(',', '.')
  const m = /^(\d*)(?:\.(\d+))?$/.exec(t)
  if (!m || (m[1] === '' && m[2] === undefined)) return null
  const dec = (m[2] ?? '').padEnd(5, '0')
  return Number(m[1] || 0) * 10_000 + Number(dec.slice(0, 4)) + (Number(dec[4]) >= 5 ? 1 : 0)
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
    const esperada = s.porKg ? /\$\/kg/ : /\$\/mt/
    if (!esperada.test(String(unid[i] ?? ''))) throw new Error(`Unidade de "${s.coluna}" mudou: ${unid[i]}`)
    const pontos = []
    for (const l of linhas.slice(iCab + 2)) {
      const r = /^(\d{4})M(\d{2})$/.exec(String(l[0] ?? ''))
      if (!r) continue
      const mes = `${r[1]}-${r[2]}`
      if (mes < desde) continue
      const usdT4 = valor4(l[i])
      if (usdT4 === null || usdT4 <= 0) continue
      pontos.push({ mes, usd4: s.porKg ? usdT4 : Math.round(usdT4 / 1000) })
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

/** "-0,02" ou "4.82" (por cento) → pontos-base com sinal (−2, 482). */
export function lerBp(v) {
  const t = String(v ?? '').trim().replace(',', '.')
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(t)
  if (!m) return null
  const dec = (m[3] ?? '').padEnd(3, '0')
  const bp = Number(m[2]) * 100 + Number(dec.slice(0, 2)) + (Number(dec[2]) >= 5 ? 1 : 0)
  return m[1] ? -bp : bp
}

function somar(mapa, chave, valor) {
  const s = mapa.get(chave) ?? { soma: 0, n: 0 }
  s.soma += valor
  s.n += 1
  mapa.set(chave, s)
}

/** Conab semanal: média das semanas de cada mês (o mês é o que a Conab dá à semana). n = semanas. */
export function lerConabSemanal(texto, uf = 'SC', desde = DESDE) {
  const linhas = texto.split(/\r?\n/)
  if ((linhas[0] ?? '').trim() !== CABECALHO_CONAB_SEMANAL) throw new Error('Cabeçalho do arquivo semanal da Conab mudou: ' + (linhas[0] ?? '').slice(0, 200))
  const somas = new Map(SERIES_CONAB_SEMANAL.map((s) => [s.id, new Map()]))
  for (const linha of linhas.slice(1)) {
    const c = linha.split(';').map((x) => x.trim())
    if (c.length !== 11 || c[3] !== uf) continue
    const serie = SERIES_CONAB_SEMANAL.find((s) => s.produto === c[0] && s.nivel === c[9])
    if (!serie) continue
    const ano = Number(c[5]), mes = Number(c[6])
    const v = valor4(c[10])
    if (!Number.isInteger(ano) || !(mes >= 1 && mes <= 12) || v === null || v <= 0) continue
    const chave = `${ano}-${String(mes).padStart(2, '0')}`
    if (chave >= desde) somar(somas.get(serie.id), chave, v)
  }
  return new Map([...somas].map(([id, m]) => [id, media(m)]))
}

/** Conab por município: média dos municípios de SC no mês, por item comparável. n = municípios. */
export function lerConabInsumos(texto, uf = 'SC', desde = DESDE) {
  const linhas = texto.split(/\r?\n/)
  if ((linhas[0] ?? '').trim() !== CABECALHO_CONAB_INSUMOS) throw new Error('Cabeçalho do arquivo de insumos da Conab mudou: ' + (linhas[0] ?? '').slice(0, 200))
  const somas = new Map(SERIES_CONAB_INSUMOS.map((s) => [s.id, new Map()]))
  for (const linha of linhas.slice(1)) {
    const c = linha.split(';').map((x) => x.trim())
    if (c.length !== 13 || c[5] !== uf) continue
    const produto = semAcento(c[0]), classe = semAcento(c[1]), unidade = semAcento(c[11])
    const serie = SERIES_CONAB_INSUMOS.find((s) => s.produtos.includes(produto) && s.unidade === unidade && (!s.classificacao || classe.includes(s.classificacao)))
    if (!serie) continue
    const ano = Number(c[7]), mes = Number(c[8])
    const v = valor4(c[10])
    if (!Number.isInteger(ano) || !(mes >= 1 && mes <= 12) || v === null || v <= 0) continue
    const chave = `${ano}-${String(mes).padStart(2, '0')}`
    if (chave >= desde) somar(somas.get(serie.id), chave, v)
  }
  return new Map([...somas].map(([id, m]) => [id, media(m)]))
}

const proximoMes = (mes) => {
  const [a, m] = mes.split('-').map(Number)
  return m === 12 ? `${a + 1}-01` : `${a}-${String(m + 1).padStart(2, '0')}`
}

/**
 * ANEEL (consulta já filtrada: Celesc, B2, rural, convencional): tarifa de aplicação TUSD + TE,
 * em R$/MWh → R$/kWh. Cada mês recebe a tarifa em vigor no dia 1 (ou a que começou no mês).
 */
export function lerAneel(json, hojeISO, desde = DESDE) {
  const registros = json?.result?.records
  if (!json?.success || !Array.isArray(registros)) throw new Error('Resposta da ANEEL fora do formato')
  const vig = []
  for (const r of registros) {
    if (semAcento(r.DscBaseTarifaria) !== 'TARIFA DE APLICACAO' || semAcento(r.DscSubClasse) !== 'NAO SE APLICA' || semAcento(r.DscDetalhe) !== 'NAO SE APLICA') continue
    if (semAcento(r.NomPostoTarifario) !== 'NAO SE APLICA' || String(r.DscUnidadeTerciaria) !== 'MWh') continue
    const tusd = valor4(r.VlrTUSD), te = valor4(r.VlrTE)
    if (tusd === null || te === null || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.DatInicioVigencia))) continue
    vig.push({ inicio: r.DatInicioVigencia, fim: r.DatFimVigencia ?? '9999-12-31', valor4: Math.round((tusd + te) / 1000) })
  }
  vig.sort((a, b) => a.inicio.localeCompare(b.inicio))
  const ate = hojeISO.slice(0, 7)
  const pontos = []
  for (const v of vig) {
    let mes = v.inicio.slice(0, 7) < desde ? desde : v.inicio.slice(0, 7)
    const fimMes = v.fim.slice(0, 7) < ate ? v.fim.slice(0, 7) : ate
    while (mes <= fimMes) {
      const i = pontos.findIndex((p) => p.mes === mes)
      const ponto = { mes, valor4: v.valor4, n: 1 }
      if (i >= 0) pontos[i] = ponto // a vigência que começa depois vale para o mês
      else pontos.push(ponto)
      mes = proximoMes(mes)
    }
  }
  return pontos.sort((a, b) => a.mes.localeCompare(b.mes))
}

/** IBGE, IPCA (tabela 1737): variação do mês (v63) e em 12 meses (v2265), em pontos-base. */
export function lerIpca(json) {
  if (!Array.isArray(json) || json.length < 2) throw new Error('Resposta do IBGE fora do formato')
  const saida = new Map([['ipca-mes', []], ['ipca-12m', []]])
  for (const r of json.slice(1)) {
    const id = r.D2C === '63' ? 'ipca-mes' : r.D2C === '2265' ? 'ipca-12m' : null
    const p = /^(\d{4})(\d{2})$/.exec(String(r.D3C ?? ''))
    const bp = lerBp(r.V)
    if (!id || !p || bp === null) continue
    saida.get(id).push({ mes: `${p[1]}-${p[2]}`, bp })
  }
  for (const v of saida.values()) v.sort((a, b) => a.mes.localeCompare(b.mes))
  return saida
}

/** Selic meta (série 432, diária, inclui dias futuros): valor do último dia até hoje em cada mês. */
export function lerSelic(json, hojeISO, desde = DESDE) {
  if (!Array.isArray(json)) throw new Error('Resposta do Banco Central (Selic) fora do formato')
  const porMes = new Map()
  for (const x of json) {
    const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(x?.data ?? ''))
    const bp = lerBp(x?.valor)
    if (!d || bp === null) continue
    const data = `${d[3]}-${d[2]}-${d[1]}`
    if (data > hojeISO || data.slice(0, 7) < desde) continue
    const atual = porMes.get(data.slice(0, 7))
    if (!atual || atual.data < data) porMes.set(data.slice(0, 7), { data, bp })
  }
  return [...porMes].map(([mes, { bp }]) => ({ mes, bp })).sort((a, b) => a.mes.localeCompare(b.mes))
}

/**
 * Monta o arquivo versão 2. `partes` traz o que foi lido agora em cada fonte;
 * uma fonte que falhou vem como null (ou ausente) e mantém o que já estava publicado.
 */
export function montarV2(anterior, conab, partes, { coletadoEm }) {
  const antes = new Map((anterior?.series ?? []).map((s) => [s.id, s]))
  const indicesAntes = new Map((anterior?.indices ?? []).map((s) => [s.id, s]))
  const fontesAntes = new Map((anterior?.fontes ?? []).map((f) => [f.id, f]))
  const series = []
  const indices = []
  const atualizada = {}
  const hoje = coletadoEm.slice(0, 10)
  const pontos = (id, novos) => (novos ? juntarPontos(antes.get(id)?.pontos, novos) : antes.get(id)?.pontos ?? [])
  const pontosIndice = (id, novos) => (novos ? juntarPontos(indicesAntes.get(id)?.pontos, novos) : indicesAntes.get(id)?.pontos ?? [])
  const lido = (chave, fonte, data = hoje) => { if (partes[chave]) atualizada[fonte] = data }

  for (const s of conab?.series ?? []) {
    series.push({ id: s.id, fonte: 'conab', regiao: 'SC', nome: s.nome, nivel: s.nivel, produtoApp: s.produtoApp, unidade: 'kg', mostrar: mostrarConab(s.id), pontos: s.pontos })
  }
  if (conab) atualizada.conab = conab.arquivoAtualizadoEm ?? null

  for (const s of SERIES_CONAB_SEMANAL) {
    series.push({ id: s.id, fonte: 'conab-semanal', regiao: 'SC', nome: s.nome, nivel: s.nomeNivel, produtoApp: s.produtoApp, unidade: 'kg', mostrar: s.mostrar, pontos: pontos(s.id, partes.conabSemanal?.get(s.id)) })
  }
  lido('conabSemanal', 'conab-semanal')

  for (const s of SERIES_CONAB_INSUMOS) {
    series.push({ id: s.id, fonte: 'conab-municipios', regiao: 'SC', nome: s.nome, nivel: s.nomeNivel, produtoApp: null, unidade: s.unidadeApp, mostrar: 'un', pontos: pontos(s.id, partes.conabInsumos?.get(s.id)) })
  }
  lido('conabInsumos', 'conab-municipios')

  for (const s of SERIES_ANP) {
    series.push({ id: s.id, fonte: 'anp', regiao: 'SC', nome: s.nome, nivel: 'Preço na bomba', produtoApp: null, unidade: 'L', mostrar: 'L', pontos: pontos(s.id, partes.anp?.get(s.id)) })
  }
  lido('anp', 'anp')

  series.push({ id: 'energia-rural-celesc', fonte: 'aneel', regiao: 'SC', nome: 'Energia elétrica rural (Celesc)', nivel: 'Tarifa TUSD + TE, sem impostos e sem bandeira', produtoApp: null, unidade: 'kWh', mostrar: 'un', pontos: pontos('energia-rural-celesc', partes.aneel) })
  lido('aneel', 'aneel')

  const dolar = pontos('dolar', partes.ptax)
  series.push({ id: 'dolar', fonte: 'bcb', regiao: 'Brasil', nome: 'Dólar', nivel: 'PTAX de venda', produtoApp: null, unidade: 'US$', mostrar: 'US$', pontos: dolar })
  lido('ptax', 'bcb')

  for (const s of SERIES_BM) {
    const novos = partes.bancoMundial ? converter(partes.bancoMundial.get(s.id) ?? [], dolar) : null
    series.push({ id: s.id, fonte: 'banco-mundial', regiao: 'Mundo', nome: s.nome, nivel: s.nivel, produtoApp: null, unidade: 'kg', mostrar: s.mostrar, pontos: pontos(s.id, novos) })
  }
  lido('bancoMundial', 'banco-mundial', partes.bancoMundialAtualizadoEm ?? hoje)

  indices.push({ id: 'ipca-mes', fonte: 'ibge', nome: 'Inflação do mês (IPCA)', unidade: '%', pontos: pontosIndice('ipca-mes', partes.ipca?.get('ipca-mes')) })
  indices.push({ id: 'ipca-12m', fonte: 'ibge', nome: 'Inflação em 12 meses (IPCA)', unidade: '%', pontos: pontosIndice('ipca-12m', partes.ipca?.get('ipca-12m')) })
  lido('ipca', 'ibge')
  indices.push({ id: 'selic', fonte: 'bcb', nome: 'Selic (juro básico)', unidade: '% ao ano', pontos: pontosIndice('selic', partes.selic) })
  if (partes.selic) atualizada.bcb = hoje

  const fontes = Object.entries(FONTES).map(([id, f]) => ({ id, ...f, atualizadoEm: atualizada[id] !== undefined ? atualizada[id] : (fontesAntes.get(id)?.atualizadoEm ?? null) }))
  return { versao: 2, coletadoEm, fontes, series: series.filter((s) => s.pontos.length > 0), indices: indices.filter((s) => s.pontos.length > 0) }
}

/** Mesmos dados = não precisa gravar. */
export function mesmosDadosV2(a, b) {
  return JSON.stringify([a?.series ?? null, a?.indices ?? null]) === JSON.stringify([b?.series ?? null, b?.indices ?? null])
}
