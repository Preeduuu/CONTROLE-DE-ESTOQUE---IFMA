# Estoque do laboratório — Física (Eletricidade e Magnetismo)

Controle de estoque para evitar falta de material nas aulas, reduzir compras por incerteza e gerar relatórios de reposição.
Site estático (GitHub Pages) + Firebase (Firestore e Auth). **Custo: zero** (plano gratuito do Firebase e repositório público no GitHub).
Sem IA em execução: toda a lógica é determinística e fica em `js/core/`.

> 📘 Para entender o código arquivo por arquivo (e por que cada escolha foi feita), leia o **[MANUAL.md](MANUAL.md)**.

## Como funciona, em uma frase por pessoa

- **Aluno:** lê o QR Code, escolhe o material, toca em Registrar. Sem login. Se errar, tem 2 minutos para desfazer. Sem internet, o registro fica guardado no celular e é enviado depois.
- **Professor:** entra com a conta Google e vê o Início ("o que fazer agora"), o Estoque, as Aulas e o Relatório.

## Estrutura

```
lab-estoque/
├── index.html               página única (rotas por #)
├── manifest.webmanifest     app instalável (PWA)
├── sw.js                    guarda o app no celular para abrir rápido
├── icons/                   ícones do app
├── css/style.css            todo o visual (tema claro e escuro)
├── js/
│   ├── app.js               roteador, modo aluno/professor, tema, fila offline
│   ├── config/
│   │   ├── firebase-config.js   chave liga/desliga do Firebase
│   │   └── app-config.js        nome do laboratório/instituição no relatório
│   ├── core/                REGRAS (funções puras, testadas)
│   │   ├── stock.js         reposição, prioridade, contagem, calibração, importação
│   │   ├── relatorio.js     cálculos do relatório
│   │   ├── csv.js           ler e gerar planilhas
│   │   ├── dates.js         datas no fuso local
│   │   └── image.js         compressão de foto
│   ├── data/                DADOS
│   │   ├── store.js         escolhe Firebase ou modo demonstração
│   │   ├── firebase-store.js
│   │   ├── local-store.js
│   │   ├── fila.js          registros guardados sem internet
│   │   └── seed.js          dados de exemplo (fictícios)
│   ├── ui/                  dom.js (ferramentas de tela), graficos.js (gráficos sem biblioteca)
│   └── pages/               painel, registrar, itens, contagem, aulas, experimentos,
│                            relatorio, historico, professores, qr
├── tests/
│   ├── stock.test.js        regras (rodam em qualquer PC com Node)
│   └── firebase.emulador.test.mjs   banco + regras de segurança (precisa de Java)
├── firebase/firestore.rules regras de segurança
├── firebase.json            emuladores e deploy das regras
└── .github/workflows/publicar.yml   testa e publica sozinho no GitHub Pages
```

## Testar no seu computador

Precisa de [Node.js](https://nodejs.org) 22 ou mais novo.

```bash
npm install          # baixa as ferramentas de teste (uma vez)
npm test             # testes das regras
npm run dev          # abre em http://localhost:5173 (modo demonstração, dados de exemplo)
```

Abra pelo servidor (`npm run dev`); com duplo clique no `index.html` o navegador bloqueia os módulos.

Para testar o banco e as regras de segurança no **Firebase simulado** (não mexe no projeto real e não custa nada), instale também o [Java 21](https://adoptium.net) e rode:

```bash
npm run test:firebase
```

## Lançar (passo a passo, tudo gratuito)

### 1. Firebase (banco de dados e login)

1. Acesse console.firebase.google.com → **Criar projeto**. Pode desativar o Google Analytics. O projeto fica no plano **Spark (gratuito)**: não cadastre cartão.
2. **Firestore Database** → Criar banco → **modo de produção** → local `southamerica-east1` (São Paulo).
3. **Authentication** → Primeiros passos → Método de login → ative **Anônimo** e **Google**.
4. **Configurações do projeto** (engrenagem) → Seus apps → ícone **Web `</>`** → registre o app (sem Hosting) → copie o objeto `firebaseConfig`.
5. Cole esse objeto em `js/config/firebase-config.js` (no lugar de `null`). Esses valores não são senha: quem protege os dados são as regras.
6. Publique as regras de segurança:
   ```bash
   npm install
   npx firebase login
   npx firebase use --add     # escolha o projeto criado
   npm run regras
   ```
   (Sem terminal: no console, Firestore → **Regras** → cole o conteúdo de `firebase/firestore.rules` → Publicar.)
7. Preencha `js/config/app-config.js` com o nome do laboratório e da instituição (aparecem no relatório).

### 2. GitHub (onde o site fica)

1. Crie um repositório **público** em github.com (o Pages gratuito exige repositório público).
2. Envie os arquivos. Pelo site: **Add file → Upload files**, arraste o conteúdo da pasta (sem `node_modules`). Ou pelo terminal:
   ```bash
   git init && git add . && git commit -m "Primeira versão"
   git branch -M main
   git remote add origin https://github.com/SEU-USUARIO/lab-estoque.git
   git push -u origin main
   ```
3. No repositório: **Settings → Pages → Source: GitHub Actions**.
4. Aba **Actions**: o fluxo "Testar e publicar" roda os testes (inclusive os do Firebase simulado) e, se passarem, publica. Endereço: `https://SEU-USUARIO.github.io/lab-estoque/`.
5. No Firebase: **Authentication → Configurações → Domínios autorizados → Adicionar domínio** → `SEU-USUARIO.github.io` (sem isso, o login do professor é bloqueado).

### 3. Primeiro acesso de professor

1. Abra o site, toque em **Sou professor** e entre com sua conta Google.
2. Vai aparecer "conta ainda não cadastrada" com um código (UID). Copie.
3. No Firebase: Firestore → **Iniciar coleção** `admins` → ID do documento = o UID → um campo `nome` com seu nome → Salvar.
4. Recarregue o site: você está no modo professor. Repita para cada professor.
5. Siga os **Primeiros passos** do Início: materiais, roteiros, professores, aulas, etiquetas QR e a primeira contagem.
   Para cadastrar muitos materiais de uma vez: **Estoque → Importar planilha → Baixar o modelo**. Preencha no Excel e importe o próprio `.xlsx`.

### 4. Atualizar depois

Mudou algo no código? Envie para o GitHub (`git push` ou upload). Os testes rodam e o site atualiza sozinho em ~1 minuto.
Se mudou arquivos do app, aumente `VERSAO` em `sw.js` para os celulares baixarem a versão nova.

## Quanto do plano gratuito o lab usa

O plano gratuito do Firestore dá 1 GiB de dados, 50 mil leituras e 20 mil gravações por dia. Estimativa para um laboratório com ~150 registros por semana:

| Ação | Leituras por vez | Uso típico por dia |
|---|---|---|
| Aluno abre o registro | ~ nº de itens (ex.: 100) | 30 registros → 3.000 |
| Professor abre o Início/Estoque | ~ registros dos últimos 120 dias (ex.: 2.500) | guardado na memória por 5 min |
| Relatório de 90 dias | ~ 6 meses de registros (ex.: 4.000) | 1 a 2 por dia |

Fica bem abaixo do limite. Se um dia passar, o Firebase **não cobra** no plano Spark: ele só recusa novas leituras até o dia seguinte. Acompanhe em Firestore → Uso.

## Modelo de dados (Firestore)

| Coleção | Campos principais |
|---|---|
| `items` | nome, categoria, local, qtd, minimo, unidade, precoUnit, especificacoes, consumivel, patrimonio, proximaCalibracao, temFoto, ultimoMov |
| `movimentos` | itemId, itemNome, tipo (`retirada`, `devolucao`, `falta`, `avaria`, `entrada`, `ajuste`), qtd, qtdAntes, professor, data, obs, precoUnit, uid, anulado, motivoAnulacao |
| `experimentos` | nome, descricao, bancadas, ativo, materiais: [{ itemId, qtdPorBancada }] |
| `aulas` | data, experimentoId, bancadas, professor, turma, obs |
| `professores` | nome, ativo (lista de nomes para o aluno escolher) |
| `contagens` | data, itensContados, divergencias, acuracia, detalhes, responsavel |
| `fotos` | dataUrl (id = id do item, ou `mov_<id>`) |
| `admins` | um documento por professor (id = UID); só se cria pelo console |

## Limitações conhecidas

- **Fotos no Firestore, não no Storage:** o Cloud Storage exige plano pago. As fotos são comprimidas no celular (~800 px, < 300 KB).
- **Registro anônimo:** qualquer pessoa com o link registra. As regras garantem que a quantidade só muda junto com um registro coerente, mas não impedem um registro falso. A contagem mensal mostra se isso está acontecendo.
- **Foto não vai na fila offline:** sem internet, o registro é guardado sem a foto.
- **Backup** pelo botão do Início (arquivo .json). Não há restauração automática por segurança; para restaurar, peça ajuda para importar no Firestore.
