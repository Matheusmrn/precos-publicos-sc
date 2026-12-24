// Baixa o arquivo da Conab, filtra Santa Catarina e grava docs/precos.json.
// Uso: node coletar.mjs  (ou node coletar.mjs arquivo-local.txt para testar sem internet)
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { juntar, lerConab, mesmosDados, URL_CONAB } from './conab.mjs'

const SAIDA = new URL('./docs/precos.json', import.meta.url)
const LIMITE = 50 * 1024 * 1024

async function baixar() {
  const local = process.argv[2]
  if (local) return { bytes: await readFile(local), modificado: null }
  const r = await fetch(URL_CONAB, { headers: { 'User-Agent': 'coletor-precos-publicos (GitHub Actions)' } })
  if (!r.ok) throw new Error(`Conab respondeu ${r.status}`)
  const bytes = new Uint8Array(await r.arrayBuffer())
  if (bytes.length > LIMITE) throw new Error('Arquivo da Conab grande demais')
  const lm = r.headers.get('last-modified')
  return { bytes, modificado: lm ? new Date(lm).toISOString().slice(0, 10) : null }
}

const { bytes, modificado } = await baixar()
const texto = new TextDecoder('latin1').decode(bytes)
const novo = lerConab(texto, 'SC')
const total = [...novo.values()].reduce((a, p) => a + p.length, 0)
if (total === 0) throw new Error('Nenhum preço de SC encontrado; nada foi gravado')

let anterior = null
try { anterior = JSON.parse(await readFile(SAIDA, 'utf8')) } catch { /* primeira coleta */ }

const dados = juntar(anterior, novo, { coletadoEm: new Date().toISOString(), arquivoAtualizadoEm: modificado ?? anterior?.arquivoAtualizadoEm ?? null })
if (anterior && mesmosDados(anterior, dados)) {
  console.log('Sem novidade na Conab; arquivo mantido.')
} else {
  await mkdir(new URL('./docs/', import.meta.url), { recursive: true })
  await writeFile(SAIDA, JSON.stringify(dados, null, 1) + '\n')
  console.log(`Gravado: ${total} meses de ${dados.series.filter((s) => s.pontos.length).length} séries.`)
}
