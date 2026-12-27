# Run Compass Live

Um guia ao vivo por cima do **Remnant 2**: para onde ir, o mapa da área e como vencer quem está na sua frente. Projeto pessoal, para Windows e Steam.

**Vai instalar com uma IA?** Abra esta pasta nela e peça: *"leia o AGENTS.md e instale"*.

## O que ele faz

- **Um passo por vez.** O painel diz o que fazer agora e o que vem depois. Tudo sai do mundo que o seu jogo sorteou, então vale para qualquer campanha.
- **Seta.** Mostra a direção, a distância e o tempo por um caminho que contorna paredes e desníveis. Em N'Erud, também pelos planadores e correntes de ar. Ao chegar, a seta vira um visto.
- **O que há na área.** Anéis, amuletos, livros e simulacros que o jogo colocou ali e que você ainda não pegou, com o nome no idioma do jogo.
- **O que cada chefe dá.** Quando o jeito de vencer muda a recompensa, as opções aparecem antes da luta. O que você já tem sai da lista.
- **No Setor 13,** o que dá para mandar fazer com os materiais que você carrega, com quem, e quantos Cristais de Lumenita faltam.
- **Mapa** com você, o caminho, saídas, baús e por onde você já passou.
- **Inimigos** no minimapa e uma ficha dos fortes: vida, ponto fraco e contra o que são fracos.
- **Discreto em luta.** O guia fica transparente enquanto alguém ataca você.

Ele só lê a memória do jogo. Não escreve nela e não coloca nada na pasta do jogo.

## Instalar

1. Instale o [Node.js](https://nodejs.org) LTS (20.11 ou mais novo).
2. Rode `install.bat`. Ele baixa o que o app usa e monta o mapa a partir dos arquivos do seu jogo.
3. Rode `start.bat` e abra o jogo no modo **janela sem bordas**.

Depois de uma atualização do jogo, rode `install.bat` de novo.

## Sua build

Na janela do programa, aba **Build**: cole o link da build (testado com o remnant2toolkit.com) e pronto. Também vale uma lista do Discord ou escrita por você, em português ou inglês. Se o site não deixar o programa ler a página, ele avisa: aí copie a página com `Ctrl+A` e `Ctrl+C` e cole.

- O que você já tem, o que falta e o que ainda precisa subir de nível, com a sua bolsa e os seus pontos.
- O que fazer primeiro: pontos para gastar, itens que estão neste mundo e em que área, o que mandar fabricar e melhorar, com quem e com quais materiais.
- De onde vem cada item que falta.
- Com o jogo aberto, um **!** verde em losango marca o que é da build: no painel, nas recompensas, nos passos e nas saídas do mapa.
- Passe o mouse em um item para ver o que ele é, os números e onde conseguir; clique para fixar.
- **Itens** tem o catálogo inteiro, com busca e o que falta. **Setor 13** diz com quem falar, o que comprar ou melhorar e quanto custa. Nas telas do próprio jogo, o "!" marca a resposta certa da conversa e a estrela dourada, o que é da sua build.
- Se o prisma tem aprimoramentos disponíveis, o programa diz se a build usa aquele prisma e quais bônus escolher.

As metas podem ser mudadas, e itens tirados ou adicionados à mão. A build fica salva.

## Se o jogo fechar sozinho

Rode `install.bat --check` e veja a parte "Inside the game" e os crashes listados. Nada é enviado.

A versão 1 usava o UE4SS, que roda dentro do jogo. A atual não precisa dele. Com o jogo fechado, `install.bat --no-ue4ss` desliga o UE4SS **e todos os mods que dependem dele**; para religar, renomeie `dwmapi.dll.off` para `dwmapi.dll` em `Remnant2\Binaries\Win64`.

## Teclas

| Tecla | Faz |
|---|---|
| **F5** | Abrir a janela do programa por cima do jogo (build, itens, Setor 13, opções); F5 ou Esc volta ao jogo |
| **F6** | Usar o mouse no painel: pular ou escolher um passo, arrastar painel e seta, abrir as opções |
| **F7** | Mapa: ao redor, área inteira, fechado |
| **F8** | Mostrar ou esconder tudo |

Só valem com o jogo na frente e podem ser trocadas nas opções. `Ctrl+Shift+M`, `K` e `O` fazem o mesmo. Um clique fora do painel, ou `Esc`, volta ao jogo.

## Opções

Painel com um passo ou com tudo, tamanho, fundo, seta, baús, inimigos no minimapa, ficha do inimigo, discrição em luta e teclas. O efeito é imediato e fica salvo.

## O que ainda não foi visto em uma partida

Os testes usam um processo falso, montado com as classes reais do jogo, e um mundo salvo de verdade. O painel, a seta e o mapa novos ainda não foram vistos com o jogo aberto. Veja a lista no `AGENTS.md`.

Créditos em [NOTICE.md](NOTICE.md).
