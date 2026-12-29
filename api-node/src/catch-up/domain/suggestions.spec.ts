import {
  buildSystemPrompt,
  maskSensitive,
  parseSuggestions,
  PromptCategory,
  SuggestionInput,
} from './suggestions'

const categories: PromptCategory[] = [
  { id: 'food', name: 'Food & Dining', parentId: null, kind: 'expense' },
  { id: 'rest', name: 'Restaurants', parentId: 'food', kind: null },
  { id: 'pizza', name: 'Pizza', parentId: 'rest', kind: null },
  { id: 'income', name: 'Income', parentId: null, kind: 'income' },
  { id: 'transfers', name: 'Transfers', parentId: null, kind: 'excluded' },
  { id: 'orphan', name: 'Orphan', parentId: 'gone', kind: null },
]

describe('maskSensitive', () => {
  it('masks IBANs, with or without spaces', () => {
    expect(
      maskSensitive(
        'TRANSFERENCIA A ES9121000418450200051332 CONCEPTO alquiler'
      )
    ).toBe('TRANSFERENCIA A [IBAN] CONCEPTO alquiler')
    expect(maskSensitive('DE ES91 2100 0418 4502 0005 1332 NOMINA')).toBe(
      'DE [IBAN] NOMINA'
    )
  })

  it('masks card numbers and other long digit runs, keeps short numbers', () => {
    expect(maskSensitive('PAGO MOVIL EN MC DONALDS COSL, TARJ. :*123456')).toBe(
      'PAGO MOVIL EN MC DONALDS COSL, TARJ. :*…'
    )
    expect(maskSensitive('COMPRA 4111 1111 1111 1111 EN BAR 2 TAPAS')).toBe(
      'COMPRA … EN BAR 2 TAPAS'
    )
    expect(maskSensitive('BIZUM DE ANA 12,50 2026')).toBe(
      'BIZUM DE ANA 12,50 2026'
    )
  })
})

describe('buildSystemPrompt', () => {
  it('lists every category with its path and kind, sorted by path', () => {
    const prompt = buildSystemPrompt(categories)
    const lines = prompt.split('\n').filter((line) => /^\S+ — /.test(line))
    expect(lines).toEqual([
      'food — Food & Dining (expense)',
      'rest — Food & Dining > Restaurants (expense)',
      'pizza — Food & Dining > Restaurants > Pizza (expense)',
      'income — Income (income)',
      'transfers — Transfers (excluded)',
    ]) // the orphan (no root, no kind) is left out
  })

  it('states the principles', () => {
    const prompt = buildSystemPrompt(categories)
    expect(prompt).toContain('Spanish bank transactions')
    expect(prompt).toContain('Never a full sentence')
    expect(prompt).toContain('AliExpress')
    expect(prompt).toContain('PAGO CON TARJETA EN RESTAURANTES Y CAFETERIAS')
  })
})

describe('parseSuggestions', () => {
  const items: SuggestionInput[] = [
    {
      id: 'out',
      amount: -12,
      date: '2026-11-07',
      description: 'X',
      counterpartyName: null,
    },
    {
      id: 'in',
      amount: 1500,
      date: '2026-11-07',
      description: 'Y',
      counterpartyName: null,
    },
  ]
  const answer = (...suggestions: unknown[]) => ({ suggestions })
  const ok = {
    id: 'out',
    name: ' Pizza Real ',
    categoryId: 'pizza',
    confidence: 'high',
    reasoning: ' A pizzeria. ',
  }

  it('keeps valid suggestions, trimmed', () => {
    expect(parseSuggestions(answer(ok), items, categories)).toEqual([
      {
        transactionId: 'out',
        name: 'Pizza Real',
        categoryId: 'pizza',
        confidence: 'high',
        reasoning: 'A pizzeria.',
      },
    ])
  })

  it('drops unknown or repeated ids and bad confidences', () => {
    expect(
      parseSuggestions(
        answer(
          { ...ok, id: 'nope' },
          { ...ok, id: 'in', confidence: 'certain' },
          ok,
          { ...ok, name: 'Second' },
          null,
          'junk'
        ),
        items,
        categories
      ).map((s) => [s.transactionId, s.name])
    ).toEqual([['out', 'Pizza Real']])
  })

  it('nulls unknown categories and income categories on money out', () => {
    const parsed = parseSuggestions(
      answer(
        { ...ok, categoryId: 'nope' },
        { ...ok, id: 'in', categoryId: 'income' }
      ),
      items,
      categories
    )
    expect(parsed.map((s) => s.categoryId)).toEqual([null, 'income'])
    expect(
      parseSuggestions(
        answer({ ...ok, categoryId: 'income' }),
        items,
        categories
      )[0].categoryId
    ).toBeNull()
    expect(
      parseSuggestions(
        answer({ ...ok, categoryId: 'orphan' }),
        items,
        categories
      )[0].categoryId
    ).toBeNull()
  })

  it('empty names become null; garbage answers give nothing', () => {
    expect(
      parseSuggestions(answer({ ...ok, name: '  ' }), items, categories)[0].name
    ).toBeNull()
    expect(parseSuggestions(undefined, items, categories)).toEqual([])
    expect(parseSuggestions({ suggestions: 'x' }, items, categories)).toEqual(
      []
    )
  })
})
