/* Biblioteca de mapas, salva só neste navegador (IndexedDB), e a lista de exports servida pelo mod. */
(function (g) {
  'use strict';
  const NOME = 'spmaps';   // nome antigo, mantido de propósito: trocar perderia os mapas já salvos
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const rq = indexedDB.open(NOME, 1);
      rq.onupgradeneeded = () => {
        const d = rq.result;
        d.createObjectStore('meta', { keyPath: 'id' });   // leve: nome, miniatura, estatísticas
        d.createObjectStore('data', { keyPath: 'id' });   // pesado: dados + imagens
      };
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => rej(rq.error);
    });
    return dbp;
  }
  const done = tx => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error); });
  const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

  g.Store = {
    jogo: null,   // exports servidos pelo mod (botão do mapa no jogo): [{file, city, time, size}]
    async init() {
      const ler = async u => { const r = await fetch(u, { cache: 'no-store', signal: AbortSignal.timeout(3000) }); return r.ok ? r.json() : null; };
      try { this.jogo = await ler('/mod/maps.json'); } catch (e) { this.jogo = null; }   // null: o jogo está fechado, ou o app não veio do mod
      if (this.jogo) try { const i = await ler('/mod/info.json'); if (i && i.folder) Pasta.caminho = i.folder; } catch (e) { /* fica o caminho anterior */ }
    },
    async listar() {
      const d = await open();
      const all = await req(d.transaction('meta').objectStore('meta').getAll());
      return all.sort((a, b) => b.criado - a.criado);
    },
    async salvar(id, meta, data) {
      const d = await open();
      const tx = d.transaction(['meta', 'data'], 'readwrite');
      tx.objectStore('meta').put({ ...meta, id });
      tx.objectStore('data').put({ ...data, id });
      await done(tx);
      try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) { /* ignora */ }
    },
    async abrir(id) { const d = await open(); return req(d.transaction('data').objectStore('data').get(id)); },
    async meta(id) { const d = await open(); return req(d.transaction('meta').objectStore('meta').get(id)); },
    async renomear(id, nome) {
      const d = await open(); const tx = d.transaction('meta', 'readwrite'); const st = tx.objectStore('meta');
      const m = await req(st.get(id)); if (m) { m.nome = nome; st.put(m); } await done(tx);
    },
    async excluir(id) {
      const d = await open(); const tx = d.transaction(['meta', 'data'], 'readwrite');
      tx.objectStore('meta').delete(id); tx.objectStore('data').delete(id); await done(tx);
    },
  };
})(window);
