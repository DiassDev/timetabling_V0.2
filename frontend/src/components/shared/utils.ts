import { useEffect, useState } from 'react'
import { lessonColors, weekDays } from './constants'
import type { Account, Data, Role, Row, ScheduledLesson, Screen } from './types'

export const id = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

export function toMinutes(value: string) {
  const [h, m] = String(value || '00:00')
    .split(':')
    .map(Number)
  return h * 60 + m
}

export function formatEndTime(start: string, duration: string | number): string {
  const total = toMinutes(start) + Number(duration || 50)
  const clamped = ((total % 1440) + 1440) % 1440
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0')
  const mm = String(clamped % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

export function getActiveDays(
  slots: Row[],
  lessons: ScheduledLesson[] = []
): string[] {
  const hasSaturday =
    slots.some(s => s.dia === 'Sábado') || lessons.some(l => l.dia === 'Sábado')
  return hasSaturday ? weekDays : weekDays.slice(0, 5)
}

export function getSubjectColorClass(subject: string): string {
  let hash = 0
  for (let i = 0; i < subject.length; i++) {
    hash = (hash * 31 + subject.charCodeAt(i)) >>> 0
  }
  return lessonColors[hash % lessonColors.length]
}

export function getTeacherShiftStats(
  data: Data,
  professorEmail: string,
  turno: string,
  excludeAllocationId?: string
): { availableSlots: number; allocatedLessons: number } {
  const shiftSlotIds = new Set(
    data.slots.filter(s => s.turno === turno).map(s => s.id)
  )
  const availableSlots = data.availability.filter(
    av =>
      av.email.toLowerCase() === professorEmail.toLowerCase() &&
      shiftSlotIds.has(av.slotId)
  ).length

  const shiftClassIds = new Set(
    data.academic
      .filter(a => a.tipo === 'Turma' && a.turno === turno)
      .map(a => a.id)
  )
  const allocatedLessons = data.allocations
    .filter(
      al =>
        al.id !== excludeAllocationId &&
        al.professor.toLowerCase() === professorEmail.toLowerCase() &&
        shiftClassIds.has(al.turma)
    )
    .reduce((acc, al) => acc + Number(al.aulas || 0), 0)

  return { availableSlots, allocatedLessons }
}

export const sectionFor = (s: Screen): keyof Data | undefined =>
  s === 'Alocações'
    ? 'allocations'
    : s === 'Disponibilidade'
      ? 'availability'
      : s === 'Cursos' || s === 'Turmas' || s === 'Disciplinas'
        ? 'academic'
        : s === 'Slots de horário'
          ? 'slots'
          : undefined

export function resolveAcademicName(data: Data, idOrName: string): string {
  if (!idOrName) return '—'
  const found = data.academic.find(
    a => a.id === idOrName || a.nome?.toLowerCase() === idOrName.toLowerCase()
  )
  return found?.nome || idOrName
}

export function resolveProfessorName(
  accounts: Account[],
  emailOrId: string
): string {
  if (!emailOrId) return '—'
  const found = accounts.find(
    a =>
      a.email.toLowerCase() === emailOrId.toLowerCase() ||
      a.id === emailOrId ||
      a.name.toLowerCase() === emailOrId.toLowerCase()
  )
  return found?.name || emailOrId
}

export function emptyHeading(s: Screen) {
  return s === 'Alocações'
    ? 'Nenhuma aula cadastrada ainda'
    : s === 'Disponibilidade'
      ? 'Nenhum horário informado ainda'
      : s === 'Cursos'
        ? 'Nenhum curso cadastrado ainda'
        : s === 'Turmas'
          ? 'Nenhuma turma cadastrada ainda'
          : s === 'Disciplinas'
            ? 'Nenhuma disciplina cadastrada ainda'
            : s === 'Slots de horário'
              ? 'Os horários-base ainda não foram definidos'
              : 'Nenhum registro encontrado'
}

export function emptyText(s: Screen) {
  return s === 'Alocações'
    ? 'Adicione uma aula escolhendo matéria, professor, turma e carga semanal.'
    : s === 'Disponibilidade'
      ? 'Adicione os horários em que pode dar aulas.'
      : s === 'Cursos'
        ? 'Cadastre os cursos e níveis de ensino da instituição.'
        : s === 'Turmas'
          ? 'Cadastre as turmas vinculadas aos cursos e turnos.'
          : s === 'Disciplinas'
            ? 'Cadastre as disciplinas ofertadas pela instituição.'
            : s === 'Slots de horário'
              ? 'Cadastre os horários em que as aulas acontecem.'
              : 'Adicione um registro para começar.'
}

export function screenDescription(s: Screen, role: Role) {
  if (s === 'Visão geral') {
    return 'Resumo do período letivo, andamento dos cadastros e resultado da última geração.'
  }
  if (s === 'Horários') {
    return role === 'PROFESSOR'
      ? 'Consulte sua grade semanal de aulas organizada por dia e horário.'
      : 'Visualize a grade por turma ou por professor, filtre por turno e exporte planilhas.'
  }
  if (s === 'Alocações') {
    return 'Defina professor, disciplina, turma e aulas por semana antes de gerar a grade.'
  }
  if (s === 'Disponibilidade') {
    return role === 'PROFESSOR'
      ? 'Marque na grade semanal os horários em que você pode lecionar.'
      : 'Consulte a disponibilidade declarada por cada professor nos turnos ativos.'
  }
  if (s === 'Cursos') {
    return 'Cadastre e gerencie os cursos e seus respectivos níveis de ensino.'
  }
  if (s === 'Turmas') {
    return 'Organize as turmas por curso, série/ano, turno e quantidade de alunos.'
  }
  if (s === 'Disciplinas') {
    return 'Gerencie as disciplinas disponíveis para alocação nas turmas.'
  }
  if (s === 'Slots de horário') {
    return 'Configure dias ativos, horário de início e duração dos tempos de aula.'
  }
  return 'Gerencie as contas de coordenadores e professores da instituição.'
}

export function useStoredState<T>(
  key: string,
  fallback: T
): [T, (value: T | ((old: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (!raw) return fallback

      const parsed: unknown = JSON.parse(raw)

      if (key === 'grade.accounts') {
        if (!Array.isArray(parsed)) return fallback
        return parsed.filter((a): a is Account =>
          Boolean(
            a &&
              typeof a.id === 'string' &&
              typeof a.name === 'string' &&
              typeof a.email === 'string' &&
              typeof a.password === 'string' &&
              ['ADMIN', 'COORDENADOR', 'PROFESSOR'].includes(a.role)
          )
        ) as T
      }

      if (key === 'grade.session') {
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          typeof (parsed as Account).id !== 'string'
        ) {
          return fallback
        }
      }

      if (key === 'grade.data') {
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return fallback
        }
        const source = parsed as Record<string, unknown>
        const safeRows = (val: unknown): Row[] =>
          Array.isArray(val)
            ? val
                .filter(
                  item =>
                    item &&
                    typeof item === 'object' &&
                    typeof (item as Row).id === 'string'
                )
                .map(
                  item =>
                    Object.fromEntries(
                      Object.entries(item as Row).map(([k, v]) => [
                        k,
                        String(v ?? ''),
                      ])
                    ) as Row
                )
            : []

        return {
          academic: safeRows(source.academic),
          slots: safeRows(source.slots),
          allocations: safeRows(source.allocations),
          availability: safeRows(source.availability),
        } as T
      }

      return parsed as T
    } catch {
      return fallback
    }
  })

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      /* Mantém a tela utilizável se o navegador bloquear o armazenamento. */
    }
  }, [key, value])

  return [value, setValue]
}
