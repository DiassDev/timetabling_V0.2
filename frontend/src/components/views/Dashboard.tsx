import {
  Activity,
  AlertCircle,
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
  ShieldAlert,
  ShieldCheck,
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
              'Cursos',
              'Gerencie cursos e níveis de ensino.',
              'Cursos',
              GraduationCap,
            ],
            [
              'Turmas',
              'Organize turmas por curso, série e turno.',
              'Turmas',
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
      label: `Cursos cadastrados (${coursesCount})`,
      done: coursesCount > 0,
      target: role === 'ADMIN' ? 'Horários' : 'Cursos',
    },
    {
      label: `Turmas cadastradas (${classesCount})`,
      done: classesCount > 0,
      target: role === 'ADMIN' ? 'Horários' : 'Turmas',
    },
    {
      label: `Disciplinas cadastradas (${subjectsCount})`,
      done: subjectsCount > 0,
      target: role === 'ADMIN' ? 'Horários' : 'Disciplinas',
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
                      : 'Cursos'
                )
              }
            >
              {role === 'ADMIN'
                ? 'Configurar horários'
                : role === 'PROFESSOR'
                  ? 'Minha disponibilidade'
                  : 'Gerenciar cursos'}{' '}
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
        <>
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
                  ? `Restrições fortes violadas: ${metricas.violacoes_fortes} · Restrições fracas violadas: ${metricas.violacoes_fracas} · Tempo: ${metricas.tempo_execucao_segundos}s`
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

          <section
            className="constraints-card"
            aria-label="Restrições fortes e fracas violadas"
          >
            <div className="constraints-head">
              <div>
                <strong>Restrições fortes e fracas do algoritmo</strong>
                <span>
                  {metricas
                    ? `Resumo da última execução · ${metricas.tempo_execucao_segundos}s`
                    : 'Validação prévia antes da otimização'}
                </span>
              </div>
              <span
                className={
                  'constraints-summary-pill ' +
                  (concluida ? 'ok' : 'danger')
                }
              >
                {concluida ? (
                  <>
                    <CheckCircle2 size={13} /> Grade válida
                  </>
                ) : (
                  <>
                    <AlertTriangle size={13} /> Geração bloqueada
                  </>
                )}
              </span>
            </div>

            <div className="constraints-grid">
              <div className="constraint-group">
                <div className="constraint-group-head">
                  <span className="constraint-group-title">
                    {metricas && metricas.violacoes_fortes === 0 ? (
                      <ShieldCheck size={16} className="icon-ok" />
                    ) : (
                      <ShieldAlert size={16} className="icon-danger" />
                    )}
                    <strong>Restrições fortes (bloqueantes)</strong>
                  </span>
                  <span
                    className={
                      'constraint-pill ' +
                      (metricas && metricas.violacoes_fortes === 0
                        ? 'ok'
                        : 'danger')
                    }
                  >
                    {metricas
                      ? metricas.violacoes_fortes === 0
                        ? '0 violadas'
                        : `${metricas.violacoes_fortes} violada${metricas.violacoes_fortes > 1 ? 's' : ''}`
                      : 'Bloqueio na validação'}
                  </span>
                </div>

                {metricas ? (
                  <ul className="constraint-list">
                    <li
                      className={
                        'constraint-row ' +
                        (metricas.conflitos_professor > 0 ? 'danger' : 'ok')
                      }
                    >
                      <span>Conflito de professor no mesmo horário</span>
                      <b>{metricas.conflitos_professor}</b>
                    </li>
                    <li
                      className={
                        'constraint-row ' +
                        (metricas.conflitos_turma > 0 ? 'danger' : 'ok')
                      }
                    >
                      <span>Conflito de turma no mesmo horário</span>
                      <b>{metricas.conflitos_turma}</b>
                    </li>
                    <li
                      className={
                        'constraint-row ' +
                        (metricas.fora_disponibilidade > 0 ? 'danger' : 'ok')
                      }
                    >
                      <span>Aulas fora da disponibilidade do professor</span>
                      <b>{metricas.fora_disponibilidade}</b>
                    </li>
                  </ul>
                ) : (
                  <ul className="constraint-list">
                    {(generationResult.diagnosticos.length > 0
                      ? generationResult.diagnosticos
                      : [
                          {
                            tipo: 'OUTRO',
                            mensagem:
                              'Verifique os cadastros antes de gerar novamente.',
                          },
                        ]
                    ).map((diag, idx) => (
                      <li
                        key={diag.id ?? idx}
                        className="constraint-row danger constraint-row-diag"
                      >
                        <span>{diag.mensagem}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="constraint-group">
                <div className="constraint-group-head">
                  <span className="constraint-group-title">
                    {metricas ? (
                      metricas.violacoes_fracas === 0 ? (
                        <CheckCircle2 size={16} className="icon-ok" />
                      ) : (
                        <AlertCircle size={16} className="icon-warn" />
                      )
                    ) : (
                      <AlertCircle size={16} className="icon-muted" />
                    )}
                    <strong>Restrições fracas (qualidade da grade)</strong>
                  </span>
                  <span
                    className={
                      'constraint-pill ' +
                      (!metricas
                        ? 'muted'
                        : metricas.violacoes_fracas === 0
                          ? 'ok'
                          : 'warn')
                    }
                  >
                    {!metricas
                      ? 'Não avaliado'
                      : metricas.violacoes_fracas === 0
                        ? '0 violadas'
                        : `${metricas.violacoes_fracas} violada${metricas.violacoes_fracas > 1 ? 's' : ''}`}
                  </span>
                </div>

                {metricas ? (
                  <ul className="constraint-list">
                    <li
                      className={
                        'constraint-row ' +
                        (metricas.janelas_professor > 0 ? 'warn' : 'ok')
                      }
                    >
                      <span>Janelas vagas na grade do professor</span>
                      <b>{metricas.janelas_professor}</b>
                    </li>
                    <li
                      className={
                        'constraint-row ' +
                        (metricas.janelas_turma > 0 ? 'warn' : 'ok')
                      }
                    >
                      <span>Janelas vagas na grade da turma</span>
                      <b>{metricas.janelas_turma}</b>
                    </li>
                  </ul>
                ) : (
                  <p className="constraint-empty-note">
                    As restrições fracas (janelas vagas de professores e turmas)
                    são medidas quando a validação inicial dos cadastros é
                    aprovada.
                  </p>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </>
  )
}
