import { useEffect } from 'react'
import { BookOpen, CalendarDays, CheckCircle2, Clock3, GraduationCap, Settings2, Users, X } from 'lucide-react'
import { labels } from '../shared/constants'
import type { Role } from '../shared/types'

type HelpModalProps = {
  role: Role
  onClose: () => void
}

export function HelpModal({ role, onClose }: HelpModalProps) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const steps =
    role === 'PROFESSOR'
      ? [
          {
            icon: Clock3,
            title: '1. Declare sua disponibilidade',
            text: 'Acesse a aba Disponibilidade, escolha o turno e clique nos horários em que você pode lecionar. Clique em Salvar disponibilidade ao terminar.',
          },
          {
            icon: CalendarDays,
            title: '2. Consulte sua grade semanal',
            text: 'Na aba Horários, visualize suas aulas já distribuídas por dia, turno e horário, ou baixe uma cópia em planilha.',
          },
        ]
      : role === 'ADMIN'
        ? [
            {
              icon: Users,
              title: '1. Cadastre coordenadores e professores',
              text: 'Em Usuários, crie os acessos da equipe escolar. Cada perfil acessa apenas as funções correspondentes ao seu papel.',
            },
            {
              icon: Settings2,
              title: '2. Configure os horários-base (slots)',
              text: 'Em Slots de horário, defina os dias ativos, horários de início e duração de cada aula sem sobreposição.',
            },
            {
              icon: CalendarDays,
              title: '3. Acompanhe a grade da escola',
              text: 'Em Horários e Visão geral, confira o andamento e exporte as grades geradas pela coordenação.',
            },
          ]
        : [
            {
              icon: Settings2,
              title: '1. Slots de horário',
              text: 'Defina os dias da semana, turno, início e duração dos tempos de aula.',
            },
            {
              icon: GraduationCap,
              title: '2. Estrutura acadêmica (Cursos, Turmas e Disciplinas)',
              text: 'Use os módulos separados no menu lateral para cadastrar cursos, turmas (com curso, série, turno e alunos) e disciplinas.',
            },
            {
              icon: Clock3,
              title: '3. Disponibilidade docente',
              text: 'Confira os horários em que cada professor pode lecionar antes de montar as alocações.',
            },
            {
              icon: BookOpen,
              title: '4. Alocações de aulas',
              text: 'Associe professor, disciplina, turma e carga semanal de aulas.',
            },
            {
              icon: CheckCircle2,
              title: '5. Gerar e exportar horários',
              text: 'Clique em Gerar grade de horários no topo. O sistema distribui as aulas sem conflitos e permite exportar por turma ou professor.',
            },
          ]

  return (
    <div
      className="backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-title"
      onMouseDown={e => e.target === e.currentTarget && onClose()}
    >
      <section className="modal">
        <div className="modal-top">
          <div>
            <p className="login-overline">GUIA RÁPIDO · {labels[role].toUpperCase()}</p>
            <h2 id="help-title">Como usar o sistema de horários</h2>
          </div>
          <button
            type="button"
            className="icon"
            onClick={onClose}
            aria-label="Fechar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="help-steps">
          {steps.map(step => {
            const Icon = step.icon
            return (
              <div className="help-step" key={step.title}>
                <span className="help-step-icon">
                  <Icon size={16} />
                </span>
                <div>
                  <strong>{step.title}</strong>
                  <p>{step.text}</p>
                </div>
              </div>
            )
          })}
        </div>

        <div className="help-tip">
          <strong>Dica de navegação:</strong> pressione <kbd>Esc</kbd> a qualquer
          momento para fechar janelas e diálogos.
        </div>

        <div className="modal-actions">
          <button type="button" className="btn primary" onClick={onClose}>
            Entendi
          </button>
        </div>
      </section>
    </div>
  )
}
