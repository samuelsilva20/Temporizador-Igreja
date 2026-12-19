(function () {
  function formatarHora(data) {
    return `${data.getHours().toString().padStart(2, '0')}:${data.getMinutes().toString().padStart(2, '0')}`;
  }

  function aplicarHoraCampo(dataReferencia, valorCampoHora) {
    const [horas, minutos] = valorCampoHora.split(':').map(Number);

    const data = new Date(dataReferencia);
    data.setHours(horas, minutos, 0, 0);

    return data;
  }

  // O tick está alinhado à mudança de segundo, que é também onde calham as horas
  // marcadas: poucos milissegundos de diferença faziam repetir um número e saltar o
  // seguinte. Por isso calcula-se como se cada chamada caísse logo após o início do
  // segundo, tolerando um tick que dispare ligeiramente adiantado.
  function calcularSegundosRestantes(dataAlvo, agora) {
    const toleranciaMs = 50;
    const inicioDoSegundo = Math.floor((agora.getTime() + toleranciaMs) / 1000) * 1000;

    return Math.max(0, Math.floor((dataAlvo.getTime() - inicioDoSegundo - 1) / 1000));
  }

  // Excerto a reproduzir de um áudio longo, em segundos. Devolve null se o áudio
  // couber inteiro; um excerto guardado que já não seja válido é ignorado.
  // `guardado.padrao` é a duração padrão em vigor quando foi guardado: um excerto
  // que a ocupava toda acompanha o novo padrão, um encurtado mantém a duração.
  function obterExcertoInicial(guardado, duracaoTotal, duracaoMaxima) {
    if (duracaoTotal <= duracaoMaxima) {
      return null;
    }

    const valido =
      guardado &&
      Number.isInteger(guardado.inicio) &&
      Number.isInteger(guardado.fim) &&
      guardado.inicio >= 0 &&
      guardado.fim > guardado.inicio &&
      guardado.fim <= duracaoTotal;

    if (!valido) {
      return { inicio: 0, fim: duracaoMaxima };
    }

    const duracaoGuardada = guardado.fim - guardado.inicio;
    const duracao = duracaoGuardada === guardado.padrao
      ? duracaoMaxima
      : Math.min(duracaoGuardada, duracaoMaxima);

    return ajustarExcerto({ inicio: 0, fim: duracao }, 'mover', guardado.inicio, duracaoTotal, duracaoMaxima);
  }

  // Altera o 'inicio', o 'fim' ou move o excerto inteiro ('mover'), mantendo-o
  // dentro do ficheiro, com pelo menos 1 s e no máximo `duracaoMaxima`.
  function ajustarExcerto(excerto, alteracao, valor, duracaoTotal, duracaoMaxima) {
    const limitar = (numero, minimo, maximo) => Math.min(maximo, Math.max(minimo, numero));
    let { inicio, fim } = excerto;

    if (alteracao === 'mover') {
      const duracao = fim - inicio;
      inicio = limitar(valor, 0, duracaoTotal - duracao);

      return { inicio, fim: inicio + duracao };
    }

    if (alteracao === 'inicio') {
      inicio = limitar(valor, 0, duracaoTotal - 1);
      fim = limitar(fim, inicio + 1, inicio + duracaoMaxima);
    } else {
      fim = limitar(valor, 1, duracaoTotal);
      inicio = limitar(inicio, fim - duracaoMaxima, fim - 1);
    }

    return { inicio, fim };
  }

  // Fator de volume (0 a 1) para o fade in e o fade out de um troço de áudio.
  function calcularFatorFade(posicao, duracao, fadeEntrada, fadeSaida) {
    if (!Number.isFinite(duracao) || duracao <= 0) {
      return 1;
    }

    // Se os dois fades não couberem no troço, encurtam na mesma proporção.
    const escala = Math.min(1, duracao / (fadeEntrada + fadeSaida || 1));
    const fatorEntrada = fadeEntrada > 0 ? posicao / (fadeEntrada * escala) : 1;
    const fatorSaida = fadeSaida > 0 ? (duracao - posicao) / (fadeSaida * escala) : 1;

    return Math.max(0, Math.min(1, fatorEntrada, fatorSaida));
  }

  function obterProximoSabado(horaInicio, horaFim) {
    const agora = new Date();
    const [hInicio, mInicio] = horaInicio.split(':').map(Number);
    const [hFim, mFim] = horaFim.split(':').map(Number);

    let dataInicio = new Date(agora);
    const diasAteSabado = (6 - agora.getDay() + 7) % 7;

    dataInicio.setDate(agora.getDate() + diasAteSabado);
    dataInicio.setHours(hInicio, mInicio, 0, 0);

    let dataFim = new Date(dataInicio);
    dataFim.setHours(hFim, mFim, 0, 0);

    if (dataFim <= dataInicio) {
      dataFim.setDate(dataFim.getDate() + 1);
    }

    if (agora >= dataFim) {
      dataInicio.setDate(dataInicio.getDate() + 7);
      dataFim.setDate(dataFim.getDate() + 7);
    }

    return { inicio: dataInicio, fim: dataFim };
  }

  function criarConfiguracaoTemporizador(modo, horaInicio, horaFim, agora = new Date()) {
    if (modo === 'sabado') {
      const agendamento = obterProximoSabado(horaInicio, horaFim);
      const tempoInicio = Math.floor((agendamento.inicio.getTime() - agora.getTime()) / 1000);
      const tempoFim = Math.floor((agendamento.fim.getTime() - agora.getTime()) / 1000);
      const tempoRestante = agora < agendamento.inicio ? tempoInicio : tempoFim;
      const tempoMaximoInicial = Math.floor((agendamento.fim.getTime() - agendamento.inicio.getTime()) / 1000);

      return {
        tempoRestante,
        tempoMaximoInicial,
        modoSabadoAtivo: true,
        dataInicio: agendamento.inicio,
        dataFim: agendamento.fim
      };
    }

    if (modo === 'personalizado') {

      const [hInicio, mInicio] =
        horaInicio.split(':');

      const [hFim, mFim] =
        horaFim.split(':');

      const dataInicio =
        new Date(agora);

      dataInicio.setHours(
        parseInt(hInicio, 10),
        parseInt(mInicio, 10),
        0,
        0
      );

      const dataFim =
        new Date(agora);

      dataFim.setHours(
        parseInt(hFim, 10),
        parseInt(mFim, 10),
        0,
        0
      );

      if (dataFim <= dataInicio) {
        dataFim.setDate(
          dataFim.getDate() + 1
        );
      }

      const tempoRestante =
        agora < dataInicio
          ? Math.floor((dataFim - agora) / 1000)
          : Math.max(0, Math.floor((dataFim - agora) / 1000));

      const tempoMaximoInicial =
        Math.floor((dataFim - dataInicio) / 1000);

      return {
        tempoRestante,
        tempoMaximoInicial,
        modoSabadoAtivo: false,
        dataInicio,
        dataFim
      };

    }

    const dataInicio = new Date(agora);
    const dataFim = new Date(agora.getTime() + 5 * 60 * 1000);

    return {
      tempoRestante: 5 * 60,
      tempoMaximoInicial: 5 * 60,
      modoSabadoAtivo: false,
      dataInicio,
      dataFim
    };
  }

  window.temporizadorCore = {
    formatarHora,
    aplicarHoraCampo,
    calcularSegundosRestantes,
    obterExcertoInicial,
    ajustarExcerto,
    calcularFatorFade,
    obterProximoSabado,
    criarConfiguracaoTemporizador
  };
})();
