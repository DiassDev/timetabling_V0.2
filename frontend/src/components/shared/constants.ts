import {
  BookMarked,
  BookOpen,
  CalendarDays,
  Clock3,
  GraduationCap,
  Layers,
  LayoutDashboard,
  Settings2,
  Users,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { Data, Role, Screen } from './types'

export const labels: Record<Role, string> = {
  ADMIN: 'Administrador',
  COORDENADOR: 'Coordenador',
  PROFESSOR: 'Professor',
}

export const weekDays = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
]

export const turns = ['Manhã', 'Tarde', 'Noite'] as const

export const lessonColors = [
  'blue',
  'peach',
  'green',
  'purple',
  'amber',
  'teal',
  'rose',
  'indigo',
] as const

export const screens: Record<Role, Array<[Screen, LucideIcon]>> = {
  ADMIN: [
    ['Visão geral', LayoutDashboard],
    ['Horários', CalendarDays],
    ['Slots de horário', Settings2],
    ['Usuários', Users],
  ],
  COORDENADOR: [
    ['Visão geral', LayoutDashboard],
    ['Horários', CalendarDays],
    ['Alocações', BookOpen],
    ['Disponibilidade', Clock3],
    ['Slots de horário', Settings2],
  ],
  PROFESSOR: [
    ['Horários', CalendarDays],
    ['Disponibilidade', Clock3],
  ],
}

export const academicScreens: Partial<Record<Role, Array<[Screen, LucideIcon]>>> = {
  COORDENADOR: [
    ['Cursos', GraduationCap],
    ['Turmas', Layers],
    ['Disciplinas', BookMarked],
  ],
}

export const emptyData: Data = {
  academic: [],
  slots: [],
  allocations: [],
  availability: [],
}
