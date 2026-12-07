import {describe,it,expect} from 'vitest'
import {monthGrid} from '../src/calendar'

describe('Monday-first calendar',()=>{
  it('includes February 29 in leap years',()=>{
    const cells=monthGrid('2024-02')
    expect(cells[3]).toBe('2024-02-01')
    expect(cells).toContain('2024-02-29')
    expect(cells.length%7).toBe(0)
  })
  it('starts Monday in column one',()=>expect(monthGrid('2026-06')[0]).toBe('2026-06-01'))
  it('rejects invalid months',()=>expect(monthGrid('2026-13')).toEqual([]))
  it('includes December 31',()=>expect(monthGrid('2026-12')).toContain('2026-12-31'))
})
