import { useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  Check,
  Download,
  Printer,
  Sparkles,
  UserCheck,
  Users,
} from 'lucide-react'
import { turns } from '../shared/constants'
import type {
  Account,
  Data,
  ExportFormat,
  GenerationResult,
  Role,
  ScheduledLesson,
  ScheduleViewMode,
  Screen,
} from '../shared/types'
import {
  formatEndTime,
  getActiveDays,
  getSubjectColorClass,
  resolveAcademicName,
  resolveProfessorName,
} from '../shared/utils'
import { EmptyState } from '../ui/EmptyState'

type ScheduleProps = {
  data: Data
  accounts: Account[]
  role: Role
  email: string
  generationResult: GenerationResult | null
  onExport: (format: ExportFormat) => void
  onNavigate?: (screen: Screen) => void
}

export function Schedule({
  data,
  accounts,
  role,
  email,
  generationResult,
  onExport,
  onNavigate,
}: ScheduleProps) {
  const [turn, setTurn] = useState<string>(
    () => turns.find(t => data.slots.some(s => s.turno === t)) || 'Manhã'
  )
  const [viewMode, setViewMode] = useState<ScheduleViewMode>('turma')
  const [selectedTurma, setSelectedTurma] = useState('')
  const [selectedProfessor, setSelectedProfessor] = useState('')

  const generatedLessons: ScheduledLesson[] = useMemo(() => {
    if (
      generationResult?.status === 'CONCLUIDA' &&
      generationResult.grade.length > 0
    ) {
      return generationResult.grade
    }

    return data.allocations
      .filter(a => Boolean(a.slotId))
      .map(a => {
        const slot = data.slots.find(s => s.id === a.slotId)
        return {
          id: a.id,
          alocacaoId: a.id,
          slotId: a.slotId || '',
          dia: slot?.dia || 'Segunda-feira',
          turno: slot?.turno || 'Manhã',
          inicio: slot?.inicio || '07:10',
          duracao: slot?.duracao || '50',
          materia: resolveAcademicName(data, a.materia),
          materiaId: a.materia || '',
          professor: resolveProfessorName(accounts, a.professor),
          professorEmail: a.professor || '',
          turma: resolveAcademicName(data, a.turma),
          turmaId: a.turma || '',
          curso: '',
          aulas: a.aulas || '1',
        }
      })
  }, [generationResult, data, accounts])

  const filteredByRole = useMemo(() => {
    if (role !== 'PROFESSOR') return generatedLessons
    const cleanEmail = email.trim().toLowerCase()
    return generatedLessons.filter(
      item =>
        item.professorEmail.toLowerCase() === cleanEmail ||
        item.professor.toLowerCase() === cleanEmail
    )
  }, [generatedLessons, role, email])

  const turmasOptions = useMemo(() => {
    const fromAcademic =
      role === 'PROFESSOR'
        ? []
        : data.academic
            .filter(a => a.tipo === 'Turma' && (!a.turno || a.turno === turn))
            .map(a => a.nome)
    const fromLessons = filteredByRole
      .filter(l => l.turno === turn)
      .map(l => l.turma)
      .filter(Boolean)
    return [...new Set([...fromAcademic, ...fromLessons])]
  }, [data.academic, filteredByRole, role, turn])

  const professorOptions = useMemo(() => {
    const fromAccounts = accounts
      .filter(a => a.role === 'PROFESSOR')
      .map(a => ({ email: a.email, name: a.name }))
    const fromLessons = filteredByRole
      .filter(l => l.professorEmail)
      .map(l => ({ email: l.professorEmail, name: l.professor }))
    const map = new Map<string, string>()
    ;[...fromAccounts, ...fromLessons].forEach(p => {
      if (p.email) map.set(p.email.toLowerCase(), p.name || p.email)
    })
    return Array.from(map.entries()).map(([pEmail, name]) => ({
      email: pEmail,
      name,
    }))
  }, [accounts, filteredByRole])

  const activeTurma = turmasOptions.includes(selectedTurma)
    ? selectedTurma
    : turmasOptions[0] || ''

  const activeProfessor = professorOptions.some(
    p => p.email === selectedProfessor
  )
    ? selectedProfessor
    : professorOptions[0]?.email || ''

  const visibleLessons = useMemo(() => {
    const byTurn = filteredByRole.filter(l => l.turno === turn)
    if (role === 'PROFESSOR') return byTurn
    if (viewMode === 'professor') {
      return activeProfessor
        ? byTurn.filter(
            l => l.professorEmail.toLowerCase() === activeProfessor
          )
        : byTurn
    }
    return activeTurma ? byTurn.filter(l => l.turma === activeTurma) : byTurn
  }, [
    filteredByRole,
    turn,
    role,
    viewMode,
    activeTurma,
    activeProfessor,
  ])

  const activeSlots = data.slots.filter(s => s.turno === turn)
  const activeDays = useMemo(
    () => getActiveDays(activeSlots, visibleLessons),
    [activeSlots, visibleLessons]
  )

  const defaultTimes =
    turn === 'Manhã'
      ? ['07:10', '08:00', '08:50', '09:55', '10:45']
      : turn === 'Tarde'
        ? ['13:10', '14:00', '14:50', '15:55', '16:45']
        : ['19:00', '19:50', '20:40', '21:30']

  const times = [
    ...new Set([
      ...activeSlots.map(s => s.inicio),
      ...visibleLessons.map(l => l.inicio),
    ]),
  ].sort()
  const visibleTimes = times.length ? times : defaultTimes

  const metricas = generationResult?.metricas
  const falhou = generationResult?.status === 'FALHA'
  const concluida = generationResult?.status === 'CONCLUIDA'

  const contextLabel =
    role === 'PROFESSOR'
      ? 'Minha grade semanal'
      : viewMode === 'professor'
        ? professorOptions.find(p => p.email === activeProfessor)?.name ||
          'Todos os professores'
        : activeTurma || 'Todas as turmas'

  return (
    <section className="schedule">
      <div className="toolbar">
        <div className="toolbar-group">
          {role !== 'PROFESSOR' && (
            <div className="seg" role="group" aria-label="Modo de visualização">
              <button
                type="button"
                className={viewMode === 'turma' ? 'on' : ''}
                onClick={() => setViewMode('turma')}
              >
                <Users size={13} /> Por turma
              </button>
              <button
                type="button"
                className={viewMode === 'professor' ? 'on' : ''}
                onClick={() => setViewMode('professor')}
              >
                <UserCheck size={13} /> Por professor
              </button>
            </div>
          )}

          {role === 'PROFESSOR' && (
            <span className="select">
              <CalendarDays size={14} /> Minha grade semanal
            </span>
          )}

          {role !== 'PROFESSOR' &&
            viewMode === 'turma' &&
            turmasOptions.length > 0 && (
              <div className="table-actions">
                <select
                  aria-label="Filtrar por turma"
                  value={activeTurma}
                  onChange={e => setSelectedTurma(e.target.value)}
                >
                  {turmasOptions.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            )}

          {role !== 'PROFESSOR' &&
            viewMode === 'professor' &&
            professorOptions.length > 0 && (
              <div className="table-actions">
                <select
                  aria-label="Filtrar por professor"
                  value={activeProfessor}
                  onChange={e => setSelectedProfessor(e.target.value)}
                >
                  {professorOptions.map(p => (
                    <option key={p.email} value={p.email}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
        </div>

        <div className="toolbar-group">
          <div className="seg" role="group" aria-label="Turno">
            {turns.map(t => (
              <button
                type="button"
                className={turn === t ? 'on' : ''}
                onClick={() => setTurn(t)}
                key={t}
              >
                {t}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn secondary"
            onClick={() => onExport('turmas')}
            title="Exportar planilha agrupada por turmas e níveis"
          >
            <Download size={14} /> Planilha turmas
          </button>
          {role !== 'PROFESSOR' && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => onExport('professores')}
              title="Exportar planilha organizada por dia, horário e professor"
            >
              <Download size={14} /> Planilha professores
            </button>
          )}
          <button
            type="button"
            className="btn secondary no-print"
            onClick={() => window.print()}
            title="Imprimir ou salvar em PDF"
          >
            <Printer size={14} /> Imprimir
          </button>
        </div>
      </div>

      {falhou && generationResult.diagnosticos.length > 0 && (
        <div className="schedule-alert" role="alert">
          <div className="schedule-alert-body">
            <AlertTriangle size={18} />
            <div>
              <strong>Não foi possível gerar a grade completa</strong>
              <p>
                {generationResult.diagnosticos
                  .map(d => d.mensagem)
                  .join(' · ')}
              </p>
            </div>
          </div>
          {onNavigate && role === 'COORDENADOR' && (
            <button
              type="button"
              className="btn secondary"
              onClick={() => onNavigate('Alocações')}
            >
              Revisar alocações
            </button>
          )}
        </div>
      )}

      <div className="weekbar">
        <strong>
          {turn} · {contextLabel}
        </strong>
        <span className="legend">
          <i />{' '}
          {concluida
            ? `Grade otimizada (${visibleLessons.length} ${
                visibleLessons.length === 1 ? 'aula' : 'aulas'
              })`
            : visibleLessons.length > 0
              ? `${visibleLessons.length} aulas exibidas`
              : 'Aguardando geração da grade'}
        </span>
      </div>

      {!concluida && visibleLessons.length === 0 ? (
        <EmptyState
          title="Nenhuma aula distribuída neste recorte"
          text={
            role === 'PROFESSOR'
              ? 'Sua grade aparecerá aqui assim que a coordenação gerar os horários.'
              : 'Verifique os horários-base, alocações e clique em Gerar grade de horários.'
          }
        />
      ) : (
        <div className="grid-scroll">
          <div
            className="grid"
            style={{
              gridTemplateColumns: `92px repeat(${activeDays.length}, minmax(140px, 1fr))`,
            }}
          >
            <div className="time-head">HORÁRIO</div>
            {activeDays.map(d => (
              <div className="day" key={d}>
                {d.replace('-feira', '').toUpperCase()}
              </div>
            ))}

            {visibleTimes.map((time, idx) => {
              const duration =
                activeSlots.find(s => s.inicio === time)?.duracao ||
                visibleLessons.find(l => l.inicio === time)?.duracao ||
                '50'
              const endTime = formatEndTime(time, duration)

              return (
                <div className="row" key={time}>
                  <div className="time">
                    <span className="time-order">{idx + 1}º</span>
                    <b>{time}</b>
                    <small>até {endTime}</small>
                  </div>
                  {activeDays.map(d => {
                    const slot = activeSlots.find(
                      s => s.dia === d && s.inicio === time
                    )
                    const lessons = visibleLessons.filter(
                      l =>
                        (slot && l.slotId === slot.id) ||
                        (l.dia === d && l.inicio === time)
                    )
                    return (
                      <div className="cell" key={d}>
                        {lessons.map(a => (
                          <div
                            className={`lesson ${getSubjectColorClass(a.materia)}`}
                            key={a.id}
                          >
                            <b>{a.materia}</b>
                            <span>
                              {role === 'PROFESSOR' || viewMode === 'professor'
                                ? a.turma
                                : a.professor}
                            </span>
                            <small>
                              <Users size={10} />
                              {role === 'PROFESSOR' || viewMode === 'professor'
                                ? a.curso || `${a.aulas}h/sem`
                                : `${a.turma} · ${a.aulas}h/sem`}
                            </small>
                          </div>
                        ))}
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {concluida && metricas && (
        <div className="schedule-foot">
          <span>
            <Sparkles
              size={12}
              style={{ verticalAlign: 'middle', marginRight: 5 }}
            />
            Resultado da última geração:{' '}
            <b>{generationResult.grade.length} aulas</b> · Conflitos de horário:{' '}
            <b>{metricas.violacoes_fortes}</b> · Janelas vagas (professor:{' '}
            <b>{metricas.janelas_professor}</b>, turma:{' '}
            <b>{metricas.janelas_turma}</b>) · Concluído em{' '}
            <b>{metricas.tempo_execucao_segundos}s</b>
          </span>
          <span className="schedule-valid-pill">
            <Check size={12} /> Grade válida
          </span>
        </div>
      )}
    </section>
  )
}
