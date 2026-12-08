import { useEffect, useMemo, useState } from 'react'
import { AlertCircle, Check, Clock3, RotateCcw, Save } from 'lucide-react'
import { turns } from '../shared/constants'
import type { Account, Data, Role, Row } from '../shared/types'
import { formatEndTime, getActiveDays, id } from '../shared/utils'
import { EmptyState } from '../ui/EmptyState'

type AvailabilityProps = {
  data: Data
  accounts: Account[]
  role: Role
  email: string
  onChange: (availability: Row[]) => void | Promise<unknown>
}

export function Availability({
  data,
  accounts,
  role,
  email,
  onChange,
}: AvailabilityProps) {
  const teacher = role === 'PROFESSOR'
  const professors = accounts.filter(a => a.role === 'PROFESSOR')
  const [selected, setSelected] = useState(
    teacher ? email : professors[0]?.email || ''
  )
  const [turn, setTurn] = useState<string>(
    () => turns.find(t => data.slots.some(s => s.turno === t)) || 'Manhã'
  )
  const [saving, setSaving] = useState(false)

  const target = teacher ? email : selected
  const savedIds = useMemo(
    () => data.availability.filter(a => a.email === target).map(a => a.slotId),
    [data.availability, target]
  )
  const [draftIds, setDraftIds] = useState<string[]>(savedIds)

  useEffect(() => {
    setDraftIds(savedIds)
  }, [savedIds])

  const hasUnsavedChanges = useMemo(() => {
    if (!teacher) return false
    if (draftIds.length !== savedIds.length) return true
    const savedSet = new Set(savedIds)
    return draftIds.some(slotId => !savedSet.has(slotId))
  }, [teacher, draftIds, savedIds])

  const marked = useMemo(
    () => new Set(teacher ? draftIds : savedIds),
    [teacher, draftIds, savedIds]
  )

  const activeSlots = data.slots.filter(s => s.turno === turn)
  const times = [...new Set(activeSlots.map(s => s.inicio))].sort()
  const days = useMemo(() => getActiveDays(activeSlots), [activeSlots])
  const markedInTurn = activeSlots.filter(s => marked.has(s.id)).length

  const allocatedInTurn = useMemo(() => {
    if (!target) return 0
    const shiftClassIds = new Set(
      data.academic
        .filter(a => a.tipo === 'Turma' && a.turno === turn)
        .map(a => a.id)
    )
    return data.allocations
      .filter(
        al =>
          al.professor.toLowerCase() === target.toLowerCase() &&
          shiftClassIds.has(al.turma)
      )
      .reduce((acc, al) => acc + Number(al.aulas || 0), 0)
  }, [data.academic, data.allocations, target, turn])

  const toggle = (slotId: string) => {
    if (!teacher) return
    setDraftIds(prev =>
      prev.includes(slotId)
        ? prev.filter(s => s !== slotId)
        : [...prev, slotId]
    )
  }

  const setTurn_ = (available: boolean) => {
    if (!teacher) return
    const ids = new Set(activeSlots.map(s => s.id))
    setDraftIds(prev => {
      const others = prev.filter(s => !ids.has(s))
      return available ? [...others, ...activeSlots.map(s => s.id)] : others
    })
  }

  const discard = () => {
    setDraftIds(savedIds)
  }

  const save = async () => {
    if (!teacher || saving || !hasUnsavedChanges) return
    setSaving(true)
    try {
      const others = data.availability.filter(a => a.email !== email)
      await onChange([
        ...others,
        ...draftIds.map(slotId => ({ id: id(), email, slotId })),
      ])
    } finally {
      setSaving(false)
    }
  }

  if (!data.slots.length) {
    return (
      <section className="schedule">
        <EmptyState
          title="Nenhum horário-base cadastrado"
          text="A coordenação ou administração precisa cadastrar os horários-base antes de informar disponibilidade."
        />
      </section>
    )
  }

  return (
    <section className="schedule">
      <div className="toolbar">
        <div className="toolbar-group">
          <span className="select">
            <Clock3 size={14} /> {marked.size} de {data.slots.length} tempos
            disponíveis
          </span>
          {!teacher && (
            <div className="table-actions">
              <select
                aria-label="Selecionar professor"
                value={selected}
                onChange={e => setSelected(e.target.value)}
              >
                {professors.length === 0 && (
                  <option value="">Nenhum professor cadastrado</option>
                )}
                {professors.map(p => (
                  <option key={p.email} value={p.email}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          <span className="pill-info">
            {turn}: <b>{markedInTurn}</b>/{activeSlots.length} disponíveis
            {allocatedInTurn > 0 && ` · ${allocatedInTurn} alocadas`}
          </span>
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
          {teacher && activeSlots.length > 0 && (
            <>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setTurn_(true)}
              >
                Marcar turno
              </button>
              <button
                type="button"
                className="btn secondary"
                onClick={() => setTurn_(false)}
              >
                Limpar turno
              </button>
            </>
          )}
          {teacher && (
            <button
              type="button"
              className="btn primary"
              onClick={save}
              disabled={saving || !hasUnsavedChanges}
            >
              <Save size={14} />
              {saving ? 'Salvando...' : 'Salvar disponibilidade'}
            </button>
          )}
        </div>
      </div>

      {hasUnsavedChanges && (
        <div className="unsaved-bar" role="status">
          <span>
            <AlertCircle size={15} />
            Você possui alterações não salvas na sua disponibilidade.
          </span>
          <div className="toolbar-group">
            <button
              type="button"
              className="btn secondary"
              onClick={discard}
              disabled={saving}
            >
              <RotateCcw size={13} /> Descartar
            </button>
            <button
              type="button"
              className="btn primary"
              onClick={save}
              disabled={saving}
            >
              <Save size={13} /> Salvar agora
            </button>
          </div>
        </div>
      )}

      <div className="weekbar">
        <strong>
          {teacher
            ? 'Clique nos horários em que você pode lecionar'
            : `Disponibilidade informada · ${
                professors.find(p => p.email === target)?.name || 'Professor'
              }`}
        </strong>
        <span className="legend">
          <i /> Disponível
        </span>
      </div>

      {activeSlots.length === 0 ? (
        <EmptyState
          title={`Sem horários no turno ${turn}`}
          text="Escolha outro turno acima para consultar ou informar disponibilidade."
        />
      ) : (
        <div className="grid-scroll">
          <div
            className="grid"
            style={{
              gridTemplateColumns: `92px repeat(${days.length}, minmax(140px, 1fr))`,
            }}
          >
            <div className="time-head">HORÁRIO</div>
            {days.map(d => (
              <div className="day" key={d}>
                {d.replace('-feira', '').toUpperCase()}
              </div>
            ))}
            {times.map((time, idx) => {
              const duration =
                activeSlots.find(s => s.inicio === time)?.duracao || '50'
              const endTime = formatEndTime(time, duration)
              return (
                <div className="row" key={time}>
                  <div className="time">
                    <span className="time-order">{idx + 1}º</span>
                    <b>{time}</b>
                    <small>até {endTime}</small>
                  </div>
                  {days.map(d => {
                    const slot = activeSlots.find(
                      s => s.dia === d && s.inicio === time
                    )
                    if (!slot) return <div className="cell" key={d} />
                    const on = marked.has(slot.id)
                    return (
                      <div className="cell" key={d}>
                        <button
                          type="button"
                          className={'avail-cell ' + (on ? 'on' : '')}
                          disabled={!teacher}
                          aria-pressed={on}
                          onClick={() => toggle(slot.id)}
                        >
                          {on ? (
                            <>
                              <Check size={14} /> Disponível
                            </>
                          ) : (
                            'Indisponível'
                          )}
                        </button>
                      </div>
                    )
                  })}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </section>
  )
}
