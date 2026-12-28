import { describe, expect, it } from 'vitest'
import { customerValue, dormantList, funnel, type FunnelInput, goalToOpportunities, pastCustomers, PERIODS, perPeriod } from '../src/index.ts'

const example: FunnelInput = {
  enquiries: { count: 240, per: 'month' },
  workdaysPerWeek: 5,
  rates: { reached: 0.3, booked: 1, showed: 1, closed: 0.2 },
  sale: 20_000,
}

describe('perPeriod', () => {
  it('gives day, week, month, year and three years that agree with each other', () => {
    for (const period of PERIODS) {
      const p = perPeriod(60, period, 6)
      expect(p[period]).toBe(60)
      expect(p.day * 6).toBeCloseTo(p.week, 9)
      expect(p.week * 52).toBeCloseTo(p.year, 9)
      expect(p.month * 12).toBeCloseTo(p.year, 9)
      expect(p.year * 3).toBeCloseTo(p.threeYears, 9)
    }
  })
  it('refuses a week with no working days or more than seven', () => {
    expect(() => perPeriod(1, 'day', 0)).toThrow(RangeError)
    expect(() => perPeriod(1, 'day', 8)).toThrow(RangeError)
  })
})

describe('funnel', () => {
  it('follows enquiries to sales and prices a recovery at the business own rates', () => {
    const f = funnel(example)
    expect(f.sales.month).toBeCloseTo(14.4, 9)
    expect(f.revenue.month).toBeCloseTo(288_000, 6)
    const reached = f.stages[0]!
    expect(reached.stage).toBe('reached')
    expect(reached.gap.month).toBeCloseTo(168, 9)
    const { recovered, sales, revenue } = reached.recovery.realistic
    expect(recovered.month).toBeCloseTo(33.6, 9)
    expect(sales.month).toBeCloseTo(6.72, 9)
    expect(revenue.month).toBeCloseTo(134_400, 6)
    expect(revenue.year).toBeCloseTo(1_612_800, 5)
  })

  it('values one enquiry so that enquiries times value is the revenue', () => {
    const f = funnel(example)
    expect(f.enquiryValue).toBeCloseTo(1200, 9)
    expect(f.enquiryValue * f.enquiries.year).toBeCloseTo(f.revenue.year, 5)
  })

  it('recovers 10%, 20% and 33% of a gap', () => {
    const { recovery, gap } = funnel(example).stages[3]!
    expect(recovery.worst.sales.year).toBeCloseTo(gap.year * 0.1, 9)
    expect(recovery.realistic.sales.year).toBeCloseTo(gap.year * 0.2, 9)
    expect(recovery.best.sales.year).toBeCloseTo(gap.year * 0.33, 9)
  })

  it('applies only the later stages to what a middle stage recovers', () => {
    const f = funnel({ ...example, enquiries: { count: 1000, per: 'year' }, rates: { reached: 0.5, booked: 0.4, showed: 0.5, closed: 0.1 }, sale: 100 })
    expect(f.stages.map((s) => s.through.year)).toEqual([500, 200, 100, 10])
    // 300 not booked, 20% back = 60, half show, a tenth close.
    expect(f.stages[1]!.recovery.realistic.sales.year).toBeCloseTo(3, 9)
  })

  it('skips a stage nobody gave a rate for', () => {
    const f = funnel({ ...example, rates: { reached: 0.3, closed: 0.2 } })
    expect(f.stages.map((s) => s.stage)).toEqual(['reached', 'closed'])
    expect(f.sales.month).toBeCloseTo(14.4, 9)
  })

  it('handles no enquiries and a stage nobody gets through', () => {
    const none = funnel({ ...example, enquiries: { count: 0, per: 'week' } })
    expect(none.revenue.year).toBe(0)
    expect(none.stages.every((s) => s.gap.year === 0)).toBe(true)
    const stuck = funnel({ ...example, rates: { ...example.rates, reached: 0 } })
    expect(stuck.sales.month).toBe(0)
    expect(stuck.enquiryValue).toBe(0)
    expect(stuck.stages[0]!.gap.month).toBe(240)
    expect(stuck.stages[0]!.recovery.realistic.sales.month).toBeCloseTo(9.6, 9)
  })
})

describe('customerValue', () => {
  it('is sale times purchases times years', () => {
    expect(customerValue({ sale: 150, purchasesPerYear: 12, years: 2.5 })).toBe(4500)
    expect(customerValue({ sale: 150, purchasesPerYear: 12, years: 0 })).toBe(0)
  })
})

describe('pastCustomers', () => {
  it('gives a range from half to all of the years times the customers a year, in two digits', () => {
    expect(pastCustomers({ years: 14, customersPerYear: 246.24 })).toEqual({ low: 1700, high: 3400 })
    expect(pastCustomers({ years: 1, customersPerYear: 30 })).toEqual({ low: 15, high: 30 })
  })

  it('has none without a full year or any customers', () => {
    expect(pastCustomers({ years: 0, customersPerYear: 100 })).toBeNull()
    expect(pastCustomers({ years: 5, customersPerYear: 0 })).toBeNull()
  })
})

describe('dormantList', () => {
  it('prices a cold list at four rates and a warm list at three', () => {
    const cold = dormantList({ contacts: 2000, type: 'cold', sale: 20_000 })
    expect(cold.map((r) => r.rate)).toEqual([0.002, 0.005, 0.01, 0.02])
    expect(cold[2]).toEqual({ rate: 0.01, sales: 20, revenue: 400_000 })
    expect(dormantList({ contacts: 100, type: 'warm', sale: 50 }).map((r) => r.sales)).toEqual([3, 6, 10])
  })
  it('is zero for an empty list', () => {
    expect(dormantList({ contacts: 0, type: 'warm', sale: 50 }).every((r) => r.revenue === 0)).toBe(true)
  })
})

describe('goalToOpportunities', () => {
  it('works a yearly goal back to customers and opportunities', () => {
    const g = goalToOpportunities({ goal: 300_000, sale: 2000, closeRate: 0.2, workdaysPerWeek: 5 })!
    expect(g.customers.year).toBe(150)
    expect(g.customers.month).toBe(12.5)
    expect(g.customers.week).toBeCloseTo(2.9, 1)
    expect(g.opportunities.week).toBeCloseTo(14.4, 1)
  })
  it('gives nothing without a sale value or a close rate', () => {
    expect(goalToOpportunities({ goal: 1, sale: 0, closeRate: 0.2, workdaysPerWeek: 5 })).toBeNull()
    expect(goalToOpportunities({ goal: 1, sale: 100, closeRate: 0, workdaysPerWeek: 5 })).toBeNull()
  })
})
