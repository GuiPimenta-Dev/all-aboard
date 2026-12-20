# Onboarded

Aplicação que monta um grafo com todo o contexto de uma empresa e o transforma em material de onboarding para devs, com foco em entender o domínio e não só o código.

## Language

Cada termo traz em _Código_ o nome em inglês usado no código (decisão 68 do Grill 11).

**Organização**:
Uma empresa onde o Onboarded está instalado, com seu próprio **Grafo de contexto**, **Fontes** e devs. A Monks é a primeira.
_Avoid_: cliente, tenant, empresa (quando se fala da instalação)
_Código_: `Organization`

**Instalação**:
Uma cópia do Onboarded rodando na infraestrutura de uma única **Organização**.
_Avoid_: deploy, tenant, ambiente
_Código_: `Installation`

**Admin**:
Na versão pessoal (ADR 0018), o Admin é o próprio usuário. A pessoa que cuida de uma **Instalação**: conecta as **Fontes** e configura os provedores. Os devs só fazem **Pedidos**.
_Avoid_: operador, dono
_Código_: `Admin`

**Piloto**:
A primeira **Organização** e o primeiro time que usam o Onboarded para validar o produto: o time de Media Delivery da Monks.
_Código_: `Pilot`

**Grafo de contexto**:
O grafo que liga código, documentos, tickets, conversas e conceitos de domínio da empresa, com a origem de cada informação.
_Avoid_: base de conhecimento, knowledge base
_Código_: `ContextGraph`

**Conceito**:
Uma ideia do domínio da **Organização** (como "media plan") guardada como nó do **Grafo de contexto**, com seus sinônimos e ligações a código, documentos e **Times**.
_Avoid_: tópico, termo, entidade
_Código_: `Concept`

**Pré-requisito**:
Ligação entre dois **Conceitos** dizendo que um precisa ser entendido antes do outro; ordena a **Trilha**.
_Avoid_: dependência
_Código_: `Prerequisite`

**Fonte**:
Um sistema de onde o **Grafo de contexto** puxa informação, como um repositório, um projeto no Jira ou um canal no Slack.
_Avoid_: integração, conector (quando se fala do conteúdo e não da conexão técnica)
_Código_: `Source`

**Capítulo**:
Uma unidade de conteúdo de onboarding que explica um **Conceito** principal, igual para todos os devs da **Organização**; chama outros Capítulos pelos **Pré-requisitos** e fica desatualizada quando um **Trecho** que cita muda.
_Avoid_: vídeo (o vídeo é uma das mídias de um capítulo), aula, módulo
_Código_: `Chapter`

**Trecho**:
O pedaço exato de uma **Fonte** (linhas de código, parágrafo de um doc, campo de um ticket) que prova uma ligação do **Grafo de contexto** ou uma afirmação de um **Roteiro**.
_Avoid_: chunk, citação, evidência
_Código_: `Snippet`

**Módulo**:
Uma parte do código com responsabilidade própria (serviço, pacote ou pasta), ligada aos **Conceitos** que implementa e ao **Time** dono.
_Avoid_: serviço, componente, repo (quando se fala da parte lógica)
_Código_: `Module`

**Fonte pública**:
Informação da web aberta sobre a **Organização**, seu mercado e seu domínio (site, notícias, avaliações), trazida pelo **Pesquisador**.
_Avoid_: dados externos, web
_Código_: `PublicSource`

**Pesquisador**:
O agente que busca sozinho **Fontes públicas** sobre a **Organização** e as coloca no **Grafo de contexto**.
_Avoid_: crawler, scraper
_Código_: `Researcher`

**Grill**:
Uma sessão de perguntas que fecha um conjunto de decisões do projeto e termina com glossário e ADRs atualizados.
_Código_: não aparece no código.

**Onboardado**:
Estado de um dev que explica o domínio da sua **Organização** com as próprias palavras (entende) e já mergeou o primeiro PR sabendo para que ele serve (entrega).
_Avoid_: integrado, ramp-up concluído
_Código_: `Onboarded`

**Tour**:
Um **Capítulo** que mostra a aplicação da **Organização** como está hoje, gravada rodando no ambiente de teste, a partir de uma varredura do produto e liberado pelo **Admin**.
_Avoid_: demo, walkthrough, gravação
_Código_: `Tour`

**Pedido**:
O que um dev escreve em texto livre dizendo o que quer aprender; o Onboarded responde com uma **Trilha**.
_Avoid_: prompt, pergunta, busca
_Código_: `Request`

**Dúvida**:
Uma pergunta curta que o dev faz durante um **Capítulo** pelo botão perguntar; a resposta é curta, cita **Trechos** e passa pelo Revisor de fidelidade. Dúvida grande vira **Pedido**.
_Avoid_: chat, pergunta solta
_Código_: `Question`

**Trilha**:
A lista ordenada de **Capítulos** montada para responder a um **Pedido**, misturando Capítulos reaproveitados e novos.
_Avoid_: curso, playlist, roteiro
_Código_: `Trail`

**Trilha de boas-vindas**:
A **Trilha** montada sozinha para o primeiro dia de um dev, sem **Pedido**: empresa e mercado, produto, e os **Conceitos** centrais do **Time** dele.
_Avoid_: trilha padrão, onboarding inicial
_Código_: `WelcomeTrail`

**Roteiro**:
O texto de um **Capítulo**, com cada afirmação ligada à sua origem no **Grafo de contexto**, escrito antes de qualquer mídia ser produzida.
_Avoid_: script, transcrição
_Código_: `Script`

**Cena**:
Um trecho do vídeo de um **Capítulo**, de um tipo da **Biblioteca de cenas**, preenchido com dados do **Roteiro**.
_Avoid_: slide, take, segmento
_Código_: `Scene`

**Biblioteca de cenas**:
O conjunto de tipos de **Cena** animada (fluxo, tabela, linha do tempo, código destacado, comparação, tela gravada, slide) que nós desenhamos e de que todo vídeo é montado.
_Avoid_: templates, componentes
_Código_: `SceneLibrary`

**Mídia**:
A forma como um **Capítulo** chega ao dev, gerada do seu **Roteiro**: o vídeo animado e narrado ou a página interativa.
_Avoid_: formato, output
_Código_: `Medium`

**Identidade visual**:
Cores, fontes, logo e estilo de uma **Organização** que todas as **Mídias** usam, definidos pelo **Admin**.
_Avoid_: tema, brand kit, skin
_Código_: `BrandIdentity`

**Revisor**:
Um agente LLM que confere com rigor se cada afirmação de um **Roteiro** é verdadeira segundo as **Fontes**; não há revisão humana.
_Avoid_: juiz, validador
_Código_: `Reviewer`

**Time**:
Um grupo de pessoas da **Organização** dono de uma parte do sistema ou do domínio. É a forma como um **Capítulo** indica quem procurar; Capítulos nunca citam pessoas.
_Avoid_: squad, equipe
_Código_: `Team`
