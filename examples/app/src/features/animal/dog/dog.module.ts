import { Module } from '@nestjs/common';
import { DogController } from './dog.controller.js';
import { OATagGroup } from '../../../../../../lib/index.js';

@OATagGroup('Animals/Dogs', 'All endpoints about dogs.')
@Module({
  controllers: [DogController],
})
export class DogModule {}