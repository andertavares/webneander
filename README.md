# webneander
Versão web do processador fictício Neander

## Simulador NEANDER 2024

O projeto inclui o [Simulador NEANDER 2024](simulador_johann.html), uma interface web para executar e acompanhar programas no processador fictício Neander. É possível visualizar e editar a memória, consultar os registradores AC, PC e RI e as flags N e Z, executar instruções passo a passo ou rodar/parar o programa, definir um breakpoint e alternar entre as exibições decimal e hexadecimal. A memória pode ser importada e exportada, inclusive no formato `.mem`.

Créditos ao prof. Marcelo Johann.

## Corretor automático

`node corretor.js <arquivo.mem> [problema]` executa o `.mem` do aluno na engine do simulador (`neander.js`) e confere apenas os valores finais das variáveis do enunciado (problema padrão `chars-1`: `char a = 10; char b = -1; char c = a - b; char d = a & b;`). Os endereços das variáveis não são fixos: o corretor procura, entre as posições acessadas pelo programa, uma atribuição de endereços distintos cujo valor final confira. Saída em JSON com o mapeamento encontrado; código de saída 0 se correto, 1 se incorreto. Aceita `.mem` binário (Download .mem) ou texto.

Se o primeiro argumento for um diretório, o corretor corrige todos os `.mem` dele (um por aluno, nome do aluno = nome do arquivo) e grava `notas.csv` (ou o arquivo dado em `-o`) com as colunas `aluno,acertos,total,nota,comentario`. A nota (0 a 10) é proporcional ao número de variáveis com valor final correto, e o comentário destaca as variáveis erradas com o valor esperado e o mapeamento parcial variável→endereço. Se o arquivo for inválido ou a execução não terminar, o mapeamento será indicado como indisponível. Exemplo: `node corretor.js envios/ chars-1 -o notas.csv`.

## Guia rápido do NEANDER

O NEANDER é um processador didático de arquitetura simples. Consulte também a [página de referência do NEANDER](https://www.inf.ufrgs.br/arq/wiki/doku.php?id=neander).

### Principais características

- Largura de dados e de endereços de 8 bits
- Dados representados em complemento de dois
- Modo de endereçamento direto
- Um registrador acumulador (AC) de 8 bits
- Um apontador de programa (PC) de 8 bits
- Um registrador de estado com dois códigos de condição: negativo (N) e zero (Z)

### Organização da memória

A memória é unificada: programa e dados ocupam o mesmo espaço de 256 posições de 1 byte, endereçadas de 0 a 255. Como convenção, o programa começa no endereço 0 e suas instruções são armazenadas em sequência nos endereços 0–127; dados, variáveis e constantes ficam nos endereços 128–255. Instruções de 2 bytes ocupam duas posições consecutivas.

### Registradores e flags

- **AC (acumulador, 8 bits):** registrador central de dados. É o operando implícito das operações aritméticas e lógicas e recebe seus resultados.
- **PC (contador de programa, 8 bits):** aponta para a próxima instrução; começa em 0 e avança durante a execução. Instruções de desvio carregam nele o endereço de destino.
- **N (negativo, 1 bit):** vale 1 quando o resultado é negativo (bit 7 igual a 1).
- **Z (zero, 1 bit):** vale 1 quando o resultado é zero.

As instruções `LDA`, `ADD`, `NOT`, `AND` e `OR` atualizam N e Z de acordo com o resultado no AC. `STA`, desvios, `NOP` e `HLT` não alteram essas flags.

### Representação em complemento de dois

Com 8 bits, o complemento de dois representa valores de −128 a +127. O bit 7 indica o sinal: 0 para valores não negativos e 1 para negativos. Para obter a representação de um número negativo, invertem-se os bits do valor positivo correspondente e soma-se 1; por exemplo, `11111111` representa −1 e `10000000` representa −128. Como não há instrução de subtração, pode-se calcular `−b` como `NOT b` seguido da soma de 1.

### Conjunto de instruções

| Código | Instrução | Operação | Efeito |
| --- | --- | --- | --- |
| `0000` | NOP | Nenhuma operação | Nenhum |
| `0001` | STA end | Armazena o acumulador no endereço `end` da memória | `MEM[end] ← AC` |
| `0010` | LDA end | Carrega o acumulador com o conteúdo do endereço `end` da memória | `AC ← MEM[end]`; atualiza N e Z |
| `0011` | ADD end | Soma o conteúdo do endereço `end` da memória ao acumulador | `AC += MEM[end]`; atualiza N e Z |
| `0100` | OR end | Efetua a operação lógica OU entre o conteúdo do endereço `end` da memória e o acumulador | `AC ← MEM[end] OR AC`; atualiza N e Z |
| `0101` | AND end | Efetua a operação lógica E entre o conteúdo do endereço `end` da memória e o acumulador | `AC ← MEM[end] AND AC`; atualiza N e Z |
| `0110` | NOT | Inverte todos os bits do acumulador | `AC ← NOT AC`; atualiza N e Z |
| `1000` | JMP end | Desvio incondicional para o endereço `end` da memória | `PC ← end` |
| `1001` | JN end | Desvio para o endereço `end` da memória se `N = 1` | Se `N == 1`, `PC ← end` |
| `1010` | JZ end | Desvio para o endereço `end` da memória se `Z = 1` | Se `Z == 1`, `PC ← end` |
| `1111` | HLT | Para o ciclo de busca-decodificação-execução | Interrompe a execução |

### Referência bibliográfica

WEBER, R. F. *Fundamentos de arquitetura de computadores*. 4. ed. Porto Alegre: Bookman, 2012. 424 p. (Série Livros Didáticos Informática UFRGS, v. 8).
