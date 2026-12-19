const test = require('node:test');
const assert = require('node:assert/strict');
const { formatarHora, obterProximoSabado, criarConfiguracaoTemporizador, calcularSegundosRestantes, obterExcertoInicial, ajustarExcerto, calcularFatorFade } = require('../src/temporizador-core.js');

test('formatarHora formata datas corretamente', () => {
  const data = new Date(2024, 0, 1, 9, 5, 0);
  assert.equal(formatarHora(data), '09:05');
});

test('obterProximoSabado retorna um intervalo válido', () => {
  const resultado = obterProximoSabado('10:45', '10:50');
  assert.ok(resultado.inicio instanceof Date);
  assert.ok(resultado.fim instanceof Date);
  assert.ok(resultado.fim > resultado.inicio);
});

test('criarConfiguracaoTemporizador para 5 minutos define valores corretos', () => {
  const agora = new Date(2024, 0, 1, 10, 0, 0);
  const resultado = criarConfiguracaoTemporizador('padrao5', '', '', agora);

  assert.equal(resultado.tempoRestante, 300);
  assert.equal(resultado.tempoMaximoInicial, 300);
  assert.equal(resultado.modoSabadoAtivo, false);

  // Sem hora marcada, o temporizador deve iniciar diretamente na fase de contagem
  // (dataInicio = agora), sem mostrar a hora do PC em nenhum momento.
  assert.ok(resultado.dataInicio instanceof Date);
  assert.ok(resultado.dataFim instanceof Date);
  assert.ok(agora >= resultado.dataInicio);
  assert.ok(agora < resultado.dataFim);
});

test('criarConfiguracaoTemporizador para personalizado (Fase 1, antes do início) mostra tempo até ao fim', () => {
  const agora = new Date(2024, 0, 1, 10, 0, 0);
  const resultado = criarConfiguracaoTemporizador('personalizado', '10:45', '10:50', agora);

  // Fase 1: ainda não chegou a hora de início, então o tempo mostrado é até à hora de fim (10:00 -> 10:50 = 50 min)
  assert.equal(resultado.tempoRestante, 50 * 60);
  assert.equal(resultado.tempoMaximoInicial, 5 * 60);
  assert.equal(resultado.modoSabadoAtivo, false);
  assert.equal(resultado.dataInicio.getHours(), 10);
  assert.equal(resultado.dataInicio.getMinutes(), 45);
  assert.equal(resultado.dataFim.getHours(), 10);
  assert.equal(resultado.dataFim.getMinutes(), 50);
});

test('criarConfiguracaoTemporizador para personalizado (Fase 2, contagem regressiva) mostra tempo até ao fim', () => {
  const agora = new Date(2024, 0, 1, 10, 47, 0);
  const resultado = criarConfiguracaoTemporizador('personalizado', '10:45', '10:50', agora);

  // Fase 2: já passou a hora de início, então mostra apenas a contagem regressiva até ao fim (10:47 -> 10:50 = 3 min)
  assert.equal(resultado.tempoRestante, 3 * 60);
  assert.equal(resultado.tempoMaximoInicial, 5 * 60);
});

test('calcularSegundosRestantes não repete nem salta números quando o tick oscila à volta do segundo', () => {
  const fim = new Date(2024, 0, 1, 10, 50, 0, 0);

  // Milissegundos de desvio de cada tick em relação à mudança de segundo
  // (atrasado, exato, ligeiramente adiantado).
  const desvios = [3, 0, 2, -1, 15];

  const valores = desvios.map((desvio, indice) =>
    calcularSegundosRestantes(fim, new Date(fim.getTime() - 10000 + indice * 1000 + desvio))
  );

  assert.deepEqual(valores, [9, 8, 7, 6, 5]);
});

test('calcularSegundosRestantes mantém o valor dentro do mesmo segundo e nunca é negativo', () => {
  const fim = new Date(2024, 0, 1, 10, 50, 0, 0);

  // Chamadas fora do tick (iniciar, retomar) a meio do segundo.
  assert.equal(calcularSegundosRestantes(fim, new Date(fim.getTime() - 10000 + 600)), 9);
  assert.equal(calcularSegundosRestantes(fim, new Date(fim.getTime() + 5000)), 0);
});

test('obterExcertoInicial só cria excerto para áudios acima do máximo e ignora valores guardados inválidos', () => {
  assert.equal(obterExcertoInicial(null, 20, 20), null);
  assert.deepEqual(obterExcertoInicial(null, 192, 20), { inicio: 0, fim: 20 });
  assert.deepEqual(obterExcertoInicial({ inicio: 45, fim: 57 }, 192, 20), { inicio: 45, fim: 57 });
  assert.deepEqual(obterExcertoInicial({ inicio: 180, fim: 200 }, 192, 20), { inicio: 0, fim: 20 });
  assert.deepEqual(obterExcertoInicial({ inicio: 10, fim: 90 }, 192, 20), { inicio: 10, fim: 30 });
});

test('obterExcertoInicial aplica uma nova duração padrão aos excertos guardados', () => {
  const inteiro = { inicio: 45, fim: 65, padrao: 20 };
  const encurtado = { inicio: 45, fim: 57, padrao: 20 };

  assert.deepEqual(obterExcertoInicial(inteiro, 192, 30), { inicio: 45, fim: 75 });
  assert.deepEqual(obterExcertoInicial(inteiro, 192, 10), { inicio: 45, fim: 55 });
  assert.deepEqual(obterExcertoInicial(encurtado, 192, 30), { inicio: 45, fim: 57 });
  // Junto ao fim do ficheiro, o início recua para o excerto caber.
  assert.deepEqual(obterExcertoInicial({ inicio: 170, fim: 190, padrao: 20 }, 192, 30), { inicio: 162, fim: 192 });
});

test('ajustarExcerto respeita o máximo, o mínimo de 1 s e os limites do ficheiro', () => {
  const excerto = { inicio: 45, fim: 65 };
  const ajustar = (alteracao, valor) => ajustarExcerto(excerto, alteracao, valor, 192, 20);

  assert.deepEqual(ajustar('inicio', 50), { inicio: 50, fim: 65 });
  assert.deepEqual(ajustar('inicio', 10), { inicio: 10, fim: 30 });
  assert.deepEqual(ajustar('inicio', 500), { inicio: 191, fim: 192 });
  assert.deepEqual(ajustar('fim', 100), { inicio: 80, fim: 100 });
  assert.deepEqual(ajustar('fim', 0), { inicio: 0, fim: 1 });
  assert.deepEqual(ajustar('mover', 100), { inicio: 100, fim: 120 });
  assert.deepEqual(ajustar('mover', 999), { inicio: 172, fim: 192 });
});

test('calcularFatorFade sobe no início, desce no fim e encurta em troços muito curtos', () => {
  const fator = (posicao, duracao, entrada = 2, saida = 2) =>
    calcularFatorFade(posicao, duracao, entrada, saida);

  assert.equal(fator(0, 20), 0);
  assert.equal(fator(1, 20), 0.5);
  assert.equal(fator(10, 20), 1);
  assert.equal(fator(19, 20), 0.5);
  assert.equal(fator(20.2, 20), 0);

  // Num troço de 2 s, cada fade dura 1 s.
  assert.equal(fator(0.5, 2), 0.5);
  assert.equal(fator(1, 2), 1);

  // Durações diferentes, e 0 desliga esse lado.
  assert.equal(fator(2, 20, 4, 1), 0.5);
  assert.equal(fator(19.5, 20, 4, 1), 0.5);
  assert.equal(fator(0, 20, 0, 2), 1);
  assert.equal(fator(20, 20, 2, 0), 1);

  // Se não cabem os dois, encurtam na mesma proporção (8 s + 2 s em 5 s).
  assert.equal(fator(2, 5, 8, 2), 0.5);

  // Duração ainda desconhecida: sem fade.
  assert.equal(fator(0, NaN), 1);
});
