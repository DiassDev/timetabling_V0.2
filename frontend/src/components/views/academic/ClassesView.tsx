import { useMemo } from 'react'
import type { Data, Row } from '../../shared/types'
import { AcademicModulePanel } from './AcademicModulePanel'

type ClassesViewProps = {
  data: Data
  search: string
  onCreate: () => void
  onEdit: (row: Row) => void
  onDelete: (row: Row) => void
}

export function ClassesView({
  data,
  search,
  onCreate,
  onEdit,
  onDelete,
}: ClassesViewProps) {
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return data.academic.filter(r => {
      if (r.tipo !== 'Turma') return false
      if (!term) return true
      return Object.values(r).some(v => String(v).toLowerCase().includes(term))
    })
  }, [data.academic, search])

  const courseName = (cursoId?: string) =>
    data.academic.find(r => r.tipo === 'Curso' && r.id === cursoId)?.nome || '—'

  const allocationsForTurma = (turmaId: string) =>
    data.allocations
      .filter(a => a.turma === turmaId)
      .reduce((acc, a) => acc + Number(a.aulas || 0), 0)

  return (
    <AcademicModulePanel
      title="Turmas"
      description="Gerencie as turmas por curso, série/ano, turno e quantidade de alunos."
      createLabel="Nova turma"
      emptyTitle="Nenhuma turma cadastrada"
      emptyText='Clique em "Nova turma" para adicionar o primeiro cadastro.'
      headers={[
        'Turma',
        'Curso',
        'Série / Ano',
        'Turno',
        'Alunos',
        'Aulas alocadas',
      ]}
      rows={rows}
      onCreate={onCreate}
      onEdit={onEdit}
      onDelete={onDelete}
      renderCells={row => (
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
    />
  )
}
