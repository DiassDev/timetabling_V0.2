import { useMemo, useState } from 'react'
import { Pencil, Plus, Trash2 } from 'lucide-react'
import { turns } from '../shared/constants'
import type { Role, Row } from '../shared/types'
import { formatEndTime } from '../shared/utils'
import { EmptyState } from '../ui/EmptyState'

type RecordsTableProps = {
  rows: Row[]
  role: Role
  onCreate: () => void
  onEdit: (row: Row) => void
  onDelete: (row: Row) => void
}

export function RecordsTable({
  rows,
  role,
  onCreate,
  onEdit,
  onDelete,
}: RecordsTableProps) {
  const [turnFilter, setTurnFilter] = useState<string>('Todos')

  const filtered = useMemo(() => {
    const list =
      turnFilter === 'Todos' ? rows : rows.filter(r => r.turno === turnFilter)
    return [...list].sort((a, b) =>
      `${a.dia}-${a.inicio}`.localeCompare(`${b.dia}-${b.inicio}`)
    )
  }, [rows, turnFilter])

  const activeDaysCount = useMemo(
    () => new Set(rows.map(r => r.dia)).size,
    [rows]
  )

  const canEdit = role !== 'PROFESSOR'

  return (
    <section className="table-panel">
      <div className="table-title">
        <div>
          <h2>Horários-base da escola</h2>
          <p>
            Defina os dias ativos, horário de início e duração de cada tempo de
            aula sem sobreposição.
          </p>
        </div>
        {canEdit && (
          <button type="button" className="btn primary" onClick={onCreate}>
            <Plus size={15} />
            Novo slot
          </button>
        )}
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

        <span className="pill-info">
          <b>{filtered.length}</b> horários · <b>{activeDaysCount}</b> dias
          ativos
        </span>
      </div>

      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Dia da semana</th>
              <th>Turno</th>
              <th>Horário</th>
              <th>Duração</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {filtered.map(row => (
              <tr key={row.id}>
                <td>
                  <strong>{row.dia}</strong>
                </td>
                <td>
                  <span
                    className={`shift-badge ${row.turno?.toLowerCase() || ''}`}
                  >
                    {row.turno}
                  </span>
                </td>
                <td>
                  <b>{row.inicio}</b> – {formatEndTime(row.inicio, row.duracao)}
                </td>
                <td>{row.duracao} min</td>
                <td className="row-controls">
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        className="icon"
                        title="Editar horário"
                        aria-label={`Editar horário ${row.dia} ${row.inicio}`}
                        onClick={() => onEdit(row)}
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon danger"
                        title="Remover horário"
                        aria-label={`Remover horário ${row.dia} ${row.inicio}`}
                        onClick={() => onDelete(row)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {filtered.length === 0 && (
        <EmptyState
          title="Nenhum horário-base cadastrado"
          text="Cadastre os horários em que as aulas acontecem para liberar disponibilidade e geração."
        />
      )}
    </section>
  )
}
