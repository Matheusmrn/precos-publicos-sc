import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CABECALHO, juntar, lerConab, lerValor4, mesmosDados } from './conab.mjs'

const linha = (p, uf, ano, mes, nivel, valor) => `${p.padEnd(25)};EM GRÃOS            ;4742;${uf.padEnd(10)};SUL            ;${ano};${mes};${nivel.padEnd(60)};${valor}`

test('lerValor4 converte sem erro de arredondamento', () => {
  assert.equal(lerValor4('1,05'), 10500)
  assert.equal(lerValor4('2,5'), 25000)
  assert.equal(lerValor4('3'), 30000)
  assert.equal(lerValor4('0,0001'), 1)
  assert.equal(lerValor4(''), null)
  assert.equal(lerValor4('1.05'), null)
})

test('lerConab filtra SC, média por mês e ignora linhas sem valor', () => {
  const texto = [
    CABECALHO,
    linha('MILHO', 'SC', 2026, 9, 'PREÇO RECEBIDO P/ PRODUTOR', '1,05'),
    linha('MILHO', 'PR', 2026, 9, 'PREÇO RECEBIDO P/ PRODUTOR', '9,99'),
    linha('UREIA', 'SC', 2026, 9, 'PREÇO PAGO PELO PRODUTOR', '3,24'),
    linha('UREIA', 'SC', 2026, 9, 'PREÇO PAGO PELO PRODUTOR', '3,63'),
    linha('UREIA', 'SC', 2026, 3, 'PREÇO PAGO PELO PRODUTOR', ''),
    linha('BANANA', 'SC', 2026, 9, 'VAREJO', '6,87'),
    '',
  ].join('\r\n')
  const r = lerConab(texto)
  assert.deepEqual(r.get('milho-produtor'), [{ mes: '2026-09', valor4: 10500, n: 1 }])
  assert.deepEqual(r.get('ureia'), [{ mes: '2026-09', valor4: 34350, n: 2 }])
  assert.deepEqual(r.get('soja-produtor'), [])
})

test('cabeçalho diferente é recusado', () => {
  assert.throws(() => lerConab('produto;outra coisa\n'), /Cabeçalho/)
})

test('juntar mantém meses antigos e substitui meses revisados', () => {
  const antes = { series: [{ id: 'milho-produtor', pontos: [{ mes: '2025-01', valor4: 9000, n: 1 }, { mes: '2026-09', valor4: 10000, n: 1 }] }] }
  const novo = new Map([['milho-produtor', [{ mes: '2026-09', valor4: 10500, n: 1 }, { mes: '2026-10', valor4: 9800, n: 1 }]]])
  const d = juntar(antes, novo, { coletadoEm: 'x', arquivoAtualizadoEm: '2026-12-23' })
  assert.deepEqual(d.series.find((s) => s.id === 'milho-produtor').pontos.map((p) => [p.mes, p.valor4]), [['2025-01', 9000], ['2026-09', 10500], ['2026-10', 9800]])
  assert.equal(d.uf, 'SC')
  assert.ok(mesmosDados(d, { ...d, coletadoEm: 'y' }))
  assert.ok(!mesmosDados(d, { ...d, arquivoAtualizadoEm: '2027-01-20' }))
})
