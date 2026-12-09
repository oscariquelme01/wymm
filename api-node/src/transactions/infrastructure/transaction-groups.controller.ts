import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common'
import {
  TransactionGroupsService,
  type CreateGroupInput,
  type UpdateGroupInput,
} from '../application/transaction-groups.service'

@Controller('groups')
export class TransactionGroupsController {
  constructor(private readonly service: TransactionGroupsService) {}

  @Post()
  create(@Body() body: CreateGroupInput) {
    return this.service.create(body ?? {})
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.findOne(id)
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateGroupInput
  ) {
    return this.service.update(id, body ?? {})
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.service.remove(id)
  }
}
