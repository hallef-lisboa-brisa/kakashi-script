import { Module } from '@nestjs/common';
import { RELOGIO, relogioReal } from './relogio';
import { RitmoService } from './ritmo.service';

@Module({
  providers: [{ provide: RELOGIO, useValue: relogioReal }, RitmoService],
  exports: [RitmoService],
})
export class RitmoModule {}
