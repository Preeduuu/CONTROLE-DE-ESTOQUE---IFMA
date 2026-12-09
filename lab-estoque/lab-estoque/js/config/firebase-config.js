// 1) Firebase console > Configurações do projeto > Seus apps > Web > copie o objeto firebaseConfig.
// 2) Cole abaixo no lugar de null.
// Esses valores NÃO são segredo (vão para o navegador de qualquer jeito);
// quem protege os dados são as regras em firebase/firestore.rules.
//
// Com null, o app roda em MODO DEMONSTRAÇÃO (dados de exemplo no navegador).

export const firebaseConfig = null;
// export const firebaseConfig = {
//   apiKey: '...',
//   authDomain: 'seu-projeto.firebaseapp.com',
//   projectId: 'seu-projeto',
//   appId: '...',
// };

// true = usa os emuladores locais (firebase emulators:start) em vez do projeto real.
export const useEmulators = false;
