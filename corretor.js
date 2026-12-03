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
    if (vistos.has(estado)) return { ok: false, erro: 'Programa em laço infinito.' };
    vistos.add(estado);
    vm.runInContext('executeInstruction()', ctx);
    const addr = get('OpAddr');
    if (addr !== -1) acessados.add(addr);
    if (get('PC') === pc && op !== HLT) return { ok: false, erro: 'Programa travou no endereço ' + pc + '.' };
  }
  return { ok: false, erro: 'Limite de ' + MAX_STEPS + ' instruções excedido.' };
}
const HLT = 0xF0;

// Procura a atribuição injetiva variável -> endereço que maximiza o número de variáveis com valor final correto
function mapear(esperado, finalMem, candidatos) {
  const nomes = Object.keys(esperado);
  const usados = new Set();
  const atual = {};
  let melhor = {};
  function rec(i) {
    if (Object.keys(atual).length > Object.keys(melhor).length) melhor = { ...atual };
    if (i === nomes.length || Object.keys(melhor).length === nomes.length) return;
    for (const addr of candidatos) {
      if (usados.has(addr) || finalMem[addr] !== (esperado[nomes[i]] & 0xFF)) continue;
      usados.add(addr); atual[nomes[i]] = addr;
      rec(i + 1);
      usados.delete(addr); delete atual[nomes[i]];
    }
    rec(i + 1); // variável i sem endereço correto
  }
  rec(0);
  return melhor;
}

// Corrige um .mem; nota proporcional às variáveis com valor final correto (0 a 10)
function corrigir(arquivo, problema = 'chars-1') {
  const p = PROBLEMAS[problema];
  if (!p) throw new Error('Problema desconhecido: ' + problema);
  const esperado = p.variaveis();
  const nomes = Object.keys(esperado);
  const base = { total: nomes.length, acertos: 0, nota: 0, correto: false, mapa: {}, esperado };
  let r;
  try {
    r = executar(lerMem(arquivo));
  } catch (e) {
    return { ...base, comentario: e.message + ' Mapeamento: indisponível.' };
  }
  if (!r.ok) return { ...base, comentario: r.erro + ' Mapeamento: indisponível.' };
  const candidatos = [...r.acessados].sort((a, b) => a - b);
  const mapa = mapear(esperado, r.memoria, candidatos);
  const acertos = Object.keys(mapa).length;
  const erradas = nomes.filter((n) => !(n in mapa));
  const mapeamento = Object.entries(mapa).map(([nome, addr]) => nome + '=' + addr).join(', ') || 'nenhum';
  const comentario = erradas.length === 0 ? 'OK' :
    'Erro em: ' + erradas.map((n) => n + ' (esperado ' + esperado[n] + ')').join(', ') +
    '. Mapeamento parcial variável→endereço: ' + mapeamento +
    '. Valores finais nas posições acessadas: ' + candidatos.map((a) => a + '=' + s8(r.memoria[a])).join(' ');
  return { total: nomes.length, acertos, nota: +(10 * acertos / nomes.length).toFixed(2), correto: erradas.length === 0, mapa, esperado, comentario };
}

const csv = (v) => '"' + String(v).replace(/"/g, '""') + '"';

// Corrige todos os .mem de um diretório e devolve o CSV (nome,acertos,total,nota,comentario)
function corrigirLote(diretorio, problema = 'chars-1') {
  const arquivos = fs.readdirSync(diretorio).filter((f) => f.toLowerCase().endsWith('.mem')).sort();
  const linhas = ['aluno,acertos,total,nota,comentario'];
  for (const f of arquivos) {
    const r = corrigir(path.join(diretorio, f), problema);
    linhas.push([csv(path.basename(f, path.extname(f))), r.acertos, r.total, r.nota, csv(r.comentario)].join(','));
  }
  return { csv: linhas.join('\n') + '\n', quantidade: arquivos.length };
}

module.exports = { corrigir, corrigirLote, lerMem, PROBLEMAS };

if (require.main === module) {
  const args = process.argv.slice(2);
  const i = args.indexOf('-o');
  const saida = i >= 0 ? args.splice(i, 2)[1] : 'notas.csv';
  const [alvo, problema] = args;
  if (!alvo) {
    console.error('Uso: node corretor.js <arquivo.mem | diretório> [problema] [-o notas.csv]');
    process.exit(2);
  }
  try {
    if (fs.statSync(alvo).isDirectory()) {
      const res = corrigirLote(alvo, problema);
      fs.writeFileSync(saida, res.csv);
      console.log(res.quantidade + ' envios corrigidos; notas em ' + saida);
    } else {
      const res = corrigir(alvo, problema);
      console.log(JSON.stringify(res, null, 2));
      process.exit(res.correto ? 0 : 1);
    }
  } catch (e) { console.error(e.message); process.exit(2); }
}
