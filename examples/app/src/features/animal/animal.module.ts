import { Module } from '@nestjs/common';
import { OATagGroup } from '../../../../../lib/index.js';
import { CatModule } from './cat/cat.module.js';
import { DogModule } from './dog/dog.module.js';

@OATagGroup('Animals', 'All endpoints about Animals.')
@Module({
  imports: [CatModule, DogModule]
})
export class AnimalModule {}