import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, it, expect, vi } from 'vitest'
import ExploreWorkspace from './ExploreWorkspace'
import { storage } from './journal'
afterEach(() => {
  history.replaceState(null, '', '/')
  localStorage.removeItem(storage)
  vi.restoreAllMocks()
})
it('separates road sources and opens only the chosen year layer', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  history.replaceState(null, '', '#/explore/roads')
  const user = userEvent.setup()
  const { container } = render(<ExploreWorkspace />)
  const chain = within(container.querySelector('.nr-chain') as HTMLElement)
  expect(chain.getAllByRole('button')).toHaveLength(13)
  expect(chain.getByText('罗锅岭')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '修路录文乙' }))
  expect(chain.getAllByRole('button')).toHaveLength(2)
  expect(chain.getByText('罗睺岭')).toBeInTheDocument()
  expect(chain.queryByText('罗锅岭')).toBeNull()
  await user.click(screen.getByRole('button', { name: '1923' }))
  expect(screen.getByText(/原图仍待核验/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: '2024' }))
  await user.click(screen.getByRole('button', { name: /打开卫星图/ }))
  expect(location.hash).toEqual('#/explore/bj-shifo/A1/sat')
})
it('adds a road observation to the chosen draft without erasing text or creating a visit', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const user = userEvent.setup()
  history.replaceState(null, '', '#/explore/roads')
  const { container } = render(<ExploreWorkspace />)
  const click = (name: string) => user.click(screen.getByRole('button', { name }))
  await click('记录现状')
  expect(location.hash).toEqual('#/explore/bj-shifo/H2a')
  const area = () => container.querySelector('textarea')!
  expect(area().value).toContain('石佛村')
  await user.type(area(), '原有问题')
  await click('古道与发现')
  await user.click(screen.getByText('卢沟桥'))
  await click('记录现状')
  expect(area().value).toContain('原有问题')
  expect(area().value).toContain('卢沟桥')
  const stored = JSON.parse(localStorage.getItem(storage)!)
  expect(stored.items).toHaveLength(0)
  expect(stored.marks.every((m: { kind: string }) => m.kind === 'view')).toBe(true)
})
