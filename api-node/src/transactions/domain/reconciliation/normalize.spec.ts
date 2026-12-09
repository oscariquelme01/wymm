import { descriptionSimilarity, normalizeDescription } from './normalize'

describe('normalizeDescription', () => {
  it('drops card masks, card numbers and amounts, keeps merchant and place', () => {
    expect(
      normalizeDescription(
        'PAGO MOVIL EN MC DONALDS COSL, COSLADA ES, TARJ. :*177908'
      )
    ).toBe('PAGO MOVIL EN MC DONALDS COSL COSLADA ES')

    expect(
      normalizeDescription(
        'COMPRA PADDLE.NET* FASTMAIL, Lisboa, TARJETA 5489010528177908 , COMISION 0,00'
      )
    ).toBe('COMPRA PADDLENET FASTMAIL LISBOA')
  })

  it('removes dots instead of splitting on them, so abbreviations stay one word', () => {
    expect(normalizeDescription('NEAPOLITAN PIZZA S.L.')).toBe(
      'NEAPOLITAN PIZZA SL'
    )
    expect(normalizeDescription('Neapolitan Pizza SL')).toBe(
      'NEAPOLITAN PIZZA SL'
    )
  })

  it('is case and accent insensitive', () => {
    expect(normalizeDescription('Panadería Ñandú')).toBe('PANADERIA NANDU')
  })

  it('returns an empty string when nothing meaningful is left', () => {
    expect(normalizeDescription('*1234 0,00 ::')).toBe('')
  })
})

describe('descriptionSimilarity', () => {
  it('is 1 for descriptions that only differ in noise', () => {
    expect(
      descriptionSimilarity(
        normalizeDescription('MC DONALDS COSL, COSLADA ES, TARJ. :*177908'),
        normalizeDescription(
          'MC DONALDS COSL COSLADA ES TARJETA 5489010528177908'
        )
      )
    ).toBe(1)
  })

  it('is Jaccard: shared words over all distinct words', () => {
    // A changed bank prefix on the same merchant: 5 shared / 9 distinct.
    // Deliberately below the 0.6 pairing threshold: looser measures (Dice,
    // overlap) would also pair different merchants in the same town (next
    // test). Revisit once we have real provisional -> settled pairs.
    expect(
      descriptionSimilarity(
        'PAGO MOVIL EN MC DONALDS COSL COSLADA ES',
        'COMPRA MC DONALDS COSL COSLADA ES'
      )
    ).toBeCloseTo(5 / 9)
  })

  it('is below the threshold for different merchants sharing boilerplate and town', () => {
    // 5 shared (PAGO MOVIL EN COSLADA ES) / 10 distinct
    expect(
      descriptionSimilarity(
        'PAGO MOVIL EN MC DONALDS COSL COSLADA ES',
        'PAGO MOVIL EN GRUPO AHORRAMAS COSLADA ES'
      )
    ).toBeCloseTo(0.5)
  })

  it('is 0 when either side is empty', () => {
    expect(descriptionSimilarity('', 'ANYTHING')).toBe(0)
    expect(descriptionSimilarity('', '')).toBe(0)
  })
})
