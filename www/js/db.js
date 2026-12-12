/*
 * db.js — banco de dados do app (IndexedDB, fica dentro do celular).
 * Tabelas: exercicios, rotinas, sessoes (cada treino com seus exercícios e séries) e config.
 */
(function () {
  'use strict';
  const NOME = 'sobrecarga';
  const VERSAO = 1;
  const TABELAS = ['exercicios', 'rotinas', 'sessoes'];
  let banco = null;

  function abrir() {
    return new Promise((ok, erro) => {
      if (!window.indexedDB) return erro(new Error('Este aparelho não tem banco de dados disponível.'));
      const req = indexedDB.open(NOME, VERSAO);
      req.onupgradeneeded = () => {
        const d = req.result;
        for (const t of TABELAS) if (!d.objectStoreNames.contains(t)) d.createObjectStore(t, { keyPath: 'id' });
        if (!d.objectStoreNames.contains('config')) d.createObjectStore('config', { keyPath: 'chave' });
      };
      req.onsuccess = () => { banco = req.result; ok(banco); };
      req.onerror = () => erro(req.error);
    });
  }

  function tx(tabelas, modo, fn) {
    return new Promise((ok, erro) => {
      const t = banco.transaction(tabelas, modo);
      let resultado;
      t.oncomplete = () => ok(resultado);
      t.onerror = () => erro(t.error);
      t.onabort = () => erro(t.error || new Error('Operação cancelada'));
      resultado = fn(t);
    });
  }

  const todos = (tabela) => new Promise((ok, erro) => {
    const r = banco.transaction(tabela).objectStore(tabela).getAll();
    r.onsuccess = () => ok(r.result || []);
    r.onerror = () => erro(r.error);
  });

  const salvar = (tabela, obj) => tx([tabela], 'readwrite', (t) => { t.objectStore(tabela).put(obj); });
  const apagar = (tabela, id) => tx([tabela], 'readwrite', (t) => { t.objectStore(tabela).delete(id); });

  /** Salva vários registros de uma vez (tudo ou nada). */
  const salvarVarios = (mudancas) => tx(Object.keys(mudancas), 'readwrite', (t) => {
    for (const [tabela, m] of Object.entries(mudancas)) {
      const os = t.objectStore(tabela);
      if (m.limpar) os.clear();
      for (const obj of m.salvar || []) os.put(obj);
      for (const id of m.apagar || []) os.delete(id);
    }
  });

  async function lerConfig() {
    const linhas = await todos('config');
    const cfg = {};
    for (const l of linhas) cfg[l.chave] = l.valor;
    return cfg;
  }
  const salvarConfig = (chave, valor) => salvar('config', { chave, valor });

  window.SobreDB = { abrir, todos, salvar, apagar, salvarVarios, lerConfig, salvarConfig };
})();
