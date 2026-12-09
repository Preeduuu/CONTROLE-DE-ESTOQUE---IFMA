# Manual do código — Estoque do laboratório

Este manual explica **o que cada parte do código faz e por que foi feita assim**. A ideia é você conseguir abrir qualquer arquivo daqui a seis meses e saber onde mexer.

Leia na ordem. Cada parte depende da anterior.

> **Versão 2 (09/12/2026):** reforma visual + agenda de aulas, lista de separação, "fora do armário", avaria, histórico com filtros e pedido de compra. A seção 14 resume o que mudou e de onde veio cada ideia.
>
> **Versão 3 (09/12/2026):** dois modos. O **aluno** não faz login e só vê o registro; o **professor** entra e vê o resto, em 4 seções. Início virou "O que fazer agora", a escala ficou mais simples e há cadastro de professores. Veja a seção 15. **Onde a v3 contradiz uma seção anterior, vale a seção 15.**
>
> **Versão 5 (09/12/2026):** pronto para o GitHub. Regras de segurança mais fortes, fila sem internet, desfazer/anular, contagem do armário, calibração, patrimônio, importar planilha, backup, economia de leituras, app instalável, tema claro/escuro e relatório no formato de relatório técnico (seção 17).
>
> **Versão 4 (09/12/2026):** relatório completo com gráficos (seção 16). No menu, "Registros" virou "Relatório", com duas abas: Relatório e Registros.

---

## Sumário

1. [A ideia geral em uma página](#1-a-ideia-geral-em-uma-página)
2. [Linguagens e ferramentas escolhidas (e por quê)](#2-linguagens-e-ferramentas-escolhidas-e-por-quê)
3. [O mapa das pastas](#3-o-mapa-das-pastas)
4. [Camada 1 — Regras (`js/core/`)](#4-camada-1--regras-jscore)
5. [Camada 2 — Dados (`js/data/`)](#5-camada-2--dados-jsdata)
6. [Camada 3 — Telas (`js/pages/`, `js/ui/`, `js/app.js`)](#6-camada-3--telas)
7. [Visual (`index.html` e `css/style.css`)](#7-visual-indexhtml-e-cssstylecss)
8. [Firebase: regras de segurança e configuração](#8-firebase-regras-de-segurança-e-configuração)
9. [Testes (`tests/`)](#9-testes-tests)
10. [Arquivos de configuração do repositório](#10-arquivos-de-configuração-do-repositório)
11. [Caminho completo de um registro (do QR Code ao painel)](#11-caminho-completo-de-um-registro)
12. [Receitas: como fazer mudanças comuns](#12-receitas-como-fazer-mudanças-comuns)
13. [Glossário](#13-glossário)
14. [Versão 2: o que mudou e por quê](#14-versão-2-o-que-mudou-e-por-quê)
15. [Versão 3: modo aluno e modo professor](#15-versão-3-modo-aluno-e-modo-professor)
16. [Versão 4: relatório com gráficos](#16-versão-4-relatório-com-gráficos)
17. [Versão 5: pronto para lançar](#17-versão-5-pronto-para-lançar)

---

## 1. A ideia geral em uma página

O app tem **três camadas**, e cada uma só conversa com a de baixo:

```
┌───────────────────────────────────────────────┐
│  TELAS  (js/pages, js/ui, js/app.js)          │  ← o que o usuário vê e toca
│  desenha HTML, lê formulários, chama dados    │
└──────────────────────┬────────────────────────┘
                       │ pede/grava dados
┌──────────────────────▼────────────────────────┐
│  DADOS  (js/data)                             │  ← onde as coisas ficam guardadas
│  local (navegador) OU Firebase — mesma "cara" │
└──────────────────────┬────────────────────────┘
                       │ usa as regras para validar/calcular
┌──────────────────────▼────────────────────────┐
│  REGRAS (js/core)                             │  ← a "inteligência" (sem IA)
│  contas e decisões puras: prioridade, compra  │
└───────────────────────────────────────────────┘
```

**Comparação com a Exata:** pensa num PGR.
- **Regras** = a NR e a metodologia de avaliação de risco. Não importa se o PGR vai ser impresso ou mandado por e-mail, a conta de risco é a mesma.
- **Dados** = onde o documento fica guardado (pasta no PC ou Google Drive). Trocar a pasta não muda o conteúdo.
- **Telas** = o layout do documento que o cliente lê.

Se amanhã você trocar o Firebase por outro banco, só a camada de **dados** muda. Se quiser mudar a fórmula de reposição, só a de **regras** muda. É isso que "modular e fácil de testar" quer dizer na prática.

---

## 2. Linguagens e ferramentas escolhidas (e por quê)

### HTML, CSS e JavaScript "puros" (sem framework)

| Linguagem | Papel | Analogia |
|---|---|---|
| **HTML** | A estrutura: título, botões, campos, tabelas | A planta baixa da casa |
| **CSS** | A aparência: cores, fontes, espaçamento, layout no celular | O acabamento e a pintura |
| **JavaScript (JS)** | O comportamento: o que acontece ao clicar, as contas, falar com o banco | A instalação elétrica |

**Por que JavaScript?** É a **única** linguagem que o navegador executa nativamente. Qualquer site interativo usa JS. Python, C ou Java não rodam direto no navegador.

**Por que sem framework (React, Vue, Angular)?** Foi uma decisão consciente:

- **GitHub Pages só serve arquivos prontos.** Com React você precisa de um "build": instalar Node, rodar um compilador e subir a pasta gerada. Aqui você sobe os arquivos do jeito que estão e funciona.
- **Menos coisa pra aprender de uma vez.** Você aprende a base (DOM, eventos, módulos), que vale pra qualquer framework depois.
- **O app é pequeno** (~1.800 linhas). Framework compensa quando o projeto tem dezenas de telas e várias pessoas mexendo.

**O preço dessa escolha:** as telas montam HTML com texto (template strings) e redesenham tudo quando algo muda. Num app gigante isso ficaria lento e bagunçado, mas aqui é imperceptível. Se o projeto crescer muito, migrar pra Vue ou React é o caminho natural, e as camadas de **regras** e **dados** vão inteiras sem mudar uma linha.

### Módulos ES (`import` / `export`)

Cada arquivo `.js` é um **módulo**: ele declara o que oferece (`export`) e o que usa de outros (`import`). No `index.html` isso aparece como `<script type="module">`.

Por que importa: sem módulos, tudo ficaria num arquivo único de 1.800 linhas ou em variáveis globais que se atropelam. Com módulos, cada arquivo tem uma responsabilidade.

> ⚠️ Consequência: o app **não abre com duplo clique** no `index.html`. O navegador bloqueia módulos vindos de `file://`. Por isso existe o `npm run dev`, que sobe um servidor local.

### Firebase (Firestore + Authentication)

| Peça | O que é | Por que |
|---|---|---|
| **Firestore** | Banco de dados na nuvem, organizado em coleções de documentos (parecido com pastas de fichas) | Plano gratuito generoso, **tempo real** (um celular registra e o painel no PC atualiza sozinho), funciona sem servidor próprio |
| **Authentication** | Login | Aluno entra **anônimo** (zero atrito no QR Code); professor entra com **Google** |
| **Regras de segurança** | Arquivo que diz quem pode ler/escrever o quê | Como não existe servidor nosso, é o próprio Firebase que barra quem não pode mexer |

**Por que NÃO usar o Cloud Storage do Firebase pras fotos:** desde 2024/2026 ele exige o plano pago **Blaze** (com cartão cadastrado), mesmo dentro da cota grátis. Para manter o projeto 100% gratuito, as fotos são **comprimidas no celular** e salvas como texto (data URL) dentro do Firestore.

### Node.js (só para testes e servidor local)

O Node roda JavaScript **fora** do navegador. Aqui ele serve só para:
- `npm test` → rodar os testes das regras (`node --test`, já vem embutido no Node, sem instalar nada);
- `npm run dev` → subir um servidor local para abrir o app.

O app publicado **não usa Node**. É só o navegador + Firebase.

### Bibliotecas externas (só duas)

| Biblioteca | Onde | Por que |
|---|---|---|
| **qrcode-generator 1.4.4** | `index.html` (cdnjs) | Gerar QR Code é matemática chata (correção de erro Reed-Solomon); não vale reinventar |
| **Firebase JS SDK 13.2.0** | `js/data/firebase-store.js` (gstatic) | É o jeito oficial de falar com o Firebase |

Fontes do Google Fonts: **Barlow** (texto) e **Barlow Condensed** (títulos e números grandes). As duas são da mesma família, desenhada a partir de placas e etiquetas industriais. Isso combina com etiqueta de equipamento de laboratório, e a versão condensada cabe números grandes em pouco espaço.

---

## 3. O mapa das pastas

```
lab-estoque/
├── index.html                 # a única página HTML; o resto é desenhado por JS
├── css/style.css              # todo o visual
├── js/
│   ├── app.js                 # porteiro: decide qual tela abrir + menu "Mais" do celular
│   ├── config/
│   │   └── firebase-config.js # chave liga/desliga do Firebase
│   ├── core/                  # REGRAS (puras, testáveis)
│   │   ├── stock.js           # ★ o cérebro: reposição, prioridade, validação
│   │   ├── dates.js           # datas no fuso local
│   │   ├── csv.js             # exportar planilha
│   │   └── image.js           # comprimir foto
│   ├── data/                  # DADOS
│   │   ├── store.js           # escolhe local ou Firebase
│   │   ├── local-store.js     # guarda no navegador (modo demo)
│   │   ├── firebase-store.js  # guarda no Firestore
│   │   └── seed.js            # dados de exemplo
│   ├── ui/
│   │   └── dom.js             # ferramentas de tela reutilizáveis
│   └── pages/                 # TELAS
│       ├── painel.js          # reposição, aulas em risco, fora do armário
│       ├── registrar.js       # ★ tela do QR Code
│       ├── itens.js           # lista ou grade de fotos
│       ├── aulas.js           # agenda + lista de separação (v2)
│       ├── experimentos.js
│       ├── historico.js       # "Registros": trilha de auditoria com filtros (v2)
│       ├── professores.js     # cadastro de nomes de professores (v3)
│       └── qr.js
├── tests/stock.test.js        # testes automáticos
├── firebase/
│   ├── firestore.rules        # ★ segurança
│   └── firestore.indexes.json
├── firebase.json              # config dos emuladores e deploy
├── package.json               # atalhos de comandos (npm test, npm run dev...)
├── .gitignore  .nojekyll
├── README.md                  # como instalar e publicar
└── MANUAL.md                  # este arquivo
```

Os ★ são os arquivos que você mais vai abrir.

---

## 4. Camada 1 — Regras (`js/core/`)

Tudo aqui é **função pura**: recebe dados, devolve um resultado, não mexe em tela nem em banco. Mesma entrada → sempre a mesma saída. É isso que deixa o sistema **determinístico** (sem IA, sem sorteio) e permite testar no Node sem navegador.

### 4.1 `stock.js` — o cérebro

#### `TIPOS`
Tabela com os 5 tipos de movimento:

| Tipo | `sinal` | Efeito na quantidade | Quem pode (`publico`) |
|---|---|---|---|
| `retirada` | −1 | diminui | qualquer um |
| `devolucao` | +1 | aumenta | qualquer um |
| `falta` | 0 | **não muda** (só registra a ocorrência) | qualquer um |
| `entrada` | +1 | aumenta (compra) | só professor |
| `ajuste` | `null` | **define** o valor exato (inventário) | só professor |
| `avaria` | −1 | diminui (quebrou/queimou) | qualquer um |

**Avaria** (v2): o multímetro queimou o fusível, a lâmpada queimou. O item sai do estoque utilizável e entra no **consumo**. Antes isso ia parar em "retirada sem devolução", e a informação se perdia.

`publico: true` é o que faz só os três primeiros aparecerem na tela de registro rápido.

Por que "falta" não mexe no estoque? Porque falta é **"precisei e não tinha"**. O material nunca saiu do armário. O registro serve de **evidência** pro relatório de compra.

#### `validarMovimento(mov, item)`
Devolve uma **lista de erros em português** (vazia = tudo certo). Confere:
- item escolhido;
- tipo existe;
- quantidade inteira ≥ 1 (≥ 0 no ajuste);
- professor preenchido;
- data no formato `AAAA-MM-DD`;
- **retirada maior que o estoque** → erro sugerindo registrar como "Falta".

Por que devolver lista e não `true/false`? Pra tela mostrar **todos** os problemas de uma vez, em vez de o aluno corrigir um, enviar, e descobrir outro.

#### `novaQuantidade(qtdAtual, tipo, n)`
`qtdAtual + sinal × n`. No ajuste, devolve `n` direto. Uma linha, mas é usada tanto no modo local quanto no Firebase, então a regra fica num lugar só.

#### `demandaPorItem(experimentos)`
Para cada item, descobre **quanto o experimento mais exigente precisa**.

Exemplo: Teste de transformador com 4 bancadas × 2 multímetros = **8**. Faraday com 3 bancadas × 1 = **3**. A demanda do multímetro é **8**, não 11.

**Por que o maior e não a soma?** Experimentos acontecem em aulas diferentes e o multímetro volta pro armário. Somar ia mandar comprar material que nunca é usado ao mesmo tempo, que é justamente a "compra por incerteza" que você quer evitar.

Experimentos com `ativo: false` são ignorados.

#### `estatisticasItem(itemId, movimentos, agora)`
Varre o histórico de um item e calcula:
- `faltas30`: quantas ocorrências de falta nos últimos 30 dias;
- `consumo90`: retiradas − devoluções + avarias nos últimos 90 dias (consumo **líquido**: o que saiu e não voltou, mais o que quebrou);
- `avarias90`: quantas peças quebraram nos últimos 90 dias;
- `consumoMensal`: `consumo90 / 3`;
- `gasto365`: soma de `preço × qtd` das entradas no último ano;
- `ultimoPreco` e `ultimaCompra`.

#### `sugerirMinimo({ demandaExp, consumoMensal, prazoCompraMeses = 1, folga = 0.2 })`

```
mínimo sugerido = arredonda_pra_cima( (demanda do experimento + consumo mensal × prazo de compra) × 1,2 )
```

Raciocínio de engenharia: o estoque mínimo tem que **cobrir a pior aula** (demanda) **mais** o que vai ser gasto enquanto a compra não chega (prazo), com **20% de margem de segurança**. É a mesma lógica de dimensionar um disjuntor: corrente de projeto + fator de segurança.

#### `relatorioReposicao(itens, experimentos, movimentos, agora)` ★
Gera uma linha por item com prioridade e motivos. As regras, em ordem:

| Condição | Prioridade |
|---|---|
| Algum experimento ativo precisa mais do que tem | **Alta** |
| Uma **aula agendada nos próximos 14 dias** não fecha (v2) | **Alta**, com o motivo "Aula de 11/12 (Transformador) precisa de 4" |
| Estoque zerado (e o item é necessário) | **Alta** |
| 2+ faltas em 30 dias | **Alta** |
| 1 falta em 30 dias | **Média** |
| Abaixo do mínimo cadastrado | **Média** |
| Mínimo sugerido passa 20% do cadastrado | **Revisar** (baixa) |
| Nada disso | OK |

A prioridade só **sobe**, nunca desce. A função `pior(a, b)` garante que, se um motivo diz "alta" e outro diz "média", fica "alta".

Depois calcula:
```
alvo     = maior entre (mínimo cadastrado, demanda do experimento)
comprar  = alvo − estoque atual   (nunca negativo)
custo    = comprar × preço unitário
```

E ordena: **prioridade** → **custo maior primeiro** → **nome**. Assim o topo da lista é sempre "o mais urgente e mais caro".

> O limite de 20% no "Revisar" existe porque, sem ele, quase todo item ganhava alerta por diferença de 1 unidade. Alerta demais = ninguém lê. Lembra de NR: se tudo é risco alto, nada é risco alto.

#### `viabilidadeExperimento(exp, itensPorId)`
Responde: "dá pra montar esse experimento hoje?"
- `bancadasPossiveis` = o **menor** valor de `floor(tem / precisa_por_bancada)` entre os materiais. O material mais escasso é o gargalo, igual ao elo mais fraco de uma corrente;
- `faltando` = lista do que não fecha, com quanto falta.

#### Funções novas da versão 2

**`proximasAulas(aulas, agora, dias)`**: aulas de hoje até `dias` à frente, ordenadas por data.

**`aulasComFalta(aulas, experimentos, itens, agora, 14)`**: das próximas aulas, quais não fecham com o estoque atual. Usa `viabilidadeExperimento` com o **número de bancadas da aula**, e não o padrão do experimento (uma turma pequena pode usar 3 bancadas em vez de 4). Essa lista alimenta o relatório de reposição.

**`materialEmUso(itens, movimentos)`** ("Fora do armário", ideia do *check-in/check-out* do Snipe-IT): percorre os movimentos **em ordem de data** e, para cada par item + professor, soma retiradas e desconta devoluções. O que sobra > 0 está fora do armário. Só vale para itens **não consumíveis**, porque resistor usado não volta. Também guarda **desde quando** e quantos dias faz. No painel, a etiqueta fica laranja a partir de 7 dias.

> Limitação: a devolução é casada pelo **nome do professor**. Se a retirada foi em nome de "Prof. Carlos" e a devolução de "Carlos Mendes", o sistema acha que são pessoas diferentes. Por isso a tela de registro lembra e sugere os nomes já usados.

**`listaSeparacao(exp, bancadas, itensPorId)`** (ideia das *pick lists* do Sortly): para cada material, `total = por bancada × bancadas`, se o estoque cobre, e o **local**. A lista sai **ordenada por local**, então quem separa dá uma volta só pelo laboratório (Armário A, depois Armário B...), como uma rota de coleta.

**`textoPedidoCompra(linhas, { data, fmtMoeda })`** (ideia dos *purchase orders* do Sortly/Quartzy): monta o texto do pedido agrupado em **Urgente / Necessário / Recomendado**, com quantidade, especificação, custo e o motivo principal de cada item. É texto puro, pra colar em e-mail ou ofício da coordenação.

### 4.2 `dates.js`
Datas sempre como texto `AAAA-MM-DD` no **fuso local**.

Por que existe: a função nativa `toISOString()` usa o horário de Londres (UTC). Às 22h em São Luís já é dia seguinte em UTC, e um registro feito à noite cairia na data errada. `isoParaMs` converte usando **meio-dia** pelo mesmo motivo: nenhum fuso empurra meio-dia pra outro dia.

### 4.3 `csv.js`
`paraCSV(linhas, colunas)` monta texto de planilha com:
- **`;` como separador**: o Excel em português usa `;`, porque a vírgula é decimal;
- **BOM (`﻿`)** no começo: um caractere invisível que avisa o Excel "isto é UTF-8", senão "Bússola" vira "BÃºssola";
- aspas em volta de textos que contêm `;`, aspas ou quebra de linha.

### 4.4 `image.js`
`comprimirImagem(arquivo)`:
1. abre a foto (`createImageBitmap`);
2. reduz o maior lado para 800 px;
3. desenha num `canvas` e exporta JPEG com qualidade 0,72;
4. se ainda passar de 300 KB, vai baixando a qualidade de 0,1 em 0,1.

Uma foto de celular de 4 MB vira ~60–120 KB. Isso é o que permite guardar foto no Firestore (limite de 1 MB por documento) sem plano pago.

---

## 5. Camada 2 — Dados (`js/data/`)

### 5.1 A ideia do "adaptador"
Existem **dois** arquivos de dados, `local-store.js` e `firebase-store.js`, que oferecem **exatamente as mesmas funções**:

| Função | O que faz |
|---|---|
| `listarItens()`, `obterItem(id)`, `salvarItem(item)`, `excluirItem(id)` | CRUD de materiais |
| `listarMovimentos({ itemId })`, `registrarMovimento(mov)` | Histórico e novo registro |
| `listarExperimentos()`, `salvarExperimento(exp)`, `excluirExperimento(id)` | CRUD de roteiros |
| `salvarFoto(id, url)`, `obterFoto(id)`, `removerFoto(id)` | Fotos |
| `listarAulas()`, `salvarAula(aula)`, `excluirAula(id)` | Agenda (v2) |
| `observar(fn)` | Avisa quando algo muda (tempo real) |
| `usuario()`, `podeEditar()`, `entrarAdmin()`, `sair()` | Login |
| `modo` | `'demo'` ou `'firebase'` |

As telas **não sabem** qual está em uso. É como uma tomada padrão: o aparelho não se importa se a energia vem da Equatorial ou de um gerador.

**CRUD** = Create, Read, Update, Delete (criar, ler, atualizar, apagar).

Todas as funções são `async` (devolvem uma *Promise*), mesmo as locais que seriam instantâneas. Assim a tela usa `await` do mesmo jeito para as duas.

### 5.2 `store.js` — o interruptor
```js
if (firebaseConfig) → carrega firebase-store.js
senão              → carrega local-store.js
```
Usa `import()` dinâmico: o código do Firebase **nem é baixado** no modo demo. A variável `promessa` garante que o banco seja aberto **uma vez só**, mesmo que várias telas peçam.

### 5.3 `local-store.js` — modo demonstração
- Guarda tudo no **`localStorage`** do navegador, uma "gaveta" de texto que sobrevive a fechar a aba, sob a chave `labestoque:v1`.
- Na primeira vez, carrega os dados de `seed.js`.
- `registrarMovimento` calcula a nova quantidade com `novaQuantidade` (da camada de regras!), recusa negativo, grava o movimento e salva.
- `observar` guarda funções numa lista (`ouvintes`) e chama todas a cada `salvar()`.
- `safeStorage()`: se o navegador bloquear o `localStorage` (aba anônima, por exemplo), usa um `Map` na memória para o app não quebrar.
- `copia()` devolve **cópias** dos dados, pra tela não alterar o banco sem querer.
- `restaurarExemplo()` apaga tudo e recarrega o seed.
- **Migração (v2):** se os dados salvos são da versão 1 (sem `aulas`), o `carregar()` acrescenta as aulas de exemplo **sem apagar** o que você já registrou. Toda mudança no formato dos dados precisa desse cuidado, senão quem já usava o app perde tudo.

Limite: `localStorage` aguenta ~5 MB. Muitas fotos estouram; o erro aparece em português.

### 5.4 `firebase-store.js` — modo real
Passo a passo do que acontece ao abrir:
1. Baixa os módulos do Firebase direto do CDN do Google (versão travada em `13.2.0`, pra uma atualização do Firebase não quebrar o app de surpresa).
2. `initializeFirestore` com **cache persistente**: a lista abre mesmo com o Wi-Fi do lab ruim.
3. Se `useEmulators` = true, conecta nos emuladores locais em vez da nuvem.
4. Espera o login carregar (`authStateReady`). Se não tiver ninguém logado, faz **login anônimo** automático.
5. `checarAdmin()`: existe um documento `admins/<seu UID>`? Se sim, você é professor.

**Coleções no Firestore:**

| Coleção | Conteúdo |
|---|---|
| `items` | materiais |
| `movimentos` | histórico de retirada/devolução/falta/entrada/ajuste |
| `experimentos` | roteiros |
| `fotos` | imagens (id do item, ou `mov_<id>` pra foto de ocorrência) |
| `aulas` | agenda: data, experimentoId, bancadas, professor, turma, obs (v2) |
| `admins` | um documento por professor |

**Por que fotos numa coleção separada?** Se a foto ficasse dentro do item, listar 100 itens baixaria 100 fotos (~10 MB). Separada, ela só é baixada quando a miniatura aparece na tela.

**`registrarMovimento` usa transação** (`runTransaction`): lê a quantidade atual, calcula, grava o movimento **e** a nova quantidade juntos. Se dois alunos registrarem o mesmo multímetro no mesmo segundo, o Firebase refaz um deles com o valor atualizado. Sem transação, um registro "apagaria" o outro (o problema clássico de *race condition*).

**`observar`** usa `onSnapshot`: o Firebase avisa toda vez que `items`, os últimos 50 `movimentos` ou a agenda de `aulas` mudam. Tem um atraso de 250 ms (*debounce*) pra não redesenhar a tela 10 vezes seguidas quando chegam várias mudanças juntas.

**`normalizar`** converte os carimbos de tempo do Firebase (`Timestamp`) em número de milissegundos, que o resto do app entende. **`limparUndefined`** remove campos vazios, porque o Firestore recusa `undefined`.

### 5.5 `seed.js` — dados de exemplo
Gera 17 itens, 4 experimentos, 17 movimentos e 4 aulas agendadas, todos **fictícios**,, com datas **relativas a hoje** (`diasAtrasISO(3)` = três dias atrás). Assim o painel sempre tem "faltas nos últimos 30 dias" pra mostrar, não importa quando você abrir.

Os dados foram montados pra exercitar todas as regras: núcleo e bobina 600 faltando pro transformador (prioridade alta), cabo banana com 2 faltas, fusível zerado, lâmpada abaixo do mínimo, multímetro com mínimo baixo (Revisar) e avaria, bússolas e osciloscópio fora do armário, e a aula de transformador daqui a 2 dias sem material completo.

---

## 6. Camada 3 — Telas

### 6.1 `app.js` — o roteador
O app tem **uma página só** (`index.html`). Trocar de tela = trocar o conteúdo do `<main id="app">`. Qual tela aparece é decidido pelo **hash** da URL (o que vem depois do `#`):

| URL | Tela |
|---|---|
| `#painel` (ou nada) | Painel |
| `#registrar` | Registro rápido |
| `#registrar-multimetro` | Registro com o multímetro já escolhido (é isso que vai no QR da etiqueta) |
| `#itens` | Cadastro |
| `#aulas` | Agenda de aulas (v2) |
| `#experimentos` | Roteiros |
| `#historico` | Histórico (v2) |
| `#qr` | Gerador de QR |

**Por que hash e não páginas separadas?** O GitHub Pages não sabe redirecionar rotas. Com `#`, o navegador nunca pede outra página ao servidor, então funciona em qualquer hospedagem estática.

O que `navegar()` faz, em ordem:
1. lê o hash (`lerRota`) e separa nome e parâmetro (`registrar-multimetro` → `registrar` + `multimetro`);
2. marca o link ativo no menu lateral **e** na barra inferior (`aria-current`); todo link com `data-rota` é marcado;
3. **fecha diálogos abertos** (bug que achei no teste: o diálogo de um item ficava por cima da tela seguinte);
4. chama a função de limpeza da tela anterior (desliga o tempo real do painel, por exemplo);
5. carrega o módulo da tela **só quando precisa** (`import()` dinâmico) e chama `render(main, store, param)`.

`menuMais()` (v2): no celular a barra inferior só cabe 5 botões (Painel, Itens, **Registrar**, Aulas, Mais). O "Mais" abre uma folha que sobe de baixo com Experimentos, Histórico e QR codes.

`avisoModo()` desenha a faixa: "Modo demonstração" + "Restaurar dados", ou "Entrar como professor" / "Sair" no modo Firebase.

**Contrato de toda tela:** cada arquivo em `pages/` exporta `render(main, store, param)`. Pode devolver uma função de limpeza. Pra criar uma tela nova é só seguir esse formato (veja as receitas, seção 12).

### 6.2 `ui/dom.js` — caixa de ferramentas

| Função | Pra quê |
|---|---|
| `$` / `$$` | Atalhos pra achar elementos (`querySelector`) |
| `esc(texto)` ★ | **Escapa** `< > & " '` antes de colocar texto no HTML |
| `fmtMoeda`, `fmtNum` | R$ 1.234,56 no padrão brasileiro |
| `tagPrioridade` | A etiqueta colorida Alta/Média/Revisar/OK |
| `toast(msg)` | Aviso que aparece embaixo e some sozinho |
| `confirmar(msg)` | Janela "tem certeza?" própria (o `confirm()` nativo é bloqueado em alguns lugares, como o artefato) |
| `thumb` + `carregarFotosVisiveis` | Miniatura com iniciais; troca pela foto **só quando ela aparece na tela** (`IntersectionObserver`) |
| `copiarTexto`, `baixarArquivo` | Área de transferência e download de CSV |
| `normalizar` | Tira acentos e deixa minúsculo, pra busca achar "bussola" digitando sem acento |
| `escala(qtd, { minimo, demanda })` ★ | Desenha a **escala de estoque** (v2), ver seção 7 |
| `partesData(iso)` | "2026-12-11" → dia 11, dez, sex (pro quadradinho de data das aulas) |

`copiarTexto(texto, aviso)` agora recebe a mensagem do aviso, pra dizer "Pedido copiado" em vez de "Cole no Excel" quando não é planilha.

**Por que `esc()` é tão importante:** se um aluno cadastrar `<script>roubar()</script>` como observação e o app jogasse isso direto no HTML, o código rodaria no celular de todo mundo que abrisse o painel. Esse ataque se chama **XSS**. Todo dado que vem do banco passa por `esc()` antes de virar HTML.

### 6.3 `pages/registrar.js` — registro rápido ★
A tela mais importante: se ela for lenta, ninguém registra e o sistema morre.

**Decisões de design:**
- Campos **visíveis**: material, tipo, quantidade, professor, data. Foto e observação ficam escondidas num `<details>` ("Foto e observação (opcional)").
- **Busca por toque**: digita 3 letras e toca no resultado. Não usei `<datalist>` porque no celular ele é inconsistente.
- **Tipo** é um seletor de 3 botões grandes (Retirada/Devolução/Falta), não um menu suspenso. É um toque em vez de dois.
- **Quantidade** com botões − e + (`data-passo`). O padrão é 1.
- **Professor é lembrado** no `localStorage` (`labestoque:professor`). Na segunda vez já vem preenchido, e o `datalist` sugere nomes já usados.
- **Data** já vem com hoje.
- Se a URL for `#registrar-<id>` (QR da etiqueta), o item já vem escolhido: o aluno só toca em "Registrar".

**Fluxo do envio:**
1. monta o objeto `mov`;
2. `validarMovimento` (regra!) → mostra os erros;
3. `store.registrarMovimento(mov)`;
4. se tiver foto, `store.salvarFoto('mov_<id>')`. Se a foto falhar, o registro **continua valendo**: a foto é opcional, não pode derrubar o principal;
5. tela de sucesso com "Novo registro".

O botão fica desativado durante o envio pra evitar **registro duplo** por toque duplo.

### 6.4 `pages/painel.js` — painel de reposição
1. Busca itens, experimentos e movimentos **em paralelo** (`Promise.all`: três pedidos ao mesmo tempo em vez de um depois do outro).
2. Roda `relatorioReposicao` e `viabilidadeExperimento`.
3. Desenha:
   - **título que já é a conclusão** ("8 itens precisam de reposição"), não um título genérico tipo "Painel";
   - 5 números-resumo (KPIs);
   - tabela de reposição. Por padrão mostra só pendentes; a caixa "Mostrar itens OK" mostra tudo;
   - experimentos com barra de quantas bancadas fecham;
   - últimos 10 registros.
4. `return store.observar(carregar)`: liga o **tempo real**. O retorno é a função de limpeza que o `app.js` chama ao sair da tela.

**CSV:** "Baixar CSV" gera arquivo. "Copiar CSV" troca `;` por tabulação, que é o que o Excel/Planilhas entendem ao colar.

### 6.5 `pages/itens.js` — cadastro
- Alternância **Lista / Fotos** (v2, inspirada no Sortly, que é muito visual): a lista mostra a escala de cada item; a grade mostra foto grande, pra reconhecer o material pela imagem. A escolha fica salva no navegador (`labestoque:visao-itens`).
- Lista com busca e filtro por categoria. Ao digitar, a tela redesenha e **devolve o cursor** pra posição certa (senão o campo perderia o foco a cada letra).
- **Editor em `<dialog>`** (janela nativa do HTML) com:
  - foto: tirar/trocar/remover;
  - campos do item;
  - **Calibração do mínimo**: mostra consumo, demanda, faltas e o mínimo sugerido, com botão "Usar esse valor";
  - **Registrar compra/entrada**: soma no estoque **e** guarda o preço (base do histórico de gastos);
  - histórico dos últimos 8 movimentos.

**Regra importante:** num item que já existe, mudar a "Quantidade atual" **não** altera o número direto. Vira um movimento de `ajuste` com a observação "Ajuste manual: 3 → 5". Assim **todo número do estoque tem rastro**, igual a uma auditoria. Se alguém "sumir" com material, o histórico mostra quando e quem ajustou.

Quem não é professor vê os campos desabilitados (`dis = 'disabled'`) e sem botões de salvar.

### 6.6 `pages/experimentos.js` — roteiros
- Lista com status (Pronto / Falta material / Inativo) e quantas bancadas fecham.
- Editor com nome, bancadas, ativo, roteiro (texto livre) e **materiais por bancada** (linhas com material + quantidade + ×).
- **Prévia ao vivo**: a cada mudança, roda `viabilidadeExperimento` e mostra "Com o estoque atual dá para 3 de 4 bancadas".
- Validações: nome, bancadas ≥ 1, pelo menos 1 material, quantidade ≥ 1, **material repetido não pode** (senão a conta de demanda fica errada).

`lerMateriais()` lê as linhas da tela antes de qualquer ação (adicionar, remover, salvar), pra não perder o que o usuário digitou.

### 6.7 `pages/aulas.js` — agenda de aulas (v2)
Ideia dos sistemas de laboratório de escola (Shelf, Reftab, ScienceLab Inventory): o professor **pede o material da aula com antecedência**.
- **Próximas** e **Aulas anteriores** (recolhidas num `<details>`).
- Cada aula mostra o quadradinho de data (amarelo se é hoje), experimento, turma, professor, bancadas e se o material fecha.
- **Agendar aula** (só professor): data, experimento, bancadas (vem o padrão do experimento), professor, turma e observação. Tem **prévia ao vivo**: "Com o estoque de hoje dá para 3 de 4 bancadas".
- **Separar material**: abre a lista de separação com caixas de marcar (ficam só na tela; servem pra conferir enquanto monta as bancadas), botão "Copiar lista" e atalho pra "Registrar retirada".
- Os cliques são escutados num elemento `#aulas-raiz` recriado a cada desenho. Se eu escutasse direto o `main`, o ouvinte continuaria ligado depois de trocar de tela.

### 6.8 `pages/historico.js` — histórico (v2)
Trilha de auditoria (o "audit trail" do Snipe-IT e do Quartzy):
- filtros por texto, tipo, professor e período (7 / 30 / 90 dias, 12 meses, tudo);
- contagem por tipo ("23 registros — 12 retirada, 8 devolução, 3 falta");
- tabela que vira fichas no celular;
- Copiar/Baixar CSV **do que está filtrado**.

### 6.9 `pages/painel.js` — o que mudou na v2
- Resumo com **aulas em risco (21 dias)** e **peças fora do armário**.
- Cada item da reposição mostra a **escala** e, à direita, **+N** (quanto comprar) com o custo.
- **Gerar pedido de compra**: diálogo com o texto pronto, Copiar e Baixar .txt.
- Colunas **Próximas aulas** e **Fora do armário**.

### 6.10 `pages/qr.js` — QR codes
- **QR geral** → `#registrar` (pra porta do lab).
- **Etiquetas por item** → `#registrar-<id>`. Você marca os itens e as etiquetas aparecem.
- O endereço é montado com `location.href`, ou seja, **o QR aponta pra onde o app está aberto**. Por isso as etiquetas definitivas só devem ser geradas depois de publicar no GitHub Pages.
- No CSS, `@media print` esconde menu e botões e imprime só as etiquetas.

---

## 7. Visual (`index.html` e `css/style.css`)

### A ideia (v2)
Pesquisei apps de estoque (Sortly, Quartzy, Snipe-IT, BoxHero, Shelf). Quase todos são **"kit de SaaS"**: cartões arredondados iguais, sombra cinza e gradiente. Você pediu pra fugir disso. Então a identidade veio do **próprio laboratório**:

- **Elemento marcante: a escala.** Cada item tem uma barra que funciona como a **escala de um instrumento analógico**: marquinhas a cada 10 % no fundo, barra = quantidade atual, **traço preto = mínimo**, **traço vermelho = o que o experimento mais exigente pede**. A cor da barra diz o estado: grafite = ok, laranja = abaixo do mínimo, vermelho = não dá pra aula. É o único elemento "ousado"; o resto é quieto de propósito.
- **Cores da bancada:** branco e grafite (`#1e262e`), **amarelo de multímetro** (`#f5b800`) só no que é ação principal (Registrar, Novo item, item ativo do menu) e **vermelho de cabo banana** (`#c8102e`) só pra alerta. Se tudo for colorido, nada chama atenção.
- **Tipografia Barlow / Barlow Condensed:** cara de etiqueta de equipamento. Títulos e números grandes na condensada.

### `index.html`
Agora tem uma **casca**:
- **desktop (> 900 px):** menu lateral grafite com "Registrar" em amarelo no topo;
- **celular:** barra superior com o nome e **barra inferior fixa** com 5 botões, "Registrar" no centro em amarelo (como o botão principal de apps de celular). Ela respeita a área do "queixo" do iPhone (`env(safe-area-inset-bottom)`).

### `style.css` — decisões
- **Variáveis de cor** no `:root` (`--amarelo`, `--vermelho`, `--tinta`...). Trocar a cor de destaque do app inteiro = mudar uma linha.
- **`light-dark(claro, escuro)`**: cada cor já tem a versão de modo escuro; o app segue o tema do celular.
- **Escala:** `.escala-trilho` desenha as marquinhas com `repeating-linear-gradient` (uma linha a cada 10 %), sem imagem. As marcas são `<b class="marca-escala">` posicionadas com `left: X%`. Quando mínimo e demanda existem juntos, o rótulo da demanda desce uma linha (`data-baixo`) pra nunca sobrepor. Perto do fim da escala, o rótulo vira pro lado esquerdo (`alinha-dir`), pra não sair da tela.
- **Números tabulares** (`font-variant-numeric: tabular-nums`): todos os dígitos têm a mesma largura e alinham em coluna, sem precisar de fonte monoespaçada.
- **Botões e campos com no mínimo 44 px** (o do registro tem 52–54 px), tamanho pra dedo, e **campos com 16 px de fonte**: abaixo disso o iPhone dá zoom sozinho.
- **Lista de itens no celular:** reorganizada com `grid-row`/`grid-column` explícitos: foto | nome | quantidade na 1ª linha, escala embaixo.
- **Tabelas viram fichas no celular** (`.stack`, abaixo de 640 px).
- `scroll-padding-bottom` no celular: quando a tela rola até um campo, ele não fica escondido atrás da barra inferior.
- O aviso que some sozinho (`.toast`) tem `pointer-events: none`: mesmo invisível, ele estava **bloqueando toques** no botão embaixo dele (achado no teste automático).
- `:focus-visible` amarelo pra quem navega por teclado; `prefers-reduced-motion` respeitado.

## 8. Firebase: regras de segurança e configuração

### `js/config/firebase-config.js`
- `firebaseConfig = null` → modo demonstração.
- Cole o objeto do console → modo real.
- `useEmulators = true` → usa o Firebase simulado no seu PC.

**Essas chaves NÃO são senha.** Elas aparecem no navegador de qualquer jeito. Quem protege os dados são as **regras**.

### `firebase/firestore.rules` ★
É o "porteiro" do banco, executado nos servidores do Google. Mesmo que alguém abra o console do navegador e tente gravar direto, essas regras barram.

| Coleção | Ler | Escrever |
|---|---|---|
| `items` | quem abriu o app | criar/apagar: **só professor**. Atualizar: professor, ou qualquer um **só** nos campos `qtd` e `atualizadoEm`, sem negativo e variando no máximo 200 por vez |
| `movimentos` | quem abriu o app | qualquer um cria **só** retirada/devolução/falta/avaria válidas (qtd 1–200, professor preenchido, data no formato, `uid` = o próprio usuário). Editar/apagar: só professor |
| `experimentos` | quem abriu o app | só professor |
| `aulas` (v2) | quem abriu o app | só professor |
| `fotos` | quem abriu o app | qualquer um cria (até ~400 KB); trocar/apagar só professor |
| `admins` | cada um lê só o próprio | **ninguém** pelo app (só pelo console) |

Funções auxiliares: `logado()`, `admin()` (existe `admins/<uid>`?), `movimentoPublicoValido()`.

**Ponto fraco honesto:** como o aluno pode alterar `qtd` (precisa, pra registrar retirada), alguém mal-intencionado consegue mudar a quantidade em até 200 unidades sem criar movimento. O estrago é limitado e aparece na conferência, mas não é zero. A solução completa exigiria Cloud Functions, que pedem o plano Blaze.

### `firebase.json`
Diz ao Firebase CLI onde estão as regras e configura os emuladores: Firestore na porta 8080, Auth na 9099, painel visual na 4000.

### `firestore.indexes.json`
Vazio de propósito. As consultas do app usam só um campo por vez, e o Firestore cria esses índices sozinho.

---

## 9. Testes (`tests/`)

`stock.test.js` usa o testador **embutido no Node** (`node:test`), sem instalar nada. Rode com `npm test`.

| Teste | Garante que... |
|---|---|
| validarMovimento | retirada acima do estoque é barrada; "falta" não depende do estoque |
| novaQuantidade | cada tipo soma/subtrai/define certo |
| demandaPorItem | usa o **maior** pedido e ignora inativos |
| estatisticasItem | janelas de 30/90/365 dias e consumo líquido certos |
| sugerirMinimo | fórmula com folga de 20% |
| relatorioReposicao | experimento inviável e faltas repetidas viram "alta"; ordem certa |
| viabilidadeExperimento | gargalo calcula bancadas possíveis |
| paraCSV | `;` e aspas escapados |
| local-store | registro altera estoque, recusa negativo, entrada atualiza preço |
| avaria (v2) | tira do estoque, entra no consumo, não deixa passar do que tem |
| materialEmUso (v2) | só não consumível; devolução desconta; separado por professor |
| aulas (v2) | próximas aulas, aula em risco com bancadas da aula, motivo no relatório, separação por local |
| textoPedidoCompra (v2) | agrupa por urgência, ignora quem não precisa comprar, total certo |

| local-store v3 | aluno não edita; professor entra e sai; lista de professores |
| migração | dados da versão 1 ganham aulas e professores sem perder nada |

| relatório (v4) | períodos e comparação; séries dos gráficos; relatório completo; gráfico de gasto bate com o cartão |

| v5 | CSV (leitura e importação), calibração, contagem, desfazer/anular, fila offline |

São **24 testes** de regras (`npm test`) e mais **3 testes no Firebase simulado** (`npm run test:firebase`), que incluem 8 tentativas de "ataque" às regras de segurança.

Os testes usam uma **data fixa** (`9/12/2026 15h`), então o resultado não muda conforme o dia em que você roda.

**Hábito recomendado:** mudou algo em `js/core/`? Rode `npm test` antes de subir pro GitHub. Se quebrou, você descobre no PC, não na aula.

---

## 10. Arquivos de configuração do repositório

| Arquivo | Pra quê |
|---|---|
| `package.json` | Atalhos: `npm test`, `npm run dev`, `npm run emuladores`, `npm run regras`. `"type": "module"` avisa o Node que os arquivos usam `import/export` |
| `.gitignore` | Arquivos que o Git **não** sobe (logs, `node_modules`) |
| `.nojekyll` | Arquivo vazio. Desliga o Jekyll do GitHub Pages, que às vezes esconde pastas e arquivos |
| `README.md` | Instalação, Firebase e publicação |

---

## 11. Caminho completo de um registro

Um aluno escaneia a etiqueta do multímetro e registra uma retirada de 2. O que acontece, arquivo por arquivo:

1. **QR** contém `https://<seu-site>/#registrar-multimetro`.
2. **`index.html`** carrega `app.js`.
3. **`app.js`** → `getStore()` em **`store.js`** → no modo real, **`firebase-store.js`** faz login anônimo.
4. **`app.js`** → `lerRota()` = `registrar` + `multimetro` → importa **`pages/registrar.js`**.
5. **`registrar.js`** busca itens e movimentos, acha o multímetro e já mostra ele escolhido.
6. Aluno toca **+** (qtd 2), o nome do professor já veio preenchido, toca **Registrar**.
7. **`core/stock.js`** → `validarMovimento` → sem erros.
8. **`firebase-store.js`** → transação: lê qtd 8 → `novaQuantidade(8, 'retirada', 2)` = 6 → grava item + movimento.
9. **`firestore.rules`** confere: só mudou `qtd`? Não ficou negativo? Movimento é retirada, qtd ≤ 200, uid certo? ✔
10. No PC do professor, **`painel.js`** está com `observar` ligado → `onSnapshot` dispara → `carregar()` → `relatorioReposicao` recalcula → tela atualiza sozinha.

---

## 12. Receitas: como fazer mudanças comuns

**Mudar a folga do mínimo sugerido (20% → 30%)**
`js/core/stock.js` → `sugerirMinimo` → `folga = 0.3`. Rode `npm test`: o teste de `sugerirMinimo` vai falhar, porque ele confere o valor antigo. Atualize o valor esperado no teste.

**Considerar prazo de compra de 2 meses**
`stock.js` → em `relatorioReposicao`, passe `prazoCompraMeses: 2` na chamada de `sugerirMinimo`. Faça o mesmo em `pages/itens.js` (editor), senão a tela e o relatório vão mostrar números diferentes.

**Adicionar um campo novo no item (ex.: "patrimônio")**
1. `pages/itens.js`: adicione o `<label>` no formulário e leia o valor em `dados` no submit.
2. `seed.js` (opcional): inclua nos exemplos.
3. Firebase: nada a mudar. As regras deixam professor gravar qualquer campo.

**Criar uma tela nova (ex.: "Inventário")**
1. Crie `js/pages/inventario.js` com `export async function render(main, store) { ... }`.
2. Em `app.js`, adicione `inventario: () => import('./pages/inventario.js')` em `PAGINAS`.
3. Em `index.html`, adicione `<a href="#inventario" data-rota="inventario">Inventário</a>` no menu.

**Mudar a cor de destaque**
`css/style.css` → `--acc: light-dark(<cor clara>, <cor escura>)`.

**Cadastrar mais um professor**
Ele abre o app → "Entrar como professor" → copia o UID que aparece → você cria `admins/<UID>` no console do Firestore.

**Mudar a janela de "aula em risco" (14 dias)**
`stock.js` → em `relatorioReposicao`, troque o `14` de `aulasComFalta(..., 14)`. O painel usa 21 dias para a lista de próximas aulas (`painel.js` → `proximasAulas(aulas, Date.now(), 21)`).

**Mudar quando "fora do armário" fica laranja (7 dias)**
`painel.js` → `g.dias >= 7`.

**Zerar o modo demo**
Faixa cinza → "Restaurar dados de exemplo".

---

## 13. Glossário

| Termo | Significado |
|---|---|
| **DOM** | A árvore de elementos da página que o JS consegue ler e alterar |
| **Módulo ES** | Arquivo JS com `import`/`export` |
| **Função pura** | Mesma entrada → mesma saída, sem efeitos colaterais |
| **async / await / Promise** | Jeito de esperar algo demorado (banco, rede) sem travar a tela |
| **CRUD** | Criar, ler, atualizar, apagar |
| **Adaptador** | Peça com interface padrão que esconde qual tecnologia está por trás |
| **Transação** | Grupo de gravações que acontece inteiro ou não acontece |
| **Race condition** | Duas ações ao mesmo tempo se atropelando |
| **Debounce** | Esperar um pouquinho e juntar vários avisos em um |
| **XSS** | Ataque injetando código pelo texto digitado; evitado com `esc()` |
| **Hash (#)** | Parte da URL depois do `#`; usada aqui como rota |
| **Seed** | Dados iniciais de exemplo |
| **Data URL** | Imagem codificada como texto (`data:image/jpeg;base64,...`) |
| **UID** | Identificador único de cada usuário no Firebase Auth |
| **Emulador** | Versão do Firebase rodando no seu PC, pra testar sem mexer no real |
| **KPI** | Número-chave de acompanhamento (indicador) |

---

## 14. Versão 2: o que mudou e por quê

| Mudança | De onde veio a ideia | Onde está no código |
|---|---|---|
| **Agenda de aulas** com conferência de material | Sistemas de laboratório escolar (o professor pede o material da aula antes) | `pages/aulas.js`, `aulasComFalta`, coleção `aulas` |
| **Lista de separação** ordenada por local | *Pick lists* do Sortly | `listaSeparacao`, botão "Separar material" |
| **Fora do armário** (retirado e não devolvido) | *Check-in/check-out* do Snipe-IT | `materialEmUso`, painel |
| **Avaria** como tipo de registro | Status de equipamento (quebrado/manutenção) dos sistemas de ativos | `TIPOS.avaria` |
| **Histórico com filtros** | *Audit trail* (Snipe-IT, Quartzy) | `pages/historico.js` |
| **Pedido de compra** em texto | *Purchase orders* do Sortly/Quartzy | `textoPedidoCompra`, painel |
| **Grade de fotos** | Identificação visual do Sortly | `pages/itens.js` (Lista/Fotos) |
| **Escala de estoque** | Painel de instrumento analógico | `escala()` em `ui/dom.js` + CSS |
| Menu lateral + barra inferior no celular | Padrão de apps de estoque (desktop) e de apps nativos (celular) | `index.html`, `app.js`, CSS |

**O que ficou de fora de propósito:**
- **Leitor de QR dentro do app:** a câmera do celular já lê o QR e abre o link. Um leitor próprio seria mais código, mais permissão de câmera e nenhum ganho.
- **Alertas por e-mail:** precisariam de Cloud Functions (plano Blaze). O painel em tempo real cobre o caso por enquanto.
- **Reserva com bloqueio de horário** (impedir duas turmas no mesmo horário): o lab tem uma turma por vez, então a agenda simples resolve. Se mudar, é a próxima evolução da tela de aulas.

---

## 15. Versão 3: modo aluno e modo professor

### Por que mudou
Na v2 você achou o app confuso: telas demais, painel cheio, escala difícil de entender e nenhum ponto de partida. E quem usa o app tem necessidades bem diferentes:

| Quem | Precisa de | Login |
|---|---|---|
| **Aluno** | Registrar retirada, devolução, falta ou avaria em segundos | **Não** |
| **Professor / responsável** | Saber o que fazer, cadastrar, agendar, comprar | **Sim** |

A solução foi separar as duas experiências, em vez de mostrar tudo pra todo mundo.

### Como funciona o modo (arquivo `js/app.js`)
- `store.podeEditar()` diz se quem está usando é professor.
- **Aluno:** `document.body` recebe a classe `modo-aluno`. O CSS esconde menu lateral, barra inferior e topo, e mostra um topo simples com **"Sou professor"**. Se o aluno tentar abrir qualquer outra tela (`#painel`, `#itens`...), o roteador manda pro registro (`ROTAS_ALUNO`).
- **Professor:** menu com **4 seções**: Início, Estoque, Aulas e Registros. Professores e Etiquetas QR ficam no rodapé do menu e nos Atalhos do Início.
- `SECAO_DO_MENU`: a tela de Roteiros (`#experimentos`) acende o item "Aulas" no menu, porque agora é uma aba dentro de Aulas.
- `entrar()` / `sair()` / `irPara()`: entram e saem do modo professor e mudam de tela. O `irPara` existe porque, se o endereço já é o mesmo, o navegador não avisa a troca, aí a tela é redesenhada à mão.

### Login: demonstração × Firebase
- **Demonstração (`local-store.js`):** não existe senha. "Sou professor" só liga uma chave no `sessionStorage` (`labestoque:professor-logado`). O `sessionStorage` some quando a aba é fechada, então quem abrir de novo cai no modo aluno. Isso serve **só para testar**: no artefato, qualquer um vira professor.
- **Firebase (`firebase-store.js`):** "Sou professor" abre o login do Google. Só vira professor quem tem documento em `/admins/{uid}`. Se a conta não está cadastrada, aparece o UID pra você colocar no Firestore (passo a passo no README).

### Cadastro de professores (`pages/professores.js`)
- Lista de **nomes** que aparece pro aluno num menu de seleção, sem digitação. Isso também resolve o problema da v2, quando "Prof. Carlos" e "Carlos Mendes" viravam duas pessoas no "Fora do armário".
- **Tirar da lista** esconde o nome do registro sem apagar o histórico. **Excluir** só aparece pra quem já está fora da lista, o que evita apagar sem querer.
- ⚠️ Estar nessa lista **não dá permissão** de editar nada. Nome é uma coisa (coleção `professores`), permissão é outra (coleção `admins`). Se fosse a mesma coisa, qualquer professor cadastrado por engano ganharia acesso total.
- Regras: `professores` qualquer um lê; só professor escreve.

### Início: "O que fazer agora" (`pages/painel.js`)
Saíram os 5 números do topo. A função `tarefas()` monta **no máximo 4 frases**, da mais urgente pra menos urgente, cada uma com um botão:

| Situação | Frase | Botão |
|---|---|---|
| Aula dos próximos 21 dias que não fecha (até 2) | "A aula de X (sex, 11/12) não fecha…" + o que falta | Ver aula |
| Tem item pra comprar | "Comprar N itens, M com urgência" + custo | Gerar pedido |
| Material fora do armário há 3+ dias | "N peças saíram do armário…" + quem está com | Ver quem está com |
| Faltas nos últimos 7 dias | "N faltas foram registradas…" | Ver registros |

Se nada disso acontece, o título vira **"Tudo em ordem"**.

Embaixo:
- **Primeiros passos** (`passos()`), numerados porque **são uma sequência**: materiais → roteiros → professores → aulas → etiquetas QR. Cada passo ganha ✓ quando os dados existem. O botão "Esconder" grava a escolha no navegador (`labestoque:esconder-passos`).
- **Próximas aulas** (só 3).
- **Lista de reposição** mostrando só os 5 primeiros, com "Ver todos". O motivo principal aparece em uma linha; os detalhes completos estão no pedido de compra.
- **Atalhos**: Professores, Etiquetas QR, Roteiros e Sair.

### A escala nova (`escala()` em `ui/dom.js`)
A v2 tinha barra + traço preto (mínimo) + traço vermelho (aula) + rótulos. Era informação demais num desenho só. Agora:
- **Uma barra** que mostra **quanto do necessário você tem**. Cheia = tem tudo o que precisa.
- "Necessário" = o maior entre o **mínimo** e o que o **experimento mais exigente** pede.
- **A frase está escrita**: "Tem 3 de 4 necessários" (ou "Tem 8, precisa de 6" quando sobra). A barra só reforça o que o texto diz.
- Cor: vermelho = não dá pra aula ou zerado; laranja = abaixo do mínimo; grafite = ok.
- As marquinhas no fundo, a cada 25 %, continuam lembrando a escala de um instrumento.

### Outras mudanças
- **Aulas** tem abas: **Agenda** | **Roteiros de experimento** (`abasAulas()` em `ui/dom.js`). No editor de aula, o campo professor sugere os nomes cadastrados.
- **Itens** virou **Estoque**, com atalho pra Etiquetas QR. **Histórico** virou **Registros**.
- Registro do aluno: título "Registrar material" e uma frase dizendo o que fazer. Depois de registrar, o link "Voltar ao início" só aparece pro professor.
- CSS: classes novas `.modo-aluno`, `.topo-aluno`, `.abas-secao`, `.tarefas`/`.tarefa`, `.passos` e `.atalhos`.
- Migração: dados salvos da v1/v2 ganham a lista de professores de exemplo **sem apagar nada**.

### Limitação honesta
O modo demonstração não tem senha: qualquer pessoa toca em "Sou professor". **Isso só é seguro no Firebase**, onde o login é Google e a permissão vem de `/admins`. Não use o modo demo com dados reais do laboratório.

---

## 16. Versão 4: relatório com gráficos

### O problema
Antes, o "relatório" era só um texto de pedido de compra, e baixar arquivo não funciona dentro do artefato. Você queria um relatório de verdade, com gráficos, **melhor** que os dos sistemas da internet.

### O que torna este relatório melhor
Os sistemas que pesquisamos (Sortly, Quartzy, Snipe-IT) mostram gráficos e deixam a interpretação pra você. Aqui:
1. **Conclusões primeiro, em frases.** Antes de qualquer gráfico, o relatório diz o que aconteceu: "Faltou material 4 vezes em aula: 4 a mais que no período anterior."
2. **Título de gráfico = conclusão.** Em vez de "Ocorrências por semana", o título diz "Pico de 2 ocorrências na semana de 19/11".
3. **Tudo comparado com o período anterior.** Cada número mostra se subiu ou caiu, em palavras. Quando piora uma coisa ruim (faltas, avarias), aparece em vermelho.
4. **Recomendações com motivo.** "Subir o mínimo de Multímetro de 6 para 10 (cobre a aula mais exigente e o consumo do mês, com 20% de folga)."
5. **Transparência.** A seção "Como cada número foi calculado" explica cada valor, e cada gráfico tem **"Ver os números em tabela"**. Dá pra conferir tudo.
6. **Números que batem entre si.** O total do gráfico de gasto é exatamente o valor do cartão "Gasto em compras". Existe um teste automático só pra isso.

### Arquivos novos
| Arquivo | Camada | Papel |
|---|---|---|
| `js/core/relatorio.js` | Regras | Todos os cálculos do relatório (puros, testados) |
| `js/ui/graficos.js` | Telas | Desenha os gráficos sem biblioteca externa |
| `js/pages/relatorio.js` | Telas | Monta a página do relatório |

### `core/relatorio.js`, função por função
- **`periodos(dias)`**: o período escolhido e o anterior, do mesmo tamanho. Ex.: 90 dias = hoje e os 89 dias antes; o anterior = os 90 dias antes desses.
- **`noPeriodo(movs, inicio, fim)`**: filtra os registros pelo período.
- **`indicadores(movs, p)`**: peças retiradas, faltas, avarias e gasto, no período atual e no anterior.
- **`variacao(atual, anterior)`**: transforma a diferença em frase ("3 a mais que no período anterior").
- **`ocorrenciasPorSemana(movs, dias)`**: divide o período em blocos de 7 dias terminando hoje e conta faltas e avarias em cada um.
- **`rankingProblemas(movs)`**: itens com mais faltas + avarias, do maior pro menor (até 8).
- **`coberturaEstoque(rel)`**: % do necessário que cada item tem (só os abaixo de 100%), do pior pro melhor.
- **`gastoPorMes(movs, meses)`**: soma quantidade × preço das entradas, por mês do calendário.
- **`usoPorProfessor(movs)`**: peças retiradas por professor.
- **`montarRelatorio(dados, dias)`**: chama tudo isso, mais `relatorioReposicao`, `materialEmUso` e `aulasComFalta` (de `stock.js`), e escreve as **conclusões** e **recomendações** com regras fixas:
  - faltas: total e comparação; nível vermelho se subiu;
  - item com mais problemas;
  - aulas das próximas 3 semanas que não fecham;
  - itens abaixo do necessário e custo pra repor;
  - peças fora do armário há mais de 7 dias;
  - recomendações: subir mínimo (quando o sugerido passa 20% do atual), revisar item que quebrou 2+ vezes, conferir roteiro de item que faltou 2+ vezes, cobrar devolução atrasada.
- **`resumoEmTexto(r)`**: a versão em texto puro pro botão "Copiar resumo" (e-mail, ata de reunião).

### `ui/graficos.js`: como os gráficos são desenhados
Não usei biblioteca de gráficos (Chart.js etc.): seria mais um arquivo externo pra carregar, e os gráficos aqui são simples. Segui o guia de visualização de dados:
- **`barrasHorizontais()`**: feito em **HTML** (não SVG). Cada linha tem rótulo, barra e número na ponta. A barra ocupa no máximo a largura − 64 px, sobrando espaço pro número. Com `referencia`, desenha um traço vertical (o 100% da cobertura).
- **`colunas()`**: feito em **SVG** no tamanho real da tela. O `ResizeObserver` redesenha quando a largura muda (girar o celular, abrir o menu). Ele:
  - calcula uma escala "bonita" no eixo (`passoBonito`: passos de 1, 2, 5, 10...);
  - empilha as séries com **2 px de espaço** entre os pedaços;
  - arredonda só a **ponta de cima** da coluna (`colunaPath`), com a base reta;
  - escreve o número só na **maior** coluna (número em toda coluna vira poluição);
  - em telas estreitas, mostra menos rótulos no eixo pra não encavalar;
  - cria uma **área de toque maior** que a coluna, com a dica.
- **`legenda()`**: só aparece com 2+ séries.
- **`tabelaDados()`**: a tabela escondida em "Ver os números em tabela".
- **`ligarDicas()`**: uma caixinha que segue o mouse/dedo mostrando o valor exato (`data-tip`).

### Cores dos gráficos (por que essas)
- **Azul (`#257de0`) = quantidades** (cobertura, gasto, peças) e **laranja (`#f47230`) = ocorrências** (faltas).
- O par foi **validado com o script do guia** pra daltonismo (protanopia, deuteranopia, tritanopia): diferença ΔE 26,6, bem acima do mínimo de 8. No modo escuro usa tons próprios (`#338ced` / `#e76624`), validados contra o fundo escuro.
- O laranja tem contraste 2,88:1 no fundo branco, abaixo de 3:1. Por isso todo gráfico tem **números visíveis** e a **tabela**, como o guia exige.
- O vermelho do app continua **reservado pra alerta**. Os gráficos não usam vermelho pra não confundir "série" com "problema".

### Na tela
- **Período:** 30 dias, 90 dias, 6 meses ou 12 meses (fica salvo no navegador).
- **Abas:** Relatório | Registros (o antigo histórico).
- **Copiar resumo** (texto) e **Imprimir / PDF**. No site publicado, imprimir e escolher "Salvar como PDF" gera o relatório em PDF. O CSS de impressão esconde menu, botões e tabelas extras e evita quebrar um gráfico no meio da página. **Dentro do artefato a impressão é bloqueada**; use "Copiar resumo".

### Dados de exemplo
Ganharam 3 compras recentes (resistores, multímetros, cabos jacaré), pra o gráfico de gasto ter o que mostrar.

---

## 17. Versão 5: pronto para lançar

Tudo desta versão funciona **sem gastar nada**: Firebase no plano gratuito (Spark), sem Cloud Functions, e GitHub com repositório público.

### 17.1 Segurança mais forte, de graça (`firebase/firestore.rules`)
**Problema:** o aluno anônimo precisa conseguir mudar a quantidade do item (pra registrar retirada). Antes, a regra só limitava a mudança a 200 por vez. Ou seja, dava pra mudar a quantidade sem registro nenhum.

**Solução:** quando um registro muda o estoque, o item guarda `ultimoMov` (o id do registro). A regra usa `getAfter()`, que enxerga como o banco **vai ficar depois** da gravação, e confere três coisas:
- o registro `ultimoMov` está sendo criado **na mesma gravação**;
- ele é do **mesmo item**;
- a diferença de quantidade é **exatamente** o efeito dele (retirada de 2 → qtd cai 2).

Também confere o inverso: retirada, devolução ou avaria sem a mudança de quantidade junto é recusada. Pra desfazer, o registro precisa ser do próprio aluno, ter **menos de 2 minutos** (`request.time < criadoEm + 2 min`) e a quantidade tem que voltar exatamente.

**Comparação:** é como o almoxarifado que só libera material com a requisição carimbada **no mesmo ato**, e confere se a quantidade da requisição bate com o que saiu da prateleira.

**Teste:** `tests/firebase.emulador.test.mjs` tenta 8 "ataques" de um aluno (mudar a qtd direto, apontar pra registro falso, registrar 1 e baixar 5, lançar compra, cadastrar item, anular registro alheio...) e confere que todos são recusados. Também confere que o uso normal funciona.

> ⚠️ **Honestidade:** esse teste precisa do emulador do Firestore, que baixa um componente do Google. No ambiente onde o código foi feito, esse download era bloqueado, então **ele ainda não rodou**. Ele roda sozinho no GitHub (seção 17.9) no primeiro envio, e no seu PC com `npm run test:firebase`. Se algo falhar lá, o erro mostra qual regra.

### 17.2 Firebase testável (`js/data/firebase-store.js`)
- `createFirebaseStore(config, { sdk })`: no navegador o SDK vem do CDN; nos testes, do `npm`. O código testado é o mesmo que roda no site.
- No Node não existe IndexedDB, então o cache persistente só liga no navegador.
- `anularMovimento(id, motivo)`: transação que marca o registro como anulado e devolve a quantidade (`qtd − efeito`).
- Todo registro agora guarda `qtdAntes`. Assim dá pra desfazer até um **ajuste** ("estava 9, ajustei pra 3" → anular volta a 9).

### 17.3 Economia de leituras (pra nunca sair do gratuito)
Cada documento baixado conta 1 leitura, e o gratuito dá 50 mil por dia. Sem cuidado, o professor abrindo o Início algumas vezes estouraria isso.
- **Janela de 120 dias** por padrão (`DIAS_PADRAO`). As contas do painel usam no máximo 90.
- **Cache na memória por 5 min** (`cacheMov`): trocar de tela não baixa tudo de novo.
- **Tempo real sem rebaixar:** quando um aluno registra, o `onSnapshot` entrega só o registro novo, e ele é encaixado no cache. Antes, cada registro faria baixar os 120 dias de novo.
- O **Relatório** baixa só o período escolhido + o anterior (`2 × dias + 7`), e busca de novo só quando você troca o período.
- O **Registros** busca por período (90 dias por padrão; "Tudo" só quando pedido).
- Se um dia passar da cota, o plano Spark **não cobra**: só recusa leituras até o dia seguinte.

### 17.4 Fila sem internet (`js/data/fila.js`)
- No registro, se o erro for de **conexão** (`ehErroDeRede`: código `unavailable`, "offline" etc.), o registro vai pra `localStorage` (`labestoque:fila`) e a tela diz **"Guardado"**.
- `enviarFila(store)` tenta mandar tudo quando o app abre e quando o navegador avisa que a internet voltou (evento `online`). Também tem o botão "Enviar agora".
- Se o envio falhar por **regra** (ex.: estoque acabou nesse meio tempo), o registro vai pra `labestoque:fila-erros` e aparece um aviso pro aluno avisar o professor. Erro de regra nunca fica tentando pra sempre.
- O registro enviado depois ganha a observação "enviado depois (sem internet na hora)".
- A foto não entra na fila, pra não lotar a memória do celular.

### 17.5 Desfazer (aluno) e anular (professor)
- **Aluno:** a tela "Registrado" mostra **Desfazer (errei)** com contagem regressiva de 120 s. A regra do Firebase também corta em 2 minutos, então não adianta burlar a tela.
- **Professor:** em **Relatório → Registros**, cada linha tem **Anular** com motivo obrigatório. A quantidade volta, e o registro fica **riscado** com "Anulado: motivo".
- Anulados **não entram em nenhuma conta** (`validos()` em `stock.js`, e o relatório filtra também). Continuam no histórico pra auditoria.

### 17.6 Contagem do armário (`pages/contagem.js`)
O antídoto contra o maior risco do projeto: aluno que não registra.
- Itens agrupados **por local** (uma volta pelo lab), com campo "contado" e a diferença ao vivo ("bateu", "+2", "−1").
- O que você digita fica salvo no aparelho (`labestoque:contagem-rascunho`), então dá pra parar e continuar.
- `compararContagem()` calcula a **acurácia**: % dos itens contados que batiam com o sistema.
- **Conferir e corrigir** mostra as diferenças, pede o responsável e, ao confirmar, cria um **ajuste** pra cada diferença (com "Contagem de dd/mm: sistema X, contado Y") e salva a contagem na coleção `contagens` (só professor lê/escreve).
- O relatório mostra a acurácia da última contagem e recomenda contar de novo depois de 45 dias, ou reforçar com as turmas se ficou abaixo de 90%.

### 17.7 Calibração, patrimônio e importação
- **Item ganhou** `patrimonio` e `proximaCalibracao`. `calibracoesProximas()` lista vencidas e as que vencem em 30 dias. Elas aparecem no Início (tarefa), no Estoque (etiqueta "Calibração vencida" / "Calibrar logo") e no Relatório (Tabela).
- **Importar planilha** (Estoque): aceita CSV do Excel/Planilhas, colado ou em arquivo. `lerCSV()` descobre sozinho se o separador é `;` ou `,` e entende aspas. `itensDaPlanilha()` aceita nomes de coluna com ou sem acento ("Mínimo", "minimo", "Preço"...), números no formato brasileiro ("R$ 1.250,50") e lista os erros **com o número da linha da planilha**, pra corrigir no Excel. Itens com nome repetido ficam de fora.

### 17.8 Backup
Início → Atalhos → **Baixar backup**: um `.json` com itens, roteiros, aulas, professores, **todos** os registros (inclusive anulados) e contagens. As fotos ficam de fora, porque deixariam o arquivo enorme. Guarde no Drive ou num pen drive uma vez por mês. (O backup automático do Firebase é pago; este é o manual e gratuito.)

### 17.9 GitHub pronto (`.github/workflows/publicar.yml`)
A cada envio pra `main`, o GitHub:
1. instala Node 22 e Java 21;
2. roda `npm test` (regras) e `npm run test:firebase` (banco + segurança no emulador);
3. **só se tudo passar**, copia os arquivos do site pra `_site` e publica no GitHub Pages.

Código com defeito não chega no ar. Repositório **público** = Actions e Pages gratuitos. O `package-lock.json` trava as versões das ferramentas de teste (`npm ci`).

### 17.10 App instalável (PWA)
- `manifest.webmanifest`: nome, cores e ícones. O app abre direto no Registrar, que é a tela do aluno.
- `icons/`: gerados com a própria escala amarela do app. O `maskable` tem margem maior pro recorte redondo do Android.
- `sw.js` (service worker): guarda os arquivos do app no celular. Abre usando a cópia guardada e busca a versão nova ao mesmo tempo ("stale-while-revalidate"). **Firebase, fontes e CDNs não passam por ele.** Ao publicar mudanças, aumente `VERSAO` pra forçar a atualização.
- Só registra em `https` (GitHub Pages). No artefato do Claude, isso é bloqueado e simplesmente não acontece.

### 17.11 Visual sem "cara de IA" e tema claro/escuro
O que foi tirado e por quê:
- **Caixas cinza com borda colorida à esquerda** (o padrão mais comum de interface gerada): as pendências do Início viraram **linhas simples**, com a palavra **Urgente**/**Atenção** numa coluna própria.
- **Separador "·"** entre informações: trocado por vírgulas e quebras de linha.
- **Cartões de número grande** no relatório: viraram a **Tabela 1 – Indicadores**, com colunas Período / Anterior / Variação.

**Relatório como relatório técnico:** cabeçalho com laboratório, período, comparação e data de emissão; seções numeradas (1 Síntese ... 8 Método); **"Tabela N –"** e **"Figura N –"** com legenda em cima e **Fonte** embaixo, como num relatório de engenharia; e o texto **cita** as figuras ("A semana de 19/11 teve o maior número (Figura 1)"). O nome do laboratório/instituição vem de `js/config/app-config.js`. Campo vazio não aparece: o app não inventa dado.

**Tema:** botão "Tema escuro"/"Tema claro" no menu lateral, no topo do celular e no topo do aluno. O primeiro acesso segue o celular; depois de tocar, a escolha fica salva (`labestoque:tema`). Um script pequeno no `<head>` aplica o tema **antes** da página aparecer, pra não piscar branco no modo escuro. Os gráficos trocam de cor junto, porque usam as variáveis de cor do CSS.

### 17.12 Salvar o relatório em PDF (correção)
- **Por que "não salvava":** dentro do artefato do Claude, o navegador bloqueia impressão e download por segurança, e o botão ficava mudo. Agora o botão detecta isso (`window.self !== window.top`, ou seja, "estou dentro de uma moldura") e explica o que fazer, com a opção de copiar o resumo. No site publicado, ele abre a janela de impressão: escolha **Salvar como PDF**.
- **PDF sempre em papel branco:** no tema escuro, o texto claro sumiria no papel. O CSS de impressão força o tema claro (`color-scheme: light` dentro de `@media print`).
- **Barras e legendas aparecem:** o navegador não imprime cor de fundo por padrão. `print-color-adjust: exact` obriga a imprimir as barras, as legendas e as etiquetas.
- **Quebras de página:** título de figura não fica sozinho no fim da página, e a linha "Fonte" não cai sozinha no começo da seguinte (`break-after` / `break-before: avoid`). Gráfico e tabela não são cortados no meio.
- **Gráfico cabe na folha A4:** o SVG ganhou `viewBox`, então se ajusta à largura do papel sem cortar a ponta direita.
- Testado gerando o PDF de verdade (A4, 6 páginas) com os dados de exemplo.

### 17.13 Importar planilha com modelo (.xlsx)
- **Modelo pronto:** `js/modelos/modelo-importacao-itens.xlsx` (botão **Baixar o modelo** na tela de importação). Três abas:
  - **Itens**: só o cabeçalho, pronto pra preencher. As colunas **obrigatórias** (Nome \*, Quantidade \*) ficam em amarelo; as **opcionais** ficam em cinza, com "(opcional)" no nome. Cada cabeçalho tem um comentário explicando o que colocar. Também tem validação: Consumível só aceita sim/não, Quantidade e Mínimo só aceitam número inteiro, e Calibração só aceita data.
  - **Instruções**: passo a passo e a tabela "coluna / obrigatória? / o que colocar / exemplo".
  - **Exemplo**: 4 linhas fictícias preenchidas. **Não é importada**: o app lê a aba "Itens".
- **Por que a pasta é `js/modelos/`:** o publicador do GitHub copia só `index.html`, `css`, `js`, `icons` etc. Dentro de `js`, o modelo vai pro ar sem precisar mexer no `publicar.yml`.
- **Importar .xlsx direto:** a biblioteca **SheetJS** (cdnjs, versão travada 0.18.5) só é carregada quando alguém escolhe um `.xlsx`, então não pesa no resto do app. `linhasDoExcel()` usa a aba "Itens" (ou a primeira aba) e entrega datas como data e números como número.
- **Acentos no CSV:** o Excel em português às vezes salva o CSV no formato antigo (Windows-1252), e lido como UTF-8 "Bússola" vira "B�ssola". `textoDoArquivo()` percebe o símbolo � e relê no formato certo.
- **Regras (`itensDaPlanilha` em `stock.js`):**
  - o nome da coluna ignora acento, maiúscula, `*` e o que estiver entre parênteses ("Mínimo (opcional)" = "minimo");
  - colunas novas: **Consumível** (sim/s/x = sim) e **Próxima calibração** (data do Excel, dd/mm/aaaa ou aaaa-mm-dd);
  - a data é conferida no calendário: 31/02 é recusada;
  - linhas totalmente vazias são ignoradas; nome repetido (com o estoque ou dentro da planilha) fica de fora;
  - cada problema vem com o **número da linha do Excel**.
- **Fotos não vão pela planilha:** o Excel guarda a imagem "flutuando" por cima das células, e não dá pra ligar cada foto ao item com segurança. A foto entra depois, pelo item.
