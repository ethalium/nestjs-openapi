import { AnimalDto } from '../animal.dto.js';
import { OAEnumProperty } from '../../../../../../lib/index.js';

export class DogDto extends AnimalDto {

  @OAEnumProperty(['dog'])
  type!: 'dog';

}