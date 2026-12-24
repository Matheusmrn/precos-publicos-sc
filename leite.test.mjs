import { test } from 'node:test'
import assert from 'node:assert/strict'
import { periodosPorAno, lerComexMensal, lerComexPaises, lerIbge, lerValorIbge, mesmosDadosLeite, montarLeite, periodoComex } from './leite.mjs'

const cab = { D1C: 'c', D1N: 'n', D3C: 't', D4C: 'r', V: 'v' }
const ibge = (cod, nome, tri, ref, v) => ({ D1C: String(cod), D1N: nome, D3C: tri, D4C: String(ref), V: v })

test('valores do IBGE: número, zero, sigilo e sem dado', () => {
  assert.deepEqual(lerValorIbge('2372962'), { milLitros: 2372962 })
  assert.deepEqual(lerValorIbge('-'), { milLitros: 0 })
  assert.deepEqual(lerValorIbge('X'), { milLitros: null, sigilo: true })
  assert.deepEqual(lerValorIbge('...'), { milLitros: null })
})

test('IBGE: mês do trimestre vira AAAA-MM, Brasil primeiro, estados em ordem', () => {
  const r = lerIbge([
    cab,
    ibge(42, 'Santa Catarina', '202603', 115235, '260000'),
    ibge(1, 'Brasil', '202603', 115233, '2296798'),
    ibge(1, 'Brasil', '202603', 115235, '2372962'),
    ibge(53, 'Distrito Federal', '202603', 115235, 'X'),
    ibge(1, 'Brasil', '202604', 115233, '...'),
  ])
  assert.deepEqual(r.meses, ['2026-07', '2026-09'])
  assert.deepEqual(r.locais.map((l) => l.sigla), ['BR', 'DF', 'SC'])
  assert.deepEqual(r.locais[2].valores, { '2026-07': { milLitros: null }, '2026-09': { milLitros: 260000 } })
  assert.deepEqual(r.locais[1].valores['2026-09'], { milLitros: null, sigilo: true })
  assert.throws(() => lerIbge([{ x: 1 }, {}]), /Formato/)
  assert.throws(() => lerIbge([cab, ibge(42, 'SC', '202603', 115235, '1')]), /Brasil/)
})

test('período do Comex atravessa o ano', () => {
  assert.deepEqual(periodoComex('2026-11', 24), { from: '2024-12', to: '2026-11' })
  assert.deepEqual(periodoComex('2026-01', 1), { from: '2026-01', to: '2026-01' })
  assert.deepEqual(periodosPorAno({ from: '2024-12', to: '2026-11' }), [{ from: '2024-12', to: '2024-12' }, { from: '2025-01', to: '2025-12' }, { from: '2026-01', to: '2026-11' }])
  assert.deepEqual(periodosPorAno({ from: '2026-03', to: '2026-11' }), [{ from: '2026-03', to: '2026-11' }])
})

test('Comex mensal: soma por posição e mês sem compra fica zero', () => {
  const periodo = { from: '2026-10', to: '2026-11' }
  const m = lerComexMensal({ data: { list: [
    { year: '2026', monthNumber: '11', headingCode: '0402', metricKG: '17870762', metricFOB: '64656529' },
    { year: '2026', monthNumber: '11', headingCode: '0406', metricKG: '100', metricFOB: '500' },
    { year: '2025', monthNumber: '01', headingCode: '0402', metricKG: '1', metricFOB: '1' },
  ] } }, periodo)
  assert.deepEqual(m.map((x) => x.mes), ['2026-10', '2026-11'])
  assert.deepEqual(m[0].posicoes['0402'], { kg: 0, usd: 0 })
  assert.deepEqual(m[1].posicoes['0402'], { kg: 17870762, usd: 64656529 })
  assert.throws(() => lerComexMensal({}, periodo), /lista/)
  assert.throws(() => lerComexMensal({ data: { list: [{ year: '2026', monthNumber: '11', headingCode: '0402', metricKG: '-1', metricFOB: '1' }] } }, periodo), /inválido/)
})

test('Comex por país em ordem de kg', () => {
  const p = lerComexPaises({ data: { list: [{ country: 'Uruguai', metricKG: '10', metricFOB: '30' }, { country: 'Argentina', metricKG: '20', metricFOB: '50' }] } })
  assert.deepEqual(p.map((x) => x.pais), ['Argentina', 'Uruguai'])
})

test('mesmos dados ignora a hora da coleta', () => {
  const a = montarLeite({ producao: { meses: [], locais: [] }, importacoes: null, coletadoEm: '1' })
  assert.ok(mesmosDadosLeite(a, { ...a, coletadoEm: '2' }))
  assert.ok(!mesmosDadosLeite(a, montarLeite({ producao: { meses: ['2026-09'], locais: [] }, importacoes: null, coletadoEm: '1' })))
})
