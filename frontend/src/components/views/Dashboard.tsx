import {
  Activity,
  AlertTriangle,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronRight,
  Circle,
  Clock3,
  GraduationCap,
  Settings2,
  Sparkles,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { labels } from '../shared/constants'
import type {
  Account,
  Data,
  GenerationResult,
  Role,
  Screen,
} from '../shared/types'

type DashboardProps = {
  role: Role
  data: Data
  accounts: Account[]
  generationResult: GenerationResult | null
  isGenerating: boolean
  onGenerateSchedule: () => void
  onNavigate: (s: Screen) => void
}

export function Dashboard({
  role,
  data,
  accounts,
  generationResult,
  isGenerating,
  onGenerateSchedule,
  onNavigate,
}: DashboardProps) {
  const items: [string, string, Screen, LucideIcon][] =
    role === 'ADMIN'
      ? [
          [
            'Slots de horário',
            'Defina os dias ativos e os horários das aulas.',
            'Slots de horário',
            Settings2,
          ],
          [
            'Usuários',
            'Cadastre coordenadores e professores da escola.',
            'Usuários',
            Users,
          ],
          [
            'Horários',
            'Consulte e exporte a grade semanal da escola.',
            'Horários',
            CalendarDays,
          ],
        ]
      : role === 'COORDENADOR'
        ? [
            [
              'Estrutura acadêmica',
              'Gerencie cursos, turmas e disciplinas.',
              'Estrutura acadêmica',
              GraduationCap,
            ],
            [
              'Alocações',
              'Defina professor, disciplina, turma e carga semanal.',
              'Alocações',
              BookOpen,
            ],
            [
              'Disponibilidade',
              'Confira os horários disponíveis da equipe docente.',
              'Disponibilidade',
              Clock3,
            ],
          ]
        : [
            [
              'Disponibilidade',
              'Informe quando pode dar aulas.',
              'Disponibilidade',
              Clock3,
            ],
            [
              'Horários',
              'Consulte sua grade da semana.',
              'Horários',
              CalendarDays,
            ],
          ]

  const metricas = generationResult?.metricas
  const falhou = generationResult?.status === 'FALHA'
  const concluida = generationResult?.status === 'CONCLUIDA'

  const coursesCount = data.academic.filter(a => a.tipo === 'Curso').length
  const classesCount = data.academic.filter(a => a.tipo === 'Turma').length
  const subjectsCount = data.academic.filter(
    a => a.tipo === 'Disciplina'
  ).length
  const totalWeeklyLessons = data.allocations.reduce(
    (acc, a) => acc + Number(a.aulas || 0),
    0
  )

  const checklist: { label: string; done: boolean; target: Screen }[] = [
    {
      label: `Horários-base configurados (${data.slots.length})`,
      done: data.slots.length > 0,
      target: 'Slots de horário',
    },
    {
      label: `Estrutura acadêmica (${coursesCount} cursos, ${classesCount} turmas, ${subjectsCount} disciplinas)`,
      done: coursesCount > 0 && classesCount > 0 && subjectsCount > 0,
      target: role === 'ADMIN' ? 'Horários' : 'Estrutura acadêmica',
    },
    {
      label: `Disponibilidade dos professores (${data.availability.length} marcações)`,
      done: data.availability.length > 0,
      target: role === 'ADMIN' ? 'Usuários' : 'Disponibilidade',
    },
    {
      label: `Alocações cadastradas (${data.allocations.length} · ${totalWeeklyLessons} aulas/sem)`,
      done: data.allocations.length > 0,
      target: role === 'ADMIN' ? 'Horários' : 'Alocações',
    },
    {
      label: 'Grade semanal gerada sem conflitos',
      done: Boolean(concluida),
      target: 'Horários',
    },
  ]

  return (
    <>
      <section className="stats">
        <article>
          <i className="ib">
            <CalendarDays size={17} />
          </i>
          <span>
            Alocações
            <strong>
              {data.allocations.length}
              <small> ({totalWeeklyLessons} aulas/sem)</small>
            </strong>
          </span>
          <b className="good">
            <Activity size={13} />
            {concluida
              ? `${generationResult.grade.length} aulas geradas`
              : data.allocations.length
                ? 'Prontas para gerar'
                : 'Aguardando cadastro'}
          </b>
        </article>

        <article>
          <i className="iv">
            <Users size={17} />
          </i>
          <span>
            Professores
            <strong>
              {accounts.filter(a => a.role === 'PROFESSOR').length}
              <small> cadastrados</small>
            </strong>
          </span>
          <b className="avatars">
            {role === 'ADMIN' ? 'Equipe ativa' : labels[role]}
          </b>
        </article>

        <article>
          <i className="ig">
            <Check size={17} />
          </i>
          <span>
            Horários-base
            <strong>
              {data.slots.length}
              <small> tempos ativos</small>
            </strong>
          </span>
          <b className="ok">
            {data.slots.length ? 'Configurados' : 'A configurar'}
          </b>
        </article>
      </section>

      <div className="dashboard-grid">
        <section className="welcome-card">
          <div className="welcome-art">
            <Sparkles size={25} />
          </div>
          <p>GERAÇÃO AUTOMÁTICA DE HORÁRIOS</p>
          <h2>Organize a grade da escola sem conflitos.</h2>
          <span>
            Distribua as aulas automaticamente respeitando a disponibilidade dos
            professores e reduzindo janelas vagas para turmas e docentes.
          </span>
          <div className="actions" style={{ marginTop: 15 }}>
            {role !== 'PROFESSOR' && (
              <button
                type="button"
                className="btn primary"
                onClick={onGenerateSchedule}
                disabled={isGenerating}
              >
                <Sparkles size={15} />
                {isGenerating ? 'Gerando grade...' : 'Gerar grade de horários'}
              </button>
            )}
            <button
              type="button"
              className="btn secondary"
              onClick={() =>
                onNavigate(
                  role === 'ADMIN'
                    ? 'Slots de horário'
                    : role === 'PROFESSOR'
                      ? 'Disponibilidade'
                      : 'Estrutura acadêmica'
                )
              }
            >
              {role === 'ADMIN'
                ? 'Configurar horários'
                : role === 'PROFESSOR'
                  ? 'Minha disponibilidade'
                  : 'Estrutura acadêmica'}{' '}
              <ChevronRight size={15} />
            </button>
          </div>
        </section>

        <section className="quick-card">
          <h2>Acesso rápido</h2>
          {items.map(([label, sub, target, Icon]) => (
            <button
              type="button"
              className="quick-item"
              key={label}
              onClick={() => onNavigate(target)}
            >
              <i>
                <Icon size={16} />
              </i>
              <span>
                <strong>{label}</strong>
                <small>{sub}</small>
              </span>
              <ChevronRight size={15} />
            </button>
          ))}
        </section>
      </div>

      {role !== 'PROFESSOR' && (
        <section className="checklist-card">
          <div className="checklist-head">
            <strong>Etapas de organização do período</strong>
            <span>
              {checklist.filter(c => c.done).length} de {checklist.length}{' '}
              concluídas
            </span>
          </div>
          <div className="checklist-items">
            {checklist.map(step => (
              <button
                type="button"
                key={step.label}
                className={'checklist-item ' + (step.done ? 'done' : '')}
                onClick={() => onNavigate(step.target)}
              >
                {step.done ? <CheckCircle2 size={16} /> : <Circle size={16} />}
                <span>{step.label}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {generationResult && (
        <section className={'insight ' + (falhou ? 'insight-error' : '')}>
          <div>
            <strong>
              {falhou && (
                <AlertTriangle
                  size={15}
                  style={{ verticalAlign: 'middle', marginRight: 6 }}
                />
              )}
              {concluida
                ? `Última geração concluída · ${generationResult.grade.length} aulas distribuídas sem conflitos`
                : 'Não foi possível concluir a geração da grade'}
            </strong>
            <p>
              {concluida && metricas
                ? `Conflitos de horário: ${metricas.violacoes_fortes} · Janelas vagas (professor: ${metricas.janelas_professor}, turma: ${metricas.janelas_turma}) · Tempo: ${metricas.tempo_execucao_segundos}s`
                : generationResult.diagnosticos
                    .map(d => d.mensagem)
                    .join(' · ') ||
                  'Ajuste os cadastros de disponibilidade ou alocações e tente novamente.'}
            </p>
          </div>
          <button type="button" onClick={() => onNavigate('Horários')}>
            Ver grade <ChevronRight size={14} />
          </button>
        </section>
      )}
    </>
  )
}
