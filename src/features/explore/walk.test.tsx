import { it, expect } from 'vitest'
import { readGPX, gpx, summary } from './walk'
it('handles namespaced GPX and preserves separate track segments on export', () => {
  const r = readGPX(
    '<g:gpx xmlns:g="http://www.topografix.com/GPX/1/1"><g:trk><g:name>A &amp; B</g:name><g:trkseg><g:trkpt lat="30" lon="100"><g:ele>7</g:ele></g:trkpt></g:trkseg><g:trkseg><g:trkpt lat="31" lon="100"/></g:trkseg></g:trk></g:gpx>',
    'w',
  )
  expect(r.legs).toHaveLength(2)
  expect(summary(r).distance).toBe(0)
  expect(readGPX(gpx(r), 'x')).toMatchObject({ name: 'A & B', legs: r.legs })
})
it('keeps plan-only files distinct after export', () => {
  const p = readGPX('<gpx><rte><rtept lat="30" lon="100"/></rte></gpx>', '计划.gpx')
  expect(readGPX(gpx(p), 'x').source).toBe('计划')
})
it('rejects missing, out-of-bounds or empty coordinates and XML declarations of entities', () => {
  for (const bad of [
    '<gpx/>',
    '<!DOCTYPE root><gpx/>',
    '<gpx><rte><rtept lat="39"/></rte></gpx>',
    '<gpx><rte><rtept lat="-95" lon="0"/></rte></gpx>',
  ]) {
    expect(() => readGPX(bad, 'x')).toThrow()
  }
})
