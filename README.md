# Run Compass Live

Um complemento para o [Run Compass](https://github.com/1upRed/remnant2-tracker), de Red (1upRed), que acompanha o **Remnant 2** ao vivo por cima do jogo. Projeto pessoal, para Windows e Steam.

**Vai instalar com uma IA?** Abra esta pasta nela e peça: *"leia o AGENTS.md e instale"*.

## O que ele faz

- **Guia**: o próximo passo da run, os itens que faltam na área, escolhas sem volta e respostas de enigmas.
- **Rota**: a linha até o objetivo, no chão e no minimapa. Usa o caminho que o grupo já andou ou, se não houver, os pisos da área.
- **Mapa**: a área inteira, com andares, baús, saídas, inimigos e por onde vocês passaram.
- **Ficha do inimigo**: ponto fraco, fraquezas, resistências, vida e uma dica sobre quem você está encarando.
- **Radar**: inimigos próximos no minimapa. Elites, aberrações e chefes têm cores próprias.

## Instalar

Você precisa de:

- Windows e Remnant 2 pela Steam;
- [Node.js LTS](https://nodejs.org), 20.11 ou mais novo;
- cerca de 500 MB livres e internet.

1. Baixe este repositório (**Code → Download ZIP**) e extraia numa pasta sua, fora de `Program Files`.
2. Feche o jogo.
3. No terminal, dentro da pasta, rode:

   ```
   .\install.bat
   ```

   A pasta do jogo não é alterada, a não ser que você já tenha o UE4SS: aí o mod RunCompassLive também entra.
4. Confira se a lista do final não tem nenhum `[MISSING]`.
5. Dê dois cliques em `start.bat`, abra o jogo e deixe-o em **janela sem bordas**.

Para atualizar, extraia a versão nova por cima e rode `.\install.bat` de novo. Seu progresso fica em `app/progress.json` e é mantido.

## Teclas

| Tecla | O que faz |
|---|---|
| `Ctrl+Shift+K` | Mapa: ao seu redor → área inteira → fechado |
| `Ctrl+Shift+O` | Mostra ou esconde tudo |
| `Ctrl+Shift+M` | Modo mouse: rolar e arrastar o painel |

No mapa, a seta é você, o verde é por onde já passaram, o dourado é a rota, os quadrados azuis são saídas e os losangos são baús. Pisos acima de você ficam avermelhados e os de baixo, azulados.

## Problemas comuns

| Sintoma | O que fazer |
|---|---|
| Nada aparece sobre o jogo | Use janela sem bordas e aperte `Ctrl+Shift+O` |
| Aparece o painel, mas não a posição | Espere até 1 minuto dentro de uma área. Se continuar, feche o jogo e rode `.\install.bat --with-ue4ss`, que instala o [UE4SS 3.0.1](https://github.com/UE4SS-RE/RE-UE4SS/releases/tag/v3.0.1) oficial como segundo caminho |
| "Faltam os dados do mapa" | Rode `.\install.bat` de novo |
| O jogo não abre depois do UE4SS | Renomeie `dwmapi.dll` em `Remnant2\Binaries\Win64` para desligá-lo |
| Parou depois de uma atualização do jogo | Rode `.\install.bat` de novo. Se continuar, veja "Depois de um patch" no [AGENTS.md](AGENTS.md) |

Em `Jogos Salvos\Remnant2` ficam `RunCompassReader-check.txt` (o que o leitor encontrou na última partida), `RunCompassReader.log` (erros) e `RunCompassReader-sample.jsonl` (uma amostra dos dados). Mostre os três à IA se algo falhar: ela não precisa do jogo aberto.

## Limites

- **Só leitura**: o leitor não escreve na memória do jogo nem precisa de nada dentro dele. O UE4SS, se você usar, é carregado dentro do jogo; use por sua conta.
- A rota não sabe se uma porta está trancada. Um `~` antes da distância indica que ela cruza um vão não confirmado.
- Mapa, radar, ficha e rota pelos pisos foram testados com dados gravados e com um jogo simulado, montado a partir de um retrato da memória do jogo real, **ainda não numa partida ao vivo**. O resto já foi usado em jogo.
- Nomes e avisos aparecem em português; as explicações longas do guia, em inglês.

## Por que o app não está aqui dentro

O Run Compass é de Red, e a [licença dele](https://github.com/1upRed/remnant2-tracker/blob/v1.6.2/LICENSE) não permite reenviar o app, nem modificado. O instalador baixa a versão 1.6.2 direto do autor e aplica as nossas partes no seu computador. Créditos em [NOTICE.md](NOTICE.md).
