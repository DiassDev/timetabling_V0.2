"""Adaptador REST entre o banco relacional e o formato de registros usado pelas telas React.

As telas trabalham com linhas planas (Row) e identificadores de texto; este módulo traduz essas
linhas para os modelos do banco e devolve o estado completo já no formato que a interface consome.
"""

from datetime import time

from django.contrib.auth.hashers import check_password, make_password
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Max, ProtectedError
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    Alocacao,
    AulaAgendada,
    Curso,
    CursoDisciplina,
    Disciplina,
    Disponibilidade,
    ExecucaoGeracao,
    NivelEnsino,
    PapelUsuario,
    PeriodoAula,
    PeriodoLetivo,
    PreferenciaDisciplina,
    Professor,
    ProfessorDisciplina,
    Slot,
    Turma,
    Turno,
    Usuario,
)
from .permissions import EstaAutenticado, encerrar_sessao, iniciar_sessao, obter_usuario
from .serializers import ExecucaoGeracaoSerializer
from .services import _obter_periodo_letivo_padrao

DIA_UI = dict(Slot._meta.get_field("dia_semana").choices)  # "SEG" -> "Segunda-feira"
DIA_DB = {v: k for k, v in DIA_UI.items()}
TURNO_UI = {Turno.MANHA: "Manhã", Turno.TARDE: "Tarde", Turno.NOITE: "Noite"}
TURNO_DB = {v: k for k, v in TURNO_UI.items()}


class ErroDominio(Exception):
    """Erro com mensagem pronta para ser exibida à equipe escolar."""


# ---------- Leitura: banco -> formato da interface ----------

def nome_de_email(email: str) -> str:
    """Gera um nome legível a partir do e-mail (o modelo não guarda nome)."""
    return email.split("@")[0].replace(".", " ").replace("_", " ").title()


def conta_ui(u: Usuario) -> dict:
    return {"id": str(u.id), "name": nome_de_email(u.email), "email": u.email, "role": u.papel}


def periodo_ativo() -> PeriodoLetivo:
    return PeriodoLetivo.objects.filter(ativo=True).order_by("-id").first() or _obter_periodo_letivo_padrao()


def estado_completo(usuario: Usuario | None = None) -> dict:
    """Monta todas as coleções consumidas pelas telas, filtradas pelo papel do usuário."""
    periodo = periodo_ativo()
    eh_professor = bool(usuario and usuario.papel == PapelUsuario.PROFESSOR)
    eh_admin = bool(usuario and usuario.papel == PapelUsuario.ADMIN)

    slots = [
        {
            "id": str(s.id),
            "dia": DIA_UI[s.dia_semana],
            "turno": TURNO_UI[s.periodo_aula.turno],
            "inicio": s.periodo_aula.hora_inicio.strftime("%H:%M"),
            "duracao": str(s.periodo_aula.duracao_min),
        }
        for s in Slot.objects.select_related("periodo_aula").order_by(
            "periodo_aula__turno", "periodo_aula__hora_inicio", "id"
        )
    ]

    academic = [
        {
            "id": f"curso-{c.id}",
            "tipo": "Curso",
            "nome": c.nome,
            "nivelEnsino": c.nivel_ensino,
            "detalhes": c.get_nivel_ensino_display(),
        }
        for c in Curso.objects.order_by("id")
    ]
    for t in Turma.objects.select_related("curso").filter(periodo_letivo=periodo).order_by("id"):
        academic.append(
            {
                "id": f"turma-{t.id}",
                "tipo": "Turma",
                "nome": f"{t.serie} {t.identificador}".strip(),
                "serie": t.serie,
                "identificador": t.identificador,
                "turno": TURNO_UI[t.turno],
                "curso": t.curso.nome,
                "cursoId": f"curso-{t.curso_id}",
                "qtdAlunos": str(t.qtd_alunos),
                "detalhes": f"{t.curso.nome} · {t.qtd_alunos} alunos",
            }
        )
    academic += [
        {"id": f"disc-{d.id}", "tipo": "Disciplina", "nome": d.nome, "detalhes": "Disciplina curricular"}
        for d in Disciplina.objects.order_by("nome")
    ]

    alocs_qs = Alocacao.objects.select_related("professor__usuario").filter(turma__periodo_letivo=periodo)
    if eh_professor:
        alocs_qs = alocs_qs.filter(professor__usuario=usuario)
    allocations = [
        {
            "id": str(a.id),
            "materia": f"disc-{a.disciplina_id}",
            "professor": a.professor.usuario.email,
            "turma": f"turma-{a.turma_id}",
            "aulas": str(a.aulas_semana),
        }
        for a in alocs_qs
    ]

    if eh_admin:
        availability = []
    else:
        disp_qs = Disponibilidade.objects.select_related("professor__usuario").filter(periodo_letivo=periodo)
        if eh_professor:
            disp_qs = disp_qs.filter(professor__usuario=usuario)
        availability = [
            {"id": str(d.id), "email": d.professor.usuario.email, "slotId": str(d.slot_id)}
            for d in disp_qs
        ]

    if eh_professor:
        accounts = [conta_ui(usuario)]
    else:
        accounts = [conta_ui(u) for u in Usuario.objects.filter(ativo=True).order_by("id")]

    ultima = ExecucaoGeracao.objects.filter(periodo_letivo=periodo).order_by("-id").first()
    ultima_data = ExecucaoGeracaoSerializer(ultima).data if ultima else None
    if ultima_data and eh_professor and usuario is not None:
        email_prof = usuario.email.lower()
        prof = Professor.objects.filter(usuario=usuario).first()
        prof_id = prof.id if prof else None
        ultima_data = dict(ultima_data)
        ultima_data["grade"] = [
            g for g in (ultima_data.get("grade") or []) if str(g.get("professorEmail") or "").lower() == email_prof
        ]
        ultima_data["aulas_agendadas"] = [
            a for a in (ultima_data.get("aulas_agendadas") or []) if a.get("professor") == prof_id
        ]

    return {
        "periodo_letivo": {"id": periodo.id, "rotulo": periodo.rotulo},
        "accounts": accounts,
        "slots": slots,
        "academic": academic,
        "allocations": allocations,
        "availability": availability,
        "ultima_execucao": ultima_data,
    }


# ---------- Escrita: formato da interface -> banco ----------

def _id_numerico(valor: str, prefixo: str = "") -> int:
    texto = str(valor or "")
    if prefixo and texto.startswith(prefixo):
        texto = texto[len(prefixo):]
    if not texto.isdigit():
        raise ErroDominio("Registro não encontrado. Atualize a página e tente novamente.")
    return int(texto)


def _professor_por_email(email: str) -> Professor:
    prof = Professor.objects.select_related("usuario").filter(usuario__email__iexact=email).first()
    if prof is None:
        raise ErroDominio("Professor não encontrado.")
    return prof


def _hora(valor: str) -> time:
    try:
        h, m = (int(x) for x in str(valor).split(":")[:2])
        return time(h, m)
    except (ValueError, TypeError):
        raise ErroDominio("Confira o horário informado.")


def salvar_slot(row: dict, slot_id: int | None) -> None:
    turno = TURNO_DB.get(row.get("turno"))
    dia = DIA_DB.get(row.get("dia"))
    if not turno or not dia:
        raise ErroDominio("Informe dia e turno válidos.")
    inicio, duracao = _hora(row.get("inicio")), int(row.get("duracao") or 0)

    periodo = PeriodoAula.objects.filter(turno=turno, hora_inicio=inicio).first()
    if periodo is None:
        ordem = (PeriodoAula.objects.filter(turno=turno).aggregate(m=Max("ordem"))["m"] or 0) + 1
        periodo = PeriodoAula(turno=turno, ordem=ordem, hora_inicio=inicio, duracao_min=duracao)
        periodo.full_clean()
        periodo.save()

    slot = Slot.objects.get(pk=slot_id) if slot_id else Slot()
    antigo = slot.periodo_aula if slot_id else None
    slot.periodo_aula, slot.dia_semana = periodo, dia
    slot.save()
    if antigo and antigo != periodo and not antigo.slots.exists():
        antigo.delete()


def salvar_academico(row: dict, row_id: str | None) -> None:
    tipo, nome = row.get("tipo"), str(row.get("nome") or "").strip()

    if tipo == "Curso":
        if not nome:
            raise ErroDominio("Informe o nome do curso.")
        nivel_informado = str(row.get("nivelEnsino") or "").strip().upper()
        if nivel_informado in NivelEnsino.values:
            nivel = nivel_informado
        else:
            nivel = NivelEnsino.FUNDAMENTAL if "fundamental" in str(row.get("detalhes", "")).lower() else NivelEnsino.MEDIO
        curso = Curso.objects.get(pk=_id_numerico(row_id, "curso-")) if row_id else Curso()
        curso.nome, curso.nivel_ensino = nome, nivel
        curso.save()
    elif tipo == "Disciplina":
        if not nome:
            raise ErroDominio("Informe o nome da disciplina.")
        disc = Disciplina.objects.get(pk=_id_numerico(row_id, "disc-")) if row_id else Disciplina()
        disc.nome = nome
        disc.save()
    elif tipo == "Turma":
        serie = str(row.get("serie") or "").strip()
        identificador = str(row.get("identificador") or "").strip()
        if not serie or not identificador:
            if not nome:
                raise ErroDominio("Informe a série e o identificador da turma.")
            partes = nome.rsplit(" ", 1)
            serie, identificador = (partes[0], partes[1]) if len(partes) == 2 else (nome, "A")

        curso_ref = str(row.get("cursoId") or row.get("curso") or "").strip()
        if curso_ref.startswith("curso-"):
            curso = Curso.objects.get(pk=_id_numerico(curso_ref, "curso-"))
        elif curso_ref:
            curso = Curso.objects.filter(nome=curso_ref).first()
            if curso is None:
                raise ErroDominio("Curso selecionado não encontrado.")
        else:
            curso = Curso.objects.order_by("id").first()
            if curso is None:
                curso = Curso.objects.create(nome="Ensino Médio", nivel_ensino=NivelEnsino.MEDIO)

        turma = Turma.objects.get(pk=_id_numerico(row_id, "turma-")) if row_id else Turma(qtd_alunos=30)
        qtd_raw = row.get("qtdAlunos") if row.get("qtdAlunos") is not None else row.get("qtd_alunos")
        if qtd_raw is not None and str(qtd_raw).strip() != "":
            try:
                qtd_alunos = int(qtd_raw)
            except (TypeError, ValueError):
                raise ErroDominio("Informe uma quantidade válida de alunos.")
            if qtd_alunos <= 0:
                raise ErroDominio("A quantidade de alunos deve ser maior que zero.")
            turma.qtd_alunos = qtd_alunos

        turma.curso, turma.periodo_letivo = curso, periodo_ativo()
        turma.serie, turma.identificador = serie[:20], identificador[:20]
        turma.turno = TURNO_DB.get(row.get("turno"), Turno.MANHA)
        turma.save()
    else:
        raise ErroDominio("Escolha o tipo de cadastro.")


def salvar_alocacao(row: dict, aloc_id: int | None) -> None:
    aulas = int(row.get("aulas") or 0)
    if aulas <= 0:
        raise ErroDominio("Informe a quantidade de aulas por semana.")
    aloc = Alocacao.objects.get(pk=aloc_id) if aloc_id else Alocacao()
    turma = Turma.objects.get(pk=_id_numerico(row.get("turma"), "turma-"))
    professor = _professor_por_email(row.get("professor"))
    disciplina_id = _id_numerico(row.get("materia"), "disc-")

    disponiveis_turno = Disponibilidade.objects.filter(
        professor=professor,
        periodo_letivo=turma.periodo_letivo,
        slot__periodo_aula__turno=turma.turno,
    ).count()
    outras = Alocacao.objects.filter(
        professor=professor,
        turma__periodo_letivo=turma.periodo_letivo,
        turma__turno=turma.turno,
    )
    if aloc.pk:
        outras = outras.exclude(pk=aloc.pk)
    carga_total = sum(outras.values_list("aulas_semana", flat=True)) + aulas
    if carga_total > disponiveis_turno:
        raise ErroDominio(
            f"O professor {nome_de_email(professor.usuario.email)} possui {disponiveis_turno} "
            f"horário(s) disponível(is) no turno {TURNO_UI[turma.turno]}, insuficiente para {carga_total} aula(s) semanal(is)."
        )

    aloc.turma = turma
    aloc.disciplina_id = disciplina_id
    aloc.professor = professor
    aloc.aulas_semana = aulas
    aloc.save()
    ProfessorDisciplina.objects.get_or_create(professor=aloc.professor, disciplina_id=aloc.disciplina_id)


def salvar_disponibilidade(row: dict, disp_id: int | None) -> None:
    disp = Disponibilidade.objects.get(pk=disp_id) if disp_id else Disponibilidade()
    disp.professor = _professor_por_email(row.get("email"))
    disp.slot_id = _id_numerico(row.get("slotId"))
    disp.periodo_letivo = periodo_ativo()
    disp.save()


SALVAR = {
    "slots": lambda row, rid: salvar_slot(row, _id_numerico(rid) if rid else None),
    "academic": salvar_academico,
    "allocations": lambda row, rid: salvar_alocacao(row, _id_numerico(rid) if rid else None),
    "availability": lambda row, rid: salvar_disponibilidade(row, _id_numerico(rid) if rid else None),
}


def remover(section: str, row_id: str) -> None:
    """Remove um registro e as dependências que pertencem exclusivamente a ele."""
    if section == "slots":
        slot = Slot.objects.get(pk=_id_numerico(row_id))
        AulaAgendada.objects.filter(slot=slot).delete()
        Disponibilidade.objects.filter(slot=slot).delete()
        periodo = slot.periodo_aula
        slot.delete()
        if not periodo.slots.exists():
            periodo.delete()
    elif section == "allocations":
        aloc = Alocacao.objects.get(pk=_id_numerico(row_id))
        AulaAgendada.objects.filter(alocacao=aloc).delete()
        aloc.delete()
    elif section == "availability":
        Disponibilidade.objects.filter(pk=_id_numerico(row_id)).delete()
    elif section == "academic":
        if row_id.startswith("curso-"):
            Curso.objects.get(pk=_id_numerico(row_id, "curso-")).delete()
        elif row_id.startswith("turma-"):
            Turma.objects.get(pk=_id_numerico(row_id, "turma-")).delete()
        else:
            disc = Disciplina.objects.get(pk=_id_numerico(row_id, "disc-"))
            for modelo in (ProfessorDisciplina, PreferenciaDisciplina, CursoDisciplina):
                modelo.objects.filter(disciplina=disc).delete()
            disc.delete()
    else:
        raise ErroDominio("Tipo de registro desconhecido.")


def remover_conta(usuario: Usuario) -> None:
    prof = Professor.objects.filter(usuario=usuario).first()
    if prof:
        if Alocacao.objects.filter(professor=prof).exists():
            raise ErroDominio("Este professor possui aulas cadastradas. Remova as aulas antes do acesso.")
        for modelo in (Disponibilidade, ProfessorDisciplina, PreferenciaDisciplina):
            modelo.objects.filter(professor=prof).delete()
        prof.delete()
    usuario.delete()


# ---------- Views ----------

def _executar(acao, usuario: Usuario | None = None) -> Response:
    """Executa a alteração em transação e devolve o estado atualizado ou uma mensagem amigável."""
    try:
        with transaction.atomic():
            acao()
    except ErroDominio as erro:
        return Response({"detail": str(erro)}, status=status.HTTP_400_BAD_REQUEST)
    except ValidationError as erro:
        return Response({"detail": " ".join(erro.messages)}, status=status.HTTP_400_BAD_REQUEST)
    except ProtectedError:
        return Response(
            {"detail": "Este registro está em uso por outros cadastros e não pode ser removido."},
            status=status.HTTP_409_CONFLICT,
        )
    except IntegrityError:
        return Response({"detail": "Já existe um cadastro com esses dados."}, status=status.HTTP_409_CONFLICT)
    except (Slot.DoesNotExist, Curso.DoesNotExist, Turma.DoesNotExist, Disciplina.DoesNotExist,
            Alocacao.DoesNotExist, Disponibilidade.DoesNotExist, Usuario.DoesNotExist):
        return Response({"detail": "Registro não encontrado."}, status=status.HTTP_404_NOT_FOUND)
    return Response(estado_completo(usuario))


class SessaoView(APIView):
    """Informa se há sessão autenticada ativa e se o administrador inicial ainda precisa ser criado."""

    permission_classes = [AllowAny]

    def get(self, request):
        usuario = obter_usuario(request)
        existe_admin = Usuario.objects.filter(papel=PapelUsuario.ADMIN, ativo=True).exists()
        return Response(
            {
                "authenticated": usuario is not None,
                "needs_admin_setup": not existe_admin,
                "user": conta_ui(usuario) if usuario else None,
            }
        )


class EstadoView(APIView):
    permission_classes = [EstaAutenticado]

    def get(self, request):
        return Response(estado_completo(obter_usuario(request)))


class LoginView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = str(request.data.get("email") or "").strip()
        senha = request.data.get("password") if "password" in request.data else request.data.get("senha")
        papel = request.data.get("role") if "role" in request.data else request.data.get("papel")

        usuario = Usuario.objects.filter(email__iexact=email, ativo=True).first()
        if usuario is None:
            return Response({"motivo": "email"}, status=status.HTTP_400_BAD_REQUEST)
        if not check_password(str(senha or ""), usuario.senha_hash):
            return Response({"motivo": "senha"}, status=status.HTTP_400_BAD_REQUEST)
        if usuario.papel != papel:
            return Response({"motivo": "perfil", "papel": usuario.papel}, status=status.HTTP_400_BAD_REQUEST)

        iniciar_sessao(request, usuario)
        return Response(conta_ui(usuario))


class LogoutView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        encerrar_sessao(request)
        return Response({"detail": "Sessão encerrada com sucesso."})


class ContasView(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = str(request.data.get("email") or "").strip().lower()
        papel = request.data.get("role")
        senha = str(request.data.get("password") or "")
        usuario_atual = obter_usuario(request)
        existe_admin = Usuario.objects.filter(papel=PapelUsuario.ADMIN).exists()

        if usuario_atual is None:
            if existe_admin or papel != PapelUsuario.ADMIN:
                return Response(
                    {"detail": "É necessário estar autenticado como administrador."},
                    status=status.HTTP_401_UNAUTHORIZED,
                )
        elif usuario_atual.papel != PapelUsuario.ADMIN:
            return Response(
                {"detail": "Apenas o administrador pode gerenciar contas."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if papel not in PapelUsuario.values or not email or not senha:
            return Response({"detail": "Preencha e-mail, senha e perfil."}, status=status.HTTP_400_BAD_REQUEST)
        if papel == PapelUsuario.ADMIN and existe_admin:
            return Response({"detail": "Já existe um administrador."}, status=status.HTTP_409_CONFLICT)

        criado: dict = {}

        def criar():
            usuario = Usuario.objects.create(email=email, senha_hash=make_password(senha), papel=papel)
            if papel == PapelUsuario.PROFESSOR:
                Professor.objects.create(usuario=usuario, matricula=f"PROF{usuario.id:04d}")
            criado["usuario"] = usuario
            criado["conta"] = conta_ui(usuario)

        resposta = _executar(criar, usuario_atual)
        if resposta.status_code == 200:
            if usuario_atual is None:
                iniciar_sessao(request, criado["usuario"])
                resposta = Response(estado_completo(criado["usuario"]))
            resposta.data["conta"] = criado["conta"]
        return resposta

    def delete(self, request, conta_id: int):
        usuario_atual = obter_usuario(request)
        if usuario_atual is None:
            return Response(
                {"detail": "É necessário estar autenticado como administrador."},
                status=status.HTTP_401_UNAUTHORIZED,
            )
        if usuario_atual.papel != PapelUsuario.ADMIN:
            return Response(
                {"detail": "Apenas o administrador pode gerenciar contas."},
                status=status.HTTP_403_FORBIDDEN,
            )
        if conta_id == usuario_atual.id:
            return Response(
                {"detail": "Não é possível remover o próprio acesso de administrador."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        return _executar(lambda: remover_conta(Usuario.objects.get(pk=conta_id)), usuario_atual)


def _verificar_permissao_secao(usuario: Usuario, section: str) -> Response | None:
    """Valida se o papel do usuário pode alterar registros da seção informada."""
    if section not in SALVAR:
        return Response({"detail": "Tipo de registro desconhecido."}, status=status.HTTP_404_NOT_FOUND)
    if section == "slots" and usuario.papel not in {PapelUsuario.ADMIN, PapelUsuario.COORDENADOR}:
        return Response(
            {"detail": "Apenas administrador ou coordenação podem alterar horários-base."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if section in {"academic", "allocations"} and usuario.papel != PapelUsuario.COORDENADOR:
        return Response(
            {"detail": "Apenas a coordenação pode gerenciar estes cadastros."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if section == "availability" and usuario.papel != PapelUsuario.PROFESSOR:
        return Response(
            {"detail": "Apenas o próprio professor pode alterar sua disponibilidade."},
            status=status.HTTP_403_FORBIDDEN,
        )
    return None


def _verificar_dono_disponibilidade(row_id: str, usuario: Usuario, dados: dict | None = None) -> Response | None:
    """Garante que o professor autenticado só altere ou remova a própria disponibilidade."""
    try:
        disp = Disponibilidade.objects.select_related("professor__usuario").get(pk=_id_numerico(row_id))
    except ErroDominio as erro:
        return Response({"detail": str(erro)}, status=status.HTTP_400_BAD_REQUEST)
    except Disponibilidade.DoesNotExist:
        return Response({"detail": "Registro não encontrado."}, status=status.HTTP_404_NOT_FOUND)
    if disp.professor.usuario_id != usuario.id:
        return Response(
            {"detail": "Você só pode alterar ou remover a sua própria disponibilidade."},
            status=status.HTTP_403_FORBIDDEN,
        )
    if dados is not None:
        email_req = str(dados.get("email") or "").strip().lower()
        if email_req and email_req != usuario.email.lower():
            return Response(
                {"detail": "Você só pode alterar a sua própria disponibilidade."},
                status=status.HTTP_403_FORBIDDEN,
            )
        dados["email"] = usuario.email
    return None


class RegistrosView(APIView):
    permission_classes = [EstaAutenticado]

    def post(self, request, section: str):
        usuario = obter_usuario(request)
        negado = _verificar_permissao_secao(usuario, section)
        if negado is not None:
            return negado

        dados = dict(request.data)
        if section == "availability":
            email_req = str(dados.get("email") or "").strip().lower()
            if email_req and email_req != usuario.email.lower():
                return Response(
                    {"detail": "Você só pode cadastrar a sua própria disponibilidade."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            dados["email"] = usuario.email

        return _executar(lambda: SALVAR[section](dados, None), usuario)

    def put(self, request, section: str, row_id: str):
        usuario = obter_usuario(request)
        negado = _verificar_permissao_secao(usuario, section)
        if negado is not None:
            return negado

        dados = dict(request.data)
        if section == "availability":
            negado_dono = _verificar_dono_disponibilidade(row_id, usuario, dados)
            if negado_dono is not None:
                return negado_dono

        return _executar(lambda: SALVAR[section](dados, row_id), usuario)

    def delete(self, request, section: str, row_id: str):
        usuario = obter_usuario(request)
        negado = _verificar_permissao_secao(usuario, section)
        if negado is not None:
            return negado

        if section == "availability":
            negado_dono = _verificar_dono_disponibilidade(row_id, usuario)
            if negado_dono is not None:
                return negado_dono

        return _executar(lambda: remover(section, row_id), usuario)


class DisponibilidadeProfessorView(APIView):
    """Substitui, de uma vez, os horários disponíveis de um professor no período ativo."""

    permission_classes = [EstaAutenticado]

    def put(self, request):
        usuario = obter_usuario(request)
        if usuario.papel != PapelUsuario.PROFESSOR:
            return Response(
                {"detail": "Apenas o próprio professor pode alterar sua disponibilidade."},
                status=status.HTTP_403_FORBIDDEN,
            )
        email_req = str(request.data.get("email") or "").strip().lower()
        if email_req and email_req != usuario.email.lower():
            return Response(
                {"detail": "Você só pode alterar a sua própria disponibilidade."},
                status=status.HTTP_403_FORBIDDEN,
            )

        def substituir():
            prof = Professor.objects.select_related("usuario").filter(usuario=usuario).first()
            if prof is None:
                raise ErroDominio("Professor não encontrado.")
            periodo = periodo_ativo()
            desejados = {_id_numerico(s) for s in request.data.get("slotIds") or []}
            existentes = Disponibilidade.objects.filter(professor=prof, periodo_letivo=periodo)
            existentes.exclude(slot_id__in=desejados).delete()
            atuais = set(existentes.values_list("slot_id", flat=True))
            Disponibilidade.objects.bulk_create(
                Disponibilidade(professor=prof, slot_id=s, periodo_letivo=periodo) for s in desejados - atuais
            )

        return _executar(substituir, usuario)
