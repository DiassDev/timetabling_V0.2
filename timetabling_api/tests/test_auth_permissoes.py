"""Testes de autenticação por sessão no servidor, logout e matriz de permissões por papel."""

from datetime import date, time

from django.contrib.auth.hashers import make_password
from rest_framework import status
from rest_framework.test import APITestCase

from ..models import (
    Alocacao,
    AulaAgendada,
    Curso,
    Disciplina,
    Disponibilidade,
    ExecucaoGeracao,
    NivelEnsino,
    PapelUsuario,
    PeriodoAula,
    PeriodoLetivo,
    Professor,
    Slot,
    StatusExecucao,
    Turma,
    Turno,
    Usuario,
)


class TestAutenticacaoSessao(APITestCase):
    """Verifica verificação de senha, criação da sessão no servidor e encerramento por logout."""

    def test_bootstrap_admin_login_sessao_e_logout(self) -> None:
        # Antes do primeiro admin, estado é protegido e sessao indica needs_admin_setup=True
        resp_sessao = self.client.get("/api/ui/sessao/")
        self.assertEqual(resp_sessao.status_code, status.HTTP_200_OK)
        self.assertFalse(resp_sessao.data["authenticated"])
        self.assertTrue(resp_sessao.data["needs_admin_setup"])

        self.assertEqual(self.client.get("/api/ui/estado/").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get("/api/usuarios/").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(self.client.get("/api/disponibilidades/").status_code, status.HTTP_401_UNAUTHORIZED)

        # Não permite criar professor sem autenticação antes do admin
        resp_sem_auth = self.client.post(
            "/api/ui/contas/",
            {"email": "p1@escola.com", "password": "secret", "role": PapelUsuario.PROFESSOR},
            format="json",
        )
        self.assertEqual(resp_sem_auth.status_code, status.HTTP_401_UNAUTHORIZED)

        # Primeiro acesso cria o admin e já autentica a sessão no servidor
        resp_admin = self.client.post(
            "/api/ui/contas/",
            {"email": "admin@escola.com", "password": "secret", "role": PapelUsuario.ADMIN},
            format="json",
        )
        self.assertEqual(resp_admin.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_admin.data["conta"]["role"], PapelUsuario.ADMIN)

        resp_sessao = self.client.get("/api/ui/sessao/")
        self.assertTrue(resp_sessao.data["authenticated"])
        self.assertFalse(resp_sessao.data["needs_admin_setup"])
        self.assertEqual(resp_sessao.data["user"]["email"], "admin@escola.com")
        self.assertEqual(self.client.get("/api/ui/estado/").status_code, status.HTTP_200_OK)

        # Não permite segundo administrador
        resp_dup = self.client.post(
            "/api/ui/contas/",
            {"email": "admin2@escola.com", "password": "secret", "role": PapelUsuario.ADMIN},
            format="json",
        )
        self.assertEqual(resp_dup.status_code, status.HTTP_409_CONFLICT)

        # Logout encerra a sessão no servidor
        resp_logout = self.client.post("/api/ui/logout/", format="json")
        self.assertEqual(resp_logout.status_code, status.HTTP_200_OK)
        self.assertFalse(self.client.get("/api/ui/sessao/").data["authenticated"])
        self.assertEqual(self.client.get("/api/ui/estado/").status_code, status.HTTP_401_UNAUTHORIZED)

    def test_login_valida_email_senha_e_papel_antes_de_criar_sessao(self) -> None:
        Usuario.objects.create(
            email="coord@escola.com",
            senha_hash=make_password("senhaCorreta1"),
            papel=PapelUsuario.COORDENADOR,
        )

        # E-mail inexistente
        r_email = self.client.post(
            "/api/ui/login/",
            {"email": "desconhecido@escola.com", "password": "senhaCorreta1", "role": PapelUsuario.COORDENADOR},
            format="json",
        )
        self.assertEqual(r_email.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(r_email.data["motivo"], "email")
        self.assertFalse(self.client.get("/api/ui/sessao/").data["authenticated"])

        # Senha errada
        r_senha = self.client.post(
            "/api/ui/login/",
            {"email": "coord@escola.com", "password": "errada", "role": PapelUsuario.COORDENADOR},
            format="json",
        )
        self.assertEqual(r_senha.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(r_senha.data["motivo"], "senha")
        self.assertFalse(self.client.get("/api/ui/sessao/").data["authenticated"])

        # Papel divergente
        r_papel = self.client.post(
            "/api/ui/login/",
            {"email": "coord@escola.com", "password": "senhaCorreta1", "role": PapelUsuario.ADMIN},
            format="json",
        )
        self.assertEqual(r_papel.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(r_papel.data["motivo"], "perfil")
        self.assertFalse(self.client.get("/api/ui/sessao/").data["authenticated"])

        # Login válido cria sessão no servidor e persiste entre requisições
        r_ok = self.client.post(
            "/api/ui/login/",
            {"email": "coord@escola.com", "password": "senhaCorreta1", "role": PapelUsuario.COORDENADOR},
            format="json",
        )
        self.assertEqual(r_ok.status_code, status.HTTP_200_OK)
        self.assertIn("sessionid", self.client.cookies)
        self.assertTrue(self.client.get("/api/ui/sessao/").data["authenticated"])
        self.assertEqual(self.client.get("/api/ui/estado/").status_code, status.HTTP_200_OK)


class TestMatrizPermissoes(APITestCase):
    """Garante que cada papel só executa as operações permitidas pela matriz de acesso."""

    def setUp(self) -> None:
        self.senha = "SenhaForte123"
        self.admin = Usuario.objects.create(
            email="admin@escola.com",
            senha_hash=make_password(self.senha),
            papel=PapelUsuario.ADMIN,
        )
        self.coord = Usuario.objects.create(
            email="coord@escola.com",
            senha_hash=make_password(self.senha),
            papel=PapelUsuario.COORDENADOR,
        )
        self.u_prof1 = Usuario.objects.create(
            email="prof1@escola.com",
            senha_hash=make_password(self.senha),
            papel=PapelUsuario.PROFESSOR,
        )
        self.u_prof2 = Usuario.objects.create(
            email="prof2@escola.com",
            senha_hash=make_password(self.senha),
            papel=PapelUsuario.PROFESSOR,
        )
        self.prof1 = Professor.objects.create(usuario=self.u_prof1, matricula="PROF0001")
        self.prof2 = Professor.objects.create(usuario=self.u_prof2, matricula="PROF0002")

        self.periodo = PeriodoLetivo.objects.create(
            rotulo="2026-1",
            data_inicio=date(2026, 2, 1),
            data_fim=date(2026, 12, 15),
            ativo=True,
        )
        self.curso = Curso.objects.create(nome="Ensino Médio", nivel_ensino=NivelEnsino.MEDIO)
        self.disc = Disciplina.objects.create(nome="Matemática")
        self.turma = Turma.objects.create(
            curso=self.curso,
            periodo_letivo=self.periodo,
            serie="1ª Série",
            identificador="A",
            turno=Turno.MANHA,
            qtd_alunos=30,
        )
        self.pa1 = PeriodoAula.objects.create(turno=Turno.MANHA, ordem=1, hora_inicio=time(7, 10), duracao_min=50)
        self.pa2 = PeriodoAula.objects.create(turno=Turno.MANHA, ordem=2, hora_inicio=time(8, 0), duracao_min=50)
        self.slot1 = Slot.objects.create(periodo_aula=self.pa1, dia_semana="SEG")
        self.slot2 = Slot.objects.create(periodo_aula=self.pa2, dia_semana="SEG")

        self.disp1 = Disponibilidade.objects.create(
            professor=self.prof1, slot=self.slot1, periodo_letivo=self.periodo
        )
        self.disp2 = Disponibilidade.objects.create(
            professor=self.prof2, slot=self.slot2, periodo_letivo=self.periodo
        )

        self.aloc1 = Alocacao.objects.create(
            turma=self.turma, disciplina=self.disc, professor=self.prof1, aulas_semana=1
        )

        self.execucao = ExecucaoGeracao.objects.create(
            periodo_letivo=self.periodo,
            solicitado_por=self.coord,
            status=StatusExecucao.CONCLUIDA,
            parametros={
                "grade": [
                    {"id": "a1", "professorEmail": "prof1@escola.com", "materia": "Matemática"},
                    {"id": "a2", "professorEmail": "prof2@escola.com", "materia": "Física"},
                ]
            },
        )
        self.aula1 = AulaAgendada.objects.create(
            execucao=self.execucao,
            alocacao=self.aloc1,
            slot=self.slot1,
            professor=self.prof1,
            turma=self.turma,
        )

    def _login(self, usuario: Usuario) -> None:
        resp = self.client.post(
            "/api/ui/login/",
            {"email": usuario.email, "password": self.senha, "role": usuario.papel},
            format="json",
        )
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

    def test_permissoes_administrador(self) -> None:
        self._login(self.admin)

        # Admin gerencia contas e professores e mantém horário-base
        r_conta = self.client.post(
            "/api/ui/contas/",
            {"email": "novo.prof@escola.com", "password": "secret", "role": PapelUsuario.PROFESSOR},
            format="json",
        )
        self.assertEqual(r_conta.status_code, status.HTTP_200_OK)
        novo_id = r_conta.data["conta"]["id"]
        self.assertEqual(self.client.get("/api/usuarios/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get("/api/professores/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.delete(f"/api/ui/contas/{novo_id}/").status_code, status.HTTP_200_OK)

        r_slot = self.client.post(
            "/api/ui/registros/slots/",
            {"dia": "Terça-feira", "turno": "Manhã", "inicio": "09:00", "duracao": "50"},
            format="json",
        )
        self.assertEqual(r_slot.status_code, status.HTTP_200_OK)

        # Admin não gerencia estrutura acadêmica, alocações nem disponibilidade
        self.assertEqual(
            self.client.post(
                "/api/ui/registros/academic/",
                {"tipo": "Disciplina", "nome": "Química", "detalhes": ""},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post("/api/cursos/", {"nome": "Novo", "nivel_ensino": "MEDIO"}, format="json").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                "/api/ui/registros/allocations/",
                {
                    "materia": f"disc-{self.disc.id}",
                    "professor": "prof1@escola.com",
                    "turma": f"turma-{self.turma.id}",
                    "aulas": "2",
                },
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.put(
                "/api/ui/disponibilidade/",
                {"email": "prof1@escola.com", "slotIds": [str(self.slot1.id)]},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.get("/api/disponibilidades/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/ui/estado/").data["availability"], [])

    def test_permissoes_coordenador(self) -> None:
        self._login(self.coord)

        # Coordenador gerencia estrutura acadêmica e slots, e consulta horários e disponibilidades
        self.assertEqual(
            self.client.post(
                "/api/ui/registros/academic/",
                {"tipo": "Disciplina", "nome": "História", "detalhes": ""},
                format="json",
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.post(
                "/api/cursos/",
                {"nome": "Ensino Fundamental", "nivel_ensino": "FUNDAMENTAL"},
                format="json",
            ).status_code,
            status.HTTP_201_CREATED,
        )
        self.assertEqual(
            self.client.post(
                "/api/ui/registros/slots/",
                {"dia": "Quarta-feira", "turno": "Manhã", "inicio": "10:00", "duracao": "50"},
                format="json",
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(self.client.get("/api/disponibilidades/").status_code, status.HTTP_200_OK)
        self.assertEqual(len(self.client.get("/api/disponibilidades/").data), 2)
        self.assertEqual(self.client.get("/api/execucoes/").status_code, status.HTTP_200_OK)
        self.assertEqual(self.client.get("/api/aulas-agendadas/").status_code, status.HTTP_200_OK)

        # Coordenador não gerencia contas/professores nem altera disponibilidade
        self.assertEqual(
            self.client.post(
                "/api/ui/contas/",
                {"email": "outro@escola.com", "password": "123", "role": PapelUsuario.PROFESSOR},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(self.client.get("/api/usuarios/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(
                "/api/professores/",
                {"usuario": self.admin.id, "matricula": "PROF99"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.put(
                "/api/ui/disponibilidade/",
                {"email": "prof1@escola.com", "slotIds": [str(self.slot1.id)]},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                "/api/disponibilidades/",
                {"professor": self.prof1.id, "slot": self.slot2.id, "periodo_letivo": self.periodo.id},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(f"/api/disponibilidades/{self.disp1.id}/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

    def test_permissoes_professor_somente_propria_disponibilidade(self) -> None:
        self._login(self.u_prof1)

        # Estado e API de disponibilidades retornam apenas a própria disponibilidade do professor
        estado = self.client.get("/api/ui/estado/")
        self.assertEqual(estado.status_code, status.HTTP_200_OK)
        self.assertEqual([a["email"] for a in estado.data["availability"]], ["prof1@escola.com"])
        self.assertEqual([a["email"] for a in estado.data["accounts"]], ["prof1@escola.com"])
        self.assertEqual(
            [g["professorEmail"] for g in estado.data["ultima_execucao"]["grade"]],
            ["prof1@escola.com"],
        )

        lista_disp = self.client.get("/api/disponibilidades/")
        self.assertEqual(lista_disp.status_code, status.HTTP_200_OK)
        self.assertEqual([d["id"] for d in lista_disp.data], [self.disp1.id])

        # Professor pode alterar apenas a própria disponibilidade
        self.assertEqual(
            self.client.put(
                "/api/ui/disponibilidade/",
                {"email": "prof1@escola.com", "slotIds": [str(self.slot1.id), str(self.slot2.id)]},
                format="json",
            ).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            Disponibilidade.objects.filter(professor=self.prof1, periodo_letivo=self.periodo).count(),
            2,
        )

        # Professor não pode ver, criar, editar ou remover disponibilidade de outro professor
        self.assertEqual(
            self.client.get(f"/api/disponibilidades/{self.disp2.id}/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.put(
                "/api/ui/disponibilidade/",
                {"email": "prof2@escola.com", "slotIds": []},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                "/api/ui/registros/availability/",
                {"email": "prof2@escola.com", "slotId": str(self.slot1.id)},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(f"/api/ui/registros/availability/{self.disp2.id}/").status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                "/api/disponibilidades/",
                {"professor": self.prof2.id, "slot": self.slot1.id, "periodo_letivo": self.periodo.id},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.delete(f"/api/disponibilidades/{self.disp2.id}/").status_code,
            status.HTTP_403_FORBIDDEN,
        )

        # Professor não pode gerenciar contas, professores, estrutura, slots, alocações ou geração
        self.assertEqual(self.client.get("/api/usuarios/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get("/api/professores/").status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(
            self.client.post(
                "/api/ui/registros/slots/",
                {"dia": "Terça-feira", "turno": "Manhã", "inicio": "09:00", "duracao": "50"},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                "/api/ui/registros/academic/",
                {"tipo": "Disciplina", "nome": "Física", "detalhes": ""},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                "/api/ui/registros/allocations/",
                {
                    "materia": f"disc-{self.disc.id}",
                    "professor": "prof1@escola.com",
                    "turma": f"turma-{self.turma.id}",
                    "aulas": "1",
                },
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
        self.assertEqual(
            self.client.post(
                "/api/execucoes/gerar/",
                {"periodo_letivo_id": self.periodo.id, "solicitado_por_id": self.u_prof1.id},
                format="json",
            ).status_code,
            status.HTTP_403_FORBIDDEN,
        )
