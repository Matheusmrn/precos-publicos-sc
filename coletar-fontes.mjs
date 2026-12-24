// Junta a Conab mensal (docs/precos.json, gravado antes por coletar.mjs) com Conab semanal e por
// município, ANP, ANEEL, Banco Central, IBGE e Banco Mundial, e grava docs/precos-v2.json. O arquivo antigo (precos.json) continua igual,
// para não quebrar a versão do app já instalada.
// Se uma fonte falhar, a parte dela que já estava publicada é mantida e o robô termina com erro
// (aparece em vermelho no GitHub), sem apagar nada.
import { readFile, writeFile } from 'node:fs/promises'
import { lerAba } from './xlsx.mjs'
import {
  URL_ANP, PAGINA_BANCO_MUNDIAL, urlPtax, lerAnp, lerPtax, lerBancoMundial, linkPlanilhaBancoMundial,
  atualizacaoBancoMundial, montarV2, mesmosDadosV2, URL_CONAB_SEMANAL, URL_CONAB_INSUMOS, lerConabSemanal,
  lerConabInsumos, urlAneel, lerAneel, URL_IPCA, lerIpca, urlSelic, lerSelic,
} from './fontes.mjs'

const SAIDA = new URL('./docs/precos-v2.json', import.meta.url)
const CONAB = new URL('./docs/precos.json', import.meta.url)
const AGENTE = { 'User-Agent': 'coletor-precos-publicos (GitHub Actions)' }
const LIMITE = 60 * 1024 * 1024

async function baixar(url, tipo = 'bytes') {
  const r = await fetch(url, { headers: AGENTE, signal: AbortSignal.timeout(120_000) })
  if (!r.ok) throw new Error(`${url} respondeu ${r.status}`)
  const bytes = new Uint8Array(await r.arrayBuffer())
  if (bytes.length > LIMITE) throw new Error('Arquivo grande demais: ' + url)
  return tipo === 'texto' ? new TextDecoder().decode(bytes) : bytes
}

const erros = []
const partes = { anp: null, ptax: null, bancoMundial: null, bancoMundialAtualizadoEm: null, conabSemanal: null, conabInsumos: null, aneel: null, ipca: null, selic: null }
const hoje = new Date().toISOString().slice(0, 10)
const latin1 = (bytes) => new TextDecoder('latin1').decode(bytes)
const vazio = (mapa) => [...mapa.values()].every((p) => p.length === 0)

/** Lê uma fonte; se falhar, anota o erro e a parte antiga dela é mantida. */
async function fonte(nome, ler) {
  try { return await ler() } catch (e) { erros.push(`${nome}: ${e.message}`); return null }
}

partes.conabSemanal = await fonte('Conab semanal', async () => {
  const m = lerConabSemanal(latin1(await baixar(URL_CONAB_SEMANAL)))
  if (vazio(m)) throw new Error('Nenhum preço semanal de SC')
  return m
})
partes.conabInsumos = await fonte('Conab municípios', async () => {
  const m = lerConabInsumos(latin1(await baixar(URL_CONAB_INSUMOS)))
  if (vazio(m)) throw new Error('Nenhum insumo de SC')
  return m
})
partes.aneel = await fonte('ANEEL', async () => {
  const p = lerAneel(JSON.parse(await baixar(urlAneel(), 'texto')), hoje)
  if (p.length === 0) throw new Error('Nenhuma tarifa rural da Celesc')
  return p
})
partes.ipca = await fonte('IBGE', async () => {
  const m = lerIpca(JSON.parse(await baixar(URL_IPCA, 'texto')))
  if (vazio(m)) throw new Error('IPCA vazio')
  return m
})
partes.selic = await fonte('Banco Central (Selic)', async () => {
  const p = lerSelic(JSON.parse(await baixar(urlSelic(hoje), 'texto')), hoje)
  if (p.length === 0) throw new Error('Selic vazia')
  return p
})

try {
  const linhas = lerAba(await baixar(URL_ANP))
  const anp = lerAnp(linhas)
  if ([...anp.values()].every((p) => p.length === 0)) throw new Error('Nenhum preço de diesel de SC na planilha da ANP')
  partes.anp = anp
} catch (e) { erros.push('ANP: ' + e.message) }

try {
  partes.ptax = lerPtax(JSON.parse(await baixar(urlPtax(hoje), 'texto')))
  if (partes.ptax.length === 0) throw new Error('Nenhuma cotação do dólar')
} catch (e) { partes.ptax = null; erros.push('Banco Central: ' + e.message) }

try {
  const link = linkPlanilhaBancoMundial(await baixar(PAGINA_BANCO_MUNDIAL, 'texto'))
  if (!link) throw new Error('Link da planilha mensal não encontrado na página')
  const linhas = lerAba(await baixar(link), 'Monthly Prices')
  partes.bancoMundial = lerBancoMundial(linhas)
  partes.bancoMundialAtualizadoEm = atualizacaoBancoMundial(linhas)
} catch (e) { erros.push('Banco Mundial: ' + e.message) }

let conab = null
try { conab = JSON.parse(await readFile(CONAB, 'utf8')) } catch (e) { erros.push('Conab (arquivo local): ' + e.message) }
let anterior = null
try { anterior = JSON.parse(await readFile(SAIDA, 'utf8')) } catch { /* primeira coleta */ }

const dados = montarV2(anterior, conab, partes, { coletadoEm: new Date().toISOString() })
if (dados.series.length === 0) {
  console.error('Nenhuma série; nada foi gravado.')
  process.exit(1)
}
if (anterior && mesmosDadosV2(anterior, dados)) {
  console.log('Sem novidade nas fontes; arquivo mantido.')
} else {
  await writeFile(SAIDA, JSON.stringify(dados, null, 1) + '\n')
  console.log(`Gravado: ${dados.series.length} séries e ${dados.indices.length} índices de ${new Set([...dados.series, ...dados.indices].map((s) => s.fonte)).size} fontes.`)
}
if (erros.length) {
  console.error('Fontes com problema (parte antiga mantida):\n' + erros.join('\n'))
  process.exit(1)
}
