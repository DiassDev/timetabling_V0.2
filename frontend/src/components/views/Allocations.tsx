import { useMemo, useState } from 'react'
import { AlertTriangle, CheckCircle2, Pencil, Plus, Trash2 } from 'lucide-react'
import { turns } from '../shared/constants'
import type { Account, Data, Row } from '../shared/types'
import {
  getTeacherShiftStats,
  resolveAcademicName,
  resolveProfessorName,
} from '../shared/utils'
import { EmptyState } from '../ui/EmptyState'

type AllocationsProps = {
  data: Data
  accounts: Account[]
  search: string
  onCreate: () => void
  onEdit: (row: Row) => void
  onDelete: (row: Row) => void
}

export function Allocations({
  data,
  accounts,
  search,
  onCreate,
  onEdit,
  onDelete,
}: AllocationsProps) {
  const [turnFilter, setTurnFilter] = useState<string>('Todos')
  const [turmaFilter, setTurmaFilter] = useState<string>('')
  const [professorFilter, setProfessorFilter] = useState<string>('')

  const turmas = useMemo(
    () => data.academic.filter(a => a.tipo === 'Turma'),
    [data.academic]
  )
  const professors = useMemo(
    () => accounts.filter(a => a.role === 'PROFESSOR'),
    [accounts]
  )

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return data.allocations.filter(row => {
      const turma = turmas.find(t => t.id === row.turma)
      if (turnFilter !== 'Todos' && turma?.turno !== turnFilter) return false
      if (turmaFilter && row.turma !== turmaFilter) return false
      if (professorFilter && row.professor !== professorFilter) return false
      if (!term) return true
      const materiaName = resolveAcademicName(data, row.materia).toLowerCase()
      const profName = resolveProfessorName(accounts, row.professor).toLowerCase()
      const turmaName = resolveAcademicName(data, row.turma).toLowerCase()
      return (
        materiaName.includes(term) ||
        profName.includes(term) ||
        turmaName.includes(term)
      )
    })
  }, [
    data,
    accounts,
    turmas,
    turnFilter,
    turmaFilter,
    professorFilter,
    search,
  ])

  const totalWeeklyLessons = useMemo(
    () => rows.reduce((acc, r) => acc + Number(r.aulas || 0), 0),
    [rows]
  )

  return (
    <section className="table-panel">
      <div className="table-title">
        <div>
          <h2>Alocações de aulas</h2>
          <p>
            Defina quem leciona cada disciplina em cada turma e a carga horária
            semanal. O gerador decidirá apenas os horários.
          </p>
        </div>
        <button type="button" className="btn primary" onClick={onCreate}>
          <Plus size={15} />
          Nova alocação
        </button>
      </div>

      <div className="filter-bar">
        <div className="seg" role="group" aria-label="Filtrar por turno">
          {['Todos', ...turns].map(t => (
            <button
              key={t}
              type="button"
              className={turnFilter === t ? 'on' : ''}
              onClick={() => setTurnFilter(t)}
            >
              {t}
            </button>
          ))}
        </div>

        <div className="filter-selects">
          <select
            aria-label="Filtrar por turma"
            value={turmaFilter}
            onChange={e => setTurmaFilter(e.target.value)}
          >
            <option value="">Todas as turmas</option>
            {turmas.map(t => (
              <option key={t.id} value={t.id}>
                {t.nome} ({t.turno})
              </option>
            ))}
          </select>

          <select
            aria-label="Filtrar por professor"
            value={professorFilter}
            onChange={e => setProfessorFilter(e.target.value)}
          >
            <option value="">Todos os professores</option>
            {professors.map(p => (
              <option key={p.email} value={p.email}>
                {p.name}
              </option>
            ))}
          </select>

          <span className="pill-info">
            <b>{rows.length}</b> alocações · <b>{totalWeeklyLessons}</b>{' '}
            aulas/semana
          </span>
        </div>
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Disciplina</th>
              <th>Professor</th>
              <th>Turma</th>
              <th>Turno</th>
              <th>Aulas / semana</th>
              <th>Disponibilidade no turno</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(row => {
              const turma = turmas.find(t => t.id === row.turma)
              const turno = turma?.turno || 'Manhã'
              const stats = getTeacherShiftStats(data, row.professor, turno)
              const compatible = stats.availableSlots >= stats.allocatedLessons

              return (
                <tr key={row.id}>
                  <td>
                    <strong>{resolveAcademicName(data, row.materia)}</strong>
                  </td>
                  <td>{resolveProfessorName(accounts, row.professor)}</td>
                  <td>{resolveAcademicName(data, row.turma)}</td>
                  <td>
                    <span className={`shift-badge ${turno.toLowerCase()}`}>
                      {turno}
                    </span>
                  </td>
                  <td>
                    <b>{row.aulas}</b> aulas
                  </td>
                  <td>
                    <span
                      className={
                        compatible ? 'status-badge ok' : 'status-badge warn'
                      }
                      title={`${stats.allocatedLessons} aulas alocadas no turno vs ${stats.availableSlots} horários disponíveis`}
                    >
                      {compatible ? (
                        <CheckCircle2 size={13} />
                      ) : (
                        <AlertTriangle size={13} />
                      )}
                      {stats.allocatedLessons}/{stats.availableSlots} tempos
                    </span>
                  </td>
                  <td className="row-controls">
                    <button
                      type="button"
                      className="icon"
                      title="Editar alocação"
                      aria-label="Editar alocação"
                      onClick={() => onEdit(row)}
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon danger"
                      title="Remover alocação"
                      aria-label="Remover alocação"
                      onClick={() => onDelete(row)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {rows.length === 0 && (
        <EmptyState
          title="Nenhuma alocação encontrada"
          text="Cadastre uma alocação escolhendo disciplina, professor, turma e quantidade de aulas semanais."
        />
      )}
    </section>
  )
}
