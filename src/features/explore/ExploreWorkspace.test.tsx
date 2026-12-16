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

it('reads the index offline and keeps legacy photos separate from geometry', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const user = userEvent.setup()
  const { container } = render(<ExploreWorkspace onPilot={() => {}} />)
  expect(screen.getByText('选择试区资料')).toBeInTheDocument()
  expect(container.querySelectorAll('.ax-pin')).toHaveLength(0)
  await user.click(screen.getByRole('button', { name: '全国石窟寺' }))
  await user.type(screen.getByLabelText('检索名录'), '07A')
  const list = container.querySelector('.ax-list') as HTMLElement
  expect(within(list).getAllByRole('button')).toHaveLength(1)
  await user.click(within(list).getByRole('button'))
  expect(location.hash).toBe('#/explore/caves/07A')
  expect(screen.getByRole('heading', { name: '北响堂山石窟' })).toBeInTheDocument()
})

it('separates the A1 draft from the A2 record and writes an explicit target', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const user = userEvent.setup()
  render(<ExploreWorkspace />)
  await user.type(screen.getByLabelText('手记正文'), 'A1草稿')
  await user.click(screen.getByRole('button', { name: /A2.*相关材料/ }))
  expect(screen.getByLabelText('手记正文')).toHaveValue('')
  await user.type(screen.getByLabelText('手记正文'), 'A2问题')
  await user.click(screen.getByRole('button', { name: '保存手记' }))
  const state = JSON.parse(localStorage.getItem(storage)!)
  expect(state.items[0].target).toBe('bj:mtg:shifo:A2')
  expect(state.drafts['bj:mtg:shifo:A1'].body).toBe('A1草稿')
})

it('lets readers take a profile without a private pilot, then change terrain', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  const user = userEvent.setup()
  render(<ExploreWorkspace onPilot={() => {}} />)
  await user.click(screen.getByRole('button', { name: '示例剖面' }))
  await user.click(screen.getByRole('button', { name: '添入草稿' }))
  expect((screen.getByLabelText('手记正文') as HTMLTextAreaElement).value).toContain('栅格列行')
  await user.click(screen.getByRole('button', { name: '北响堂' }))
  expect(location.hash).toBe('#/explore/caves/07A')
  expect(screen.getByLabelText('北响堂山 地形晕渲图')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '添入草稿' })).toBeNull()
})

it('keeps a virtual trip separate from manual visits after reloading the trail', async () => {
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
  history.replaceState(null, '', '#/explore/bj-shifo/A1/3d')
  const user = userEvent.setup()
  const open = (name: string) => user.click(screen.getByRole('button', { name }))
  const { unmount } = render(<ExploreWorkspace />)
  await open('前进')
  await open('☆ 想去')
  await open('足迹')
  expect(screen.getByRole('button', { name: '去过 0' })).toBeInTheDocument()
  await open('西山田野')
  await open('登记到访')
  await open('确认到访')
  await open('足迹')
  unmount()
  render(<ExploreWorkspace />)
  expect(screen.getByRole('button', { name: '想去 1' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: '去过 1' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /移除 A1/ }))
  expect(screen.getByRole('button', { name: '去过 0' })).toBeInTheDocument()
  await open('撤销移除')
  expect(screen.getByRole('button', { name: '去过 1' })).toBeInTheDocument()
})
