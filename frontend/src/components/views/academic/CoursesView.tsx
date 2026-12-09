import { useMemo } from 'react'
import type { Data, Row } from '../../shared/types'
import { AcademicModulePanel } from './AcademicModulePanel'

type CoursesViewProps = {
  data: Data
  search: string
  onCreate: () => void
  onEdit: (row: Row) => void
  onDelete: (row: Row) => void
}

export function CoursesView({
  data,
  search,
  onCreate,
  onEdit,
  onDelete,
}: CoursesViewProps) {
  const rows = useMemo(() => {
    const term = search.trim().toLowerCase()
    return data.academic.filter(r => {
      if (r.tipo !== 'Curso') return false
      if (!term) return true
      return Object.values(r).some(v => String(v).toLowerCase().includes(term))
    })
  }, [data.academic, search])

  const classesForCourse = (cursoId: string) =>
    data.academic.filter(r => r.tipo === 'Turma' && r.cursoId === cursoId).length

  return (
    <AcademicModulePanel
      title="Cursos"
      description="Cadastre os cursos e defina o nível de ensino correspondente."
      createLabel="Novo curso"
      emptyTitle="Nenhum curso cadastrado"
      emptyText='Clique em "Novo curso" para adicionar o primeiro cadastro.'
      headers={['Nome do curso', 'Nível de ensino', 'Turmas vinculadas']}
      rows={rows}
      onCreate={onCreate}
      onEdit={onEdit}
      onDelete={onDelete}
      renderCells={row => (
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
    />
  )
}
