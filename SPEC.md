## Especificação do sistema timetablingv0.2

### Contexto geral

Sistema de geração de horários escolares (Timetabling) baseado em heurísticas (Simulated Annealing + Algoritmo Genético), desenvolvido como aplicação web com três níveis de acesso:

- **Admin:** acesso integral de gestão de usuários, responsável por cadastrar coordenadores e professores (usuário único no sistema).
- **Coordenador:** responsável por criar, editar e remover slots de horário, estrutura acadêmica (cursos, turmas, disciplinas e professores), alocações de aulas, além de acionar a geração, revisar e exportar o horário final.
- **Professor:** responsável por declarar e manter sua própria disponibilidade de horários dentro dos slots cadastrados e consultar sua grade horária final.

---

### Objetivo do sistema e funcionamento geral

O sistema tem como objetivo determinar automaticamente **em qual slot de horário cada aula acontece**, a partir de dois insumos fornecidos por seres humanos:

1. As **alocações** já definidas manualmente pelo coordenador — professor, disciplina, turma e carga horária semanal.
2. A **disponibilidade** declarada por cada professor.

A decisão de **quem leciona o quê para quem** é humana e anterior ao sistema. O sistema decide exclusivamente **quando** cada aula ocorre, produzindo uma grade sem conflito de horário para nenhum professor e sem violação das restrições fortes definidas neste documento.

Trata-se de uma aplicação **web**, com três níveis de acesso (Admin, Coordenador e Professor), **execução estática** (executa do zero a cada geração, sem reaproveitar estado parcial de execuções anteriores) e **resultado exportável em planilha**.

#### Delimitação de escopo

Não fazem parte do escopo obrigatório:

- Alocação automática de salas (as salas são fixas e conhecidas fora do sistema).
- Checagem de qualificação ou habilitação do professor (decisão humana anterior).
- Substituições de última hora ou reprocessamento em tempo real.
- Junção de turmas em um mesmo horário (ex.: disciplina compartilhada entre turmas).
- Integração com sistemas externos, incluindo o sistema legado da instituição (RP), descartado como fonte de dados e admitido apenas como inspiração de interface.

> *Nota:* Extensões de escopo (ex.: alocação de sala, múltiplos professores por aula) são admitidas apenas se documentadas como decisão da equipe, e não como requisito do cliente. Itens marcados como opcionais ou facultativos não integram o escopo obrigatório acordado.

---

### Requisitos do sistema

#### Requisitos Funcionais (RF)

**1. Controle de acesso, autenticação e papéis**
O sistema deve controlar o acesso dos usuários por meio de autenticação e de papéis com permissões distintas.
- **1.1** O sistema deve possuir três papéis de usuário: Admin, Coordenador e Professor.
- **1.2** O sistema deve possuir um único usuário Admin.
- **1.3** O sistema deve permitir que o Admin cadastre coordenadores.
- **1.4** O sistema deve permitir que o Admin cadastre professores.
- **1.5** O sistema deve autenticar o usuário por login e senha.
- **1.6** O sistema deve oferecer recuperação de senha em caso de esquecimento.
- **1.7** O sistema deve restringir as funcionalidades disponíveis conforme o papel do usuário autenticado.

**2. Gestão de slots de horário**
O sistema deve permitir que o coordenador crie, altere e exclua os slots de horário.
- **2.1** O sistema deve permitir definir quais dias da semana estão ativos.
- **2.2** O sistema deve permitir definir o horário de início de cada slot.
- **2.3** O sistema deve permitir definir a duração de cada slot (ex.: 50 minutos).
- **2.4** O sistema deve impedir a sobreposição entre slots: um slot só pode iniciar quando o anterior tiver terminado, ou depois, caso haja intervalo.
- **2.5** O sistema deve tratar os slots cadastrados como o universo de horários possíveis para todas as demais operações (disponibilidade, alocação e geração).

**3. Gestão da estrutura acadêmica**
O sistema deve permitir que o coordenador crie, altere e exclua a estrutura acadêmica (cursos, turmas, disciplinas e professores).
- **3.1** O sistema deve permitir cadastrar cursos com nome e nível de ensino.
- **3.2** O sistema deve permitir cadastrar turmas com série, curso, quantidade de alunos, período letivo e turno (manhã, tarde ou noite).
- **3.3** O sistema deve permitir cadastrar disciplinas identificadas por nome.
- **3.4** O sistema deve permitir cadastrar professores com nome e login.
- **3.5** O sistema deve relacionar um curso a várias turmas (`1:N`).
- **3.6** O sistema deve relacionar disciplinas e professores em `N:N` — uma disciplina pode ter vários professores aptos e um professor pode lecionar várias disciplinas.
- **3.7** O sistema deve associar as disciplinas às turmas por meio do curso.
- **3.8** O sistema deve armazenar a carga horária na junção entre Curso/Turma e Disciplina, e não no registro da Disciplina, de modo que a mesma disciplina seja reaproveitada em contextos diferentes sem duplicação de registros.

**4. Declaração de disponibilidade dos professores**
O sistema deve permitir que o professor declare e mantenha sua disponibilidade.
- **4.1** O sistema deve permitir que o professor declare disponibilidade apenas dentro dos slots já cadastrados pelo coordenador.
- **4.2** O sistema deve registrar em quais dias e horários o professor está disponível.
- **4.3** O sistema deve registrar a quantidade de tempos disponíveis do professor.
- **4.4** O sistema deve permitir que o professor altere sua disponibilidade antes da geração do horário.
- **4.5** O sistema não deve permitir que o professor escolha disciplina ou turma.

**5. Gestão de alocações (demanda de aulas)**
O sistema deve permitir que o coordenador crie, altere e exclua alocações de professor, disciplina e turma.
- **5.1** O sistema deve permitir que o coordenador defina a carga horária da alocação, em número de aulas por semana.
- **5.2** O sistema deve tratar a alocação como entrada do processo, definida manualmente pelo coordenador, e nunca como resultado calculado.
- **5.3** O sistema deve bloquear ou emitir aviso quando o coordenador tentar alocar mais tempos do que a disponibilidade declarada pelo professor comporta.
- **5.4** O sistema deve permitir a revisão das alocações antes da execução da geração.

**6. Geração automática do horário**
O sistema deve gerar automaticamente o horário, atribuindo um slot a cada alocação.
- **6.1** O sistema deve determinar, para cada alocação, em qual slot a aula ocorrerá.
- **6.2** O sistema deve considerar válida apenas a solução que não viole nenhuma restrição forte (requisitos 8 a 10).
- **6.3** O sistema deve buscar minimizar a quantidade de restrições fracas violadas (requisitos 11 a 13), sem que a violação dessas invalide a solução.
- **6.4** O sistema deve verificar previamente a viabilidade da instância e avisar o usuário quando a geração for impossível (ex.: nenhum professor disponível em determinado dia; disciplina sem cobertura possível).
- **6.5** O sistema não deve falhar silenciosamente em caso de inviabilidade.
- **6.6** O sistema deve executar a geração do zero a cada acionamento, sem reaproveitar estado parcial de execuções anteriores.

**7. Visualização e exportação do horário gerado**
O sistema deve disponibilizar e exportar o horário gerado.
- **7.1** O sistema deve permitir que o coordenador visualize o horário gerado.
- **7.2** O sistema deve entregar ao professor o horário final já pronto, sem exigir dele qualquer decisão de alocação.
- **7.3** O sistema deve exportar o resultado em formato de tabela ou planilha (Excel).
- **7.4** O sistema deve organizar a exportação por dia e horário e professor, e por dia e disciplina e turma.
- **7.5** O sistema deve agrupar a exportação por conjuntos de curso/turma com horários compatíveis (ex.: Ensino Médio manhã e tarde em um grupo; Ensino Fundamental em outro; cursos superiores separados por curso), evitando uma tabela única de grande extensão.

---

#### Restrições do problema (Constraints)

As restrições abaixo governam o comportamento do gerador descrito no requisito 6 e constituem o critério de validação da solução.

##### Restrições fortes (hard) — nunca podem ser violadas

- **8.** O sistema não deve alocar o mesmo professor em duas turmas no mesmo slot.
- **9.** O sistema não deve alocar aulas fora da disponibilidade declarada pelo professor.
- **10.** O sistema deve respeitar a relação de um slot para um professor e uma turma, não admitindo fusão de turmas nem múltiplos professores no mesmo slot e turma.

##### Restrições fracas (soft) — desejáveis, não bloqueantes

- **11.** O sistema deve evitar janelas vagas na grade horária do professor.
- **12.** O sistema deve evitar janelas vagas na grade horária da turma.
- **13.** O sistema pode considerar a preferência do professor entre as disciplinas que leciona *(requisito opcional, fora do escopo obrigatório)*.
  - **13.1** Caso implementado, o professor deve apenas ordenar as disciplinas por prioridade (1.ª, 2.ª, 3.ª opção), sem atribuição de peso ou nota quantificada.
  - **13.2** A implementação deste requisito altera a natureza do problema, pois o sistema passaria a decidir também a distribuição de disciplinas, e não apenas o horário.

> **Critério de validação:** uma solução é considerada válida quando nenhuma restrição forte é violada. Quanto menor o número de restrições fracas violadas, melhor a qualidade da solução.

---

#### Requisitos Não Funcionais (RNF)

**14. Acesso web remoto**
O sistema deve ser uma aplicação web, acessível remotamente por navegador.
- **14.1** O professor deve conseguir declarar sua disponibilidade fora da instituição, a partir de sua própria residência.

**15. Desempenho e método de otimização**
O sistema deve empregar algoritmo capaz de resolver instâncias de porte real em tempo praticável.
- **15.1** O sistema não deve utilizar força bruta: para a escala esperada, a enumeração exaustiva foi estimada pelo cliente em cerca de dois anos de processamento.
- **15.2** O sistema deve empregar uma formulação real de otimização, como programação linear inteira mista (MILP) ou heurísticas.
- **15.3** Não há limite rígido de tempo de execução definido pelo cliente.
- **15.4** O sistema deve suportar a escala de referência de aproximadamente 50 professores, 11 a 14 turmas e os turnos da manhã e da noite.
- **15.5** O uso de paralelismo é facultativo e fica condicionado à metodologia adotada.

**16. Usabilidade e comunicação de erros**
O sistema deve comunicar erros e inviabilidades em linguagem compreensível ao usuário não técnico.
- **16.1** As mensagens devem descrever a causa em termos do domínio, como *"Não foi possível gerar o horário: a disciplina X não possui professor disponível na Y-feira"*.
- **16.2** As mensagens não devem expor termos internos do algoritmo, como *infeasible* ou *constraint violation*.

**17. Modelagem e normalização de dados**
O modelo de dados deve ser normalizado, evitando redundância e desperdício de espaço.
- **17.1** O modelo não deve duplicar a estrutura para tratar turnos distintos.
- **17.2** O modelo não deve duplicar registros de disciplina por contexto de turma ou curso.
- **17.3** A modelagem pode, opcionalmente, tratar cada turno (manhã, tarde e noite) como subproblema independente, reduzindo a dimensionalidade da formulação.

**18. Integração entre interface e banco de dados**
A interface deve ser definida pela equipe de forma integrada ao projeto do banco de dados.
- **18.1** O front-end é de livre escolha da equipe, sem imposição do cliente.
- **18.2** Ferramentas existentes como FET, Urânia e PowerCubus podem ser consultadas como referência funcional e de experiência de uso.

---

### Documentos de referência em `./docs`

- [`docs/requisitostimetabling.pdf`](file:///c:/Users/Pedro/timetabling_V0.2/docs/requisitostimetabling.pdf): Documento de Requisitos consolidado a partir da entrevista de levantamento de requisitos com o cliente.
- [`docs/Plano_de_acao_Timetabling.pdf`](file:///c:/Users/Pedro/timetabling_V0.2/docs/Plano_de_acao_Timetabling.pdf): Plano de ação e análise de prontidão para conclusão do MVP (priorizando controle de acesso na API, completude de cadastros, consultas por professor e validação reproduzível do motor; deixando recuperação automática de senha, implantação remota e exportação Excel avançada para etapas posteriores ao núcleo do MVP).
- [`docs/queries.sql`](file:///c:/Users/Pedro/timetabling_V0.2/docs/queries.sql): Modelagem relacional de referência do banco de dados.
