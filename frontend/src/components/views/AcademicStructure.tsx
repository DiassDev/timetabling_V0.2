import { useMemo, useState } from 'react'
import { BookOpen, GraduationCap, Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import type { AcademicTab, Data, Row } from '../shared/types'
import { EmptyState } from '../ui/EmptyState'

type AcademicStructureProps = {
  data: Data
  search: string
  onCreate: (tipo: AcademicTab) => void
  onEdit: (row: Row) => void
  onDelete: (row: Row) => void
}

const tabs: { key: AcademicTab; label: string; icon: typeof GraduationCap }[] = [
  { key: 'Curso', label: 'Cursos', icon: GraduationCap },
  { key: 'Turma', label: 'Turmas', icon: Layers },
  { key: 'Disciplina', label: 'Disciplinas', icon: BookOpen },
]

export function AcademicStructure({
  data,
  search,
  onCreate,
  onEdit,
  onDelete,
}: AcademicStructureProps) {
  const [activeTab, setActiveTab] = useState<AcademicTab>('Curso')

  const counts = useMemo(
    () => ({
      Curso: data.academic.filter(r => r.tipo === 'Curso').length,
      Turma: data.academic.filter(r => r.tipo === 'Turma').length,
      Disciplina: data.academic.filter(r => r.tipo === 'Disciplina').length,
    }),
    [data.academic]
  )

  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return data.academic.filter(r => {
      if (r.tipo !== activeTab) return false
      if (!term) return true
      return Object.values(r).some(v => String(v).toLowerCase().includes(term))
    })
  }, [data.academic, activeTab, search])

  const courseName = (cursoId?: string) =>
    data.academic.find(r => r.tipo === 'Curso' && r.id === cursoId)?.nome ||
    '—'

  const classesForCourse = (cursoId: string) =>
    data.academic.filter(r => r.tipo === 'Turma' && r.cursoId === cursoId).length

  const allocationsForTurma = (turmaId: string) =>
    data.allocations
      .filter(a => a.turma === turmaId)
      .reduce((acc, a) => acc + Number(a.aulas || 0), 0)

  const allocationsForDiscipline = (discId: string) =>
    data.allocations.filter(a => a.materia === discId).length

  const createLabel =
    activeTab === 'Curso'
      ? 'Novo curso'
      : activeTab === 'Turma'
        ? 'Nova turma'
        : 'Nova disciplina'

  return (
    <section className="table-panel">
      <div className="table-title">
        <div>
          <h2>Estrutura acadêmica</h2>
          <p>
            Cadastre os cursos, turmas por turno e disciplinas disponíveis na
            instituição.
          </p>
        </div>
        <button
          type="button"
          className="btn primary"
          onClick={() => onCreate(activeTab)}
        >
          <Plus size={15} />
          {createLabel}
        </button>
      </div>

      <div className="tabs-bar" role="tablist" aria-label="Categorias acadêmicas">
        {tabs.map(t => {
          const Icon = t.icon
          const selected = activeTab === t.key
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={selected}
              className={'tab-pill ' + (selected ? 'active' : '')}
              onClick={() => setActiveTab(t.key)}
            >
              <Icon size={15} />
              {t.label}
              <span className="tab-count">{counts[t.key]}</span>
            </button>
          )
        })}
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {activeTab === 'Curso' && (
                <>
                  <th>Nome do curso</th>
                  <th>Nível de ensino</th>
                  <th>Turmas vinculadas</th>
                </>
              )}
              {activeTab === 'Turma' && (
                <>
                  <th>Turma</th>
                  <th>Curso</th>
                  <th>Série / Ano</th>
                  <th>Turno</th>
                  <th>Alunos</th>
                  <th>Aulas alocadas</th>
                </>
              )}
              {activeTab === 'Disciplina' && (
                <>
                  <th>Nome da disciplina</th>
                  <th>Observações</th>
                  <th>Alocações</th>
                </>
              )}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                {activeTab === 'Curso' && (
                  <>
                    <td>
                      <strong>{row.nome}</strong>
                    </td>
                    <td>
                      {row.nivelEnsino === 'MEDIO'
                        ? 'Ensino Médio'
                        : row.nivelEnsino === 'FUNDAMENTAL'
                          ? 'Ensino Fundamental'
                          : row.detalhes || '—'}
                    </td>
                    <td>{classesForCourse(row.id)}</td>
                  </>
                )}
                {activeTab === 'Turma' && (
                  <>
                    <td>
                      <strong>{row.nome}</strong>
                    </td>
                    <td>{courseName(row.cursoId)}</td>
                    <td>{row.serie || '—'}</td>
                    <td>
                      <span className={`shift-badge ${row.turno?.toLowerCase() || ''}`}>
                        {row.turno || '—'}
                      </span>
                    </td>
                    <td>{row.qtdAlunos || '—'}</td>
                    <td>{allocationsForTurma(row.id)} aulas/sem</td>
                  </>
                )}
                {activeTab === 'Disciplina' && (
                  <>
                    <td>
                      <strong>{row.nome}</strong>
                    </td>
                    <td>{row.detalhes || '—'}</td>
                    <td>{allocationsForDiscipline(row.id)} turmas</td>
                  </>
                )}
                <td className="row-controls">
                  <button
                    type="button"
                    className="icon"
                    title="Editar"
                    aria-label={`Editar ${row.nome}`}
                    onClick={() => onEdit(row)}
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    className="icon danger"
                    title="Remover"
                    aria-label={`Remover ${row.nome}`}
                    onClick={() => onDelete(row)}
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length === 0 && (
        <EmptyState
          title={`Nenhum registro em ${tabs.find(t => t.key === activeTab)?.label}`}
          text={`Clique em "${createLabel}" para adicionar o primeiro cadastro.`}
        />
      )}
    </section>
  )
}
