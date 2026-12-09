import { useCallback, useEffect, useMemo, useState } from 'react'
import { Login } from './components/auth/Login'
import { Footer } from './components/layout/Footer'
import { Header } from './components/layout/Header'
import { PageHeader } from './components/layout/PageHeader'
import { Sidebar } from './components/layout/Sidebar'
import { ConfirmModal } from './components/modals/ConfirmModal'
import { EditorModal } from './components/modals/EditorModal'
import { HelpModal } from './components/modals/HelpModal'
import { api, toGenerationResult } from './components/shared/api'
import type { ServerState } from './components/shared/api'
import { emptyData, labels, weekDays } from './components/shared/constants'
import type {
  AcademicTab,
  Account,
  Data,
  ExportFormat,
  GenerationResult,
  Role,
  Row,
  Screen,
  ToastState,
  ToastType,
} from './components/shared/types'
import {
  id,
  resolveAcademicName,
  resolveProfessorName,
  sectionFor,
  toMinutes,
  useStoredState,
} from './components/shared/utils'
import { Toast } from './components/ui/Toast'
import { ClassesView } from './components/views/academic/ClassesView'
import { CoursesView } from './components/views/academic/CoursesView'
import { SubjectsView } from './components/views/academic/SubjectsView'
import { Allocations } from './components/views/Allocations'
import { Availability } from './components/views/Availability'
import { Dashboard } from './components/views/Dashboard'
import { RecordsTable } from './components/views/RecordsTable'
import { Schedule } from './components/views/Schedule'
import { UsersManagement } from './components/views/UsersManagement'

type PendingConfirm = {
  title: string
  message: string
  confirmLabel: string
  action: () => Promise<void>
}

export default function App() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [data, setData] = useState<Data>(emptyData)
  const [periodoLetivoId, setPeriodoLetivoId] = useState<number | null>(null)
  const [periodoLetivoRotulo, setPeriodoLetivoRotulo] = useState('')
  const [generationResult, setGenerationResult] =
    useState<GenerationResult | null>(null)
  const [session, setSession] = useStoredState<Account | null>(
    'grade.session',
    null
  )
  const [loaded, setLoaded] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [needsAdminSetup, setNeedsAdminSetup] = useState(false)

  const [screen, setScreen] = useState<Screen>('Horários')
  const [screenHistory, setScreenHistory] = useState<Screen[]>([])
  const [toast, setToast] = useState<ToastState>(null)
  const [mobile, setMobile] = useState(false)
  const [editor, setEditor] = useState<Row | null>(null)
  const [confirmState, setConfirmState] = useState<PendingConfirm | null>(null)
  const [confirmBusy, setConfirmBusy] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginRole, setLoginRole] = useState<Role>('COORDENADOR')
  const [isGenerating, setIsGenerating] = useState(false)

  const notify = useCallback((message: string, type: ToastType = 'success') => {
    setToast({ message, type })
    window.setTimeout(() => {
      setToast(curr => (curr?.message === message ? null : curr))
    }, 3600)
  }, [])

  const applyState = useCallback((state: ServerState) => {
    setAccounts(state.accounts)
    setData({
      slots: state.slots,
      academic: state.academic,
      allocations: state.allocations,
      availability: state.availability,
    })
    setPeriodoLetivoId(state.periodoLetivoId)
    setPeriodoLetivoRotulo(state.periodoLetivoRotulo)
    setGenerationResult(state.generation)
  }, [])

  const reload = useCallback(async () => {
    try {
      const status = await api.checkSession()
      setNeedsAdminSetup(status.needs_admin_setup)
      if (status.authenticated && status.user) {
        applyState(await api.loadState())
        setSession(status.user)
        setScreen(status.user.role === 'PROFESSOR' ? 'Horários' : 'Visão geral')
      } else {
        setSession(null)
        setAccounts([])
        setData(emptyData)
        setPeriodoLetivoId(null)
        setPeriodoLetivoRotulo('')
        setGenerationResult(null)
      }
      setLoadError('')
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoaded(true)
    }
  }, [applyState, setSession])

  useEffect(() => {
    reload()
  }, [reload])

  const mutate = async (
    action: () => Promise<ServerState>,
    success: string
  ): Promise<boolean> => {
    try {
      applyState(await action())
      if (success) notify(success, 'success')
      return true
    } catch (err) {
      notify(err instanceof Error ? err.message : String(err), 'error')
      return false
    }
  }

  const active = session && accounts.find(a => a.id === session.id)
  const role = active?.role
  const isFirst = loaded && !loadError && needsAdminSetup

  const go = (next: Screen) => {
    if (next !== screen) setScreenHistory(old => [...old, screen])
    setScreen(next)
    setMobile(false)
    setSearch('')
  }

  const goBack = () => {
    const previous = screenHistory[screenHistory.length - 1]
    if (!previous) return
    setScreenHistory(old => old.slice(0, -1))
    setScreen(previous)
    setMobile(false)
    setSearch('')
  }

  const createAccount = async (account: Account) => {
    try {
      const { account: created, state } = await api.createAccount({
        email: account.email,
        password: account.password || '',
        role: account.role,
      })
      applyState(state)
      setSession(created)
      setNeedsAdminSetup(false)
      setScreen(created.role === 'PROFESSOR' ? 'Horários' : 'Visão geral')
      notify('Acesso de administrador criado com sucesso.', 'success')
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : String(err))
    }
  }

  const logout = async () => {
    try {
      await api.logout()
    } catch {
      // Limpa a sessão local mesmo se a chamada falhar
    }
    setSession(null)
    setAccounts([])
    setData(emptyData)
    setPeriodoLetivoId(null)
    setPeriodoLetivoRotulo('')
    setGenerationResult(null)
    setScreenHistory([])
    setLoginError('')
    reload()
  }

  const requestResetAll = () => {
    if (role !== 'ADMIN') return
    setConfirmState({
      title: 'Limpar dados do navegador',
      message:
        'Isso encerrará sua sessão atual e limpará as preferências salvas neste navegador. Os cadastros do banco de dados serão mantidos.',
      confirmLabel: 'Limpar e sair',
      action: async () => {
        try {
          await api.logout()
        } catch {
          // Prossegue com a limpeza local
        }
        ;[
          'grade.accounts',
          'grade.data',
          'grade.session',
          'grade.generation',
          'grade.admin_setup_completed',
        ].forEach(key => localStorage.removeItem(key))
        setSession(null)
        setScreen('Horários')
        setScreenHistory([])
        setEditor(null)
        setSearch('')
        await reload()
        notify('Navegador limpo. Entre novamente para continuar.', 'info')
      },
    })
  }

  const requestDeleteRow = (section: keyof Data, row: Row, label: string) => {
    setConfirmState({
      title: 'Confirmar remoção',
      message: `Deseja remover "${label}"? Esta ação não pode ser desfeita.`,
      confirmLabel: 'Remover',
      action: async () => {
        await mutate(() => api.deleteRow(section, row.id), 'Registro removido.')
      },
    })
  }

  const requestDeleteAccount = (accountId: string) => {
    const acc = accounts.find(a => a.id === accountId)
    setConfirmState({
      title: 'Remover acesso',
      message: `Deseja remover o acesso de "${acc?.name || acc?.email || 'usuário'}"?`,
      confirmLabel: 'Remover acesso',
      action: async () => {
        await mutate(() => api.deleteAccount(accountId), 'Acesso removido.')
      },
    })
  }

  const runConfirm = async () => {
    if (!confirmState || confirmBusy) return
    setConfirmBusy(true)
    try {
      await confirmState.action()
      setConfirmState(null)
    } finally {
      setConfirmBusy(false)
    }
  }

  const visibleSlots = useMemo(() => {
    const term = search.trim().toLowerCase()
    return term
      ? data.slots.filter(row =>
          Object.values(row).some(v => String(v).toLowerCase().includes(term))
        )
      : data.slots
  }, [data.slots, search])

  if (!loaded) {
    return (
      <div className="app-error">
        <section>
          <p>Carregando dados da escola…</p>
        </section>
      </div>
    )
  }

  if (loadError && !active) {
    return (
      <div className="app-error">
        <section>
          <h1>Servidor indisponível</h1>
          <p>{loadError}</p>
          <button type="button" onClick={reload}>
            Tentar novamente
          </button>
        </section>
      </div>
    )
  }

  if (!active) {
    return (
      <Login
        first={isFirst}
        accounts={accounts}
        onCreate={createAccount}
        onLogin={async (email, password, wanted) => {
          try {
            const found = await api.login(email, password, wanted)
            applyState(await api.loadState())
            setSession(found)
            setNeedsAdminSetup(false)
            setScreen(found.role === 'PROFESSOR' ? 'Horários' : 'Visão geral')
            setLoginError('')
          } catch (err) {
            const body = (err as Error & {
              body?: { motivo?: string; papel?: Role }
            }).body
            if (body?.motivo === 'email') {
              setLoginError(
                'Não encontramos esse e-mail. Peça ao administrador para criar seu acesso.'
              )
            } else if (body?.motivo === 'perfil' && body.papel) {
              setLoginError(
                `Este e-mail está cadastrado como ${labels[body.papel]}. Escolha esse perfil para entrar.`
              )
            } else if (body?.motivo === 'senha') {
              setLoginError(
                'A senha não confere. Tente novamente ou peça ajuda ao administrador.'
              )
            } else {
              setLoginError(err instanceof Error ? err.message : String(err))
            }
          }
        }}
        error={loginError}
        role={loginRole}
        setRole={setLoginRole}
      />
    )
  }

  const handleGenerateSchedule = async () => {
    if (isGenerating || role === 'PROFESSOR') return
    if (!periodoLetivoId) {
      notify('Nenhum período letivo ativo encontrado.', 'error')
      return
    }
    setIsGenerating(true)
    try {
      const body = await api.generate(periodoLetivoId, active.id)
      const result = toGenerationResult(body, accounts)!
      setGenerationResult(result)

      if (result.status === 'CONCLUIDA') {
        notify(
          `Grade gerada com sucesso (${result.grade.length} aulas distribuídas).`,
          'success'
        )
        if (screen !== 'Horários' && screen !== 'Visão geral') {
          go('Horários')
        }
      } else {
        notify(
          result.diagnosticos[0]?.mensagem ||
            'Não foi possível gerar a grade com as restrições atuais.',
          'error'
        )
      }
    } catch (err) {
      notify(
        err instanceof Error
          ? err.message
          : 'Erro ao comunicar com o servidor de geração.',
        'error'
      )
    } finally {
      setIsGenerating(false)
    }
  }

  const exportSchedule = (format: ExportFormat = 'turmas') => {
    const hasGenerated =
      generationResult?.status === 'CONCLUIDA' &&
      generationResult.grade.length > 0

    const rawLessons = hasGenerated
      ? generationResult.grade.filter(
          g =>
            role !== 'PROFESSOR' ||
            g.professorEmail.toLowerCase() === active.email.toLowerCase()
        )
      : (role === 'PROFESSOR'
          ? data.allocations.filter(a => a.professor === active.email)
          : data.allocations
        ).map(a => {
          const slot = data.slots.find(s => s.id === a.slotId)
          return {
            dia: slot?.dia || '',
            inicio: slot?.inicio || '',
            turno: slot?.turno || '',
            materia: resolveAcademicName(data, a.materia),
            professor: resolveProfessorName(accounts, a.professor),
            turma: resolveAcademicName(data, a.turma),
            curso: '',
          }
        })

    const dayOrder = (dia: string) => {
      const idx = weekDays.indexOf(dia)
      return idx === -1 ? 99 : idx
    }

    const sorted = [...rawLessons].sort((a, b) => {
      if (format === 'professores') {
        return (
          dayOrder(a.dia) - dayOrder(b.dia) ||
          a.inicio.localeCompare(b.inicio) ||
          a.professor.localeCompare(b.professor)
        )
      }
      return (
        a.curso.localeCompare(b.curso) ||
        a.turno.localeCompare(b.turno) ||
        a.turma.localeCompare(b.turma) ||
        dayOrder(a.dia) - dayOrder(b.dia) ||
        a.inicio.localeCompare(b.inicio)
      )
    })

    const header =
      format === 'professores'
        ? ['Dia', 'Início', 'Turno', 'Professor', 'Disciplina', 'Turma']
        : ['Curso', 'Turno', 'Turma', 'Dia', 'Início', 'Disciplina', 'Professor']

    const rows = sorted.map(g =>
      format === 'professores'
        ? [g.dia, g.inicio, g.turno, g.professor, g.materia, g.turma]
        : [g.curso || '—', g.turno, g.turma, g.dia, g.inicio, g.materia, g.professor]
    )

    const csv = [header, ...rows]
      .map(line =>
        line.map(v => `"${String(v).replaceAll('"', '""')}"`).join(';')
      )
      .join('\n')

    const url = URL.createObjectURL(
      new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' })
    )
    const a = document.createElement('a')
    a.href = url
    a.download =
      format === 'professores'
        ? 'horario-por-professores.csv'
        : 'horario-por-turmas.csv'
    a.click()
    URL.revokeObjectURL(url)
    notify(
      format === 'professores'
        ? 'Planilha por professores exportada.'
        : 'Planilha por turmas exportada.',
      'success'
    )
  }

  const handleSaveEditor = async (row: Row) => {
    if (screen === 'Usuários') {
      if (
        accounts.some(a => a.email.toLowerCase() === row.email.toLowerCase())
      ) {
        notify('Já existe um acesso com este e-mail.', 'error')
        return
      }
      try {
        const { state } = await api.createAccount({
          email: row.email,
          password: row.password,
          role: row.role as Role,
        })
        applyState(state)
        setEditor(null)
        notify('Acesso criado com sucesso.', 'success')
      } catch (err) {
        notify(err instanceof Error ? err.message : String(err), 'error')
      }
      return
    }

    const section = sectionFor(screen)
    if (!section) return

    if (section === 'slots' && active.role === 'PROFESSOR') {
      notify(
        'Somente o administrador e a coordenação podem alterar os horários-base.',
        'error'
      )
      return
    }

    if (section === 'slots') {
      const start = toMinutes(row.inicio)
      const end = start + Number(row.duracao || 0)
      const overlap = data.slots.some(
        s =>
          s.id !== row.id &&
          s.dia === row.dia &&
          s.turno === row.turno &&
          start < toMinutes(s.inicio) + Number(s.duracao) &&
          toMinutes(s.inicio) < end
      )
      if (overlap) {
        notify(
          'Esse horário se sobrepõe a outro. Escolha outro início ou duração.',
          'error'
        )
        return
      }
    }

    const isNew = !data[section].some(x => x.id === row.id)
    const saved = await mutate(
      () => api.saveRow(section, row, isNew),
      'Informações salvas.'
    )
    if (saved) setEditor(null)
  }

  const openNewAcademic = (tipo: AcademicTab) => {
    if (tipo === 'Curso') {
      setEditor({ id: '', tipo: 'Curso', nivelEnsino: 'FUNDAMENTAL' })
    } else if (tipo === 'Turma') {
      setEditor({ id: '', tipo: 'Turma', turno: 'Manhã' })
    } else {
      setEditor({ id: '', tipo: 'Disciplina' })
    }
  }

  const openNewSlot = () => {
    if (role === 'PROFESSOR') return
    setEditor({ id: '', dia: 'Segunda-feira', turno: 'Manhã', duracao: '50' })
  }

  return (
    <div className="app">
      <Sidebar
        active={active}
        screen={screen}
        mobile={mobile}
        allocationsCount={
          generationResult?.status === 'CONCLUIDA' &&
          generationResult.grade.length > 0
            ? generationResult.grade.length
            : data.allocations.length
        }
        periodoLetivoRotulo={periodoLetivoRotulo}
        onNavigate={go}
        onCloseMobile={() => setMobile(false)}
        onHelp={() => setHelpOpen(true)}
        onLogout={logout}
      />

      <main>
        <Header
          screen={screen}
          role={active.role}
          canGoBack={screenHistory.length > 0}
          search={search}
          isGenerating={isGenerating}
          onSearchChange={setSearch}
          onGoBack={goBack}
          onOpenMobileMenu={() => setMobile(true)}
          onGenerateSchedule={handleGenerateSchedule}
          onLogout={logout}
        />

        <div className="content">
          <PageHeader screen={screen} active={active} />

          {screen === 'Visão geral' ? (
            <Dashboard
              role={active.role}
              data={data}
              accounts={accounts}
              generationResult={generationResult}
              isGenerating={isGenerating}
              onGenerateSchedule={handleGenerateSchedule}
              onNavigate={go}
            />
          ) : screen === 'Horários' ? (
            <Schedule
              data={data}
              accounts={accounts}
              role={active.role}
              email={active.email}
              generationResult={generationResult}
              onExport={exportSchedule}
              onNavigate={go}
            />
          ) : screen === 'Disponibilidade' ? (
            <Availability
              data={data}
              accounts={accounts}
              role={active.role}
              email={active.email}
              onChange={availability => {
                if (active.role !== 'PROFESSOR') return
                const slotIds = availability
                  .filter(a => a.email === active.email)
                  .map(a => a.slotId)
                return mutate(
                  () => api.setAvailability(active.email, slotIds),
                  'Disponibilidade salva.'
                )
              }}
            />
          ) : screen === 'Cursos' ? (
            <CoursesView
              data={data}
              search={search}
              onCreate={() => openNewAcademic('Curso')}
              onEdit={row => setEditor(row)}
              onDelete={row =>
                requestDeleteRow('academic', row, row.nome || 'curso')
              }
            />
          ) : screen === 'Turmas' ? (
            <ClassesView
              data={data}
              search={search}
              onCreate={() => openNewAcademic('Turma')}
              onEdit={row => setEditor(row)}
              onDelete={row =>
                requestDeleteRow('academic', row, row.nome || 'turma')
              }
            />
          ) : screen === 'Disciplinas' ? (
            <SubjectsView
              data={data}
              search={search}
              onCreate={() => openNewAcademic('Disciplina')}
              onEdit={row => setEditor(row)}
              onDelete={row =>
                requestDeleteRow('academic', row, row.nome || 'disciplina')
              }
            />
          ) : screen === 'Alocações' ? (
            <Allocations
              data={data}
              accounts={accounts}
              search={search}
              onCreate={() => setEditor({ id: '', aulas: '2' })}
              onEdit={row => setEditor(row)}
              onDelete={row =>
                requestDeleteRow(
                  'allocations',
                  row,
                  `${resolveAcademicName(data, row.materia)} · ${resolveAcademicName(data, row.turma)}`
                )
              }
            />
          ) : screen === 'Usuários' ? (
            <UsersManagement
              accounts={accounts}
              onResetAll={requestResetAll}
              onCreateRole={targetRole =>
                setEditor({ id: id(), role: targetRole })
              }
              onDeleteAccount={requestDeleteAccount}
            />
          ) : (
            <RecordsTable
              rows={visibleSlots}
              role={active.role}
              onCreate={openNewSlot}
              onEdit={row => setEditor(row)}
              onDelete={row =>
                requestDeleteRow(
                  'slots',
                  row,
                  `${row.dia} ${row.inicio} (${row.turno})`
                )
              }
            />
          )}

          <Footer />
        </div>
      </main>

      {editor && (
        <EditorModal
          screen={screen}
          row={editor}
          data={data}
          accounts={accounts}
          role={active.role}
          onClose={() => setEditor(null)}
          onSave={handleSaveEditor}
        />
      )}

      {confirmState && (
        <ConfirmModal
          title={confirmState.title}
          message={confirmState.message}
          confirmLabel={confirmState.confirmLabel}
          busy={confirmBusy}
          onConfirm={runConfirm}
          onClose={() => setConfirmState(null)}
        />
      )}

      {helpOpen && (
        <HelpModal role={active.role} onClose={() => setHelpOpen(false)} />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
