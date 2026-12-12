/*
 * app.js — telas do Sobrecarga.
 * Os dados ficam no IndexedDB (db.js); as contas estão em calc.js.
 */
(function () {
  'use strict';
  const C = window.SobreCalc;
  const DB = window.SobreDB;
  const PL = window.SobrePlataforma;

  /* ---------------- utilidades ---------------- */
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DIA = ['', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
  const SEM = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const MES_CURTO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  const pad = (n) => String(n).padStart(2, '0');
  function dataCurta(iso, comAno) {
    const d = C.dataDe(iso);
    return `${SEM[d.getDay()]}, ${pad(d.getDate())}/${pad(d.getMonth() + 1)}${comAno ? '/' + d.getFullYear() : ''}`;
  }
  const ddmm = (iso) => { const d = C.dataDe(iso); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`; };
  function haQuanto(iso) {
    const dias = C.diasEntre(iso, C.hojeISO());
    if (dias <= 0) return 'hoje';
    if (dias === 1) return 'ontem';
    if (dias < 30) return `há ${dias} dias`;
    const m = Math.round(dias / 30);
    return m <= 1 ? 'há 1 mês' : `há ${m} meses`;
  }
  const fmt = C.fmtNum;
  const pct = (p) => (p == null ? '' : `${p > 0 ? '+' : ''}${fmt(p * 100, 1)}%`);
  const paraCampo = (n) => (n == null ? '' : String(C.r2(n)).replace('.', ','));
  const novoId = (lista) => lista.reduce((m, x) => Math.max(m, x.id), 0) + 1;
  const TEND = {
    sobe: ['sobe', '↑ subiu'], igual: ['igual', '= manteve'], cai: ['cai', '↓ caiu'],
    retorno: ['retorno', 'retorno'], primeira: ['primeira', 'primeira vez'], sem: ['', 'sem reps'],
  };
  const tagTend = (t) => { const [c, txt] = TEND[t] || TEND.sem; return `<span class="tend ${c}">${txt}</span>`; };
  const STATUS = {
    sobe: ['sobe', '↑ carga nova'], mantem: ['igual', '= mesma carga'], retorno: ['retorno', 'retorno'], novo: ['novo', 'novo'],
  };
  const tagStatus = (s) => { const v = STATUS[s]; return v ? `<span class="tend ${v[0]}">${v[1]}</span>` : ''; };

  let toastT = null;
  function toast(msg, ms = 2600) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.remove('hidden');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.add('hidden'), ms);
  }

  /* ---------------- estado ---------------- */
  const S = {
    ex: [], exMap: new Map(), rotinas: [], sessoes: [], cfg: { ...C.PADRAO }, ultimoBackup: null,
    tab: 'treinar', pilha: [], semana: null, busca: '', rascunho: null,
  };
  const tela = () => S.pilha[S.pilha.length - 1] || null;
  const sessao = (id) => S.sessoes.find((s) => s.id === id);
  const rotina = (id) => S.rotinas.find((r) => r.id === id);
  const ativa = () => S.sessoes.filter((s) => !s.finalizada).sort(C.ordemSessao).pop() || null;
  const finalizadas = () => S.sessoes.filter((s) => s.finalizada);
  function indexar() {
    S.exMap = new Map(S.ex.map((e) => [e.id, e]));
    S.ex.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    S.sessoes.sort(C.ordemSessao);
  }

  async function carregar() {
    await DB.abrir();
    const [ex, rot, ses, cfg] = await Promise.all([DB.todos('exercicios'), DB.todos('rotinas'), DB.todos('sessoes'), DB.lerConfig()]);
    S.ex = ex; S.rotinas = rot; S.sessoes = ses;
    S.cfg = { ...C.PADRAO, ...(cfg.cfg || {}) };
    S.ultimoBackup = cfg.ultimoBackup || null;
    try { const t = localStorage.getItem('sobrecarga:tema'); if (t) S.cfg.tema = t; } catch (e) { /* sem storage */ }
    indexar();
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }

  /* salvar treino com um pequeno atraso enquanto digita */
  const pendentes = new Map();
  function salvarDepois(s) {
    const p = pendentes.get(s.id);
    if (p) clearTimeout(p);
    pendentes.set(s.id, setTimeout(() => { pendentes.delete(s.id); DB.salvar('sessoes', s).catch(erroSalvar); }, 350));
  }
  function salvarJa() {
    for (const [id, t] of pendentes) {
      clearTimeout(t);
      const s = sessao(id);
      if (s) DB.salvar('sessoes', s).catch(erroSalvar);
    }
    pendentes.clear();
  }
  const erroSalvar = (e) => toast('Erro ao salvar: ' + (e && e.message ? e.message : e), 5000);
  const salvarCfg = () => DB.salvarConfig('cfg', { progressao: S.cfg.progressao, diasRetorno: S.cfg.diasRetorno });

  /* ---------------- tema ---------------- */
  function aplicarTema() {
    const tema = S.cfg.tema === 'claro' ? 'claro' : 'escuro';
    document.documentElement.dataset.tema = tema;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', tema === 'claro' ? '#f3f2ee' : '#111214');
    try { localStorage.setItem('sobrecarga:tema', tema); } catch (e) { /* sem storage */ }
  }

  /* ---------------- janela (modal) ---------------- */
  let fecharModal = null;
  /**
   * Abre uma janela. Resolve com { valor, campos } (campos = valores dos inputs com name)
   * ou null se fechar tocando fora / voltar.
   */
  function modal({ titulo = '', texto = '', html = '', botoes = [], aoAbrir = null, opcoes = null }) {
    return new Promise((ok) => {
      const raiz = $('#modal');
      const corpoOpcoes = opcoes
        ? `<div class="opcoes">${opcoes.map((o, i) => `<button class="opcao ${o.perigo ? 'perigo' : ''}" data-op="${i}">${esc(o.txt)}</button>`).join('')}</div>`
        : '';
      raiz.innerHTML = `<div class="modal-fundo"><div class="modal-caixa" role="dialog" aria-modal="true">
        ${titulo ? `<h3>${esc(titulo)}</h3>` : ''}${texto ? `<p>${texto}</p>` : ''}${html}${corpoOpcoes}
        ${botoes.length ? `<div class="modal-botoes">${botoes.map((b, i) => `<button class="btn ${b.cls || ''}" data-bt="${i}">${esc(b.txt)}</button>`).join('')}</div>` : ''}
      </div></div>`;
      const fundo = $('.modal-fundo', raiz);
      const caixa = $('.modal-caixa', raiz);
      const lerCampos = () => {
        const c = {};
        $$('[name]', caixa).forEach((el) => { c[el.name] = el.value; });
        return c;
      };
      const terminar = (r) => { raiz.innerHTML = ''; fecharModal = null; ok(r); };
      fecharModal = () => terminar(null);
      fundo.addEventListener('click', (e) => {
        if (e.target === fundo) return terminar(null);
        const b = e.target.closest('[data-bt]');
        if (b) {
          const bt = botoes[Number(b.dataset.bt)];
          const campos = lerCampos();
          if (bt.validar) { const erro = bt.validar(campos); if (erro) return toast(erro); }
          return terminar({ valor: bt.valor, campos });
        }
        const o = e.target.closest('[data-op]');
        if (o) return terminar({ valor: opcoes[Number(o.dataset.op)].valor, campos: lerCampos() });
      });
      if (aoAbrir) aoAbrir(caixa, terminar);
      const primeiro = $('input:not([type=hidden]), textarea', caixa);
      if (primeiro && !opcoes) setTimeout(() => primeiro.focus(), 60);
    });
  }
  async function confirmar(titulo, texto, sim = 'Confirmar', perigo = false) {
    const r = await modal({ titulo, texto, botoes: [{ txt: 'Cancelar', cls: 'btn-ghost', valor: false }, { txt: sim, cls: perigo ? 'btn-danger' : '', valor: true }] });
    return !!(r && r.valor);
  }
  const menu = (titulo, opcoes) => modal({ titulo, opcoes }).then((r) => (r ? r.valor : null));

  /* ---------------- escolher / criar exercício ---------------- */
  function usoRecente() {
    const ult = new Map();
    for (const s of S.sessoes) for (const it of s.itens || []) if (!ult.has(it.exId) || ult.get(it.exId) < s.data) ult.set(it.exId, s.data);
    return ult;
  }

  function escolherExercicio({ titulo = 'Escolher exercício', excluir = [] } = {}) {
    const recente = usoRecente();
    return modal({
      titulo,
      html: `<div class="campo"><input name="busca" type="text" placeholder="Buscar ou digitar um nome novo" autocomplete="off"></div><div class="lista-escolha"></div>`,
      botoes: [{ txt: 'Cancelar', cls: 'btn-ghost', valor: null }],
      aoAbrir: (caixa, terminar) => {
        const lista = $('.lista-escolha', caixa);
        const busca = $('[name=busca]', caixa);
        const desenhar = () => {
          const q = C.normalizar(busca.value);
          let itens = S.ex.filter((e) => !excluir.includes(e.id) && (!q || C.normalizar(e.nome).includes(q)));
          itens.sort((a, b) => (recente.get(b.id) || '').localeCompare(recente.get(a.id) || '') || a.nome.localeCompare(b.nome, 'pt-BR'));
          const exato = S.ex.some((e) => C.normalizar(e.nome) === q);
          let h = '';
          if (q && !exato) h += `<button class="opcao criar" data-criar="1">+ Criar “${esc(busca.value.trim())}”</button>`;
          h += itens.slice(0, 60).map((e) => `<button class="opcao" data-ex="${e.id}">${esc(e.nome)}<span>${recente.has(e.id) ? ddmm(recente.get(e.id)) : 'novo'}</span></button>`).join('');
          if (!h) h = '<p class="muted small">Nenhum exercício ainda. Digite o nome para criar.</p>';
          lista.innerHTML = h;
        };
        busca.addEventListener('input', desenhar);
        lista.addEventListener('click', (e) => {
          const b = e.target.closest('[data-ex]');
          if (b) return terminar({ valor: Number(b.dataset.ex) });
          if (e.target.closest('[data-criar]')) terminar({ valor: 'criar', nome: busca.value.trim() });
        });
        desenhar();
      },
    }).then((r) => {
      if (!r || !r.valor) return null;
      if (r.valor === 'criar') return formExercicio(null, r.nome);
      return r.valor;
    });
  }

  /** Cria (ex = null) ou edita um exercício. Devolve o id. */
  async function formExercicio(ex, nomeInicial = '') {
    const modo0 = ex ? ex.modo : 'total';
    const r = await modal({
      titulo: ex ? 'Editar exercício' : 'Novo exercício',
      html: `<label class="campo"><span>Nome</span><input name="nome" type="text" value="${esc(ex ? ex.nome : nomeInicial)}" autocomplete="off"></label>
        <div class="campo"><span>Como você anota a carga</span>
          <div class="seg" data-seg="modo"><button type="button" data-v="total" class="${modo0 === 'total' ? 'on' : ''}">Total (ex: 72)</button><button type="button" data-v="lado" class="${modo0 === 'lado' ? 'on' : ''}">Por lado (ex: 25-25)</button></div>
          <input type="hidden" name="modo" value="${modo0}">
        </div>
        <label class="campo"><span>Menor aumento possível no aparelho (kg${modo0 === 'lado' ? ' por lado' : ''})</span><input name="incremento" type="text" inputmode="decimal" value="${paraCampo(ex ? ex.incremento : modo0 === 'lado' ? 1.25 : 2.5)}"></label>
        <p class="nota" style="margin-top:8px">Ex.: anilha de 1,25 kg de cada lado = 1,25 por lado. Máquina de placas que vai de 72 para 79 = 7.</p>`,
      botoes: [{ txt: 'Cancelar', cls: 'btn-ghost', valor: false }, {
        txt: 'Salvar', valor: true,
        validar: (c) => {
          const nome = c.nome.trim();
          if (!nome) return 'Digite o nome do exercício.';
          const dup = S.ex.find((e) => C.normalizar(e.nome) === C.normalizar(nome) && (!ex || e.id !== ex.id));
          if (dup) return 'Já existe um exercício com esse nome.';
          if (!(C.lerNumero(c.incremento) > 0)) return 'O aumento precisa ser maior que zero.';
          return null;
        },
      }],
      aoAbrir: (caixa) => {
        const seg = $('[data-seg=modo]', caixa);
        const inc = $('[name=incremento]', caixa);
        let mexeu = false;
        inc.addEventListener('input', () => { mexeu = true; });
        seg.addEventListener('click', (e) => {
          const b = e.target.closest('[data-v]');
          if (!b) return;
          $$('button', seg).forEach((x) => x.classList.toggle('on', x === b));
          $('[name=modo]', caixa).value = b.dataset.v;
          if (!mexeu && !ex) inc.value = b.dataset.v === 'lado' ? '1,25' : '2,5';
        });
      },
    });
    if (!r || !r.valor) return null;
    const dados = { nome: r.campos.nome.trim(), modo: r.campos.modo === 'lado' ? 'lado' : 'total', incremento: C.lerNumero(r.campos.incremento) };
    if (ex) {
      Object.assign(ex, dados);
      await DB.salvar('exercicios', ex);
      indexar();
      return ex.id;
    }
    const novo = { id: novoId(S.ex), ...dados };
    S.ex.push(novo);
    await DB.salvar('exercicios', novo);
    indexar();
    return novo.id;
  }

  /* ---------------- treino ---------------- */
  function novoItem(exId, data) {
    const ex = S.exMap.get(exId);
    const sug = C.sugerir(ex, S.sessoes, data, S.cfg);
    return { exId, obs: null, status: sug.status, ultima: sug.ultima, series: sug.series };
  }

  async function iniciarTreino(rotinaId) {
    const atual = ativa();
    if (atual) {
      const r = await modal({
        titulo: 'Já tem um treino em andamento',
        texto: `${esc(atual.rotinaNome || 'Treino livre')} de ${dataCurta(atual.data)}.`,
        botoes: [{ txt: 'Continuar ele', cls: 'btn-ghost', valor: 'continuar' }, { txt: 'Descartar e começar', cls: 'btn-danger', valor: 'descartar' }],
      });
      if (!r) return;
      if (r.valor === 'continuar') return abrir({ tipo: 'sessao', id: atual.id });
      await descartar(atual, true);
    }
    const r = rotinaId ? rotina(rotinaId) : null;
    const hoje = C.hojeISO();
    const s = {
      id: novoId(S.sessoes), data: hoje, rotinaId: r ? r.id : null, rotinaNome: r ? r.nome : null,
      obs: null, cardio: null, finalizada: false, criadaEm: Date.now(), itens: [],
    };
    if (r) for (const exId of r.exercicios) if (S.exMap.has(exId)) s.itens.push(novoItem(exId, hoje));
    S.sessoes.push(s);
    await DB.salvar('sessoes', s);
    abrir({ tipo: 'sessao', id: s.id });
  }

  async function descartar(s, semPerguntar) {
    if (!semPerguntar && !(await confirmar('Descartar treino?', 'O que foi anotado neste treino será apagado.', 'Descartar', true))) return false;
    S.sessoes = S.sessoes.filter((x) => x.id !== s.id);
    await DB.apagar('sessoes', s.id);
    return true;
  }

  async function finalizar(s) {
    salvarJa();
    const algumaRep = s.itens.some((it) => it.series.some((x) => x.reps != null));
    if (!algumaRep && !s.cardio) {
      if (!(await confirmar('Nenhuma repetição anotada', 'Quer finalizar mesmo assim?', 'Finalizar'))) return;
    }
    const ids = s.itens.map((i) => i.exId);
    const r = s.rotinaId ? rotina(s.rotinaId) : null;
    if (r) {
      const igual = ids.length === r.exercicios.length && ids.every((x, i) => x === r.exercicios[i]);
      if (!igual) {
        const q = await modal({
          titulo: `Você mudou a ${r.nome} hoje`,
          texto: 'Salvar essa ordem e esses exercícios na rotina, ou foi só hoje?',
          botoes: [{ txt: 'Só hoje', cls: 'btn-ghost', valor: 'hoje' }, { txt: 'Salvar na rotina', valor: 'salvar' }],
        });
        if (!q) return;
        if (q.valor === 'salvar') { r.exercicios = ids; await DB.salvar('rotinas', r); }
      }
    } else if (ids.length) {
      const dia = C.diaSemana(s.data);
      const q = await modal({
        titulo: 'Salvar como rotina?',
        texto: 'Assim, da próxima vez ele já abre com esses exercícios e as cargas novas.',
        html: `<label class="campo"><span>Nome</span><input name="nome" type="text" placeholder="ex: upper1" autocomplete="off"></label>
          <label class="campo"><span>Dia da semana</span><select name="dia">${opcoesDia(dia)}</select></label>`,
        botoes: [{ txt: 'Agora não', cls: 'btn-ghost', valor: 'nao' }, {
          txt: 'Salvar rotina', valor: 'salvar',
          validar: (c) => (!c.nome.trim() ? 'Dê um nome para a rotina.' : S.rotinas.some((x) => C.normalizar(x.nome) === C.normalizar(c.nome)) ? 'Já existe uma rotina com esse nome.' : null),
        }],
      });
      if (!q) return;
      if (q.valor === 'salvar') {
        const nova = { id: novoId(S.rotinas), nome: q.campos.nome.trim(), dia: Number(q.campos.dia) || null, exercicios: ids };
        S.rotinas.push(nova);
        await DB.salvar('rotinas', nova);
        s.rotinaId = nova.id; s.rotinaNome = nova.nome;
      }
    }
    s.finalizada = true;
    s.finalizadaEm = Date.now();
    await DB.salvar('sessoes', s);
    S.pilha.pop();
    abrir({ tipo: 'resumo', id: s.id });
  }

  const opcoesDia = (sel) => ['<option value="">Nenhum</option>'].concat(DIA.slice(1).map((d, i) => `<option value="${i + 1}" ${sel === i + 1 ? 'selected' : ''}>${d}</option>`)).join('');

  /* ---------------- navegação ---------------- */
  function abrir(t) { S.pilha.push(t); render(); window.scrollTo(0, 0); }
  function voltar() {
    salvarJa();
    if (fecharModal) { fecharModal(); return true; }
    if (S.pilha.length) { S.pilha.pop(); render(); return true; }
    if (S.tab !== 'treinar') { S.tab = 'treinar'; render(); return true; }
    return false;
  }

  /* ---------------- render ---------------- */
  function render() {
    aplicarTema();
    $$('#tabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === S.tab));
    const seg = C.segundaDa(C.hojeISO());
    const n = finalizadas().filter((s) => s.data >= seg).length;
    $('#sub').textContent = n ? `${n} treino${n > 1 ? 's' : ''} esta semana` : DIA[C.diaSemana(C.hojeISO())].toLowerCase();
    const t = tela();
    const v = $('#view');
    if (t) {
      if (t.tipo === 'sessao') v.innerHTML = telaSessao(t.id);
      else if (t.tipo === 'resumo') v.innerHTML = telaResumo(t.id);
      else if (t.tipo === 'exercicio') v.innerHTML = telaExercicio(t.id);
      else if (t.tipo === 'rotina') v.innerHTML = telaRotina();
      return;
    }
    const f = { treinar: abaTreinar, painel: abaPainel, historico: abaHistorico, exercicios: abaExercicios, ajustes: abaAjustes }[S.tab];
    v.innerHTML = f();
  }

  /* ----- aba Treinar ----- */
  function abaTreinar() {
    const hoje = C.hojeISO();
    const dia = C.diaSemana(hoje);
    let h = '';
    const a = ativa();
    if (S.ultimoBackup == null ? finalizadas().length >= 8 : (Date.now() - S.ultimoBackup) / 86400000 > 30 && finalizadas().length >= 4) {
      h += `<div class="alert warn" style="margin-top:8px"><span class="dot"></span><div style="flex:1">${S.ultimoBackup ? `Seu último backup foi ${haQuanto(isoDe(S.ultimoBackup))}.` : 'Você ainda não fez backup.'} Os treinos ficam só neste celular.</div><button class="link" data-action="exportar">Fazer agora</button></div>`;
    }
    if (a) {
      const feitas = a.itens.reduce((n, it) => n + it.series.filter((x) => x.reps != null).length, 0);
      h += `<div class="section-title"><h2>Treino em andamento</h2></div>
        <div class="card main"><h2>${esc(a.rotinaNome || 'Treino livre')}</h2>
        <p class="muted">${dataCurta(a.data)} · ${a.itens.length} exercício${a.itens.length === 1 ? '' : 's'} · ${feitas} série${feitas === 1 ? '' : 's'} anotada${feitas === 1 ? '' : 's'}</p>
        <div class="acoes-linha"><button class="btn" data-action="abrir-sessao" data-id="${a.id}">Continuar</button><button class="btn btn-ghost" data-action="descartar-ativa">Descartar</button></div></div>`;
    } else {
      const doDia = S.rotinas.filter((r) => r.dia === dia);
      const outras = S.rotinas.filter((r) => r.dia !== dia);
      h += `<div class="section-title"><h2>Hoje é ${DIA[dia].toLowerCase()}</h2></div>`;
      if (doDia.length) {
        h += '<div class="pilha">' + doDia.map((r) => cardRotina(r, true)).join('') + '</div>';
      } else if (S.rotinas.length) {
        h += `<div class="card"><p class="muted" style="margin:0">Nenhuma rotina marcada para ${DIA[dia].toLowerCase()}. Escolha uma abaixo ou faça um treino livre.</p></div>`;
      }
      if (!S.rotinas.length) {
        h += `<div class="card"><h2>Comece por aqui</h2>
          <ol class="lista-nomes" style="padding-left:18px;margin:8px 0 0">
            <li>Se tiver o arquivo do seu histórico, importe em <b>Ajustes → Importar backup</b>.</li>
            <li>Toque em <b>Treino livre</b>, adicione os exercícios e anote as séries.</li>
            <li>No fim, salve como rotina (ex: upper1, toda segunda). Nas próximas vezes ele abre pronto, com as cargas novas.</li>
          </ol></div>`;
      }
      h += `<div class="section-title"><h2>${doDia.length ? 'Ou outro treino' : 'Treinos'}</h2><button class="link" data-action="nova-rotina">+ Nova rotina</button></div><div>`;
      h += outras.map((r) => `<button class="linha" data-action="iniciar" data-id="${r.id}"><div class="meio"><b>${esc(r.nome)}</b><span>${r.dia ? DIA[r.dia] : 'Sem dia fixo'} · ${r.exercicios.length} exercício${r.exercicios.length === 1 ? '' : 's'}</span></div><span class="link">Começar</span></button>`).join('');
      h += `<button class="linha" data-action="iniciar" data-id=""><div class="meio"><b>Treino livre</b><span>Escolha os exercícios na hora</span></div><span class="link">Começar</span></button></div>`;
    }
    const p = C.painelSemana(S.sessoes, S.exMap, C.segundaDa(hoje), S.cfg);
    if (p.treinos) {
      h += `<div class="section-title"><h2>Esta semana</h2><button class="link" data-tab="painel">Ver painel</button></div>
        <div class="stats s4">${statsSemana(p)}</div>`;
    }
    return h;
  }
  const isoDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

  function cardRotina(r, destaque) {
    const nomes = r.exercicios.map((id) => S.exMap.get(id)).filter(Boolean).map((e) => e.nome);
    const ult = finalizadas().filter((s) => s.rotinaId === r.id).pop();
    return `<div class="card ${destaque ? 'main' : ''}"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:10px"><h2>${esc(r.nome)}</h2><button class="link" data-action="editar-rotina" data-id="${r.id}">Editar</button></div>
      <div class="lista-nomes">${nomes.length ? esc(nomes.slice(0, 7).join(' · ')) + (nomes.length > 7 ? ` · +${nomes.length - 7}` : '') : 'Sem exercícios ainda'}</div>
      ${ult ? `<p class="muted small">Última vez: ${dataCurta(ult.data)} (${haQuanto(ult.data)})</p>` : ''}
      <div class="acoes-linha"><button class="btn" data-action="iniciar" data-id="${r.id}">Começar ${esc(r.nome)}</button></div></div>`;
  }

  /* ----- tela do treino ----- */
  function telaSessao(id) {
    const s = sessao(id);
    if (!s) { S.pilha.pop(); return '<p class="muted">Treino não encontrado.</p>'; }
    let h = `<div class="tela-topo"><button class="btn-topo" data-action="voltar" aria-label="Voltar">${icoVoltar}</button>
      <div class="titulo"><h2>${esc(s.rotinaNome || 'Treino livre')}</h2><button class="link" data-action="mudar-data">${dataCurta(s.data, true)} ✎</button></div>
      <button class="btn-topo" data-action="menu-sessao" aria-label="Mais opções">${icoMais}</button></div>`;
    if (!s.itens.length) h += '<div class="card"><p class="muted" style="margin:0">Nenhum exercício ainda. Adicione o primeiro abaixo.</p></div>';
    s.itens.forEach((it, i) => { h += cardItem(s, it, i); });
    h += `<div style="margin-top:12px"><button class="btn btn-ghost largo" data-action="add-exercicio">+ Adicionar exercício</button></div>
      <div class="card" style="margin-top:12px">
        <label class="campo"><span>Cardio (opcional)</span><input type="text" data-sessao="cardio" value="${esc(s.cardio || '')}" placeholder="ex: esteira 20 min"></label>
        <label class="campo"><span>Observação do treino</span><textarea data-sessao="obs" placeholder="opcional">${esc(s.obs || '')}</textarea></label>
      </div>
      <div style="margin-top:14px">${s.finalizada
        ? '<button class="btn largo" data-action="voltar">Pronto</button><p class="nota">As mudanças são salvas sozinhas.</p>'
        : '<button class="btn largo" data-action="finalizar">Finalizar treino</button><p class="nota">Tudo é salvo enquanto você digita. Pode fechar o app no meio do treino.</p>'}</div>`;
    return h;
  }

  function cardItem(s, it, i) {
    const ex = S.exMap.get(it.exId);
    if (!ex) return '';
    let dica = '';
    if (!s.finalizada && it.status === 'mantem') {
      const alvo = it.series.find((x) => x.tipo === 'val' && x.alvoReps != null);
      dica = `<div class="dica warn">Não bateu as reps da última vez: mesma carga${alvo ? `, meta de ${alvo.alvoReps} reps` : ''}.</div>`;
    } else if (!s.finalizada && it.status === 'retorno' && it.ultima) {
      dica = `<div class="dica">Faz ${it.ultima.dias} dias que você não faz este exercício: mantive a carga para retomar.</div>`;
    }
    const comp = s.finalizada ? C.compararItem(S.sessoes, s, it, ex, S.cfg) : null;
    const lado = ex.modo === 'lado';
    return `<section class="card ex-card" data-item="${i}">
      <div class="ex-cab"><div class="nome"><b>${esc(ex.nome)}</b>
        <span>${it.ultima ? `última (${ddmm(it.ultima.data)}): ${esc(it.ultima.resumo)}` : comp && comp.resumoAnterior ? `anterior (${ddmm(comp.dataAnterior)}): ${esc(comp.resumoAnterior)}` : 'primeira vez'}</span></div>
        ${s.finalizada ? tagTend(comp.t) : tagStatus(it.status)}
        <button class="mini" data-action="menu-item" data-item="${i}" aria-label="Opções do exercício">⋯</button></div>
      ${dica}${it.obs ? `<div class="dica">${esc(it.obs)}</div>` : ''}
      <div class="series"><div class="serie-cab"><span></span><span>${lado ? 'kg por lado' : 'carga (kg)'}</span><span>reps</span><span>antes</span><span></span></div>
      ${it.series.map((x, j) => linhaSerie(x, i, j, ex)).join('')}</div>
      <div class="ex-pe"><button class="link" data-action="add-serie" data-item="${i}">+ série</button>
        <span class="muted small">sobe de ${fmt(ex.incremento)} em ${fmt(ex.incremento)}${lado ? ' por lado' : ' kg'}</span></div>
    </section>`;
  }

  function indicadorAnt(x, ex) {
    if (x.antPeso == null) return '';
    let seta = '';
    if (x.peso != null && x.peso > x.antPeso + 1e-9) seta = '<span class="up">↑</span> ';
    else if (x.peso != null && x.peso < x.antPeso - 1e-9) seta = '<span class="down">↓</span> ';
    return `${seta}${fmt(x.antPeso)}${x.antReps != null ? ` × ${x.antReps}` : ''}`;
  }
  function classeReps(x) {
    if (x.reps == null || x.alvoReps == null || x.tipo !== 'val') return '';
    return x.reps >= x.alvoReps ? 'ok' : 'abaixo';
  }
  function linhaSerie(x, i, j, ex) {
    return `<div class="serie" data-item="${i}" data-serie="${j}">
      <button class="tipo ${x.tipo}" data-action="tipo" title="Tocar para trocar: aq / prep / val">${x.tipo}</button>
      <input type="text" inputmode="decimal" data-campo="peso" value="${paraCampo(x.peso)}" placeholder="kg" enterkeyhint="next" autocomplete="off" aria-label="Carga">
      <input type="text" inputmode="numeric" data-campo="reps" class="${classeReps(x)}" value="${x.reps == null ? '' : x.reps}" placeholder="${x.alvoReps != null ? x.alvoReps : 'reps'}" enterkeyhint="next" autocomplete="off" aria-label="Repetições">
      <span class="ant">${indicadorAnt(x, ex)}</span>
      <button class="mini" data-action="menu-serie" aria-label="Opções da série">⋯</button>
      ${x.obs ? `<div class="serie-obs">${esc(x.obs)}</div>` : ''}
    </div>`;
  }

  /* ----- resumo após finalizar ----- */
  function telaResumo(id) {
    const s = sessao(id);
    if (!s) return '';
    const linhas = s.itens.map((it) => {
      const ex = S.exMap.get(it.exId);
      return ex ? { ex, it, c: C.compararItem(S.sessoes, s, it, ex, S.cfg) } : null;
    }).filter(Boolean);
    const n = (t) => linhas.filter((l) => l.c.t === t).length;
    let h = `<div class="section-title"><h2>Treino salvo</h2><span class="muted">${dataCurta(s.data, true)}</span></div>
      <div class="stats s4"><div><span>Subiram</span><b class="ok-t">${n('sobe')}</b></div><div><span>Mantiveram</span><b>${n('igual')}</b></div><div><span>Caíram</span><b class="bad-t">${n('cai')}</b></div><div><span>Outros</span><b>${n('primeira') + n('retorno')}</b></div></div>
      <div style="margin-top:12px">`;
    h += linhas.map((l) => `<button class="linha" data-action="abrir-exercicio" data-id="${l.ex.id}"><div class="meio"><b>${esc(l.ex.nome)}</b>
      <span>${esc(C.resumoSeries(l.it.series, l.ex))}${l.c.resumoAnterior ? ` · antes ${esc(l.c.resumoAnterior)}` : ''}</span></div>
      <div class="dir">${tagTend(l.c.t)}${l.c.pct != null && l.c.t !== 'retorno' ? `<b class="var" style="margin-top:4px">${pct(l.c.pct)}</b>` : ''}</div></button>`).join('');
    h += `</div>${s.cardio ? `<p class="nota">Cardio: ${esc(s.cardio)}</p>` : ''}
      <p class="nota">A comparação usa a força estimada da sua melhor série válida: carga × (1 + reps ÷ 30). Assim, mais carga com uma rep a menos ainda pode contar como progresso.</p>
      <div class="acoes-linha"><button class="btn btn-ghost" data-action="ir-painel">Ver painel</button><button class="btn" data-action="voltar">Concluir</button></div>`;
    return h;
  }

  /* ----- aba Painel ----- */
  function statsSemana(p) {
    return `<div><span>Treinos</span><b>${p.treinos}</b></div><div><span>Subiram</span><b class="ok-t">${p.sobe}</b></div><div><span>Mantiveram</span><b>${p.igual}</b></div><div><span>Caíram</span><b class="bad-t">${p.cai}</b></div>`;
  }
  function abaPainel() {
    const hoje = C.hojeISO();
    if (!S.semana) {
      S.semana = C.segundaDa(hoje);
      const daSemana = finalizadas().some((s) => s.data >= S.semana);
      const ult = finalizadas().pop();
      if (!daSemana && ult) S.semana = C.segundaDa(ult.data);
    }
    const p = C.painelSemana(S.sessoes, S.exMap, S.semana, S.cfg);
    const fimTxt = (() => { const a = C.dataDe(p.inicio), b = C.dataDe(p.fim); return a.getMonth() === b.getMonth() ? `${a.getDate()}–${b.getDate()} de ${MES_CURTO[b.getMonth()]}` : `${a.getDate()} ${MES_CURTO[a.getMonth()]} – ${b.getDate()} ${MES_CURTO[b.getMonth()]}`; })();
    const atual = S.semana === C.segundaDa(hoje);
    let h = `<div class="semana-nav"><button class="btn-topo" data-action="semana" data-d="-7" aria-label="Semana anterior">${icoVoltar}</button>
      <div><b>${atual ? 'Esta semana' : 'Semana'}</b><span class="muted">${fimTxt} ${C.dataDe(p.fim).getFullYear()}</span></div>
      <button class="btn-topo" data-action="semana" data-d="7" ${atual ? 'disabled' : ''} aria-label="Próxima semana" style="transform:scaleX(-1)">${icoVoltar}</button></div>`;
    if (!p.treinos) {
      const ult = finalizadas().filter((s) => s.data < S.semana).pop();
      h += `<div class="card"><p class="muted" style="margin:0">Nenhum treino nessa semana.</p>${ult ? `<div class="acoes-linha"><button class="btn btn-ghost" data-action="semana-ir" data-s="${C.segundaDa(ult.data)}">Ir para a semana de ${ddmm(ult.data)}</button></div>` : ''}</div>`;
      return h;
    }
    h += `<div class="stats s4">${statsSemana(p)}</div>`;
    if (p.retorno || p.primeira) h += `<p class="nota">${p.retorno ? `${p.retorno} em retorno (mais de ${S.cfg.diasRetorno} dias sem fazer, não conta como queda)` : ''}${p.retorno && p.primeira ? ' · ' : ''}${p.primeira ? `${p.primeira} pela primeira vez` : ''}.</p>`;
    h += '<div style="margin-top:12px">';
    h += p.linhas.map((l) => `<button class="linha" data-action="abrir-exercicio" data-id="${l.ex.id}"><div class="meio"><b>${esc(l.ex.nome)}</b>
      <span>${esc(l.resumo)}${l.resumoAnterior ? ` · antes ${esc(l.resumoAnterior)} (${ddmm(l.dataAnterior)})` : ''}</span></div>
      <div class="dir">${tagTend(l.t)}${l.pct != null && l.t !== 'retorno' ? `<b class="var" style="margin-top:4px">${pct(l.pct)}</b>` : ''}</div></button>`).join('');
    h += '</div>';
    if (p.cardio.length) h += `<p class="nota">Cardio: ${p.cardio.map(esc).join(' · ')}</p>`;
    h += `<p class="nota">Volume da semana (carga × reps das séries válidas): ${fmt(Math.round(p.volume))} kg.<br>Cada exercício é comparado com a última vez que você fez ele antes dessa semana, usando a força estimada da melhor série válida: carga × (1 + reps ÷ 30). Aquecimento e preparação não entram.</p>`;
    return h;
  }

  /* ----- aba Histórico ----- */
  function abaHistorico() {
    const lista = finalizadas().slice().reverse();
    if (!lista.length) return '<div class="section-title"><h2>Histórico</h2></div><div class="card"><p class="muted" style="margin:0">Os treinos finalizados aparecem aqui.</p></div>';
    let h = '<div class="section-title"><h2>Histórico</h2><span class="muted">' + lista.length + ' treinos</span></div>';
    let mes = '';
    for (const s of lista) {
      const d = C.dataDe(s.data);
      const m = `${MESES[d.getMonth()]} ${d.getFullYear()}`;
      if (m !== mes) { h += `<div class="mes-titulo">${m}</div>`; mes = m; }
      let sobe = 0, cai = 0;
      for (const it of s.itens) {
        const ex = S.exMap.get(it.exId);
        if (!ex) continue;
        const c = C.compararItem(S.sessoes, s, it, ex, S.cfg);
        if (c.t === 'sobe') sobe++; else if (c.t === 'cai') cai++;
      }
      h += `<button class="linha" data-action="abrir-sessao" data-id="${s.id}"><div class="meio"><b>${dataCurta(s.data)} · ${esc(s.rotinaNome || 'Treino livre')}</b>
        <span>${s.itens.length} exercício${s.itens.length === 1 ? '' : 's'}${s.cardio ? ' · ' + esc(s.cardio) : ''}</span></div>
        <div class="dir">${sobe ? `<span class="tend sobe">↑ ${sobe}</span> ` : ''}${cai ? `<span class="tend cai">↓ ${cai}</span>` : ''}</div></button>`;
    }
    return h;
  }

  /* ----- aba Exercícios ----- */
  function abaExercicios() {
    const contagem = new Map(), ultima = new Map();
    for (const s of finalizadas()) for (const it of s.itens) {
      contagem.set(it.exId, (contagem.get(it.exId) || 0) + 1);
      ultima.set(it.exId, s.data);
    }
    const q = C.normalizar(S.busca);
    const lista = S.ex.filter((e) => !q || C.normalizar(e.nome).includes(q));
    let h = `<div class="section-title"><h2>Exercícios</h2><button class="link" data-action="novo-exercicio">+ Novo</button></div>
      <div class="campo" style="margin-bottom:10px"><input type="text" id="buscaEx" value="${esc(S.busca)}" placeholder="Buscar exercício" autocomplete="off"></div><div id="listaEx">`;
    h += lista.map((e) => `<button class="linha" data-action="abrir-exercicio" data-id="${e.id}"><div class="meio"><b>${esc(e.nome)}</b>
      <span>${contagem.get(e.id) || 0} treino${contagem.get(e.id) === 1 ? '' : 's'}${ultima.has(e.id) ? ' · último ' + ddmm(ultima.get(e.id)) : ''}${e.modo === 'lado' ? ' · por lado' : ''}</span></div></button>`).join('');
    if (!lista.length) h += `<p class="muted">${S.ex.length ? 'Nada encontrado.' : 'Nenhum exercício ainda. Eles são criados quando você monta um treino ou importa o histórico.'}</p>`;
    return h + '</div>';
  }

  function telaExercicio(id) {
    const ex = S.exMap.get(id);
    if (!ex) { S.pilha.pop(); return ''; }
    const occ = C.ocorrencias(S.sessoes, ex.id);
    const pontos = occ.map((o) => ({ data: o.sessao.data, f: C.melhorForca(o.item, ex) })).filter((p) => p.f != null);
    let recorde = null, melhorF = null;
    for (const o of occ) for (const x of o.item.series) {
      if (x.tipo !== 'val' || x.peso == null || !x.reps) continue;
      if (!recorde || x.peso > recorde.peso || (x.peso === recorde.peso && x.reps > recorde.reps)) recorde = { peso: x.peso, reps: x.reps, data: o.sessao.data };
    }
    for (const p of pontos) if (!melhorF || p.f > melhorF.f) melhorF = p;
    let h = `<div class="tela-topo"><button class="btn-topo" data-action="voltar" aria-label="Voltar">${icoVoltar}</button>
      <div class="titulo"><h2>${esc(ex.nome)}</h2><button class="link" data-action="editar-exercicio">${ex.modo === 'lado' ? 'carga por lado' : 'carga total'} · sobe de ${fmt(ex.incremento)} ✎</button></div>
      <button class="btn-topo" data-action="menu-exercicio" aria-label="Mais opções">${icoMais}</button></div>
      <div class="stats s4" style="margin-top:0"><div><span>Treinos</span><b>${occ.length}</b></div>
      <div><span>Recorde</span><b class="menor">${recorde ? `${C.fmtCarga(recorde.peso, ex)}<small> × ${recorde.reps}</small>` : '—'}</b></div>
      <div><span>Força est.</span><b class="menor">${melhorF ? fmt(melhorF.f, 1) : '—'}</b></div>
      <div><span>Última vez</span><b class="menor">${occ.length ? ddmm(occ[occ.length - 1].sessao.data) : '—'}</b></div></div>`;
    if (pontos.length >= 2) h += `<div class="card" style="margin-top:12px"><h3>Evolução da força estimada (kg)</h3>${grafico(pontos)}</div>`;
    h += '<div class="section-title"><h2>Histórico</h2></div><div class="card" style="padding:4px 14px">';
    if (!occ.length) h += '<p class="muted">Ainda sem séries anotadas.</p>';
    h += occ.slice().reverse().map((o) => {
      const c = C.compararItem(S.sessoes, o.sessao, o.item, ex, S.cfg);
      const det = o.item.series.filter((x) => x.peso != null).map((x) => `${x.tipo} ${C.fmtCarga(x.peso, ex)}×${x.reps == null ? '–' : x.reps}${x.obs ? ` (${esc(x.obs)})` : ''}`).join(' · ');
      return `<div class="hist-ex"><div class="topo"><b>${dataCurta(o.sessao.data, true)}</b>${tagTend(c.t)}</div><div class="det">${det}${o.item.obs ? ` — ${esc(o.item.obs)}` : ''}</div></div>`;
    }).join('');
    return h + '</div>';
  }

  function grafico(pontos) {
    const W = 340, H = 150, L = 34, R = 8, T = 10, B = 22;
    const ys = pontos.map((p) => p.f);
    let min = Math.min(...ys), max = Math.max(...ys);
    if (max - min < 1) { min -= 1; max += 1; }
    const folga = (max - min) * 0.1; min -= folga; max += folga;
    const x0 = C.dataDe(pontos[0].data).getTime(), x1 = C.dataDe(pontos[pontos.length - 1].data).getTime();
    const px = (d) => L + (x1 === x0 ? (W - L - R) / 2 : ((C.dataDe(d).getTime() - x0) / (x1 - x0)) * (W - L - R));
    const py = (v) => T + (1 - (v - min) / (max - min)) * (H - T - B);
    let melhor = -Infinity;
    const pts = pontos.map((p) => { const pr = p.f > melhor; if (pr) melhor = p.f; return { x: px(p.data), y: py(p.f), pr }; });
    const linhas = [min + folga, (min + max) / 2, max - folga];
    return `<svg class="grafico" viewBox="0 0 ${W} ${H}" role="img" aria-label="Gráfico da evolução">
      ${linhas.map((v) => `<line class="grade" x1="${L}" x2="${W - R}" y1="${py(v).toFixed(1)}" y2="${py(v).toFixed(1)}"/><text x="${L - 4}" y="${(py(v) + 3).toFixed(1)}" text-anchor="end">${fmt(v, 0)}</text>`).join('')}
      <polyline class="linha-g" points="${pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}"/>
      ${pts.map((p) => `<circle class="ponto ${p.pr ? 'pr' : ''}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${p.pr ? 3.6 : 2.8}"/>`).join('')}
      <text x="${L}" y="${H - 6}">${ddmm(pontos[0].data)}/${String(C.dataDe(pontos[0].data).getFullYear()).slice(2)}</text>
      <text x="${W - R}" y="${H - 6}" text-anchor="end">${ddmm(pontos[pontos.length - 1].data)}/${String(C.dataDe(pontos[pontos.length - 1].data).getFullYear()).slice(2)}</text>
    </svg><p class="nota" style="margin-top:4px">Pontos verdes = recorde naquele dia.</p>`;
  }

  /* ----- rotina (editar / criar) ----- */
  function telaRotina() {
    const r = S.rascunho;
    let h = `<div class="tela-topo"><button class="btn-topo" data-action="voltar" aria-label="Voltar">${icoVoltar}</button>
      <div class="titulo"><h2>${r.id ? 'Editar rotina' : 'Nova rotina'}</h2></div></div>
      <div class="card"><label class="campo"><span>Nome</span><input type="text" data-rasc="nome" value="${esc(r.nome)}" placeholder="ex: upper1" autocomplete="off"></label>
      <label class="campo"><span>Dia da semana (o app sugere ela nesse dia)</span><select data-rasc="dia">${opcoesDia(r.dia)}</select></label></div>
      <div class="section-title"><h2>Exercícios</h2><span class="muted">${r.exercicios.length}</span></div><div class="card" style="padding:6px 10px">`;
    if (!r.exercicios.length) h += '<p class="muted small">Nenhum exercício. Adicione abaixo.</p>';
    h += r.exercicios.map((id, i) => {
      const ex = S.exMap.get(id);
      return `<div class="rot-item"><span class="n">${i + 1}</span><b>${esc(ex ? ex.nome : '?')}</b>
        <button class="mini" data-action="rot-mover" data-i="${i}" data-d="-1" aria-label="Subir">↑</button>
        <button class="mini" data-action="rot-mover" data-i="${i}" data-d="1" aria-label="Descer">↓</button>
        <button class="mini" data-action="rot-remover" data-i="${i}" aria-label="Remover">×</button></div>`;
    }).join('');
    h += `</div><div style="margin-top:10px"><button class="btn btn-ghost largo" data-action="rot-add">+ Adicionar exercício</button></div>
      <div class="acoes-linha">${r.id ? '<button class="btn btn-danger" data-action="rot-excluir">Excluir</button>' : ''}<button class="btn" data-action="rot-salvar">Salvar rotina</button></div>`;
    return h;
  }

  /* ----- aba Ajustes ----- */
  function abaAjustes() {
    const rot = S.rotinas.slice().sort((a, b) => (a.dia || 9) - (b.dia || 9) || a.nome.localeCompare(b.nome, 'pt-BR'));
    return `<div class="section-title"><h2>Rotinas</h2><button class="link" data-action="nova-rotina">+ Nova</button></div><div>
      ${rot.length ? rot.map((r) => `<button class="linha" data-action="editar-rotina" data-id="${r.id}"><div class="meio"><b>${esc(r.nome)}</b><span>${r.dia ? DIA[r.dia] : 'Sem dia fixo'} · ${r.exercicios.length} exercício${r.exercicios.length === 1 ? '' : 's'}</span></div><span class="link">Editar</span></button>`).join('')
        : '<div class="card"><p class="muted" style="margin:0">Nenhuma rotina ainda. Ao finalizar um treino livre, o app oferece salvar como rotina.</p></div>'}</div>
      <div class="section-title"><h2>Progressão</h2></div>
      <div class="card">
        <div class="form-row"><div class="lbl"><b>Quanto a carga sobe</b><span>Quando você bate as reps, a carga sobe pelo menos isso, arredondado para o menor aumento do aparelho.</span></div>
          <div class="stepper"><button data-action="cfg" data-k="progressao" data-d="-0.5">−</button><b>${fmt(S.cfg.progressao, 1)}%</b><button data-action="cfg" data-k="progressao" data-d="0.5">+</button></div></div>
        <div class="form-row"><div class="lbl"><b>Retorno depois de</b><span>Se ficar mais que isso sem fazer um exercício, a carga não sobe e ele não conta como queda no painel.</span></div>
          <div class="stepper"><button data-action="cfg" data-k="diasRetorno" data-d="-1">−</button><b>${S.cfg.diasRetorno} dias</b><button data-action="cfg" data-k="diasRetorno" data-d="1">+</button></div></div>
      </div>
      <div class="section-title"><h2>Aparência</h2></div>
      <div class="card"><div class="form-row"><div class="lbl"><b>Tema</b><span>Também dá para trocar pelo botão no topo.</span></div>
        <div class="seg"><button data-action="tema" data-v="escuro" class="${S.cfg.tema !== 'claro' ? 'on' : ''}">Escuro</button><button data-action="tema" data-v="claro" class="${S.cfg.tema === 'claro' ? 'on' : ''}">Claro</button></div></div></div>
      <div class="section-title"><h2>Backup</h2><span class="muted">${S.ultimoBackup ? 'último: ' + haQuanto(isoDe(S.ultimoBackup)) : 'nunca feito'}</span></div>
      <div class="card">
        <p class="muted" style="margin:0 0 12px">Seus treinos ficam só neste celular. Se desinstalar o app ou trocar de celular, só dá para recuperar com um backup. Salve no Drive ou mande para você mesmo no WhatsApp.</p>
        <div class="acoes-linha" style="margin-top:0"><button class="btn" data-action="exportar">Exportar backup</button><button class="btn btn-ghost" data-action="importar">Importar backup</button></div>
      </div>
      <div class="section-title"><h2>Dados</h2></div>
      <div class="card"><div class="form-row"><div class="lbl"><b>Apagar tudo</b><span>Remove treinos, exercícios e rotinas deste celular.</span></div><button class="btn btn-danger btn-sm" data-action="apagar-tudo">Apagar</button></div></div>
      <p class="nota">Sobrecarga · ${finalizadas().length} treinos · ${S.ex.length} exercícios · os dados não saem do celular.</p>`;
  }

  /* ---------------- ícones ---------------- */
  const icoVoltar = '<svg viewBox="0 0 24 24" width="20" height="20"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const icoMais = '<svg viewBox="0 0 24 24" width="20" height="20"><circle cx="5" cy="12" r="1.8" fill="currentColor"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/><circle cx="19" cy="12" r="1.8" fill="currentColor"/></svg>';

  /* ---------------- ações ---------------- */
  const sessaoAtual = () => { const t = tela(); return t && t.tipo === 'sessao' ? sessao(t.id) : null; };
  function posSerie(el) {
    const linha = el.closest('[data-serie]');
    return linha ? { i: Number(linha.dataset.item), j: Number(linha.dataset.serie), linha } : null;
  }

  async function exportar() {
    salvarJa();
    const texto = JSON.stringify(C.exportar({ exercicios: S.ex, rotinas: S.rotinas, sessoes: S.sessoes, cfg: S.cfg }));
    try {
      const r = await PL.entregarArquivo(`sobrecarga-backup-${C.hojeISO()}.json`, texto);
      if (r === 'cancelado') return;
      S.ultimoBackup = Date.now();
      await DB.salvarConfig('ultimoBackup', S.ultimoBackup);
      toast('Backup pronto. Guarde o arquivo num lugar seguro.');
      render();
    } catch (e) {
      toast('Não consegui exportar: ' + (e.message || e), 5000);
    }
  }

  async function importarArquivo(arq) {
    let dados;
    try { dados = JSON.parse(await arq.text()); } catch (e) { return toast('Esse arquivo não é um backup válido.', 4000); }
    if (!dados || dados.app !== 'sobrecarga') return toast('Esse arquivo não é um backup do Sobrecarga.', 4000);
    const nTreinos = (dados.sessoes || []).length, nEx = (dados.exercicios || []).length;
    const r = await modal({
      titulo: 'Importar backup',
      texto: `O arquivo tem ${nTreinos} treino${nTreinos === 1 ? '' : 's'} e ${nEx} exercício${nEx === 1 ? '' : 's'}.`,
      opcoes: [
        { txt: 'Juntar com o que já tenho (recomendado)', valor: 'juntar' },
        { txt: 'Substituir tudo pelo backup', valor: 'substituir', perigo: true },
        { txt: 'Cancelar', valor: null },
      ],
    });
    if (!r || !r.valor) return;
    const substituir = r.valor === 'substituir';
    if (substituir && !(await confirmar('Substituir tudo?', 'Os treinos, exercícios e rotinas deste celular serão trocados pelos do backup.', 'Substituir', true))) return;
    salvarJa();
    try {
      const res = C.importar({ exercicios: S.ex, rotinas: S.rotinas, sessoes: S.sessoes }, dados, substituir);
      await DB.salvarVarios({
        exercicios: { limpar: true, salvar: res.exercicios },
        rotinas: { limpar: true, salvar: res.rotinas },
        sessoes: { limpar: true, salvar: res.sessoes },
      });
      S.ex = res.exercicios; S.rotinas = res.rotinas; S.sessoes = res.sessoes;
      if (res.cfg) { Object.assign(S.cfg, res.cfg); await salvarCfg(); }
      indexar();
      S.semana = null;
      const st = res.st;
      toast(`Importado: ${st.treinos} treinos, ${st.exercicios} exercícios novos${st.rotinas ? `, ${st.rotinas} rotinas` : ''}${st.repetidos ? ` (${st.repetidos} já existiam)` : ''}.`, 5000);
      render();
    } catch (e) {
      toast(e.message || String(e), 5000);
    }
  }

  const acoes = {
    'alternar-tema': () => { S.cfg.tema = S.cfg.tema === 'claro' ? 'escuro' : 'claro'; render(); },
    tema: (el) => { S.cfg.tema = el.dataset.v; render(); },
    voltar: () => voltar(),
    'abrir-sessao': (el) => abrir({ tipo: 'sessao', id: Number(el.dataset.id) }),
    'abrir-exercicio': (el) => abrir({ tipo: 'exercicio', id: Number(el.dataset.id) }),
    iniciar: (el) => iniciarTreino(el.dataset.id ? Number(el.dataset.id) : null),
    'descartar-ativa': async () => { const a = ativa(); if (a && (await descartar(a))) render(); },
    'ir-painel': () => { S.pilha = []; S.tab = 'painel'; S.semana = null; render(); },
    exportar,
    importar: () => { const inp = $('#arquivo'); inp.value = ''; inp.click(); },
    semana: (el) => { S.semana = C.somarDias(S.semana, Number(el.dataset.d)); render(); },
    'semana-ir': (el) => { S.semana = el.dataset.s; render(); },
    cfg: async (el) => {
      const k = el.dataset.k, d = Number(el.dataset.d);
      if (k === 'progressao') S.cfg.progressao = Math.min(10, Math.max(0.5, C.r2(S.cfg.progressao + d)));
      else S.cfg.diasRetorno = Math.min(90, Math.max(7, S.cfg.diasRetorno + d));
      await salvarCfg();
      render();
    },
    'apagar-tudo': async () => {
      const r = await modal({
        titulo: 'Apagar todos os dados?', texto: 'Isso não tem volta. Para confirmar, digite <b>apagar</b>.',
        html: '<label class="campo"><input name="ok" type="text" autocomplete="off"></label>',
        botoes: [{ txt: 'Cancelar', cls: 'btn-ghost', valor: false }, { txt: 'Apagar tudo', cls: 'btn-danger', valor: true, validar: (c) => (c.ok.trim().toLowerCase() === 'apagar' ? null : 'Digite apagar para confirmar.') }],
      });
      if (!r || !r.valor) return;
      await DB.salvarVarios({ exercicios: { limpar: true }, rotinas: { limpar: true }, sessoes: { limpar: true } });
      S.ex = []; S.rotinas = []; S.sessoes = []; indexar();
      toast('Tudo apagado.');
      render();
    },

    /* exercícios */
    'novo-exercicio': async () => { const id = await formExercicio(null, S.busca); if (id) abrir({ tipo: 'exercicio', id }); },
    'editar-exercicio': async () => { const ex = S.exMap.get(tela().id); if (await formExercicio(ex)) render(); },
    'menu-exercicio': async () => {
      const ex = S.exMap.get(tela().id);
      const v = await menu(ex.nome, [
        { txt: 'Editar nome e carga', valor: 'editar' },
        { txt: 'Juntar com outro exercício', valor: 'juntar' },
        { txt: 'Excluir exercício', valor: 'excluir', perigo: true },
      ]);
      if (v === 'editar') { if (await formExercicio(ex)) render(); }
      if (v === 'juntar') {
        const destino = await escolherExercicio({ titulo: `Juntar “${ex.nome}” com...`, excluir: [ex.id] });
        if (!destino) return;
        const dx = S.exMap.get(destino);
        if (!(await confirmar('Juntar exercícios?', `Todo o histórico de <b>${esc(ex.nome)}</b> passa para <b>${esc(dx.nome)}</b>, e “${esc(ex.nome)}” deixa de existir.`, 'Juntar'))) return;
        const mud = [];
        for (const s of S.sessoes) { let m = false; for (const it of s.itens) if (it.exId === ex.id) { it.exId = dx.id; m = true; } if (m) mud.push(s); }
        const rmud = [];
        for (const r of S.rotinas) if (r.exercicios.includes(ex.id)) { r.exercicios = [...new Set(r.exercicios.map((i) => (i === ex.id ? dx.id : i)))]; rmud.push(r); }
        S.ex = S.ex.filter((e) => e.id !== ex.id);
        await DB.salvarVarios({ sessoes: { salvar: mud }, rotinas: { salvar: rmud }, exercicios: { apagar: [ex.id] } });
        indexar();
        S.pilha.pop();
        toast(`Juntado em “${dx.nome}”.`);
        abrir({ tipo: 'exercicio', id: dx.id });
      }
      if (v === 'excluir') {
        const usos = S.sessoes.filter((s) => s.itens.some((it) => it.exId === ex.id)).length;
        if (!(await confirmar('Excluir exercício?', usos ? `Ele aparece em ${usos} treino${usos === 1 ? '' : 's'}. As séries dele nesses treinos também serão apagadas.` : 'Ele ainda não tem séries anotadas.', 'Excluir', true))) return;
        const mud = [], apagar = [];
        for (const s of S.sessoes) {
          if (!s.itens.some((it) => it.exId === ex.id)) continue;
          s.itens = s.itens.filter((it) => it.exId !== ex.id);
          if (!s.itens.length && !s.cardio && s.finalizada) apagar.push(s.id); else mud.push(s);
        }
        const rmud = [];
        for (const r of S.rotinas) if (r.exercicios.includes(ex.id)) { r.exercicios = r.exercicios.filter((i) => i !== ex.id); rmud.push(r); }
        S.sessoes = S.sessoes.filter((s) => !apagar.includes(s.id));
        S.ex = S.ex.filter((e) => e.id !== ex.id);
        await DB.salvarVarios({ sessoes: { salvar: mud, apagar }, rotinas: { salvar: rmud }, exercicios: { apagar: [ex.id] } });
        indexar();
        voltar();
      }
    },

    /* rotinas */
    'nova-rotina': () => { S.rascunho = { id: null, nome: '', dia: C.diaSemana(C.hojeISO()), exercicios: [] }; abrir({ tipo: 'rotina' }); },
    'editar-rotina': (el) => { const r = rotina(Number(el.dataset.id)); S.rascunho = { ...r, exercicios: [...r.exercicios] }; abrir({ tipo: 'rotina' }); },
    'rot-add': async () => { const id = await escolherExercicio({ excluir: S.rascunho.exercicios }); if (id) { S.rascunho.exercicios.push(id); render(); } },
    'rot-remover': (el) => { S.rascunho.exercicios.splice(Number(el.dataset.i), 1); render(); },
    'rot-mover': (el) => {
      const i = Number(el.dataset.i), j = i + Number(el.dataset.d), l = S.rascunho.exercicios;
      if (j < 0 || j >= l.length) return;
      [l[i], l[j]] = [l[j], l[i]]; render();
    },
    'rot-salvar': async () => {
      const r = S.rascunho;
      r.nome = (r.nome || '').trim();
      if (!r.nome) return toast('Dê um nome para a rotina.');
      if (S.rotinas.some((x) => x.id !== r.id && C.normalizar(x.nome) === C.normalizar(r.nome))) return toast('Já existe uma rotina com esse nome.');
      const obj = { id: r.id || novoId(S.rotinas), nome: r.nome, dia: r.dia || null, exercicios: r.exercicios };
      const i = S.rotinas.findIndex((x) => x.id === obj.id);
      if (i >= 0) S.rotinas[i] = obj; else S.rotinas.push(obj);
      await DB.salvar('rotinas', obj);
      toast('Rotina salva.');
      voltar();
    },
    'rot-excluir': async () => {
      const r = S.rascunho;
      if (!(await confirmar(`Excluir a rotina ${r.nome}?`, 'Os treinos já feitos com ela continuam no histórico.', 'Excluir', true))) return;
      S.rotinas = S.rotinas.filter((x) => x.id !== r.id);
      await DB.apagar('rotinas', r.id);
      voltar();
    },

    /* treino */
    finalizar: () => finalizar(sessaoAtual()),
    'mudar-data': async () => {
      const s = sessaoAtual();
      const r = await modal({
        titulo: 'Data do treino', html: `<label class="campo"><input name="data" type="date" value="${s.data}" max="${C.hojeISO()}"></label>`,
        botoes: [{ txt: 'Cancelar', cls: 'btn-ghost', valor: false }, { txt: 'Salvar', valor: true, validar: (c) => (/^\d{4}-\d{2}-\d{2}$/.test(c.data) ? null : 'Escolha uma data.') }],
      });
      if (!r || !r.valor) return;
      s.data = r.campos.data;
      S.sessoes.sort(C.ordemSessao);
      await DB.salvar('sessoes', s);
      render();
    },
    'menu-sessao': async () => {
      const s = sessaoAtual();
      const v = await menu(s.rotinaNome || 'Treino livre', s.finalizada
        ? [{ txt: 'Excluir este treino', valor: 'excluir', perigo: true }]
        : [{ txt: 'Finalizar treino', valor: 'finalizar' }, { txt: 'Descartar treino', valor: 'descartar', perigo: true }]);
      if (v === 'finalizar') finalizar(s);
      if (v === 'descartar' && (await descartar(s))) voltar();
      if (v === 'excluir' && (await confirmar('Excluir treino?', 'Ele sai do histórico e do painel.', 'Excluir', true))) {
        S.sessoes = S.sessoes.filter((x) => x.id !== s.id);
        await DB.apagar('sessoes', s.id);
        voltar();
      }
    },
    'add-exercicio': async () => {
      const s = sessaoAtual();
      const id = await escolherExercicio({ excluir: s.itens.map((i) => i.exId) });
      if (!id) return;
      s.itens.push(novoItem(id, s.data));
      await DB.salvar('sessoes', s);
      render();
      const cards = $$('.ex-card');
      if (cards.length) cards[cards.length - 1].scrollIntoView({ behavior: 'smooth', block: 'center' });
    },
    'menu-item': async (el) => {
      const s = sessaoAtual();
      const i = Number(el.dataset.item);
      const it = s.itens[i];
      const ex = S.exMap.get(it.exId);
      const v = await menu(ex.nome, [
        { txt: 'Mover para cima', valor: 'cima' }, { txt: 'Mover para baixo', valor: 'baixo' },
        { txt: 'Trocar por outro exercício', valor: 'trocar' }, { txt: it.obs ? 'Editar anotação' : 'Anotação (ex: pegada, banco)', valor: 'obs' },
        { txt: 'Ajustar carga do exercício (por lado / aumento)', valor: 'editar' },
        { txt: 'Ver histórico do exercício', valor: 'ver' },
        { txt: 'Remover deste treino', valor: 'remover', perigo: true },
      ]);
      if (!v) return;
      if (v === 'cima' || v === 'baixo') {
        const j = v === 'cima' ? i - 1 : i + 1;
        if (j < 0 || j >= s.itens.length) return;
        [s.itens[i], s.itens[j]] = [s.itens[j], s.itens[i]];
      } else if (v === 'trocar') {
        const id = await escolherExercicio({ titulo: 'Trocar por...', excluir: s.itens.map((x) => x.exId) });
        if (!id) return;
        s.itens[i] = novoItem(id, s.data);
      } else if (v === 'obs') {
        const r = await modal({ titulo: 'Anotação', html: `<label class="campo"><textarea name="obs">${esc(it.obs || '')}</textarea></label>`, botoes: [{ txt: 'Cancelar', cls: 'btn-ghost', valor: false }, { txt: 'Salvar', valor: true }] });
        if (!r || !r.valor) return;
        it.obs = r.campos.obs.trim() || null;
      } else if (v === 'editar') {
        await formExercicio(ex);
      } else if (v === 'ver') {
        return abrir({ tipo: 'exercicio', id: ex.id });
      } else if (v === 'remover') {
        if (it.series.some((x) => x.reps != null) && !(await confirmar('Remover exercício?', 'As séries anotadas dele neste treino serão apagadas.', 'Remover', true))) return;
        s.itens.splice(i, 1);
      }
      await DB.salvar('sessoes', s);
      render();
    },
    'add-serie': async (el) => {
      const s = sessaoAtual();
      const it = s.itens[Number(el.dataset.item)];
      const ult = it.series[it.series.length - 1];
      const ultVal = [...it.series].reverse().find((x) => x.tipo === 'val');
      const base = ultVal || ult;
      it.series.push({ ...C.serieVazia('val'), peso: base ? base.peso : null, alvoPeso: base ? base.peso : null, alvoReps: base ? base.alvoReps : null });
      await DB.salvar('sessoes', s);
      render();
      const linhas = $$(`.serie[data-item="${el.dataset.item}"] [data-campo="reps"]`);
      if (linhas.length) linhas[linhas.length - 1].focus();
    },
    tipo: (el) => {
      const s = sessaoAtual();
      const p = posSerie(el);
      const x = s.itens[p.i].series[p.j];
      x.tipo = { aq: 'prep', prep: 'val', val: 'aq' }[x.tipo] || 'val';
      el.className = 'tipo ' + x.tipo;
      el.textContent = x.tipo;
      salvarDepois(s);
    },
    'menu-serie': async (el) => {
      const s = sessaoAtual();
      const p = posSerie(el);
      const it = s.itens[p.i];
      const x = it.series[p.j];
      const v = await menu(`Série ${p.j + 1} (${x.tipo})`, [
        { txt: x.obs ? 'Editar anotação' : 'Anotação (ex: com ajuda, bilateral)', valor: 'obs' },
        { txt: 'Duplicar série', valor: 'dup' },
        { txt: 'Remover série', valor: 'remover', perigo: true },
      ]);
      if (!v) return;
      if (v === 'obs') {
        const r = await modal({ titulo: 'Anotação da série', html: `<label class="campo"><input name="obs" type="text" value="${esc(x.obs || '')}" autocomplete="off"></label>`, botoes: [{ txt: 'Cancelar', cls: 'btn-ghost', valor: false }, { txt: 'Salvar', valor: true }] });
        if (!r || !r.valor) return;
        x.obs = r.campos.obs.trim() || null;
      } else if (v === 'dup') {
        it.series.splice(p.j + 1, 0, { ...x, reps: null, antPeso: null, antReps: null });
      } else if (v === 'remover') {
        it.series.splice(p.j, 1);
      }
      await DB.salvar('sessoes', s);
      render();
    },
  };

  /* ---------------- eventos ---------------- */
  document.addEventListener('click', (e) => {
    const tab = e.target.closest('[data-tab]');
    if (tab && !e.target.closest('#modal')) {
      salvarJa();
      S.tab = tab.dataset.tab; S.pilha = [];
      if (S.tab === 'painel') S.semana = null;
      render(); window.scrollTo(0, 0);
      return;
    }
    const a = e.target.closest('[data-action]');
    if (a && !a.disabled && acoes[a.dataset.action] && !e.target.closest('#modal')) {
      Promise.resolve(acoes[a.dataset.action](a)).catch((err) => toast('Erro: ' + (err && err.message ? err.message : err), 5000));
    }
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'buscaEx') {
      S.busca = el.value;
      const html = abaExercicios();
      const tmp = document.createElement('div'); tmp.innerHTML = html;
      $('#listaEx').innerHTML = $('#listaEx', tmp).innerHTML;
      return;
    }
    if (el.dataset.rasc && S.rascunho) {
      S.rascunho[el.dataset.rasc] = el.dataset.rasc === 'dia' ? (Number(el.value) || null) : el.value;
      return;
    }
    const s = sessaoAtual();
    if (!s) return;
    if (el.dataset.sessao) {
      s[el.dataset.sessao] = el.value.trim() ? el.value : null;
      salvarDepois(s);
      return;
    }
    if (el.dataset.campo) {
      const p = posSerie(el);
      const it = s.itens[p.i];
      const x = it.series[p.j];
      const ex = S.exMap.get(it.exId);
      if (el.dataset.campo === 'peso') {
        x.peso = C.lerNumero(el.value);
        $('.ant', p.linha).innerHTML = indicadorAnt(x, ex);
      } else {
        x.reps = C.lerInteiro(el.value);
        el.className = classeReps(x);
      }
      salvarDepois(s);
    }
  });
  document.addEventListener('change', (e) => {
    if (e.target.dataset.rasc === 'dia' && S.rascunho) S.rascunho.dia = Number(e.target.value) || null;
  });

  // "Próximo" do teclado: pula para a próxima caixa
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.dataset.campo) return;
    e.preventDefault();
    const todos = $$('.serie input[data-campo]');
    const i = todos.indexOf(e.target);
    if (i >= 0 && todos[i + 1]) todos[i + 1].focus(); else e.target.blur();
  });

  $('#arquivo').addEventListener('change', (e) => { const f = e.target.files && e.target.files[0]; if (f) importarArquivo(f); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) salvarJa(); });
  window.addEventListener('pagehide', salvarJa);
  PL.aoVoltar(voltar);

  /* ---------------- início ---------------- */
  carregar().then(() => {
    const a = ativa();
    if (a) S.pilha = [{ tipo: 'sessao', id: a.id }];
    render();
  }).catch((e) => {
    $('#view').innerHTML = `<div class="card" style="margin-top:20px"><h2>Não consegui abrir o banco de dados</h2><p class="muted">${esc(e.message || e)}</p></div>`;
  });

  window.__sobrecarga = { S, render };
})();
