import { Category } from 'src/categories/domain/category.entity'
import BaseModel from 'src/db/domain/base.entity'
import { Transaction } from 'src/transactions/domain/transaction.entity'

/** The category the user picked for a transaction. Categorization is manual. */
export interface TransactionCategorization extends BaseModel {
  transaction: Transaction
  category: Category
}
