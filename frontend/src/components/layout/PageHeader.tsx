import { labels } from '../shared/constants'
import type { Account, Screen } from '../shared/types'
import { screenDescription } from '../shared/utils'

type PageHeaderProps = {
  screen: Screen
  active: Account
}

export function PageHeader({ screen, active }: PageHeaderProps) {
  const title =
    screen === 'Visão geral' ? 'Olá, ' + active.name.split(' ')[0] : screen

  return (
    <div className="heading">
      <div>
        <div className="eyebrow">
          <i /> INSTITUTO FAROL <span>/</span>{' '}
          {labels[active.role].toUpperCase()}
        </div>
        <h1>
          {title}
          {screen === 'Horários' && <small> · Grade semanal</small>}
        </h1>
        <p>{screenDescription(screen, active.role)}</p>
      </div>
    </div>
  )
}
