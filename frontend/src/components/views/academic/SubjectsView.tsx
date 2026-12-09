import { useMemo } from 'react'
import type { Data, Row } from '../../shared/types'
import { AcademicModulePanel } from './AcademicModulePanel'

type SubjectsViewProps = {
  data: Data
  search: string
  onCreate: () => void
  onEdit: (row: Row) => void
  onDelete: (row: Row) => void
}

export function SubjectsView({
  data,
  search,
  onCreate,
  onEdit,
  onDelete,
}: SubjectsViewProps) {
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return data.academic.filter(r => {
      if (r.tipo !== 'Disciplina') return false
      if (!term) return true
      return Object.values(r).some(v => String(v).toLowerCase().includes(term))
    })
  }, [data.academic, search])

  const allocationsForDiscipline = (discId: string) =>
    data.allocations.filter(a => a.materia === discId).length

  return (
    <AcademicModulePanel
      title="Disciplinas"
      description="Cadastre as disciplinas ofertadas pela instituição para alocação nas turmas."
      createLabel="Nova disciplina"
      emptyTitle="Nenhuma disciplina cadastrada"
      emptyText='Clique em "Nova disciplina" para adicionar o primeiro cadastro.'
      headers={['Nome da disciplina', 'Observações', 'Alocações']}
      rows={rows}
      onCreate={onCreate}
      onEdit={onEdit}
      onDelete={onDelete}
      renderCells={row => (
        <>
          <td>
            <strong>{row.nome}</strong>
          </td>
          <td>{row.detalhes || '—'}</td>
          <td>{allocationsForDiscipline(row.id)} turmas</td>
        </>
      )}
    />
  )
}
