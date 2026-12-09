// Teste do adaptador Firebase e das REGRAS DE SEGURANÇA contra o emulador (Firebase simulado no PC).
// Rodar com:  npm run test:firebase   (precisa de Java instalado; não usa o projeto real, não custa nada)

import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import * as app from 'firebase/app';
import * as firestore from 'firebase/firestore';
import * as auth from 'firebase/auth';
import { createFirebaseStore } from '../js/data/firebase-store.js';

const PROJETO = 'demo-labestoque';
const config = { apiKey: 'demo', projectId: PROJETO, authDomain: `${PROJETO}.firebaseapp.com` };
const sdk = { app, firestore, auth };
const hoje = new Date().toISOString().slice(0, 10);
let env;

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJETO,
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync(new URL('../firebase/firestore.rules', import.meta.url), 'utf8') },
  });
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await firestore.setDoc(firestore.doc(db, 'items', 'mm'), { nome: 'Multímetro', categoria: 'Instrumentos', qtd: 5, minimo: 2 });
    await firestore.setDoc(firestore.doc(db, 'items', 'cabo'), { nome: 'Cabo', categoria: 'Cabos', qtd: 10, minimo: 4 });
  });
});
after(async () => { await env?.cleanup(); });

test('aluno (anônimo): registra retirada, a quantidade cai, e consegue desfazer', async () => {
  const s = await createFirebaseStore(config, { useEmulators: true, sdk });
  assert.equal(s.podeEditar(), false);
  const id = await s.registrarMovimento({ itemId: 'mm', tipo: 'retirada', qtd: 2, professor: 'Prof. Teste', data: hoje });
  assert.equal((await s.obterItem('mm')).qtd, 3);
  await s.registrarMovimento({ itemId: 'mm', tipo: 'falta', qtd: 1, professor: 'Prof. Teste', data: hoje });
  await s.anularMovimento(id);
  assert.equal((await s.obterItem('mm')).qtd, 5, 'desfazer devolve a quantidade');
  const movs = await s.listarMovimentos();
  assert.ok(movs.every((m) => !m.anulado), 'anulado não aparece nas contas');
  assert.equal((await s.listarMovimentos({ incluirAnulados: true })).length, 2);
  await assert.rejects(s.registrarMovimento({ itemId: 'mm', tipo: 'retirada', qtd: 99, professor: 'X', data: hoje }), /insuficiente/);
  await s.encerrar();
});

test('regras: aluno NÃO consegue mexer na quantidade sem registro, nem fingir registros', async () => {
  const aluno = env.authenticatedContext('aluno1', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
  // 1) mudar a quantidade direto
  await assertFails(firestore.updateDoc(firestore.doc(aluno, 'items', 'cabo'), { qtd: 999 }));
  // 2) mudar a quantidade apontando para um registro que não existe
  await assertFails(firestore.updateDoc(firestore.doc(aluno, 'items', 'cabo'), { qtd: 0, ultimoMov: 'falso' }));
  // 3) criar retirada sem baixar o estoque junto
  await assertFails(firestore.setDoc(firestore.doc(aluno, 'movimentos', 'm1'), { itemId: 'cabo', tipo: 'retirada', qtd: 3, professor: 'X', data: hoje, uid: 'aluno1' }));
  // 4) retirada + baixa ERRADA (registra 1, baixa 5)
  const lote = firestore.writeBatch(aluno);
  lote.set(firestore.doc(aluno, 'movimentos', 'm2'), { itemId: 'cabo', tipo: 'retirada', qtd: 1, professor: 'X', data: hoje, uid: 'aluno1' });
  lote.update(firestore.doc(aluno, 'items', 'cabo'), { qtd: 5, ultimoMov: 'm2' });
  await assertFails(lote.commit());
  // 5) retirada + baixa CERTA passa
  const ok = firestore.writeBatch(aluno);
  ok.set(firestore.doc(aluno, 'movimentos', 'm3'), { itemId: 'cabo', tipo: 'retirada', qtd: 2, professor: 'X', data: hoje, uid: 'aluno1' });
  ok.update(firestore.doc(aluno, 'items', 'cabo'), { qtd: 8, ultimoMov: 'm3' });
  await assertSucceeds(ok.commit());
  // 6) entrada (compra) e ajuste são só do professor
  await assertFails(firestore.setDoc(firestore.doc(aluno, 'movimentos', 'm4'), { itemId: 'cabo', tipo: 'entrada', qtd: 3, professor: 'X', data: hoje, uid: 'aluno1' }));
  // 7) aluno não cadastra item, aula, professor; não lê contagens
  await assertFails(firestore.setDoc(firestore.doc(aluno, 'items', 'novo'), { nome: 'X', qtd: 1 }));
  await assertFails(firestore.setDoc(firestore.doc(aluno, 'aulas', 'a'), { data: hoje }));
  await assertFails(firestore.setDoc(firestore.doc(aluno, 'professores', 'p'), { nome: 'Eu' }));
  await assertFails(firestore.getDoc(firestore.doc(aluno, 'contagens', 'c')));
  // 8) outro aluno não anula registro alheio
  const outro = env.authenticatedContext('aluno2', { firebase: { sign_in_provider: 'anonymous' } }).firestore();
  await assertFails(firestore.updateDoc(firestore.doc(outro, 'movimentos', 'm3'), { anulado: true }));
});

test('professor: cadastra, agenda, lança compra, conta estoque e anula qualquer registro', async () => {
  const email = `prof${Date.now()}@teste.dev`;
  const s = await createFirebaseStore(config, {
    useEmulators: true, sdk,
    entrarAntes: async (a, au) => {
      const cred = await au.createUserWithEmailAndPassword(a, email, 'senha-teste-123');
      await env.withSecurityRulesDisabled((ctx) => firestore.setDoc(firestore.doc(ctx.firestore(), 'admins', cred.user.uid), { nome: 'Prof' }));
    },
  });
  assert.equal(s.podeEditar(), true);
  const id = await s.salvarItem({ nome: 'Fonte DC', categoria: 'Instrumentos', qtd: 2, minimo: 2 });
  await s.registrarMovimento({ itemId: id, tipo: 'entrada', qtd: 3, precoUnit: 450, professor: 'Compra', data: hoje });
  const item = await s.obterItem(id);
  assert.equal(item.qtd, 5); assert.equal(item.precoUnit, 450);
  const aj = await s.registrarMovimento({ itemId: id, tipo: 'ajuste', qtd: 4, professor: 'Inventário', data: hoje });
  await s.anularMovimento(aj, 'Contei errado');
  assert.equal((await s.obterItem(id)).qtd, 5, 'anular ajuste volta ao valor de antes');
  await s.salvarProfessor({ nome: 'Prof. Teste' });
  await s.salvarAula({ data: hoje, experimentoId: 'x', bancadas: 2, professor: 'Prof. Teste' });
  await s.salvarContagem({ data: hoje, itensContados: 1, divergencias: 0, acuracia: 100 });
  assert.equal((await s.listarProfessores()).length, 1);
  assert.equal((await s.listarAulas()).length, 1);
  assert.equal((await s.listarContagens()).length, 1);
  await s.encerrar();
});
