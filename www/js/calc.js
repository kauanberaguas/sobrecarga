/*
 * calc.js — contas do Sobrecarga (sem tela, sem banco).
 * Progressão de carga, força estimada, comparação com a última vez, painel da semana e backup.
 */
(function (raiz) {
  'use strict';

  const PADRAO = { progressao: 2, diasRetorno: 21, tema: 'escuro' };
  const LIMIAR = 0.005; // variação menor que 0,5% conta como "manteve"

  /* ---------- datas ---------- */
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hojeISO = () => iso(new Date());
  const dataDe = (s) => new Date(s + 'T12:00:00');
  const diasEntre = (a, b) => Math.round((dataDe(b) - dataDe(a)) / 86400000);
  const somarDias = (s, n) => { const d = dataDe(s); d.setDate(d.getDate() + n); return iso(d); };
  /** 1 = segunda ... 7 = domingo */
  const diaSemana = (s) => { const d = dataDe(s).getDay(); return d === 0 ? 7 : d; };
  const segundaDa = (s) => somarDias(s, 1 - diaSemana(s));

  /* ---------- números ---------- */
  const r2 = (x) => Math.round(x * 100) / 100;
  function lerNumero(txt) {
    if (txt == null) return null;
    const s = String(txt).trim().replace(',', '.');
    if (s === '') return null;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  function lerInteiro(txt) {
    const n = lerNumero(txt);
    return n == null ? null : Math.round(n);
  }
  const fmtNum = (n, casas = 2) => (n == null || Number.isNaN(n) ? '—'
    : Number(n).toLocaleString('pt-BR', { maximumFractionDigits: casas, minimumFractionDigits: 0 }));
  const porLado = (ex) => !!ex && ex.modo === 'lado';
  /** 25 -> "25-25" (por lado) ou "72" (total) */
  const fmtCarga = (peso, ex) => (peso == null ? '—' : porLado(ex) ? `${fmtNum(peso)}-${fmtNum(peso)}` : fmtNum(peso));
  const cargaTotal = (peso, ex) => (porLado(ex) ? peso * 2 : peso);

  /** Força estimada (Epley): carga total × (1 + reps/30). Só faz sentido para séries válidas. */
  function forca(peso, reps, ex) {
    if (peso == null || reps == null || reps <= 0) return null;
    const t = cargaTotal(peso, ex);
    return reps === 1 ? t : t * (1 + reps / 30);
  }
  const ehValida = (s) => s.tipo === 'val';
  const feita = (s) => s.peso != null && s.reps != null && s.reps > 0;

  function melhorForca(item, ex) {
    let m = null;
    for (const s of item.series || []) {
      if (!ehValida(s) || !feita(s)) continue;
      const f = forca(s.peso, s.reps, ex);
      if (f != null && (m == null || f > m)) m = f;
    }
    return m;
  }
  function melhorSerie(item, ex) {
    let m = null, sm = null;
    for (const s of item.series || []) {
      if (!ehValida(s) || !feita(s)) continue;
      const f = forca(s.peso, s.reps, ex);
      if (f != null && (m == null || f > m)) { m = f; sm = s; }
    }
    return sm;
  }
  function volume(item, ex) {
    let v = 0;
    for (const s of item.series || []) if (ehValida(s) && feita(s)) v += cargaTotal(s.peso, ex) * s.reps;
    return v;
  }

  /** "25-25 × 6, 6" ou "40×8, 50×4" (séries válidas; se não houver, todas) */
  function resumoSeries(series, ex) {
    let lista = (series || []).filter((s) => ehValida(s) && s.peso != null);
    if (!lista.length) lista = (series || []).filter((s) => s.peso != null);
    if (!lista.length) return '—';
    const mesmo = lista.every((s) => s.peso === lista[0].peso);
    const rep = (s) => (s.reps == null ? '–' : s.reps);
    if (mesmo) return `${fmtCarga(lista[0].peso, ex)} × ${lista.map(rep).join(', ')}`;
    return lista.map((s) => `${fmtCarga(s.peso, ex)}×${rep(s)}`).join(', ');
  }

  /* ---------- histórico ---------- */
  const ordemSessao = (a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : a.id - b.id);
  const temReps = (item) => (item.series || []).some((s) => s.reps != null);

  /** Todas as vezes (treinos finalizados, com reps anotadas) em que o exercício foi feito, da mais antiga à mais nova. */
  function ocorrencias(sessoes, exId) {
    const r = [];
    for (const s of sessoes) {
      if (!s.finalizada) continue;
      for (const item of s.itens || []) if (item.exId === exId && temReps(item)) r.push({ sessao: s, item });
    }
    r.sort((a, b) => ordemSessao(a.sessao, b.sessao));
    return r;
  }

  /** Última ocorrência antes de (data, id). Sem data: a última de todas. */
  function ultimaAntes(sessoes, exId, data, sessaoId) {
    const occ = ocorrencias(sessoes, exId);
    for (let i = occ.length - 1; i >= 0; i--) {
      const s = occ[i].sessao;
      if (data == null) return occ[i];
      if (s.data < data || (sessaoId != null && s.data === data && s.id < sessaoId)) return occ[i];
    }
    return null;
  }

  /* ---------- progressão ---------- */
  /** Quanto a carga sobe: pelo menos +pct, arredondado para cima no incremento do aparelho. */
  function passo(peso, pct, inc) {
    const i = inc > 0 ? inc : 1;
    let n = Math.ceil((peso * pct) / i - 1e-9);
    if (n < 1) n = 1;
    return n * i;
  }

  /** A série bateu a meta? (mesma carga: reps ≥ meta; carga diferente: força estimada ≥ a da meta) */
  function bateuMeta(s, ex) {
    if (!feita(s)) return false;
    if (s.alvoReps == null) return true;
    const alvoPeso = s.alvoPeso != null ? s.alvoPeso : s.peso;
    if (Math.abs(alvoPeso - s.peso) < 1e-9) return s.reps >= s.alvoReps;
    return forca(s.peso, s.reps, ex) >= forca(alvoPeso, s.alvoReps, ex) - 1e-9;
  }

  function serieVazia(tipo) {
    return { tipo, peso: null, reps: null, obs: null, alvoPeso: null, alvoReps: null, antPeso: null, antReps: null };
  }

  /**
   * Monta as séries de hoje a partir da última vez.
   * status: novo (nunca fez) | sobe | mantem (não bateu as reps) | retorno (muito tempo sem fazer)
   */
  function sugerir(ex, sessoes, hoje, cfg) {
    const c = { ...PADRAO, ...(cfg || {}) };
    const ult = ultimaAntes(sessoes, ex.id, null);
    const base = ult ? ult.item.series.filter((s) => s.peso != null) : [];
    if (!ult || !base.length) {
      return { status: 'novo', ultima: null, series: ['aq', 'prep', 'val'].map(serieVazia) };
    }
    const gap = diasEntre(ult.sessao.data, hoje);
    const vals = base.filter((s) => ehValida(s) && s.reps != null);
    const bateu = vals.length > 0 && vals.every((s) => bateuMeta(s, ex));
    const retorno = gap > c.diasRetorno;
    const sobe = bateu && !retorno;
    const pct = c.progressao / 100;
    const inc = ex.incremento > 0 ? ex.incremento : 1;
    const v1 = vals[0];
    const deltaBase = sobe && v1 ? passo(v1.peso, pct, inc) : 0;

    const series = base.map((s) => {
      let peso = s.peso;
      let alvo = s.reps != null ? s.reps : s.alvoReps;
      if (ehValida(s)) {
        if (sobe && s.reps != null) peso = r2(s.peso + passo(s.peso, pct, inc));
        else if (!sobe && !retorno && s.alvoReps != null && s.reps != null && !bateuMeta(s, ex)) alvo = s.alvoReps;
      } else if (sobe && v1 && v1.peso > 0) {
        const n = Math.round((deltaBase * (s.peso / v1.peso)) / inc);
        peso = r2(s.peso + n * inc);
      }
      return {
        tipo: s.tipo, peso, reps: null, obs: s.obs || null,
        alvoPeso: peso, alvoReps: alvo == null ? null : alvo,
        antPeso: s.peso, antReps: s.reps == null ? null : s.reps,
      };
    });
    return {
      status: retorno ? 'retorno' : sobe ? 'sobe' : 'mantem',
      ultima: { data: ult.sessao.data, resumo: resumoSeries(ult.item.series, ex), dias: gap },
      series,
    };
  }

  /* ---------- comparação ---------- */
  function tendencia(atual, anterior) {
    if (atual == null) return 'sem';
    if (anterior == null) return 'primeira';
    if (anterior <= 0) return atual > 0 ? 'sobe' : 'igual';
    const v = (atual - anterior) / anterior;
    return v > LIMIAR ? 'sobe' : v < -LIMIAR ? 'cai' : 'igual';
  }

  /** Compara um exercício de um treino com a vez anterior. */
  function compararItem(sessoes, sessao, item, ex, cfg) {
    const c = { ...PADRAO, ...(cfg || {}) };
    const atual = melhorForca(item, ex);
    const prev = ultimaAntes(sessoes, ex.id, sessao.data, sessao.id);
    const anterior = prev ? melhorForca(prev.item, ex) : null;
    let t = tendencia(atual, anterior);
    const gap = prev ? diasEntre(prev.sessao.data, sessao.data) : null;
    if (prev && atual != null && gap > c.diasRetorno) t = 'retorno';
    return {
      t, atual, anterior, gap,
      pct: atual != null && anterior ? (atual - anterior) / anterior : null,
      dataAnterior: prev ? prev.sessao.data : null,
      resumoAnterior: prev ? resumoSeries(prev.item.series, ex) : null,
    };
  }

  /** Painel de uma semana (segunda a domingo). */
  function painelSemana(sessoes, exercicios, inicio, cfg) {
    const c = { ...PADRAO, ...(cfg || {}) };
    const fim = somarDias(inicio, 6);
    const daSemana = sessoes.filter((s) => s.finalizada && s.data >= inicio && s.data <= fim).sort(ordemSessao);
    const porEx = new Map();
    let vol = 0;
    for (const s of daSemana) {
      for (const item of s.itens || []) {
        const ex = exercicios.get(item.exId);
        if (!ex) continue;
        vol += volume(item, ex);
        const f = melhorForca(item, ex);
        let l = porEx.get(ex.id);
        if (!l) { l = { ex, atual: null, item: null, primeiraData: s.data, vezes: 0 }; porEx.set(ex.id, l); }
        if (temReps(item)) l.vezes++;
        if (f != null && (l.atual == null || f > l.atual)) { l.atual = f; l.item = item; }
      }
    }
    const linhas = [];
    for (const l of porEx.values()) {
      if (l.atual == null) continue;
      const prev = ultimaAntes(sessoes, l.ex.id, inicio);
      const anterior = prev ? melhorForca(prev.item, l.ex) : null;
      let t = tendencia(l.atual, anterior);
      const gap = prev ? diasEntre(prev.sessao.data, l.primeiraData) : null;
      if (prev && gap > c.diasRetorno) t = 'retorno';
      linhas.push({
        ex: l.ex, t, atual: l.atual, anterior, gap, vezes: l.vezes,
        pct: anterior ? (l.atual - anterior) / anterior : null,
        melhor: melhorSerie(l.item, l.ex),
        resumo: resumoSeries(l.item.series, l.ex),
        dataAnterior: prev ? prev.sessao.data : null,
        resumoAnterior: prev ? resumoSeries(prev.item.series, l.ex) : null,
      });
    }
    const ordem = { sobe: 0, igual: 1, cai: 2, retorno: 3, primeira: 4 };
    linhas.sort((a, b) => (ordem[a.t] - ordem[b.t]) || a.ex.nome.localeCompare(b.ex.nome, 'pt-BR'));
    const conta = (t) => linhas.filter((l) => l.t === t).length;
    return {
      inicio, fim, treinos: daSemana.length, volume: vol, linhas,
      sobe: conta('sobe'), igual: conta('igual'), cai: conta('cai'), retorno: conta('retorno'), primeira: conta('primeira'),
      cardio: daSemana.filter((s) => s.cardio).map((s) => s.cardio),
    };
  }

  /* ---------- nomes ---------- */
  function normalizar(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/["']/g, '').replace(/\s+/g, ' ').trim();
  }

  /* ---------- backup ---------- */
  function exportar(estado) {
    return {
      app: 'sobrecarga', versao: 1, exportadoEm: new Date().toISOString(),
      exercicios: estado.exercicios.map((e) => ({ id: e.id, nome: e.nome, modo: e.modo, incremento: e.incremento })),
      rotinas: estado.rotinas.map((r) => ({ id: r.id, nome: r.nome, dia_semana: r.dia == null ? null : r.dia, exercicios: [...r.exercicios] })),
      sessoes: estado.sessoes.filter((s) => s.finalizada).sort(ordemSessao).map((s) => ({
        id: s.id, data: s.data, rotina: s.rotinaNome || null, obs: s.obs || null, cardio: s.cardio || null, finalizada: true,
        exercicios: (s.itens || []).map((it) => ({
          exercicio: it.exId, obs: it.obs || null,
          series: it.series.map((x) => ({
            tipo: x.tipo, peso: x.peso, reps: x.reps, obs: x.obs || null,
            alvo_peso: x.alvoPeso == null ? null : x.alvoPeso, alvo_reps: x.alvoReps == null ? null : x.alvoReps,
            ant_peso: x.antPeso == null ? null : x.antPeso, ant_reps: x.antReps == null ? null : x.antReps,
          })),
        })),
      })),
      config: { progressao: estado.cfg.progressao, diasRetorno: estado.cfg.diasRetorno },
    };
  }

  const num = (v) => (v == null || v === '' ? null : Number.isFinite(Number(v)) ? Number(v) : null);

  /**
   * Junta (ou substitui) os dados atuais com um backup.
   * Exercícios com o mesmo nome viram um só; treinos repetidos (mesma data e mesmos exercícios) são ignorados.
   */
  function importar(atual, dados, substituir) {
    if (!dados || dados.app !== 'sobrecarga' || !Array.isArray(dados.sessoes)) {
      throw new Error('Esse arquivo não é um backup do Sobrecarga.');
    }
    const ex = substituir ? [] : atual.exercicios.map((e) => ({ ...e }));
    const rot = substituir ? [] : atual.rotinas.map((r) => ({ ...r, exercicios: [...r.exercicios] }));
    const ses = substituir ? atual.sessoes.filter((s) => !s.finalizada) : atual.sessoes.slice();
    let proxEx = ex.reduce((m, e) => Math.max(m, e.id), 0) + 1;
    let proxRot = rot.reduce((m, r) => Math.max(m, r.id), 0) + 1;
    let proxSes = ses.reduce((m, s) => Math.max(m, s.id), 0) + 1;
    const porNome = new Map(ex.map((e) => [normalizar(e.nome), e]));
    const mapa = new Map();
    const st = { exercicios: 0, rotinas: 0, treinos: 0, repetidos: 0 };

    for (const e of dados.exercicios || []) {
      const nome = String(e.nome || '').trim();
      if (!nome) continue;
      let alvo = porNome.get(normalizar(nome));
      if (!alvo) {
        alvo = { id: proxEx++, nome, modo: e.modo === 'lado' ? 'lado' : 'total', incremento: num(e.incremento) || (e.modo === 'lado' ? 1.25 : 2.5) };
        ex.push(alvo); porNome.set(normalizar(nome), alvo); st.exercicios++;
      }
      mapa.set(e.id, alvo.id);
    }
    const nomesRot = new Set(rot.map((r) => normalizar(r.nome)));
    for (const r of dados.rotinas || []) {
      if (!r.nome || nomesRot.has(normalizar(r.nome))) continue;
      const dia = num(r.dia_semana);
      rot.push({ id: proxRot++, nome: String(r.nome), dia: dia >= 1 && dia <= 7 ? dia : null, exercicios: (r.exercicios || []).map((i) => mapa.get(i)).filter(Boolean) });
      nomesRot.add(normalizar(r.nome)); st.rotinas++;
    }
    const chave = (data, ids) => data + '|' + [...ids].sort((a, b) => a - b).join(',');
    const existentes = new Set(ses.filter((s) => s.finalizada).map((s) => chave(s.data, (s.itens || []).map((i) => i.exId))));
    const rotPorNome = new Map(rot.map((r) => [normalizar(r.nome), r]));
    for (const s of dados.sessoes) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s.data || ''))) continue;
      const itens = (s.exercicios || []).filter((it) => mapa.has(it.exercicio)).map((it) => ({
        exId: mapa.get(it.exercicio), obs: it.obs || null, status: null, ultima: null,
        series: (it.series || []).map((x) => ({
          tipo: ['aq', 'prep', 'val'].includes(x.tipo) ? x.tipo : 'val',
          peso: num(x.peso), reps: num(x.reps) == null ? null : Math.round(num(x.reps)), obs: x.obs || null,
          alvoPeso: num(x.alvo_peso), alvoReps: num(x.alvo_reps), antPeso: num(x.ant_peso), antReps: num(x.ant_reps),
        })),
      }));
      if (!itens.length && !s.cardio) continue;
      const k = chave(s.data, itens.map((i) => i.exId));
      if (existentes.has(k)) { st.repetidos++; continue; }
      existentes.add(k);
      const r = s.rotina ? rotPorNome.get(normalizar(s.rotina)) : null;
      ses.push({ id: proxSes++, data: s.data, rotinaId: r ? r.id : null, rotinaNome: s.rotina || null, obs: s.obs || null, cardio: s.cardio || null, finalizada: true, itens });
      st.treinos++;
    }
    let cfg = null;
    if (substituir && dados.config) {
      cfg = {};
      const p = num(dados.config.progressao), d = num(dados.config.diasRetorno);
      if (p) cfg.progressao = p;
      if (d) cfg.diasRetorno = d;
    }
    return { exercicios: ex, rotinas: rot, sessoes: ses, cfg, st };
  }

  const API = {
    PADRAO, hojeISO, dataDe, diasEntre, somarDias, diaSemana, segundaDa, lerNumero, lerInteiro, fmtNum, fmtCarga,
    cargaTotal, forca, melhorForca, melhorSerie, volume, resumoSeries, ocorrencias, ultimaAntes, passo, bateuMeta,
    serieVazia, sugerir, tendencia, compararItem, painelSemana, normalizar, exportar, importar, ordemSessao, r2,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else raiz.SobreCalc = API;
})(typeof window !== 'undefined' ? window : globalThis);
