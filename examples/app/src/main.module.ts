import { Module } from '@nestjs/common';
import { AnimalModule } from './features/animal/animal.module.js';
import { MainController } from './main.controller.js';

@Module({
  imports: [AnimalModule],
  controllers: [MainController],
})
export class MainModule {}