import type { ReactNode } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import type { Row } from '../../shared/types'
import { EmptyState } from '../../ui/EmptyState'

type AcademicModulePanelProps = {
  title: string
  description: string
  createLabel: string
  emptyTitle: string
  emptyText: string
  headers: string[]
  rows: Row[]
  renderCells: (row: Row) => ReactNode
  onCreate: () => void
  onEdit: (row: Row) => void
  onDelete: (row: Row) => void
}

export function AcademicModulePanel({
  title,
  description,
  createLabel,
  emptyTitle,
  emptyText,
  headers,
  rows,
  renderCells,
  onCreate,
  onEdit,
  onDelete,
}: AcademicModulePanelProps) {
  return (
    <section className="table-panel">
      <div className="table-title">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <button type="button" className="btn primary" onClick={onCreate}>
          <Plus size={15} />
          {createLabel}
        </button>
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              {headers.map(h => (
                <th key={h}>{h}</th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map(row => (
              <tr key={row.id}>
                {renderCells(row)}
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

      {rows.length === 0 && <EmptyState title={emptyTitle} text={emptyText} />}
    </section>
  )
}
