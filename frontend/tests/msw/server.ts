import { setupServer } from 'msw/node'

// No default handlers: each test declares the API responses it relies on (`server.use(...)`).
export const server = setupServer()
