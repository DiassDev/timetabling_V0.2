### Task - Criação do algoritmo utilizando simulated anniling + algoritmo genético ( Done )

Desenvolva um motor matemático em python utilizando as duas técnicas de heurísticas. Utilizaremos uma abordagem pragmática, utilizando os conceitos NSR, Ortogonalidade e abstração quando aplicáveis. Certifique-se de comentar as funcionalidades de maneira geral, dispensando explicações detalhadas, apenas um guia prático do que cada função faz, sem necessáriamente explicar cada linha, isto porque, o código deve ser autoexplicado o suficiente, senão for, já ferimos o princípio de legibilidade que queremos alcançar. NÃO implemente nada além do especificado.

### Task - Criação da camada backend e modelagem de banco de dados em django ( Done )

Desenvolva um backend em django, utilizando sqlite3. Preciso que siga exatamente a modelagem ( arquivo.sql que deverá ser implementado em sqlite3, armazenado em ./docs/queries.sql ). Começaremos modelando o banco em models, leve em conta que devemos utilizar princípios de boas práticas ao criá-lo, como atomicidade e padrões ACID. Crie esse banco de dados já preparado para se comunicar com o frontend via API Rest ( utilize restframework do próprio django, ambos django e restframework já estão instalados ). Utilize uma abordagem pragmática, já mencionada na task anterior.

### Task - Criação das telas do front-end em React + TypeScript ( Done )

O front-end deve ser feito em React com TypeScript, integrado ao backend Django REST Framework. Os requisitos de domínio e comportamento abaixo seguem `docs/requisitostimetabling.pdf`; escolhas de cores, tipografia, organização visual e componentes são decisões da equipe.

#### Requisitos de interface por fluxo ( Done )

- **Acesso e papéis:** prever login, recuperação de senha e experiências distintas para Admin, Coordenador e Professor. Deve existir um único Admin, que cadastra coordenadores. O coordenador administra estrutura, slots, alocações, geração e exportação; o professor declara disponibilidade. A interface deve refletir as permissões do usuário autenticado.
- **Visão geral:** resumir período letivo, alocações completas e pendentes, disponibilidade, estado da última geração e conflitos/inviabilidades em linguagem compreensível.
- **Horários:** exibir grade por dia e slot, com filtros de período letivo, turno, curso/turma e professor; permitir ao coordenador revisar o resultado, visualizar a versão publicada e exportar a grade.
- **Slots de horário:** permitir configurar dias ativos, horário de início e duração de cada slot; impedir sobreposição entre slots.
- **Estrutura acadêmica:** cadastrar cursos (nome e nível), turmas (série, curso, quantidade de alunos, período letivo e turno), disciplinas e professores. Permitir várias turmas por curso, associação de disciplinas a cursos/séries e relação N:N entre professores e disciplinas.
- **Disponibilidade:** permitir ao professor cadastrar e alterar os dias e horários em que pode lecionar, limitados aos slots existentes e ao período letivo; não oferecer escolha de disciplina ou turma nesse fluxo.
- **Alocações:** permitir ao coordenador definir professor, disciplina, turma e carga horária semanal antes da geração. Alocações são entradas humanas e não podem ser criadas ou alteradas pelo algoritmo.
- **Geração automática:** executar a cada solicitação a partir do zero. Validar viabilidade antes de executar e explicar inviabilidade com causa de domínio. As restrições fortes são bloqueantes: não repetir professor no mesmo slot, respeitar disponibilidade e manter no máximo uma alocação por professor/turma/slot. Minimizar janelas vagas para professor e turma e considerar a preferência ordinal opcional por disciplinas como restrições fracas. A decisão de quem leciona o quê continua humana; o gerador decide apenas quando.
- **Resultado e exportação:** permitir revisar e disponibilizar o horário final aos professores sem decisões de alocação por parte deles; exportar como tabela/planilha agrupada por dia/horário, professor e disciplina, com agrupamento de turmas compatíveis.
- **Acessibilidade e operação:** aplicação web utilizável remotamente pelo navegador, com mensagens de erro em linguagem não técnica e suporte à escala de referência de 50 professores, 11 a 14 turmas por turno.

#### Implementação inicial ( Done )

O diretório `frontend/` contém a interface em Vite, React e TypeScript, com página inicial de acesso, painel, grade semanal, alocações, disponibilidade, estrutura acadêmica, horários-base e gestão de usuários. Os cadastros e ações desta versão são funcionais e ficam salvos no navegador; a geração do motor e a integração com o banco seguem como etapas pendentes.

A API disponível está em `/api/` e expõe recursos como `usuarios`, `professores`, `disciplinas`, `periodos-letivos`, `cursos`, `turmas`, `periodos-aula`, `slots`, `disponibilidades`, `alocacoes`, `execucoes`, `aulas-agendadas` e `diagnosticos`. Continuam pendentes a integração efetiva desses endpoints, autenticação/autorização no servidor, sincronização entre dispositivos, recuperação automática de senha e chamada real à geração do motor.

Para executar a interface localmente: `cd frontend`, `npm install` e `npm run dev`. Para compilar: `npm run build`.

### Atualização das telas e regras de acesso ( Done )

- A primeira página do sistema é o acesso. Na primeira abertura, ela permite cadastrar o administrador inicial; depois, cada pessoa entra com e-mail, senha e perfil. O administrador pode criar acessos de coordenador e professor, e permanece único.
- O perfil **Administrador** é o único que pode criar, editar ou remover horários-base. **Coordenador** pode cadastrar cursos, turmas, matérias e aulas. **Professor** consulta a grade e mantém apenas a própria disponibilidade.
- O cadastro de aula solicita horário, matéria, professor, turma e aulas por semana. O cadastro de disponibilidade permite selecionar horários-base já cadastrados. Os formulários validam campos obrigatórios e horários sobrepostos.
- As telas de horários, cadastros, alocações, disponibilidade e usuários têm ações de inclusão, edição ou remoção de acordo com o perfil. A grade pode ser baixada como arquivo CSV.
- Nesta versão, os acessos e registros são guardados no navegador usado para abrir o sistema. A autenticação e autorização ainda não estão ligadas ao banco Django; os dados não são compartilhados automaticamente entre navegadores ou computadores. A geração automática do motor ainda não foi conectada à interface.
- Os formulários usam textos voltados à equipe escolar, sem instruções de integração ou detalhes internos do sistema.
- O login apresenta as três opções de perfil lado a lado. Após a entrada, a página inicial é a grade semanal; ela mostra as aulas por dia e horário, e para professores exibe somente suas próprias aulas.
- A grade semanal sempre reserva linhas de horários e colunas dos dias úteis, mesmo antes dos primeiros cadastros, evitando a impressão de página vazia. Mensagens de acesso distinguem e-mail desconhecido, senha incorreta e perfil selecionado diferente do perfil cadastrado.
- Na área **Usuários** do administrador, há formulários separados para cadastrar professor e coordenador. Após o cadastro, cada pessoa pode entrar com seu perfil e acessar a grade principal. O administrador continua sendo o único perfil autorizado a manter horários-base.
- A configuração do primeiro administrador permanece disponível enquanto ainda não existir um perfil administrador, mesmo que já haja contas antigas de professor ou coordenador. Isso evita bloquear a configuração da escola por causa de cadastros anteriores.
- Registros antigos ou incompletos do navegador são tratados antes de montar as telas. Uma falha inesperada de renderização apresenta uma ação para voltar ao acesso em vez de deixar uma página em branco.
- A grade após o acesso mantém a mesma ordem de hooks do React entre a tela de login e as telas internas; o cadastro e a entrada não devem interromper a abertura da grade.
- A navegação interna permite voltar à tela anterior. Na área de usuários do administrador, a opção **Recomeçar do zero** pede confirmação e apaga acessos e registros guardados neste navegador, retornando ao cadastro inicial do administrador.
- O servidor tenta iniciar em `http://localhost:5173`. Se essa porta estiver ocupada, ele inicia automaticamente na próxima porta livre e informa o endereço no terminal. Acesse sempre o endereço mostrado pelo Vite; os dados salvos no navegador são separados por endereço. Inicie com `npm run dev` dentro de `frontend`; não use a visualização estática do editor para abrir esta aplicação React.
### Task - Criar tela de disponibilidade de professores ( Done )

- A tela **Disponibilidade** mostra uma grade semanal (dias úteis × horários-base) separada por turno (Manhã, Tarde, Noite).
- O professor clica em cada horário para marcar ou desmarcar a disponibilidade. Também pode marcar ou limpar o turno inteiro. As alterações são salvas na hora e valem só para a própria disponibilidade. Não há escolha de disciplina nem de turma.
- A coordenação escolhe um professor e consulta a disponibilidade dele, sem poder editar.
- Sem horários-base cadastrados, a tela pede ao administrador que os cadastre.


### Integração do frontend com a API ( Done )

- Todas as telas (acesso, visão geral, horários, alocações, disponibilidade, estrutura acadêmica, slots e usuários) leem e gravam no banco Django pela API. No navegador fica guardada apenas a sessão de quem entrou.
- Endpoints usados pelas telas, em `/api/ui/`: `estado/` (todos os dados do período letivo ativo e a última geração), `login/`, `contas/`, `registros/<seção>/` (incluir, editar e remover) e `disponibilidade/` (substitui os horários disponíveis de um professor).
- A geração usa `/api/execucoes/gerar/` com o período letivo ativo e o usuário que solicitou. O resultado fica salvo no banco e volta a aparecer ao abrir o sistema.
- O nome exibido de cada usuário vem do e-mail, porque o modelo de dados não tem campo de nome. **Recomeçar do zero** limpa só o navegador; os cadastros no banco são mantidos.
- Para executar: `.\venv\Scripts\python.exe manage.py runserver` e, em outro terminal, `npm run dev` dentro de `frontend` (o Vite repassa `/api` para a porta 8000).

### autenticação e permisão da api ( Done )

-Verifique  se o login confere a senha , e se o estado ficou salvo no servidor 

-Criar uma sessão autenticada no servidor após login e permitir encerrar pelo logout 


-aplicar permissões no back end:

Admistrador:gerenciamento de contas e professores manter horario base 

Coordenador: Gerenciar a estrutura acadêmica / gerenciar slots de horários  e ver os horários 
disponibilidade dos professores 

Professor :
Marcar a disponibilidade dele para dar aula e também ver somente a própria disponibilidade podendo alterar somente a própria disponibilidade 


Critério de teste:

Cada papel só consegue executar a operação definindo pela matriz acima 


Não mexer :
Em nenhum arquivo além dos citados acimas


### Task - Documentação de requisitos ( Done )

Documente os requisitos do sistema em SPEC.MD, referenciados em ./docs.

Certifique-se de documentar detalhadamente cada requisito funcional, não funcional e funcionamentos gerais do sistema corretamente, sem alterar qualquer requisito estabelecido no documento.

### Task - Verificação da conformidade do sistema quanto a documentação de requisitos ( Done )

Varra o sistema, conferindo se o software cumpre todos os requisitos estabelecidos em SPEC.MD e retorne, via prompt, um relatório do que encontrar.

### Task - Corrigindo parcialidade na estrutura acadêmica dos requisitos 3.1 e 3.2 ( Done )

- Adicionado campo explícito de nível de ensino (`nivelEnsino`: `FUNDAMENTAL` / `MEDIO`) para `Curso` no adaptador `/api/ui/` (`timetabling_api/ui.py`) e no formulário da interface (`frontend/src/components/modals/EditorModal.tsx`).
- Adicionados campos explícitos para `Turma`: seleção de `cursoId` (curso vinculado), `serie`, `identificador` e `qtdAlunos` (quantidade de alunos), removendo o valor fixo `qtd_alunos=30` e a seleção implícita do primeiro curso na UI.

### Task - Corrigindo parcialidade de validação de disponibilidade na alocação do requisito 5.3 ( Done )

- Implementada validação bloqueante no cadastro/edição de alocações no backend (`salvar_alocacao` em `timetabling_api/ui.py` e `AlocacaoSerializer.validate` em `timetabling_api/serializers.py`) e no frontend (`EditorModal.tsx`), impedindo alocar mais `aulas_semana` no turno do que a disponibilidade declarada pelo professor comporta.
- Removido o campo não persistido `"Horário preferencial (opcional)"` (`slotId`) do formulário de alocações em `EditorModal.tsx`, mantendo a alocação estritamente como entrada de professor, disciplina, turma e carga semanal (RF 5.2).

### Task - Documentação design systems ( Done )

Vamos documentar o design system ui de todo o frontend em style.css, organize o código já existente conforme as boas práticas de CSS3. Armazene o design system inteiro em uma classe :root, de onde todos os elementos de design compartilhados deverão ser herdados.

### Task - verifique o porque a api retorna 401/UNATHORIZED ( Done )

Vamos varrer as regras de api e entender o porque ao iniciar a api, referenciar a url no navegador me retorna 401. Documente detalhadamente as regras de api em um documento que deve ser criado em docs com o nome: API_RULES.MD

### Task - Acesso facilitado no frontend para usuários registrados no banco ( Done )

- Adicionada a seção **Acesso rápido (usuários cadastrados)** na tela de login (`frontend/src/components/auth/Login.tsx`) com três botões de entrada direta em um clique, utilizando usuários já registrados no banco (`db.sqlite3` / `seed_teste.py`):
  - **Administrador:** `admin@institutofarol.edu.br` (papel `ADMIN`)
  - **Coordenador:** `coordenacao@institutofarol.edu.br` (papel `COORDENADOR`)
  - **Professor:** `ana.silva@institutofarol.edu.br` (papel `PROFESSOR`)
- Ao clicar em qualquer botão, `handleQuickLogin` sincroniza o perfil selecionado, envia as credenciais diretamente para `onLogin` (`POST /api/ui/login/`), cria a sessão autenticada no servidor Django e carrega o estado completo da aplicação, exibindo estado de carregamento (`Entrando...`) e bloqueando cliques duplicados durante a requisição.
- Adicionados os estilos `.login-quick-access`, `.login-quick-buttons` e `.login-quick-btn` em `frontend/src/styles.css` seguindo os tokens `:root` do design system.
- Verificado build de produção do frontend (`npm --prefix frontend run build`) sem erros e validada a autenticação (`HTTP 200`) dos três usuários no endpoint `/api/ui/login/`.

### Task - Refatoração frontend ( Done )

Vamos refatorar o frontend para refletir a conformidade dos requisitos, assegurando uma interface que respeite as principais normas de UI/UX e as heurísticas de Nielsen, com base na interface do software PowerCubus.

### Task - Adicionar meio de visualização das restrições fracas e fortes violadas ( Done )

Vamos adicionar ao dashboard um feedback que mostra as restrições fracas e fortes violadas do algoritmo

- Atualizado o backend (`timetabling_api/services.py`) para persistir também as métricas detalhadas de avaliação (`conflitos_professor`, `conflitos_turma`, `fora_disponibilidade`, `janelas_professor`, `janelas_turma`, `violacoes_fortes`, `violacoes_fracas`) em `execucao.parametros["metricas"]` quando a geração falha por violações fortes após a execução do algoritmo.
- Adicionado o painel **Restrições fortes e fracas do algoritmo** no Dashboard (`frontend/src/components/views/Dashboard.tsx`) exibindo separadamente as restrições fortes (conflito de professor no mesmo horário, conflito de turma no mesmo horário e aulas fora da disponibilidade do professor) e as restrições fracas (janelas vagas de professor e de turma), além dos diagnósticos de validação prévia quando a geração é bloqueada antes da otimização.
- Adicionados os estilos `.constraints-card`, `.constraints-grid`, `.constraint-group` e `.constraint-row` em `frontend/src/styles.css` seguindo os tokens `:root` do design system.

### Task - Documentação do funcionamento das heurísticas ( Done )

Faça uma varredura no motor matemático e, após uma análise de funcionamento e de complexidade de algoritmo, gere um documento detalhando o funcionamento do motor como um todo, dispondo das técnicas utilizadas e a complexidade do algoritmo utilizado

- Documentação gerada em `docs/HEURISTICAS.md` cobrindo arquitetura híbrida sequencial (Pré-validação → Algoritmo Genético → Simulated Annealing), modelagem, função objetivo com pesos de restrições fortes/fracas, operadores e hiperparâmetros de cada heurística, análise formal de complexidade de tempo/espaço por módulo e global, aspectos práticos de desempenho e integração transacional no backend (`timetabling_api/services.py`).

### Task - Separar estrutura acadêmica em módulos ( apenas frontend ) ( Done )

Separe estrutura acadêmica entre 3 níveis: cursos, turmas e disciplinas, para melhor organização estrutural de UI/UX.

- Separada a antiga tela única `Estrutura acadêmica` em três módulos independentes no menu lateral (`Cursos`, `Turmas` e `Disciplinas`, agrupados sob a seção **ESTRUTURA ACADÊMICA** para o perfil `COORDENADOR`).
- Criados os componentes modulares em `frontend/src/components/views/academic/`: `AcademicModulePanel.tsx` (painel e tabela compartilhados), `CoursesView.tsx`, `ClassesView.tsx` e `SubjectsView.tsx`, removendo `AcademicStructure.tsx`.
- Atualizados `types.ts`, `constants.ts`, `utils.ts`, `Sidebar.tsx`, `App.tsx`, `EditorModal.tsx`, `Dashboard.tsx` e `HelpModal.tsx` para suportar a navegação, busca, criação/edição direta sem seletor redundante de tipo e checklist por módulo.
- Verificado o build de produção (`npm --prefix frontend run build` / `tsc -b && vite build`) sem erros.