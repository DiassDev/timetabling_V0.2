"""Autenticação baseada em sessão no servidor e permissões por papel de usuário."""

from rest_framework.authentication import BaseAuthentication
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import PapelUsuario, Professor, Usuario

SESSION_USER_KEY = "timetabling_usuario_id"
SESSION_ROLE_KEY = "timetabling_usuario_papel"


class UsuarioAutenticado:
    """Wrapper leve de Usuario para integração com o sistema de auth do DRF."""

    def __init__(self, usuario: Usuario) -> None:
        self.usuario = usuario
        self.id = usuario.id
        self.pk = usuario.pk
        self.email = usuario.email
        self.papel = usuario.papel
        self.is_authenticated = True
        self.is_active = usuario.ativo

    def __str__(self) -> str:
        return str(self.usuario)


def iniciar_sessao(request, usuario: Usuario) -> None:
    """Registra o usuário autenticado na sessão do servidor com rotação de chave."""
    django_request = getattr(request, "_request", request)
    django_request.session.cycle_key()
    django_request.session[SESSION_USER_KEY] = usuario.id
    django_request.session[SESSION_ROLE_KEY] = usuario.papel


def encerrar_sessao(request) -> None:
    """Remove a sessão autenticada do servidor e invalida o cookie."""
    django_request = getattr(request, "_request", request)
    django_request.session.flush()


def obter_usuario(request) -> Usuario | None:
    """Retorna o modelo Usuario autenticado na requisição atual, se houver."""
    user = getattr(request, "user", None)
    if isinstance(user, UsuarioAutenticado):
        return user.usuario
    if isinstance(user, Usuario):
        return user
    return None


class SessaoAuthentication(BaseAuthentication):
    """Autentica requisições a partir da sessão salva no servidor Django."""

    def authenticate(self, request):
        django_request = getattr(request, "_request", request)
        session = getattr(django_request, "session", None)
        if not session:
            return None

        usuario_id = session.get(SESSION_USER_KEY)
        if not usuario_id:
            return None

        usuario = Usuario.objects.filter(pk=usuario_id, ativo=True).first()
        if usuario is None:
            session.flush()
            return None

        return (UsuarioAutenticado(usuario), None)

    def authenticate_header(self, request) -> str:
        return "Session"


class EstaAutenticado(BasePermission):
    """Exige sessão autenticada com usuário ativo."""

    message = "É necessário fazer login para acessar este recurso."

    def has_permission(self, request, view) -> bool:
        usuario = obter_usuario(request)
        return bool(usuario and usuario.ativo)


class _PermissaoPorPapeis(BasePermission):
    """Base declarativa para restringir leitura e escrita por papel."""

    papeis_leitura: frozenset[str] = frozenset(PapelUsuario.values)
    papeis_escrita: frozenset[str] = frozenset()
    message = "Você não tem permissão para executar esta operação."

    def has_permission(self, request, view) -> bool:
        usuario = obter_usuario(request)
        if not usuario or not usuario.ativo:
            return False
        permitidos = self.papeis_leitura if request.method in SAFE_METHODS else self.papeis_escrita
        return usuario.papel in permitidos


class SomenteAdmin(_PermissaoPorPapeis):
    papeis_leitura = frozenset({PapelUsuario.ADMIN})
    papeis_escrita = frozenset({PapelUsuario.ADMIN})
    message = "Apenas o administrador pode gerenciar contas de usuários."


class AdminEscreveCoordenadorLe(_PermissaoPorPapeis):
    papeis_leitura = frozenset({PapelUsuario.ADMIN, PapelUsuario.COORDENADOR})
    papeis_escrita = frozenset({PapelUsuario.ADMIN})
    message = "Apenas o administrador pode cadastrar ou alterar professores."


class AdminOuCoordenadorEscreveTodosLeem(_PermissaoPorPapeis):
    papeis_leitura = frozenset({PapelUsuario.ADMIN, PapelUsuario.COORDENADOR, PapelUsuario.PROFESSOR})
    papeis_escrita = frozenset({PapelUsuario.ADMIN, PapelUsuario.COORDENADOR})
    message = "Apenas administrador ou coordenação podem alterar horários-base."


class CoordenadorEscreveTodosLeem(_PermissaoPorPapeis):
    papeis_leitura = frozenset({PapelUsuario.ADMIN, PapelUsuario.COORDENADOR, PapelUsuario.PROFESSOR})
    papeis_escrita = frozenset({PapelUsuario.COORDENADOR})
    message = "Apenas a coordenação pode gerenciar a estrutura acadêmica."


class CoordenadorEscreveAdminLe(_PermissaoPorPapeis):
    papeis_leitura = frozenset({PapelUsuario.ADMIN, PapelUsuario.COORDENADOR})
    papeis_escrita = frozenset({PapelUsuario.COORDENADOR})
    message = "Apenas a coordenação pode gerenciar alocações e vínculos acadêmicos."


class AdminOuCoordenadorLe(_PermissaoPorPapeis):
    papeis_leitura = frozenset({PapelUsuario.ADMIN, PapelUsuario.COORDENADOR})
    papeis_escrita = frozenset()
    message = "Apenas administrador ou coordenação podem consultar estes dados."


class AdminOuCoordenador(_PermissaoPorPapeis):
    papeis_leitura = frozenset({PapelUsuario.ADMIN, PapelUsuario.COORDENADOR})
    papeis_escrita = frozenset({PapelUsuario.ADMIN, PapelUsuario.COORDENADOR})
    message = "Apenas administrador ou coordenação podem executar esta operação."


class DisponibilidadePermissao(BasePermission):
    """Coordenação consulta disponibilidades; professor vê e altera somente a própria."""

    message = "Você não tem permissão para acessar ou alterar esta disponibilidade."

    def has_permission(self, request, view) -> bool:
        usuario = obter_usuario(request)
        if not usuario or not usuario.ativo:
            return False

        if request.method in SAFE_METHODS:
            return usuario.papel in {PapelUsuario.COORDENADOR, PapelUsuario.PROFESSOR}

        if usuario.papel != PapelUsuario.PROFESSOR:
            self.message = "Apenas o próprio professor pode alterar sua disponibilidade."
            return False

        if request.method in {"POST", "PUT", "PATCH"}:
            prof_req = request.data.get("professor")
            prof_proprio = Professor.objects.filter(usuario=usuario).first()
            if prof_proprio is None:
                self.message = "Perfil de professor não encontrado."
                return False
            if prof_req is not None and str(prof_req) != str(prof_proprio.id):
                self.message = "Você só pode cadastrar ou alterar a sua própria disponibilidade."
                return False

        return True

    def has_object_permission(self, request, view, obj) -> bool:
        usuario = obter_usuario(request)
        if not usuario or not usuario.ativo:
            return False

        if usuario.papel == PapelUsuario.COORDENADOR:
            return request.method in SAFE_METHODS

        if usuario.papel == PapelUsuario.PROFESSOR:
            return obj.professor.usuario_id == usuario.id

        return False


class AulaAgendadaPermissao(BasePermission):
    """Admin e coordenação veem todas as aulas; professor vê apenas as próprias."""

    message = "Você só pode visualizar as suas próprias aulas."

    def has_permission(self, request, view) -> bool:
        usuario = obter_usuario(request)
        return bool(usuario and usuario.ativo and request.method in SAFE_METHODS)

    def has_object_permission(self, request, view, obj) -> bool:
        usuario = obter_usuario(request)
        if not usuario:
            return False
        if usuario.papel in {PapelUsuario.ADMIN, PapelUsuario.COORDENADOR}:
            return True
        if usuario.papel == PapelUsuario.PROFESSOR:
            return obj.professor.usuario_id == usuario.id
        return False
