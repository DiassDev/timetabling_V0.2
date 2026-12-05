"""ViewSets do Django REST Framework expondo o banco de dados e a geração de horários."""

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from .models import (
    Alocacao,
    AulaAgendada,
    Curso,
    CursoDisciplina,
    DiagnosticoInviabilidade,
    Disciplina,
    Disponibilidade,
    ExecucaoGeracao,
    PapelUsuario,
    PeriodoAula,
    PeriodoLetivo,
    PreferenciaDisciplina,
    Professor,
    ProfessorDisciplina,
    Slot,
    StatusExecucao,
    Turma,
    Usuario,
)
from .permissions import (
    AdminEscreveCoordenadorLe,
    AdminOuCoordenador,
    AdminOuCoordenadorEscreveTodosLeem,
    AdminOuCoordenadorLe,
    AulaAgendadaPermissao,
    CoordenadorEscreveAdminLe,
    CoordenadorEscreveTodosLeem,
    DisponibilidadePermissao,
    EstaAutenticado,
    SomenteAdmin,
    obter_usuario,
)
from .serializers import (
    AlocacaoSerializer,
    AulaAgendadaSerializer,
    CursoDisciplinaSerializer,
    CursoSerializer,
    DiagnosticoInviabilidadeSerializer,
    DisciplinaSerializer,
    DisponibilidadeSerializer,
    ExecucaoGeracaoSerializer,
    PeriodoAulaSerializer,
    PeriodoLetivoSerializer,
    PreferenciaDisciplinaSerializer,
    ProfessorDisciplinaSerializer,
    ProfessorSerializer,
    SlotSerializer,
    SolicitarGeracaoSerializer,
    TurmaSerializer,
    UsuarioSerializer,
)
from .services import executar_geracao_via_api


class UsuarioViewSet(viewsets.ModelViewSet):
    queryset = Usuario.objects.all().order_by("id")
    serializer_class = UsuarioSerializer
    permission_classes = [EstaAutenticado, SomenteAdmin]


class DisciplinaViewSet(viewsets.ModelViewSet):
    queryset = Disciplina.objects.all().order_by("id")
    serializer_class = DisciplinaSerializer
    permission_classes = [EstaAutenticado, CoordenadorEscreveTodosLeem]


class ProfessorViewSet(viewsets.ModelViewSet):
    queryset = Professor.objects.select_related("usuario").prefetch_related("disciplinas").order_by("id")
    serializer_class = ProfessorSerializer
    permission_classes = [EstaAutenticado, AdminEscreveCoordenadorLe]


class ProfessorDisciplinaViewSet(viewsets.ModelViewSet):
    queryset = ProfessorDisciplina.objects.all().order_by("id")
    serializer_class = ProfessorDisciplinaSerializer
    permission_classes = [EstaAutenticado, CoordenadorEscreveAdminLe]


class PeriodoLetivoViewSet(viewsets.ModelViewSet):
    queryset = PeriodoLetivo.objects.all().order_by("id")
    serializer_class = PeriodoLetivoSerializer
    permission_classes = [EstaAutenticado, CoordenadorEscreveTodosLeem]


class CursoViewSet(viewsets.ModelViewSet):
    queryset = Curso.objects.all().order_by("id")
    serializer_class = CursoSerializer
    permission_classes = [EstaAutenticado, CoordenadorEscreveTodosLeem]


class CursoDisciplinaViewSet(viewsets.ModelViewSet):
    queryset = CursoDisciplina.objects.all().order_by("id")
    serializer_class = CursoDisciplinaSerializer
    permission_classes = [EstaAutenticado, CoordenadorEscreveTodosLeem]


class TurmaViewSet(viewsets.ModelViewSet):
    queryset = Turma.objects.select_related("curso", "periodo_letivo").order_by("id")
    serializer_class = TurmaSerializer
    permission_classes = [EstaAutenticado, CoordenadorEscreveTodosLeem]


class PeriodoAulaViewSet(viewsets.ModelViewSet):
    queryset = PeriodoAula.objects.all().order_by("turno", "ordem")
    serializer_class = PeriodoAulaSerializer
    permission_classes = [EstaAutenticado, AdminOuCoordenadorEscreveTodosLeem]


class SlotViewSet(viewsets.ModelViewSet):
    queryset = Slot.objects.select_related("periodo_aula").order_by("id")
    serializer_class = SlotSerializer
    permission_classes = [EstaAutenticado, AdminOuCoordenadorEscreveTodosLeem]


class DisponibilidadeViewSet(viewsets.ModelViewSet):
    queryset = Disponibilidade.objects.select_related("professor__usuario").all().order_by("id")
    serializer_class = DisponibilidadeSerializer
    permission_classes = [EstaAutenticado, DisponibilidadePermissao]

    def get_queryset(self):
        qs = super().get_queryset()
        usuario = obter_usuario(self.request)
        if self.action == "list" and usuario and usuario.papel == PapelUsuario.PROFESSOR:
            return qs.filter(professor__usuario=usuario)
        return qs

    def create(self, request, *args, **kwargs):
        data = dict(request.data)
        usuario = obter_usuario(request)
        if usuario and usuario.papel == PapelUsuario.PROFESSOR and data.get("professor") is None:
            prof = Professor.objects.filter(usuario=usuario).first()
            if prof is not None:
                data["professor"] = prof.id
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)


class AlocacaoViewSet(viewsets.ModelViewSet):
    queryset = Alocacao.objects.select_related("turma", "disciplina", "professor").order_by("id")
    serializer_class = AlocacaoSerializer
    permission_classes = [EstaAutenticado, CoordenadorEscreveAdminLe]


class PreferenciaDisciplinaViewSet(viewsets.ModelViewSet):
    queryset = PreferenciaDisciplina.objects.select_related("professor__usuario").all().order_by("id")
    serializer_class = PreferenciaDisciplinaSerializer
    permission_classes = [EstaAutenticado, DisponibilidadePermissao]

    def get_queryset(self):
        qs = super().get_queryset()
        usuario = obter_usuario(self.request)
        if self.action == "list" and usuario and usuario.papel == PapelUsuario.PROFESSOR:
            return qs.filter(professor__usuario=usuario)
        return qs


class ExecucaoGeracaoViewSet(viewsets.ReadOnlyModelViewSet):
    """Consulta execuções históricas e dispara novas gerações de horário."""

    queryset = (
        ExecucaoGeracao.objects.select_related("periodo_letivo", "solicitado_por")
        .prefetch_related("aulas_agendadas", "diagnosticos")
        .order_by("-id")
    )
    serializer_class = ExecucaoGeracaoSerializer
    permission_classes = [EstaAutenticado]

    @action(
        detail=False,
        methods=["post"],
        url_path="gerar",
        permission_classes=[EstaAutenticado, AdminOuCoordenador],
    )
    def gerar(self, request) -> Response:
        entrada = SolicitarGeracaoSerializer(data=request.data)
        entrada.is_valid(raise_exception=True)

        dados = dict(entrada.validated_data)
        usuario = obter_usuario(request)
        if usuario is not None:
            if dados.get("periodo_letivo_id") is not None:
                dados["solicitado_por_id"] = usuario.id
            elif not dados.get("solicitado_por"):
                dados["solicitado_por"] = {"email": usuario.email, "role": usuario.papel}

        execucao, dados_sincronizados = executar_geracao_via_api(dados)
        saida = dict(self.get_serializer(execucao).data)
        if dados_sincronizados is not None:
            saida["dados_sincronizados"] = dados_sincronizados

        codigo_http = (
            status.HTTP_201_CREATED
            if execucao.status == StatusExecucao.CONCLUIDA
            else status.HTTP_422_UNPROCESSABLE_ENTITY
        )
        return Response(saida, status=codigo_http)


class AulaAgendadaViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = AulaAgendada.objects.select_related("execucao", "alocacao", "slot", "professor", "turma").order_by("id")
    serializer_class = AulaAgendadaSerializer
    permission_classes = [EstaAutenticado, AulaAgendadaPermissao]

    def get_queryset(self):
        qs = super().get_queryset()
        usuario = obter_usuario(self.request)
        if self.action == "list" and usuario and usuario.papel == PapelUsuario.PROFESSOR:
            return qs.filter(professor__usuario=usuario)
        return qs


class DiagnosticoInviabilidadeViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = DiagnosticoInviabilidade.objects.all().order_by("id")
    serializer_class = DiagnosticoInviabilidadeSerializer
    permission_classes = [EstaAutenticado, AdminOuCoordenadorLe]
