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
   .\install.bat --with-ue4ss
   ```

   `--with-ue4ss` baixa o [UE4SS 3.0.1](https://github.com/UE4SS-RE/RE-UE4SS/releases/tag/v3.0.1) oficial e o coloca no jogo, só se ele ainda não estiver lá. Sem o UE4SS nada ao vivo funciona.
4. Confira se a lista do final está toda com `[ok]`.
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
| Aparece o painel, mas não a posição | Rode `.\install.bat --check`. Veja se `UE4SS.log` foi criado ao abrir o jogo, em `Remnant2\Binaries\Win64` |
| "Faltam os dados do mapa" | Rode `.\install.bat` de novo |
| O jogo não abre depois do UE4SS | Renomeie `dwmapi.dll` em `Remnant2\Binaries\Win64` para desligá-lo |
| Parou depois de uma atualização do jogo | Rode `.\install.bat` de novo. Se continuar, veja "Depois de um patch" no [AGENTS.md](AGENTS.md) |

O erro mais recente do leitor fica em `Jogos Salvos\Remnant2\RunCompassReader.log`.

## Limites

- **Só leitura**: o leitor não escreve na memória do jogo. O UE4SS, porém, é carregado dentro dele; use por sua conta.
- A rota não sabe se uma porta está trancada. Um `~` antes da distância indica que ela cruza um vão não confirmado.
- Mapa, radar, ficha e rota pelos pisos foram testados com dados gravados e simulados, **ainda não numa partida ao vivo**. O resto já foi usado em jogo.
- Nomes e avisos aparecem em português; as explicações longas do guia, em inglês.

## Por que o app não está aqui dentro

O Run Compass é de Red, e a [licença dele](https://github.com/1upRed/remnant2-tracker/blob/v1.6.2/LICENSE) não permite reenviar o app, nem modificado. O instalador baixa a versão 1.6.2 direto do autor e aplica as nossas partes no seu computador. Créditos em [NOTICE.md](NOTICE.md).
