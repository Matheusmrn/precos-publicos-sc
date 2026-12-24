// Busca leite comprado pelos laticínios (IBGE) e importações de lácteos (Comex Stat) e grava docs/leite.json.
// Se uma fonte falhar, a parte dela que já estava publicada é mantida e o robô termina com erro (aparece no GitHub).
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { periodosPorAno, consultaComexMensal, consultaComexPaises, lerComexMensal, lerComexPaises, lerIbge, mesmosDadosLeite, montarLeite, periodoComex, URL_COMEX, URL_COMEX_DATA, urlIbge } from './leite.mjs'

const SAIDA = new URL('./docs/leite.json', import.meta.url)
const CABECALHOS = { 'User-Agent': 'coletor-precos-publicos (GitHub Actions)', Accept: 'application/json' }

async function json(url, corpo) {
  const r = await fetch(url, corpo ? { method: 'POST', headers: { ...CABECALHOS, 'Content-Type': 'application/json' }, body: JSON.stringify(corpo), signal: AbortSignal.timeout(60_000) } : { headers: CABECALHOS, signal: AbortSignal.timeout(60_000) })
  if (!r.ok) throw new Error(`${url} respondeu ${r.status}`)
  return r.json()
}

const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms))

async function producao() {
  return lerIbge(await json(urlIbge(5)))
}

async function importacoes() {
  const data = (await json(URL_COMEX_DATA)).data
  const ultimoMes = `${data.year}-${String(data.monthNumber).padStart(2, '0')}`
  const periodo = periodoComex(ultimoMes, 24)
  const lista = []
  for (const parte of periodosPorAno(periodo)) {
    const r = await json(URL_COMEX, consultaComexMensal(parte))
    if (!Array.isArray(r?.data?.list)) throw new Error('Resposta do Comex sem lista')
    lista.push(...r.data.list)
    await esperar(3000) // a API do Comex limita consultas seguidas
  }
  const meses = lerComexMensal({ data: { list: lista } }, periodo)
  if (meses.slice(-3).every((m) => Object.values(m.posicoes).every((x) => x.kg === 0))) throw new Error('Comex devolveu meses recentes zerados; nada gravado')
  const paises = lerComexPaises(await json(URL_COMEX, consultaComexPaises(ultimoMes)))
  return { atualizadoEm: data.updated, ultimoMes, meses, paises: { mes: ultimoMes, lista: paises } }
}

let anterior = null
try { anterior = JSON.parse(await readFile(SAIDA, 'utf8')) } catch { /* primeira coleta */ }

const erros = []
const tentar = async (nome, f, antes) => {
  try { return await f() } catch (e) { erros.push(`${nome}: ${e.message}`); return antes ?? null }
}
const p = await tentar('IBGE', producao, anterior?.producao && { meses: anterior.producao.meses, locais: anterior.producao.locais })
const i = await tentar('Comex', importacoes, anterior?.importacoes && { atualizadoEm: anterior.importacoes.atualizadoEm, ultimoMes: anterior.importacoes.ultimoMes, meses: anterior.importacoes.meses, paises: anterior.importacoes.paises })

const dados = montarLeite({ producao: p, importacoes: i, coletadoEm: new Date().toISOString() })
if (anterior && mesmosDadosLeite(anterior, dados)) {
  console.log('Sem novidade no IBGE e no Comex; arquivo mantido.')
} else if (p || i) {
  await mkdir(new URL('./docs/', import.meta.url), { recursive: true })
  await writeFile(SAIDA, JSON.stringify(dados, null, 1) + '\n')
  console.log(`Gravado: leite até ${p?.meses.at(-1) ?? '—'}, importações até ${i?.ultimoMes ?? '—'}.`)
}
if (erros.length) {
  console.error('Falhou: ' + erros.join(' | '))
  process.exitCode = 1
}
