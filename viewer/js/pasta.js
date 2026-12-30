/* Pasta dos exports do mod, lida direto pelo navegador quando o jogo está fechado (Chrome e Edge).
 * O jogador escolhe a pasta uma vez; a autorização (FileSystemDirectoryHandle) fica num banco próprio.
 * O navegador não aceita pastas dentro de AppData: por isso o mod exporta para "Saved Games\Cimaps". */
(function (g) {
  'use strict';
  const CAMINHO = 'cimaps:pasta', PADRAO = '%USERPROFILE%\\Saved Games\\Cimaps';
  const NOME = /^(.*)_(\d{8})_(\d{6})\.moderncsl\.json(\.gz)?$/;   // o mesmo do servidor do mod (Viewer.cs)

  function banco(modo, f) {
    return new Promise((ok, no) => {
      const rq = indexedDB.open('cimaps-pasta', 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('pasta');
      rq.onerror = () => no(rq.error);
      rq.onsuccess = () => {
        const d = rq.result, t = d.transaction('pasta', modo), r = f(t.objectStore('pasta'));
        t.oncomplete = () => { d.close(); ok(r.result); };
        t.onerror = t.onabort = () => { d.close(); no(t.error); };
      };
    });
  }

  /** "Cidade_20261229_224737.moderncsl.json.gz" -> { city, quando: "20261229224737" }; null se não for um export. */
  function lerNome(nome) { const m = NOME.exec(nome || ''); return m && { city: m[1], quando: m[2] + m[3] }; }
  /** Exports, do mais novo para o mais antigo. */
  const ordenar = arqs => arqs.sort((a, b) => lerNome(b.file).quando.localeCompare(lerNome(a.file).quando));

  async function listarEm(dir) {
    const arqs = [];
    for await (const h of dir.values()) if (h.kind === 'file' && lerNome(h.name)) arqs.push({ file: h.name, city: lerNome(h.name).city, ler: () => h.getFile() });
    return ordenar(arqs);
  }

  g.Pasta = {
    lerNome, ordenar,
    suportada: typeof g.showDirectoryPicker === 'function',
    /** Caminho mostrado ao jogador; o mod informa o verdadeiro enquanto o jogo está aberto. */
    get caminho() { try { return localStorage.getItem(CAMINHO) || PADRAO; } catch (e) { return PADRAO; } },
    set caminho(c) { try { localStorage.setItem(CAMINHO, c); } catch (e) { /* sem localStorage */ } },

    /** Exports da pasta autorizada; null se não há pasta ou permissão. pedir: pode abrir a pergunta do navegador (exige clique). */
    async listar(pedir) {
      const dir = await banco('readonly', s => s.get('dir')); if (!dir) return null;
      const op = { mode: 'read' };
      let p = await dir.queryPermission(op);
      if (p === 'prompt' && pedir) p = await dir.requestPermission(op);
      if (p !== 'granted') return null;
      try { return await listarEm(dir); } catch (e) { if (e.name === 'NotFoundError') return null; throw e; }   // pasta apagada ou movida
    },
    /** Abre a escolha da pasta. Só guarda se houver exports nela; devolve a lista (vazia = pasta errada). */
    async escolher() {
      const dir = await g.showDirectoryPicker({ id: 'cimaps', mode: 'read' });
      const arqs = await listarEm(dir);
      if (arqs.length) await banco('readwrite', s => s.put(dir, 'dir'));
      return arqs;
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);
