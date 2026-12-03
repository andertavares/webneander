#!/usr/bin/env node
// Corretor automático de programas NEANDER.
// Uso: node corretor.js <arquivo.mem> [problema]
// Verifica apenas o valor final das variáveis, descobrindo em que endereços o aluno as alocou.
// Reaproveita a engine do simulador (neander.js), executada em um contexto com DOM simulado.

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const MAX_STEPS = 100000;

// Problemas: variáveis em ordem de declaração; cada uma é calculada em C com char (8 bits).
const s8 = (x) => (x << 24) >> 24;
const PROBLEMAS = {
  'chars-1': {
    enunciado: 'char a = 10; char b = -1; char c = a - b; char d = a & b;',
    variaveis: () => {
      const a = s8(10), b = s8(-1), c = s8(a - b), d = s8(a & b);
      return { a, b, c, d };
    },
  },
};

// Lê .mem binário (cabeçalho 3,78,68,82 + 256 inteiros de 16 bits little-endian) ou texto (256 números separados por vírgula)
function lerMem(arquivo) {
  const buf = fs.readFileSync(arquivo);
  let valores;
  if (buf.length >= 4 && buf[0] === 3 && buf[1] === 78 && buf[2] === 68 && buf[3] === 82) {
    valores = [];
    for (let i = 4; i + 1 < buf.length; i += 2) valores.push(buf.readUInt16LE(i));
  } else {
    valores = buf.toString('utf8').split(',').map((s) => s.trim()).filter((s, i, a) => s !== '' || i < a.length - 1).map(Number);
  }
  if (valores.length !== 256 || valores.some((v) => !Number.isInteger(v) || v < 0 || v > 255))
    throw new Error('Arquivo .mem inválido: esperados 256 valores entre 0 e 255.');
  return valores;
}

// Carrega a engine do simulador em um contexto com DOM falso
function criarEngine(memoria) {
  const dom = () => new Proxy(function () {}, {
    get: (_, p) => (p === Symbol.toPrimitive ? () => '' : p === 'style' || p === 'classList' ? dom() : dom()),
    set: () => true,
    apply: () => dom(),
  });
  const ctx = vm.createContext({ document: dom(), window: {}, alert() {}, prompt() {}, console, setTimeout() {}, clearTimeout() {}, URL: {}, Blob: function () {} });
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'neander.js'), 'utf8'), ctx, { filename: 'neander.js' });
  vm.runInContext('Memory = ' + JSON.stringify(memoria) + '; PC = 0; accumulator = 0; flagZ = true; flagN = false; breakPoint = INVALID;', ctx);
  return ctx;
}

// Executa o programa até HLT; registra endereços de operandos acessados
function executar(memoria) {
  const ctx = criarEngine(memoria);
  const get = (e) => vm.runInContext(e, ctx);
  const acessados = new Set();
  const vistos = new Set();
  for (let passos = 0; passos < MAX_STEPS; passos++) {
    const pc = get('PC');
    const op = get('Memory[PC]') & 0xF0;
    if (op === HLT) return { ok: true, memoria: get('Memory.slice()'), acessados };
    const estado = pc + ':' + get('accumulator') + ':' + get('flagN') + get('flagZ') + get('Memory.join()');
    if (op === 0xF0 || vistos.has(estado)) return { ok: false, erro: 'Programa em laço infinito.' };
    vistos.add(estado);
    vm.runInContext('executeInstruction()', ctx);
    const addr = get('OpAddr');
    if (addr !== -1) acessados.add(addr);
    if (get('PC') === pc && op !== HLT) return { ok: false, erro: 'Programa travou no endereço ' + pc + '.' };
  }
  return { ok: false, erro: 'Limite de ' + MAX_STEPS + ' instruções excedido.' };
}
const HLT = 0xF0;

// Procura atribuição injetiva variável -> endereço tal que o valor final confira
function mapear(esperado, finalMem, candidatos) {
  const nomes = Object.keys(esperado);
  const usados = new Set();
  const mapa = {};
  function rec(i) {
    if (i === nomes.length) return true;
    for (const addr of candidatos) {
      if (usados.has(addr) || finalMem[addr] !== (esperado[nomes[i]] & 0xFF)) continue;
      usados.add(addr); mapa[nomes[i]] = addr;
      if (rec(i + 1)) return true;
      usados.delete(addr); delete mapa[nomes[i]];
    }
    return false;
  }
  return rec(0) ? mapa : null;
}

function corrigir(arquivo, problema = 'chars-1') {
  const p = PROBLEMAS[problema];
  if (!p) throw new Error('Problema desconhecido: ' + problema);
  const esperado = p.variaveis();
  const r = executar(lerMem(arquivo));
  if (!r.ok) return { correto: false, motivo: r.erro, esperado };
  const candidatos = [...r.acessados].sort((a, b) => a - b);
  const mapa = mapear(esperado, r.memoria, candidatos);
  if (mapa) return { correto: true, mapa, esperado };
  return {
    correto: false,
    motivo: 'Não foi encontrada posição de memória acessada pelo programa para cada variável com o valor final esperado.',
    esperado,
    valoresFinais: Object.fromEntries(candidatos.map((a) => [a, s8(r.memoria[a])])),
  };
}

module.exports = { corrigir, lerMem, PROBLEMAS };

if (require.main === module) {
  const [arquivo, problema] = process.argv.slice(2);
  if (!arquivo) { console.error('Uso: node corretor.js <arquivo.mem> [problema]'); process.exit(2); }
  try {
    const res = corrigir(arquivo, problema);
    console.log(JSON.stringify(res, null, 2));
    process.exit(res.correto ? 0 : 1);
  } catch (e) { console.error(e.message); process.exit(2); }
}
