# Documentação do Motor Matemático e Heurísticas

Este documento descreve a arquitetura, o funcionamento interno, as técnicas de otimização e a análise de complexidade computacional do motor matemático de timetabling (`timetabling_api/core/`).

---

## 1. Visão Geral da Arquitetura

O motor adota uma abordagem **híbrida sequencial** composta por:

1. **Pré-validação e Indexação** ([validador.py](file:///c:/Users/Pedro/timetabling_V0.2/timetabling_api/core/validador.py))
2. **Exploração Global via Algoritmo Genético (AG)** ([genetico.py](file:///c:/Users/Pedro/timetabling_V0.2/timetabling_api/core/genetico.py))
3. **Refinamento Local via Simulated Annealing (SA)** ([simulated_annealing.py](file:///c:/Users/Pedro/timetabling_V0.2/timetabling_api/core/simulated_annealing.py))
4. **Avaliação Ortogonal de Restrições** ([avaliador.py](file:///c:/Users/Pedro/timetabling_V0.2/timetabling_api/core/avaliador.py))
5. **Orquestração e Montagem da Grade** ([motor.py](file:///c:/Users/Pedro/timetabling_V0.2/timetabling_api/core/motor.py))

A execução é **estática e iniciada do zero** a cada solicitação (`gerar_horario`), sem reaproveitar estado parcial de gerações anteriores. A decisão de **quem leciona o quê para quem** é sempre humana (definida nas alocações); o motor decide exclusivamente **quando** (em qual slot) cada aula ocorre.

### Fluxo de Execução

```
InstanciaTimetabling
        │
        ▼
[1] construir_contexto (validar_instancia + indexação)
        │  └── Erro de domínio → InviabilidadeErro
        ▼
[2] executar_algoritmo_genetico (exploração global)
        │
        ├── custo_total == 0 → pula o SA (solução ótima encontrada)
        ▼
[3] executar_simulated_annealing (refinamento local, se custo_total > 0)
        │
        ▼
[4] _montar_grade → ResultadoOtimizacao
```

---

## 2. Modelagem e Pré-validação (`dominio.py` e `validador.py`)

### 2.1. Representação do Problema

Cada `Alocacao` informada pelo coordenador possui uma `carga_horaria` semanal. Em `construir_contexto`, cada alocação é expandida em `carga_horaria` unidades indivisíveis chamadas `Aula`.

- Sejam $N$ o total de aulas individuais, $S$ o total de slots cadastrados, $P$ o número de professores, $T$ o número de turmas e $A$ o número de alocações.
- Para cada aula $i \in \{0, \dots, N-1\}$, pré-calcula-se o conjunto de slots permitidos `slots_permitidos` (e sua versão em `frozenset` para consulta em $O(1)$): os slots em que o professor da aula declarou disponibilidade **e** que pertencem ao mesmo `Turno` da turma.
- Os slots são agrupados em blocos `(DiaSemana, Turno)` ordenados por `inicio_minutos`, gerando o índice `ordem_slot_no_bloco` usado no cálculo de janelas vagas.

### 2.2. Validação Prévia de Viabilidade (`validar_instancia`)

Antes de iniciar qualquer heurística, o validador verifica condições necessárias de factibilidade e lança `InviabilidadeErro` em linguagem de domínio caso alguma falhe:

1. Existência de slots e de alocações cadastradas.
2. Ausência de sobreposição temporal entre slots no mesmo dia (`_validar_sobreposicao_slots`).
3. Validade referencial (professor, disciplina e turma existem; `carga_horaria > 0`).
4. Existência de ao menos um slot disponível do professor no turno da turma para cada alocação.
5. Carga horária total do professor $\le$ quantidade de slots válidos em sua disponibilidade.
6. Carga horária do professor por turno $\le$ quantidade de slots disponíveis do professor naquele turno.
7. Carga horária total da turma $\le$ quantidade de slots cadastrados para o turno da turma.

---

## 3. Função Objetivo e Avaliação (`avaliador.py`)

A função `avaliar_solucao` avalia um **cromossomo** (sequência de inteiros de comprimento $N$, onde `cromossomo[i]` é o índice do `Slot` atribuído à aula $i$) de forma ortogonal em relação às heurísticas.

### 3.1. Restrições Avaliadas

- **Restrições Fortes (Hard Constraints):**
  - `conflitos_professor`: ocorrências extras de um mesmo professor alocado no mesmo slot.
  - `conflitos_turma`: ocorrências extras de uma mesma turma alocada no mesmo slot.
  - `fora_disponibilidade`: aulas posicionadas fora de `slots_permitidos_set[i]`.
- **Restrições Fracas (Soft Constraints):**
  - `janelas_professor`: quantidade de horários vagos entre a primeira e a última aula de um professor dentro de um mesmo bloco `(DiaSemana, Turno)`.
  - `janelas_turma`: quantidade de horários vagos entre a primeira e a última aula de uma turma dentro de um mesmo bloco `(DiaSemana, Turno)`.

O cálculo de janelas (`_contar_janelas`) em um bloco com posições ocupadas ordenadas únicas $p_1 < p_2 < \dots < p_k$ (para $k \ge 2$) é dado por:

$$\text{janelas} = (p_k - p_1 + 1) - k$$

### 3.2. Função de Custo Único

Os pesos padrão definidos em `PesosAvaliacao` são:
- `restricao_forte = 10_000.0`
- `janela_professor = 10.0`
- `janela_turma = 10.0`

$$\text{custo\_total} = 10000 \cdot (\text{conflitos\_professor} + \text{conflitos\_turma} + \text{fora\_disponibilidade}) + 10 \cdot \text{janelas\_professor} + 10 \cdot \text{janelas\_turma}$$

A penalidade de $10\,000$ garante dominância lexicográfica das restrições fortes sobre as fracas: qualquer solução sem violações fortes (`valida == True`) terá custo estritamente menor que qualquer solução com ao menos uma violação forte.

A função auxiliar `identificar_aulas_em_conflito` percorre o cromossomo em $O(N)$ e retorna os índices das aulas envolvidas em conflitos de professor, turma ou indisponibilidade, sendo usada por ambas as heurísticas para direcionar perturbações.

---

## 4. Algoritmo Genético (`genetico.py`)

Responsável pela **exploração global** do espaço de busca, mantendo diversidade populacional e evitando convergência prematura para ótimos locais.

### 4.1. Parâmetros Padrão (`ConfiguracaoAG`)

| Parâmetro | Valor padrão | Papel |
|---|---|---|
| `tamanho_populacao` | `40` | Quantidade de indivíduos por geração |
| `geracoes` | `60` | Limite máximo de gerações |
| `taxa_crossover` | `0.85` | Probabilidade de recombinação entre dois pais |
| `taxa_mutacao` | `0.25` | Probabilidade de mutação por filho gerado |
| `tamanho_torneio` | `3` | Quantidade de candidatos na seleção por torneio |
| `elitismo` | `3` | Melhores indivíduos preservados intactos na próxima geração |
| `fracao_inicializacao_gulosa` | `0.7` | Fração da população inicial gerada de forma gulosa aleatorizada |

### 4.2. Operadores Utilizados

1. **Inicialização Híbrida (`_inicializar_populacao`):**
   - **70% Gulosa Aleatorizada (`_criar_individuo_guloso`):** embaralha a ordem das $N$ aulas e aloca cada uma em um slot permitido que não gere conflito imediato com professor ou turma já ocupados (fazendo fallback para um slot permitido aleatório caso não haja livre).
   - **30% Aleatória (`_criar_individuo_aleatorio`):** escolhe uniformemente um slot de `slots_permitidos` para cada aula, garantindo diversidade inicial.
2. **Elitismo:** os `3` indivíduos de menor `custo_total` são copiados diretamente para a geração seguinte.
3. **Seleção por Torneio (`_selecao_torneio`):** sorteia `3` indivíduos aleatórios e seleciona o de menor custo.
4. **Crossover Uniforme (`_crossover_uniforme`):** combina dois pais gene a gene; cada posição tem probabilidade $0{,}5$ de ir para o primeiro filho e $0{,}5$ para o segundo.
5. **Mutação Guiada por Conflitos (`_mutar_individuo`):**
   - Se houver aulas em conflito (`identificar_aulas_em_conflito`), escolhe uma delas com **80% de probabilidade**; nos demais casos, escolhe uma aula aleatória.
   - Substitui o slot da aula escolhida por outro slot distinto dentro de `slots_permitidos`.
6. **Critério de Parada:** encerra ao atingir `geracoes` ou antecipadamente se `melhor_metrica.custo_total == 0`.

---

## 5. Simulated Annealing (`simulated_annealing.py`)

Responsável pelo **refinamento local** a partir do melhor cromossomo entregue pelo Algoritmo Genético (executado apenas quando `metrica_ag.custo_total > 0`).

### 5.1. Parâmetros Padrão (`ConfiguracaoSA`)

| Parâmetro | Valor padrão | Papel |
|---|---|---|
| `temperatura_inicial` | `400.0` | Temperatura inicial $T_0$ |
| `temperatura_final` | `0.5` | Temperatura de parada $T_f$ |
| `taxa_resfriamento` | `0.985` | Fator geométrico $\alpha$ por degrau ($T \leftarrow \alpha \cdot T$) |
| `iteracoes_por_temperatura` | `12` | Movimentos avaliados em cada nível de temperatura |
| `probabilidade_troca` | `0.35` | Probabilidade de propor troca entre duas aulas em vez de mover uma |

### 5.2. Estrutura de Vizinhança e Critério de Aceitação

1. **Geração de Vizinho (`_gerar_vizinho`):**
   - **Movimento de Troca (`"troca"`, 35%):** realiza até 5 tentativas de selecionar duas aulas distintas $a$ e $b$ (com 70% de chance de $a$ vir de `identificar_aulas_em_conflito` quando há violações fortes) cujos slots atuais sejam mutuamente permitidos nos conjuntos de disponibilidade um do outro, trocando-os.
   - **Movimento Simples (`"mover"`, 65% ou fallback):** seleciona uma aula (também com 70% de viés para aulas em conflito quando há violações fortes) e altera seu slot para outro valor em `slots_permitidos`.
2. **Critério de Metropolis:**
   - Calcula $\Delta = \text{custo\_vizinho} - \text{custo\_atual}$.
   - Aceita o movimento se $\Delta \le 0$ (melhora ou empata) **ou** com probabilidade:
     $$P(\text{aceitar}) = e^{-\Delta / T}$$
   - Caso rejeitado, reverte o movimento em $O(1)$ (`_reverter_movimento`).
3. **Resfriamento Geométrico:** ao fim de cada bloco de `12` iterações, reduz a temperatura por $T \leftarrow T \times 0{,}985$, encerrando quando $T \le T_f$ ou `melhor_metrica.custo_total == 0`.

---

## 6. Análise de Complexidade Computacional

Considere as variáveis de entrada:
- $N$: número total de aulas individuais ($\sum \text{carga\_horaria}$)
- $S$: número total de slots cadastrados
- $S_{\text{bloco}}$: número máximo de slots em um mesmo bloco `(DiaSemana, Turno)` (tipicamente $4$ a $6$)
- $A$: número de alocações manuais; $P$: professores; $T$: turmas; $D$: disciplinas

E os parâmetros das heurísticas:
- $P_{\text{pop}} = 40$, $G = 60$, $E = 3$, $k_{\text{torneio}} = 3$
- Degraus de temperatura do SA:
  $$M_T = \left\lceil \frac{\ln(T_f / T_0)}{\ln(\alpha)} \right\rceil = \left\lceil \frac{\ln(0{,}5 / 400)}{\ln(0{,}985)} \right\rceil = 443 \text{ degraus}$$
- Total máximo de iterações internas do SA: $M_T \times I_{\text{temp}} = 443 \times 12 = 5\,316$.

### 6.1. Complexidade por Módulo

| Componente | Complexidade de Tempo | Complexidade de Espaço | Observações |
|---|---|---|---|
| `validar_instancia` | $O(P + D + T + A \cdot S + S \log S)$ | $O(P + D + T + S)$ | Ordena slots por dia e valida disponibilidade por alocação |
| `construir_contexto` | $O(A \cdot S \log S + N)$ | $O(N + A \cdot S + S)$ | Ordena slots permitidos por alocação; aulas compartilham referências |
| `avaliar_solucao` | $O(N \log S_{\text{bloco}})$ | $O(N)$ | Varredura linear + ordenação local de posições por bloco |
| `identificar_aulas_em_conflito` | $O(N)$ | $O(N)$ | Agrupamento por `(professor, slot)` e `(turma, slot)` via hash |
| `_inicializar_populacao` (AG) | $O(P_{\text{pop}} \cdot N \cdot S)$ | $O(P_{\text{pop}} \cdot N)$ | Pior caso quando $70\%$ usa construção gulosa varrendo `slots_permitidos` |
| Loop evolutivo (AG) | $O(G \cdot (P_{\text{pop}} \log P_{\text{pop}} + P_{\text{pop}} \cdot (N \log S_{\text{bloco}} + S)))$ | $O(P_{\text{pop}} \cdot N)$ | Até $40 \times 60 = 2\,400$ avaliações |
| `executar_simulated_annealing` | $O(M_T \cdot I_{\text{temp}} \cdot (N \log S_{\text{bloco}} + S))$ | $O(N)$ | Até $5\,316$ avaliações completas no pior caso |
| `_montar_grade` | $O(N \log N)$ | $O(N)$ | Conversão e ordenação final da grade |

### 6.2. Complexidade Global do Motor (`gerar_horario`)

**Tempo no pior caso:**

$$O\Big(A \cdot S \log S + P_{\text{pop}} \cdot N \cdot S + (G \cdot P_{\text{pop}} + M_T \cdot I_{\text{temp}}) \cdot (N \log S_{\text{bloco}} + S) + N \log N\Big)$$

Considerando os hiperparâmetros padrão constantes ($P_{\text{pop}}=40$, $G=60$, $M_T=443$, $I_{\text{temp}}=12$) e $S_{\text{bloco}}$ limitado pelo número de aulas de um turno ($O(1)$ na prática escolar), a complexidade assintótica em função do tamanho da instância simplifica-se para:

- **Tempo:** $O\big(N \cdot S + A \cdot S \log S + N \log N\big)$ (com fator constante de até $2\,440$ avaliações no AG e $5\,316$ no SA).
- **Espaço:** $O\big(P_{\text{pop}} \cdot N + A \cdot S + S\big)$.

### 6.3. Aspectos Práticos de Desempenho

- **Reavaliação completa vs. incremental:** tanto o AG quanto o SA chamam `avaliar_solucao` sobre todo o cromossomo em cada avaliação, em vez de calcular apenas o delta local do movimento. Na escala de referência do sistema (cerca de 50 professores e 11 a 14 turmas por turno), o custo $O(N \log S_{\text{bloco}})$ permanece baixo e mantém o código simples e ortogonal; porém, em instâncias muito grandes ($N \gg 10^3$), a avaliação incremental seria o principal ponto de ganho de performance.
- **Corte antecipado:** se o AG zerar `custo_total` (sem violações fortes nem janelas), ele interrompe as gerações restantes e o SA não é executado. Da mesma forma, o SA encerra imediatamente se atingir `custo_total == 0`.
- **Determinismo:** a passagem de `semente` em `ConfiguracaoMotor` inicializa um `random.Random(semente)` isolado, garantindo execuções reprodutíveis.

---

## 7. Integração com o Backend (`timetabling_api/services.py`)

O backend encapsula o motor em transações ACID (`@transaction.atomic`) por meio de `executar_geracao_horario` e `executar_geracao_via_api`:

- Converte os modelos ORM (`Slot`, `Professor`, `Disciplina`, `Turma`, `Alocacao`, `Disponibilidade`) em `InstanciaTimetabling`.
- Executa `gerar_horario(instancia, ConfiguracaoMotor(semente=semente))` com `algoritmo="AG_SA_HIBRIDO"`.
- Se `InviabilidadeErro` for lançada na pré-validação, registra `ExecucaoGeracao` com status de falha e `DiagnosticoInviabilidade`.
- Se o motor terminar com `not resultado.metricas.valida` (`violacoes_fortes > 0`), registra falha do tipo `CONFLITO` e persiste as métricas detalhadas em `execucao.parametros["metricas"]` para exibição no painel.
- Se válida (`violacoes_fortes == 0`), persiste todas as `AulaAgendada` em lote (`bulk_create`) e conclui a execução com `violacoes_fracas` e a grade serializada.
