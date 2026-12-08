import { Module } from '@nestjs/common';
import { OATagGroup } from '../../../../../../lib/index.js';
import { CatController } from './cat.controller.js';

@OATagGroup('Animals/Cats', 'All endpoints about cats.')
@Module({
  controllers: [CatController],
})
export class CatModule {}