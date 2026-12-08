# Regras da API (`timetabling_api`)

Este documento descreve detalhadamente o funcionamento da autenticação, autorização, sessões, CORS e matriz de permissões da API REST em Django REST Framework (`config/` e `timetabling_api/`), além de explicar por que requisições diretas no navegador retornam `401 Unauthorized`.

---

## 1. Por que a API retorna `401 Unauthorized` ao abrir a URL no navegador?

Ao iniciar o servidor Django (`python manage.py runserver`) e acessar diretamente no navegador uma rota como `http://127.0.0.1:8000/api/` ou `http://127.0.0.1:8000/api/usuarios/`, a resposta é **HTTP 401 Unauthorized** com o corpo:

```json
{
  "detail": "É necessário fazer login para acessar este recurso."
}
```

Isso ocorre por design devido à combinação de quatro configurações:

1. **Política global restritiva (`config/settings.py`):**
   ```python
   REST_FRAMEWORK = {
       "DEFAULT_AUTHENTICATION_CLASSES": [
           "timetabling_api.permissions.SessaoAuthentication",
       ],
       "DEFAULT_PERMISSION_CLASSES": [
           "timetabling_api.permissions.EstaAutenticado",
       ],
       ...
   }
   ```
   Todo endpoint DRF — incluindo a raiz navegável gerada pelo `DefaultRouter` em `/api/` — exige autenticação por padrão (`EstaAutenticado`), salvo quando a view sobrescreve explicitamente `permission_classes = [AllowAny]`.

2. **Autenticação via sessão customizada (`timetabling_api/permissions.py`):**
   A classe `SessaoAuthentication` **não** usa o `User` padrão do `django.contrib.auth` nem tokens Bearer/JWT. Ela verifica a sessão HTTP do Django (`request.session`, vinculada ao cookie `sessionid`) procurando a chave `"timetabling_usuario_id"`, gravada exclusivamente por `iniciar_sessao()` após login bem-sucedido em `POST /api/ui/login/` (ou no cadastro inicial do administrador em `POST /api/ui/contas/`).
   - Se você abrir a URL no navegador sem ter feito login antes pela aplicação, `timetabling_usuario_id` não existe na sessão.
   - Mesmo que você faça login no `/admin/` do Django, isso autentica apenas o usuário do `django.contrib.auth`, não o modelo `timetabling_api.models.Usuario`.

3. **Por que o status é `401` e não `403`?**
   `SessaoAuthentication.authenticate_header(request)` retorna `"Session"`. No DRF, sempre que a classe de autenticação define um `authenticate_header` não vazio e a permissão `EstaAutenticado` falha para um usuário anônimo, o framework responde com **`401 Unauthorized`** (junto ao cabeçalho `WWW-Authenticate: Session`) em vez de `403 Forbidden`.

4. **Como o frontend funciona normalmente:**
   A interface React (Vite em `http://localhost:5173`, com proxy de `/api` para `http://127.0.0.1:8000`) consulta primeiro `GET /api/ui/sessao/` (que é `AllowAny`) e, quando não há sessão ativa, exibe a tela de login para chamar `POST /api/ui/login/` e receber o cookie `sessionid`.

---

## 2. Mecanismo de Autenticação e Sessão

Definido em `timetabling_api/permissions.py`:

- **Chaves de sessão:**
  - `SESSION_USER_KEY = "timetabling_usuario_id"`
  - `SESSION_ROLE_KEY = "timetabling_usuario_papel"`
- **Login (`iniciar_sessao`):** executa `request.session.cycle_key()` (rotação de ID de sessão) e grava o `id` e o `papel` do `Usuario`.
- **Validação em cada requisição (`SessaoAuthentication.authenticate`):**
  - Lê `timetabling_usuario_id` da sessão.
  - Busca `Usuario.objects.filter(pk=usuario_id, ativo=True).first()`.
  - Se o usuário não existir ou estiver com `ativo=False`, executa `session.flush()` e retorna `None` (requisição tratada como não autenticada -> `401`).
  - Se válido, envolve o modelo em `UsuarioAutenticado` (`is_authenticated = True`, `is_active = usuario.ativo`).
- **Logout (`encerrar_sessao`):** executa `request.session.flush()`, removendo os dados da sessão no servidor e invalidando o cookie.

---

## 3. Papéis de Usuário (`PapelUsuario`)

Definidos em `timetabling_api/models.py`:

| Código | Descrição | Escopo principal |
| :--- | :--- | :--- |
| `ADMIN` | Administrador | Gerencia contas de usuários e professores; mantém horários-base (`PeriodoAula`, `Slot`); consulta estrutura, alocações, execuções e diagnósticos. |
| `COORDENADOR` | Coordenador | Gerencia estrutura acadêmica (`Curso`, `Disciplina`, `Turma`, vínculos), horários-base (`PeriodoAula`, `Slot`), alocações e dispara a geração de horários; consulta professores, disponibilidades e diagnósticos. |
| `PROFESSOR` | Professor | Consulta estrutura acadêmica, horários-base e execuções; visualiza apenas as próprias aulas agendadas e gerencia exclusivamente a própria disponibilidade e preferências de disciplina. |

> **Regra de métodos seguros:** `SAFE_METHODS` no DRF corresponde a `GET`, `HEAD` e `OPTIONS` (leitura). Métodos de escrita (`POST`, `PUT`, `PATCH`, `DELETE`) exigem permissão de escrita específica para o papel.

---

## 4. Endpoints Públicos e de Sessão (`/api/ui/`)

Definidos em `timetabling_api/urls.py` e `timetabling_api/ui.py`:

| Endpoint | Métodos | `permission_classes` | Regras de acesso e comportamento |
| :--- | :--- | :--- | :--- |
| `/api/ui/sessao/` | `GET` | `AllowAny` | Retorna `{ authenticated, needs_admin_setup, user }`. Informa se há sessão ativa e se já existe algum `ADMIN` ativo cadastrado. |
| `/api/ui/login/` | `POST` | `AllowAny` | Valida `email`, `password`/`senha` e `role`/`papel` contra `Usuario(ativo=True)`. Em caso de erro, retorna `400` com `motivo` (`"email"`, `"senha"` ou `"perfil"`). Em caso de sucesso, inicia a sessão no servidor e retorna os dados da conta. |
| `/api/ui/logout/` | `POST` | `AllowAny` | Encerra a sessão no servidor (`session.flush()`) e retorna `200`. |
| `/api/ui/contas/` | `POST` | `AllowAny` (condicional) | **Exceção de bootstrap:** se **não** existir nenhum `ADMIN` no banco e `role == "ADMIN"`, permite criar o primeiro administrador sem estar autenticado (e já inicia sessão). Em qualquer outro caso: se não autenticado retorna `401`; se autenticado sem papel `ADMIN` retorna `403`. Retorna `409` se tentar criar um segundo `ADMIN`. |
| `/api/ui/contas/<conta_id>/` | `DELETE` | `AllowAny` (validado na view) | Exige sessão autenticada (`401` se anônimo) com papel `ADMIN` (`403` para outros papéis). Impede remover a própria conta (`400`). |
| `/api/ui/estado/` | `GET` | `EstaAutenticado` | Retorna o estado completo do período letivo ativo (`slots`, `academic`, `allocations`, `availability`, `accounts`, `ultima_execucao`) filtrado pelo papel: `ADMIN` recebe `availability = []`; `PROFESSOR` recebe apenas a própria conta, próprias alocações, própria disponibilidade e próprias aulas na grade. |
| `/api/ui/disponibilidade/` | `PUT` | `EstaAutenticado` | Substitui em lote os `slotIds` disponíveis do professor no período ativo. Apenas `PROFESSOR` pode chamar (`403` para `ADMIN`/`COORDENADOR`), e o `email` enviado (se houver) deve corresponder ao usuário autenticado (`403` se tentar alterar outro professor). |
| `/api/ui/registros/<section>/` | `POST` | `EstaAutenticado` | Cria registro na seção informada (`slots`, `academic`, `allocations`, `availability`). Ver tabela de seções abaixo. |
| `/api/ui/registros/<section>/<row_id>/` | `PUT`, `DELETE` | `EstaAutenticado` | Atualiza ou remove registro na seção informada. Ver tabela de seções abaixo. |

### Regras por `section` em `/api/ui/registros/<section>/`

- **`slots`**: permitido apenas para `ADMIN` e `COORDENADOR` (`403` para `PROFESSOR`).
- **`academic`** (`Curso`, `Turma`, `Disciplina`): permitido apenas para `COORDENADOR` (`403` para `ADMIN` e `PROFESSOR`).
- **`allocations`** (`Alocacao`): permitido apenas para `COORDENADOR` (`403` para `ADMIN` e `PROFESSOR`).
- **`availability`** (`Disponibilidade`): permitido apenas para `PROFESSOR` (`403` para `ADMIN` e `COORDENADOR`), e somente sobre registros cujo `professor.usuario_id` pertença ao usuário autenticado (`403` caso contrário).

---

## 5. Endpoints REST Padrão (`/api/<recurso>/`)

Registrados via `DefaultRouter` em `timetabling_api/urls.py` e implementados em `timetabling_api/views.py`. Todos exigem `EstaAutenticado` (retornam `401` sem sessão ativa).

| Rota | ViewSet | Classe de Permissão | Leitura (`GET`/`HEAD`/`OPTIONS`) | Escrita (`POST`/`PUT`/`PATCH`/`DELETE`) | Observações / Filtro de Dados |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `/api/usuarios/` | `UsuarioViewSet` | `SomenteAdmin` | `ADMIN` | `ADMIN` | `403` para `COORDENADOR` e `PROFESSOR`. |
| `/api/professores/` | `ProfessorViewSet` | `AdminEscreveCoordenadorLe` | `ADMIN`, `COORDENADOR` | `ADMIN` | `403` para `PROFESSOR` (leitura e escrita). |
| `/api/professores-disciplinas/` | `ProfessorDisciplinaViewSet` | `CoordenadorEscreveAdminLe` | `ADMIN`, `COORDENADOR` | `COORDENADOR` | `403` para `PROFESSOR`. |
| `/api/alocacoes/` | `AlocacaoViewSet` | `CoordenadorEscreveAdminLe` | `ADMIN`, `COORDENADOR` | `COORDENADOR` | `403` para `PROFESSOR`. |
| `/api/disciplinas/` | `DisciplinaViewSet` | `CoordenadorEscreveTodosLeem` | Todos autenticados | `COORDENADOR` | — |
| `/api/periodos-letivos/` | `PeriodoLetivoViewSet` | `CoordenadorEscreveTodosLeem` | Todos autenticados | `COORDENADOR` | — |
| `/api/cursos/` | `CursoViewSet` | `CoordenadorEscreveTodosLeem` | Todos autenticados | `COORDENADOR` | — |
| `/api/cursos-disciplinas/` | `CursoDisciplinaViewSet` | `CoordenadorEscreveTodosLeem` | Todos autenticados | `COORDENADOR` | — |
| `/api/turmas/` | `TurmaViewSet` | `CoordenadorEscreveTodosLeem` | Todos autenticados | `COORDENADOR` | — |
| `/api/periodos-aula/` | `PeriodoAulaViewSet` | `AdminOuCoordenadorEscreveTodosLeem` | Todos autenticados | `ADMIN`, `COORDENADOR` | — |
| `/api/slots/` | `SlotViewSet` | `AdminOuCoordenadorEscreveTodosLeem` | Todos autenticados | `ADMIN`, `COORDENADOR` | — |
| `/api/disponibilidades/` | `DisponibilidadeViewSet` | `DisponibilidadePermissao` | `COORDENADOR`, `PROFESSOR` (`ADMIN` recebe `403`) | Apenas `PROFESSOR` (somente própria) | `list` para `PROFESSOR` filtra `professor__usuario=usuario`. `create` preenche `professor` automaticamente se omitido. `has_object_permission` bloqueia acesso a objetos de outro professor (`403`). |
| `/api/preferencias-disciplinas/` | `PreferenciaDisciplinaViewSet` | `DisponibilidadePermissao` | `COORDENADOR`, `PROFESSOR` (`ADMIN` recebe `403`) | Apenas `PROFESSOR` (somente própria) | `list` para `PROFESSOR` filtra `professor__usuario=usuario`. |
| `/api/execucoes/` | `ExecucaoGeracaoViewSet` | `EstaAutenticado` | Todos autenticados | Somente leitura (`ReadOnlyModelViewSet`) | — |
| `/api/execucoes/gerar/` | `ExecucaoGeracaoViewSet.gerar` | `AdminOuCoordenador` | — (`POST` apenas) | `ADMIN`, `COORDENADOR` | Retorna `201` se `CONCLUIDA` ou `422` se inviável/falha. |
| `/api/aulas-agendadas/` | `AulaAgendadaViewSet` | `AulaAgendadaPermissao` | Todos autenticados (somente leitura) | Somente leitura (`ReadOnlyModelViewSet`) | `PROFESSOR` vê apenas aulas em que `professor__usuario=usuario`. |
| `/api/diagnosticos/` | `DiagnosticoInviabilidadeViewSet` | `AdminOuCoordenadorLe` | `ADMIN`, `COORDENADOR` | Somente leitura (`ReadOnlyModelViewSet`) | `403` para `PROFESSOR`. |

---

## 6. Middlewares, CORS e Transações (`config/settings.py`)

- **CORS (`timetabling_api.middleware.SimpleCorsMiddleware`):**
  - Responde `200 OK` para requisições `OPTIONS`.
  - Adiciona em todas as respostas:
    - `Access-Control-Allow-Origin: *`
    - `Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS`
    - `Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With`
- **CSRF (`django.middleware.csrf.CsrfViewMiddleware`):** ativo na pilha padrão de middlewares do Django.
- **Parsers e Renderers (DRF):**
  - Parser padrão: `JSONParser` (requisições de escrita devem enviar `Content-Type: application/json`).
  - Renderers padrão: `JSONRenderer` e `BrowsableAPIRenderer`.
- **Banco de dados:** SQLite3 com `ATOMIC_REQUESTS: True` (cada requisição HTTP roda em transação atômica).

---

## 7. Como acessar ou testar a API sem receber `401`

1. **Via aplicação Frontend (recomendado):**
   - Inicie o backend: `.\venv\Scripts\python.exe manage.py runserver`
   - Inicie o frontend em `frontend/`: `npm run dev`
   - Acesse a URL exibida pelo Vite (ex.: `http://localhost:5173`) e faça login (ou cadastre o administrador inicial).
2. **Via `curl` / cliente HTTP (mantendo cookie de sessão):**
   - Verifique a sessão / necessidade de setup inicial:
     ```bash
     curl http://127.0.0.1:8000/api/ui/sessao/
     ```
   - Faça login salvando o cookie de sessão:
     ```bash
     curl -c cookies.txt -X POST http://127.0.0.1:8000/api/ui/login/ ^
       -H "Content-Type: application/json" ^
       -d "{\"email\":\"admin@escola.com\",\"password\":\"sua_senha\",\"role\":\"ADMIN\"}"
     ```
   - Utilize o cookie nas requisições seguintes:
     ```bash
     curl -b cookies.txt http://127.0.0.1:8000/api/usuarios/
     ```
