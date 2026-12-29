import { INestApplication } from '@nestjs/common'
import { Test } from '@nestjs/testing'
import request from 'supertest'
import { App } from 'supertest/types'
import { BankingController } from './banking.controller'
import ListBanksUseCase from '../application/list-banks.use-case'
import GetSessionDataUseCase from '../application/get-session-data.use-case'
import { BANKING_PROVIDER } from '../domain/IBanking-provider.interface'

describe('BankingController', () => {
  let app: INestApplication<App>
  const listAvailableBanks = jest.fn()

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [BankingController],
      providers: [
        ListBanksUseCase,
        GetSessionDataUseCase,
        { provide: BANKING_PROVIDER, useValue: { listAvailableBanks } },
      ],
    }).compile()
    app = moduleRef.createNestApplication({ logger: false })
    await app.init()
  })

  afterAll(() => app?.close())
  beforeEach(() => listAvailableBanks.mockReset())

  it('lists the banks of the given country (uppercased)', async () => {
    const banks = [
      {
        name: 'Santander',
        country: 'ES',
        accountTypes: ['personal'],
        maximumConsentValidity: 7776000,
      },
    ]
    listAvailableBanks.mockResolvedValueOnce(banks)
    const body: unknown = (
      await request(app.getHttpServer())
        .get('/banking/list-banks?country=es')
        .expect(200)
    ).body
    expect(body).toEqual(banks)
    expect(listAvailableBanks).toHaveBeenCalledWith('ES')
  })

  it('requires a 2-letter country', async () => {
    for (const query of ['', '?country=', '?country=ESP', '?country=e1']) {
      await request(app.getHttpServer())
        .get(`/banking/list-banks${query}`)
        .expect(400)
    }
    expect(listAvailableBanks).not.toHaveBeenCalled()
  })
})
