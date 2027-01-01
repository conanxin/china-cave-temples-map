import { act, render, screen, fireEvent } from '@testing-library/react'
import { it, expect, vi, afterEach } from 'vitest'
import { NearTasks, useArrivals } from './NearTasks'
import { spots } from './trail'
const sites = spots(undefined, [])
const station = sites.find((t) => t.id === 'lt-0')!
const save = vi.fn()
function Preview() {
  const listener = useArrivals(sites)
  return <NearTasks listener={listener} items={[]} append={save} count={sites.length} />
}
function mock() {
  vi.stubGlobal('isSecureContext', true)
  const watchPosition = vi.fn(() => 11),
    clearWatch = vi.fn()
  vi.stubGlobal('navigator', { geolocation: { watchPosition, clearWatch, getCurrentPosition: vi.fn() } })
  return { watchPosition, clearWatch }
}
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})
it('waits for opt in, saves an observation without precise coordinates and stops on exit', () => {
  const { watchPosition, clearWatch } = mock()
  const wrapper = render(<Preview />)
  expect(watchPosition).not.toHaveBeenCalled()
  fireEvent.click(screen.getByText('开启位置提醒'))
  const [report] = watchPosition.mock.calls[0] as any[]
  const sample = (n: number) =>
    act(() =>
      report({
        coords: { latitude: station.lat, longitude: station.lon, accuracy: 6 },
        timestamp: Date.now() + n,
      }),
    )
  sample(-5000)
  sample(-2000)
  expect(screen.getByText(/古道东侧观察点.*已触发/)).toBeInTheDocument()
  const button = screen.getByText('保存现场手记')
  expect(button).toBeDisabled()
  fireEvent.change(screen.getByRole('textbox'), { target: { value: '路口地标' } })
  fireEvent.click(button)
  expect(save.mock.calls[0][0].mode).toBe('现场')
  expect(save.mock.calls[0][0].fields['附近任务']).toBe('lt-0')
  expect(JSON.stringify(save.mock.calls[0])).not.toContain(String(station.lon))
  wrapper.unmount()
  expect(clearWatch).toHaveBeenCalledWith(11)
})
it('clears monitoring on permission denial and ignores callbacks after stop', () => {
  const { watchPosition, clearWatch } = mock()
  render(<Preview />)
  fireEvent.click(screen.getByText('开启位置提醒'))
  const [report, deny] = watchPosition.mock.calls[0] as any[]
  act(() => deny({ code: 1 }))
  expect(clearWatch).toHaveBeenCalledWith(11)
  act(() => report({ coords: {}, timestamp: Date.now() }))
  expect(screen.getByText(/未获得位置权限/)).toBeInTheDocument()
})
it('closes the foreground listener when the page is hidden', () => {
  const { clearWatch } = mock()
  render(<Preview />)
  fireEvent.click(screen.getByText('开启位置提醒'))
  act(() => window.dispatchEvent(new Event('pagehide')))
  expect(clearWatch).toHaveBeenCalledWith(11)
  expect(screen.getByText('开启位置提醒')).toBeInTheDocument()
})
