import { BrowserRouter, Route, Routes } from 'react-router'
import { AccountsPage } from '@pages/accounts'
import { ActivityPage } from '@pages/activity'
import { CatchUpPage } from '@pages/catch-up'
import { CategoriesPage } from '@pages/categories'
import { HomePage } from '@pages/home'
import { NotFoundPage } from '@pages/not-found'
import { TransactionPage } from '@pages/transaction'
import { TreasuryPage } from '@pages/treasury'
import { routes } from '@shared/config'
import { AppShell } from '../layouts/app-shell'

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route path={routes.home} element={<HomePage />} />
        <Route path={routes.catchUp} element={<CatchUpPage />} />
        <Route path={routes.activity} element={<ActivityPage />} />
        <Route path={routes.transaction()} element={<TransactionPage />} />
        <Route path={routes.treasury} element={<TreasuryPage />} />
        <Route path={routes.categories} element={<CategoriesPage />} />
        <Route path={routes.accounts} element={<AccountsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export function AppRouter() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}
