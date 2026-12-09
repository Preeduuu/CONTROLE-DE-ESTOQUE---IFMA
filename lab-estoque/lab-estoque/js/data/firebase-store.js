// Adaptador de dados FIREBASE (Firestore + Auth). Mesma interface do local-store.js.
// No navegador, o SDK vem do CDN oficial (gstatic): sem build, funciona direto no GitHub Pages.
// Nos testes (Node + emulador), o SDK é passado pelo parâmetro `sdk`.

import { novaQuantidade, efeitoNoEstoque } from '../core/stock.js';
import { diasAtrasISO } from '../core/dates.js';

const VERSAO_SDK = '13.2.0';
const CDN = `https://www.gstatic.com/firebasejs/${VERSAO_SDK}`;
// ECONOMIA DE LEITURAS (plano gratuito = 50 mil leituras/dia): cada registro baixado conta 1 leitura.
// Por padrão só vêm os últimos 120 dias (as contas do painel usam no máximo 90), e o resultado fica
// guardado na memória por alguns minutos para não baixar tudo de novo a cada troca de tela.
const DIAS_PADRAO = 120;
const VALIDADE_CACHE = 5 * 60 * 1000;

export async function createFirebaseStore(config, { useEmulators = false, sdk = null, entrarAntes = null } = {}) {
  const [{ initializeApp }, fs, au] = sdk
    ? [sdk.app, sdk.firestore, sdk.auth]
    : await Promise.all([import(`${CDN}/firebase-app.js`), import(`${CDN}/firebase-firestore.js`), import(`${CDN}/firebase-auth.js`)]);

  const app = initializeApp(config, sdk ? `teste-${Math.random()}` : undefined);
  // Cache local no navegador: a lista abre mesmo com o Wi-Fi do lab ruim. (No Node não existe IndexedDB.)
  const db = typeof indexedDB !== 'undefined'
    ? fs.initializeFirestore(app, { localCache: fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() }) })
    : fs.getFirestore(app);
  const auth = au.getAuth(app);
  if (useEmulators) {
    fs.connectFirestoreEmulator(db, '127.0.0.1', 8080);
    au.connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  }

  await auth.authStateReady();
  if (entrarAntes) await entrarAntes(auth, au); // só nos testes
  // Alunos entram anonimamente (sem login); professores entram com Google.
  if (!auth.currentUser) await au.signInAnonymously(auth);
  let admin = await checarAdmin();

  async function checarAdmin() {
    const u = auth.currentUser;
    if (!u || u.isAnonymous) return false;
    try { return (await fs.getDoc(fs.doc(db, 'admins', u.uid))).exists(); } catch { return false; }
  }

  const col = (nome) => fs.collection(db, nome);
  const lerTodos = async (q) => (await fs.getDocs(q)).docs.map((d) => normalizar({ id: d.id, ...d.data() }));
  const semId = ({ id, ...resto }) => resto;
  const ordenarMov = (l) => l.sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm || 0) - (a.criadoEm || 0));
  let cacheMov = null; // { desde, lista, em }
  const invalidar = () => { cacheMov = null; };

  return {
    modo: 'firebase',
    usuario: () => {
      const u = auth.currentUser;
      return { nome: u?.isAnonymous ? 'Visitante' : (u?.displayName || u?.email), uid: u?.uid, admin };
    },
    podeEditar: () => admin,
    async entrarAdmin() {
      await au.signInWithPopup(auth, new au.GoogleAuthProvider());
      admin = await checarAdmin();
      return admin;
    },
    async sair() { await au.signOut(auth); await au.signInAnonymously(auth); admin = false; },

    listarItens: () => lerTodos(col('items')),
    async obterItem(id) {
      const s = await fs.getDoc(fs.doc(db, 'items', id));
      return s.exists() ? normalizar({ id: s.id, ...s.data() }) : null;
    },
    async salvarItem(item) {
      const dados = limparUndefined({ ...semId(item), atualizadoEm: fs.serverTimestamp() });
      if (item.id) { await fs.setDoc(fs.doc(db, 'items', item.id), dados, { merge: true }); return item.id; }
      const ref = await fs.addDoc(col('items'), { ...dados, criadoEm: fs.serverTimestamp() });
      return ref.id;
    },
    async excluirItem(id) {
      await fs.deleteDoc(fs.doc(db, 'items', id));
      await fs.deleteDoc(fs.doc(db, 'fotos', id)).catch(() => {});
    },

    /**
     * Registros a partir de `desde` (AAAA-MM-DD). Padrão: últimos 400 dias, para não baixar anos de histórico.
     * Registros anulados só vêm com incluirAnulados: true (tela de Registros).
     */
    async listarMovimentos({ itemId, desde = diasAtrasISO(DIAS_PADRAO), incluirAnulados = false } = {}) {
      let lista;
      if (itemId) {
        lista = await lerTodos(fs.query(col('movimentos'), fs.where('itemId', '==', itemId)));
      } else if (cacheMov && cacheMov.desde <= desde && Date.now() - cacheMov.em < VALIDADE_CACHE) {
        lista = cacheMov.lista.filter((m) => m.data >= desde); // já temos na memória: 0 leituras
      } else {
        lista = await lerTodos(fs.query(col('movimentos'), fs.where('data', '>=', desde), fs.orderBy('data', 'desc')));
        cacheMov = { desde, lista, em: Date.now() };
      }
      return ordenarMov([...(incluirAnulados ? lista : lista.filter((m) => !m.anulado))]);
    },
    /**
     * Transação: lê a qtd atual, valida e grava o movimento + a nova qtd juntos.
     * O item guarda `ultimoMov` = id do movimento; a regra de segurança confere que a mudança
     * de quantidade bate exatamente com esse movimento (aluno não consegue mexer na qtd "na mão").
     */
    async registrarMovimento(mov) {
      invalidar();
      const itemRef = fs.doc(db, 'items', mov.itemId);
      const movRef = fs.doc(col('movimentos'));
      await fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(itemRef);
        if (!snap.exists()) throw new Error('Item não encontrado.');
        const item = snap.data();
        const nova = novaQuantidade(item.qtd, mov.tipo, mov.qtd);
        if (nova < 0) throw new Error(`Estoque insuficiente (há ${item.qtd}).`);
        tx.set(movRef, limparUndefined({ ...mov, itemNome: item.nome, qtdAntes: item.qtd, uid: auth.currentUser.uid, criadoEm: fs.serverTimestamp() }));
        if (nova !== item.qtd || (mov.tipo === 'entrada' && mov.precoUnit != null)) {
          const upd = { qtd: nova, atualizadoEm: fs.serverTimestamp(), ultimoMov: movRef.id };
          if (mov.tipo === 'entrada' && mov.precoUnit != null) upd.precoUnit = mov.precoUnit;
          tx.update(itemRef, upd);
        }
      });
      return movRef.id;
    },
    /**
     * Anula um registro e devolve a quantidade ao que era antes.
     * Aluno: só o próprio registro e só nos 2 primeiros minutos (botão Desfazer).
     * Professor: qualquer registro, com motivo.
     */
    async anularMovimento(id, motivo = 'Desfeito por quem registrou') {
      invalidar();
      const movRef = fs.doc(db, 'movimentos', id);
      await fs.runTransaction(db, async (tx) => {
        const ms = await tx.get(movRef);
        if (!ms.exists()) throw new Error('Registro não encontrado.');
        const m = ms.data();
        if (m.anulado) throw new Error('Este registro já foi anulado.');
        const itemRef = fs.doc(db, 'items', m.itemId);
        const is = await tx.get(itemRef);
        const efeito = efeitoNoEstoque(m);
        tx.update(movRef, { anulado: true, anuladoEm: fs.serverTimestamp(), motivoAnulacao: motivo, anuladoPor: auth.currentUser.uid });
        if (is.exists() && efeito !== 0) {
          const nova = is.data().qtd - efeito;
          if (nova < 0) throw new Error('Não dá para anular: o estoque ficaria negativo.');
          tx.update(itemRef, { qtd: nova, atualizadoEm: fs.serverTimestamp(), ultimoMov: id });
        }
      });
    },

    listarExperimentos: () => lerTodos(col('experimentos')),
    async salvarExperimento(exp) {
      const ref = exp.id ? fs.doc(db, 'experimentos', exp.id) : fs.doc(col('experimentos'));
      await fs.setDoc(ref, semId(exp));
      return ref.id;
    },
    excluirExperimento: (id) => fs.deleteDoc(fs.doc(db, 'experimentos', id)),

    async listarProfessores() {
      return (await lerTodos(col('professores'))).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    },
    async salvarProfessor(p) {
      const ref = p.id ? fs.doc(db, 'professores', p.id) : fs.doc(col('professores'));
      await fs.setDoc(ref, { ativo: true, ...semId(p) });
      return ref.id;
    },
    excluirProfessor: (id) => fs.deleteDoc(fs.doc(db, 'professores', id)),

    async listarAulas() {
      return (await lerTodos(col('aulas'))).sort((a, b) => a.data.localeCompare(b.data));
    },
    async salvarAula(aula) {
      const ref = aula.id ? fs.doc(db, 'aulas', aula.id) : fs.doc(col('aulas'));
      await fs.setDoc(ref, semId(aula));
      return ref.id;
    },
    excluirAula: (id) => fs.deleteDoc(fs.doc(db, 'aulas', id)),

    async listarContagens() {
      return (await lerTodos(col('contagens'))).sort((a, b) => b.data.localeCompare(a.data));
    },
    async salvarContagem(c) {
      const ref = await fs.addDoc(col('contagens'), limparUndefined({ ...c, uid: auth.currentUser.uid, criadoEm: fs.serverTimestamp() }));
      return ref.id;
    },

    salvarFoto: (id, dataUrl) => fs.setDoc(fs.doc(db, 'fotos', id), { dataUrl }),
    async obterFoto(id) {
      const s = await fs.getDoc(fs.doc(db, 'fotos', id));
      return s.exists() ? s.data().dataUrl : null;
    },
    removerFoto: (id) => fs.deleteDoc(fs.doc(db, 'fotos', id)),

    /** Tempo real: avisa quando itens, registros recentes ou agenda mudam. */
    observar(fn) {
      let t;
      const avisar = () => { clearTimeout(t); t = setTimeout(fn, 250); };
      // A 1ª resposta de cada escuta é o estado atual, não uma mudança: ignorada.
      const ignorarPrimeira = (cb) => { let primeira = true; return (snap) => { if (primeira) { primeira = false; return; } cb(snap); }; };
      const u1 = fs.onSnapshot(col('items'), ignorarPrimeira(avisar));
      // Registros novos/alterados entram direto na memória (sem baixar os 120 dias de novo).
      const u2 = fs.onSnapshot(fs.query(col('movimentos'), fs.orderBy('data', 'desc'), fs.limit(50)), ignorarPrimeira((snap) => {
        if (cacheMov) {
          for (const ch of snap.docChanges()) {
            const doc = normalizar({ id: ch.doc.id, ...ch.doc.data() });
            cacheMov.lista = cacheMov.lista.filter((m) => m.id !== doc.id);
            if (ch.type !== 'removed' && doc.data >= cacheMov.desde) cacheMov.lista.push(doc);
          }
        }
        avisar();
      }));
      const u3 = fs.onSnapshot(col('aulas'), ignorarPrimeira(avisar));
      return () => { u1(); u2(); u3(); };
    },

    /** Encerra a conexão (usado nos testes). */
    async encerrar() { await fs.terminate(db); },
  };
}

// Timestamps do Firestore viram milissegundos para o resto do app.
function normalizar(obj) {
  for (const k of ['criadoEm', 'atualizadoEm', 'anuladoEm']) if (obj[k]?.toMillis) obj[k] = obj[k].toMillis();
  return obj;
}
function limparUndefined(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined));
}
