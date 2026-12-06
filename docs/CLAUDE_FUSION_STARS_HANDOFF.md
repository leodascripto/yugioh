# Claude Code — implementação de Fusion + Guardian Stars

## Contexto

O projeto agora possui uma base própria de Forbidden Memories Free Duel. Leia primeiro:

- `docs/FORBIDDEN_MEMORIES_BASELINE.md`
- `src/duel/forbidden-memories/duelist-decks.ts`
- `src/duel/forbidden-memories/deck-generator.ts`
- `src/duel/forbidden-memories/session.ts`
- `src/duel/forbidden-memories/session.test.ts`

A arena 3D e a interface já estão ligadas ao novo modo. O motor antigo de Yu-Gi-Oh! tradicional não deve ser usado para derivar regras deste jogo.

## Escopo obrigatório

Implementar apenas:

1. Guardian Stars: seleção de estrela ao colocar um monstro, relação de vantagem entre estrelas, bônus de combate de +500 ATK/DEF e persistência no estado da carta. As relações estão listadas na fonte de regras abaixo.
2. Fusion: resolver combinações válidas, consumir os materiais corretos, colocar a carta resultante na zona apropriada, registrar a ação e preservar regras de falha/ordem que estejam comprovadas. O fluxo deve permitir combinar cartas da mão em sequência e jogar uma carta sobre uma zona ocupada, conforme a regra de FM.
3. Testes unitários para combinações comuns, combinações inválidas, ordem dos materiais, cartas não-monstro e vantagens/empates/desvantagens entre Guardian Stars.
4. Integração mínima com `playCardFromHand` / `declareAttack` ou novas funções públicas do mesmo módulo, mantendo a separação entre regra e UI.

## Fontes de dados

Comece auditando estes repositórios/datasets e suas licenças antes de importar qualquer arquivo:

- https://github.com/sg4e/YGOFM-gamedata
- https://github.com/wallasace/yugioh-fm-fusion
- https://github.com/krystalgamer/memories-decomp

Não assuma que a licença do código autoriza redistribuir arte, imagens, música ou outros assets proprietários. O dataset pode ter uma licença diferente do conteúdo audiovisual.

Para confirmação de regras e tabelas, consulte também:

- https://fmcastellmods.com/pt/guia/fusoes/
- https://fmcastellmods.com/pt/guia/guardian-stars/
- Regras de duelo, sequência de fusão e relações entre Guardian Stars: https://yugipedia.com/wiki/Yu-Gi-Oh!_Forbidden_Memories

Se um endereço acima tiver sido alterado, localize a página equivalente no próprio domínio, não invente dados.

## Interfaces esperadas

- Estender `CardInstance` ou introduzir um tipo FM específico para armazenar `guardianStar` sem contaminar o jogo tradicional.
- Criar uma função pura `resolveFusion(...)` ou equivalente que receba os materiais e retorne a carta resultante + os materiais consumidos, ou um resultado explícito de falha.
- Criar funções puras `getGuardianStarAdvantage(...)` e `getGuardianStarBonus(...)`.
- O motor deve continuar independente de React e Three.js.
- A UI só deve chamar os métodos públicos do motor; não duplicar lógica de regras em componentes.

## Restrições

- Não adicionar fases, tributos, correntes ou outras regras de Yu-Gi-Oh! moderno.
- Não refatorar `Playmat.tsx`, `DuelRuleEngine` nem o motor antigo, salvo se for estritamente necessário para evitar quebra e com justificativa objetiva.
- Não redesenhar `DuelArena3D`.
- Não inventar regras ou combinações. Quando houver conflito entre fontes, registrar o ponto como pendente em vez de escolher arbitrariamente.
- Preservar Teana, Jono e Seto e os pools atuais.
- Alterar apenas arquivos necessários; sem refactors cosméticos.

## Critérios de aceite

- `npm test` passa.
- `npm run build` passa.
- Testes cobrem vantagem, desvantagem e empate de Guardian Stars.
- Testes de fusão cobrem entradas ordenadas e invertidas, resultado correto, não-resultado e materiais descartados/retidos de acordo com regra comprovada.
- A UI do Free Duel permite escolher zonas ocupadas para iniciar uma fusão, sem alterar o modo tradicional de duelo.
- Nenhuma regra do Yu-Gi-Oh! tradicional é chamada pelo modo Forbidden Memories.
- Entregar relatório com arquivos alterados, fontes dos dados e testes executados.
