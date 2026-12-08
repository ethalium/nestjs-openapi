import { AnimalDto } from '../animal.dto.js';
import { OAArrayProperty, OAEnumProperty, OATypeProperty } from '../../../../../../lib/index.js';

export class CatDto extends AnimalDto {

  @OAEnumProperty(['cat'])
  type!: 'cat';

  @OAArrayProperty({ type: 'string' })
  types!: string[];

  @OATypeProperty(() => [CatDto])
  siblings!: CatDto[];

}